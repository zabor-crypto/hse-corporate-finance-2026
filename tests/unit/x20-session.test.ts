import { describe, expect, it } from "vitest";
import { x20Paper } from "../../src/exam/x20-bank";
import { restoreX20Session, startX20Session, submitX20Session, x20DraftKey, x20Objective, x20ProgressCounts, x20Sessions } from "../../src/exam/x20-session";
import { examSessionRecords } from "../../src/exam/ready-answer";
import { blankProgress, mergeProgress, validProgress, type Draft, type ExamSession, type Progress } from "../../src/storage/progress";
import { unitPolicy } from "../../src/engine/grading/units";

const at = "2026-12-27T13:30:00.000Z";
const paper = x20Paper("01")!;
const second = x20Paper("02")!;
const perfect = (p: typeof paper.problems[number]): Draft => {
  if (p.answerFormat === "free-text") return { selected: [], values: { reasoning: "Мой развёрнутый ответ" } };
  if (p.options) return { selected: [...p.correctOptionIds!], values: {} };
  return {
    selected: [],
    values: Object.fromEntries(p.stages.map(stage => [stage.id, String(stage.expected)])),
    units: Object.fromEntries(p.stages.map(stage => [stage.id, unitPolicy(stage.unit).referenceUnit])),
  };
};

describe("X20 independent fixed sessions", () => {
  it("archives an old exam without submission, switches papers and restores independently saved drafts and positions", () => {
    const old: ExamSession = {
      id: "old-A", problemIds: ["FINAL-READY-A1"], versions: {"FINAL-READY-A1":"1.0.0"},
      startedAt: at, questionIndex: 0,
    };
    const oldDraft = { values: { a: "456" }, selected: [] };
    let data = { ...blankProgress(), exam: old, drafts: { "exam:old-A:FINAL-READY-A1@1.0.0":oldDraft } } as Progress;
    data = startX20Session(data,paper,"first",at);
    const key = x20DraftKey(data.exam!, paper.problems[0].id);
    const draft = perfect(paper.problems[0]);
    data = {...data, exam:{...data.exam!,questionIndex:6},drafts:{...data.drafts,[key]:draft}};
    data = startX20Session(data,second,"second",at);
    const key2=x20DraftKey(data.exam!,second.problems[1].id);
    data={...data,drafts:{...data.drafts,[key2]:perfect(second.problems[1])}};
    expect(data.answers).toHaveLength(0);
    expect(x20Sessions(data,paper.id).map(session=>session.id)).toEqual(["first"]);
    data=restoreX20Session(data,paper.id,"first");
    expect(data.exam?.questionIndex).toBe(6);
    expect(data.drafts[key]).toEqual(draft);
    expect(data.drafts[key2]).toEqual(perfect(second.problems[1]));
    expect(data.drafts["exam:old-A:FINAL-READY-A1@1.0.0"]).toEqual(oldDraft);
    expect(data.archives).toContainEqual({kind:"exam-session",session:old});
    expect(validProgress(data)).toBe(true);
  });

  it("restores an imported active X20 session preserved under the ordinary import archive", () => {
    const existing=startX20Session(blankProgress(),paper,"alpha",at);
    let incoming=startX20Session(blankProgress(),second,"beta",at);
    const key = x20DraftKey(incoming.exam!,second.problems[0].id);
    incoming={...incoming,drafts:{[key]:perfect(second.problems[0])}};
    let data=mergeProgress(existing,incoming);
    expect(data.exam?.id).toBe("alpha");
    expect(x20Sessions(data,second.id)[0].id).toBe("beta");
    data=restoreX20Session(data,second.id,"beta");
    expect(data.exam?.id).toBe("beta");
    expect(data.drafts[key]).toEqual(incoming.drafts[key]);
    expect(data.archives).toContainEqual({kind:"exam-session",session:existing.exam});
    expect(x20Sessions(data,second.id)).toHaveLength(1);
    expect(validProgress(data)).toBe(true);
  });

  it("prefers the explicit archived position over a newer import wrapper of the same unfinished session", () => {
    const old = startX20Session(blankProgress(),paper,"first",at);
    const updated = {...old,exam:{...old.exam!,questionIndex:9}};
    const switched = startX20Session(updated,second,"active",at);
    const combined = mergeProgress(switched,old);
    expect(x20Sessions(combined,paper.id)[0].questionIndex).toBe(9);
    expect(restoreX20Session(combined,paper.id,"first").exam?.questionIndex).toBe(9);
    expect(validProgress(combined)).toBe(true);
  });

  it("prefers a coherently finished session over stale unfinished imports and explicit archive copies", () => {
    const old = startX20Session(blankProgress(),paper,"first",at);
    const finished = submitX20Session(old,paper,"first",at);
    const active = startX20Session(finished,second,"active",at);
    const staleExplicit = { ...active, archives:[...active.archives,{kind:"exam-session",session:{...old.exam!,questionIndex:19}}] };
    const combined = mergeProgress(staleExplicit,old);
    expect(x20Sessions(combined,paper.id)[0].finishedAt).toBe(at);
    const restored=restoreX20Session(combined,paper.id,"first");
    expect(restored.exam?.finishedAt).toBe(at);
    expect(examSessionRecords(restored.exam!,restored.answers)).toHaveLength(20);
    expect(validProgress(restored)).toBe(true);

    const finishedImport=mergeProgress(startX20Session(startX20Session(blankProgress(),paper,"first",at),second,"active",at),finished);
    expect(x20Sessions(finishedImport,paper.id)[0].finishedAt).toBe(at);
    expect(restoreX20Session(finishedImport,paper.id,"first").exam?.finishedAt).toBe(at);
  });

  it("recovers coherently submitted records imported for the currently active unfinished session", () => {
    const old=startX20Session(blankProgress(),paper,"first",at);
    const finished=submitX20Session(old,paper,"first",at);
    const combined=mergeProgress(old,finished);
    expect(combined.exam?.finishedAt).toBeUndefined();
    expect(x20Sessions(combined,paper.id)[0].finishedAt).toBe(at);
    const restored=restoreX20Session(combined,paper.id,"first");
    expect(restored.exam?.finishedAt).toBe(at);
    expect(restored.answers).toHaveLength(20);
    expect(validProgress(restored)).toBe(true);
  });

  it("submits exactly 18 objective points and two free answers, preserving a full snapshot and deduplicating repeated submit", () => {
    let data=startX20Session(blankProgress(),paper,"first",at);
    const session=data.exam!;
    data={...data,drafts:Object.fromEntries(paper.problems.map(p=>[x20DraftKey(session,p.id),perfect(p)]))};
    expect(x20ProgressCounts(session,paper,data)).toEqual({filled:20,partial:0,skipped:0});
    data=submitX20Session(data,paper,session.id,at);
    const records=examSessionRecords(data.exam!,data.answers);
    expect(records).toHaveLength(20);
    expect(x20Objective(records)).toEqual({choice:8,numeric:10,written:2});
    expect(records[0].problemSnapshot).toEqual(paper.problems[0]);
    expect(validProgress(data)).toBe(true);
    expect(submitX20Session(data,paper,session.id,at)).toBe(data);
    const repeated=startX20Session(data,paper,"repeat",at);
    expect(repeated.answers).toEqual(data.answers);
    expect(x20ProgressCounts(repeated.exam!,paper,repeated)).toEqual({filled:0,partial:0,skipped:20});
    expect(x20Sessions(repeated,paper.id).map(session=>session.id)).toEqual(["repeat","first"]);
  });

  it("assigns whole-set and equal-field credit while leaving unfilled questions in the fixed denominator",()=>{
    const initial=startX20Session(blankProgress(),paper,"partial",at);
    const session=initial.exam!;
    const single=paper.problems.find(p=>p.type==="single")!;
    const multi=paper.problems.find(p=>p.type==="multi"&&p.correctOptionIds!.length<p.options!.length)!;
    const numeric=paper.problems.find(p=>p.stages.length===2)!;
    const written=paper.problems.find(p=>p.answerFormat==="free-text")!;
    const stage=numeric.stages[0];
    const data={...initial,drafts:{
      [x20DraftKey(session,single.id)]:perfect(single),
      [x20DraftKey(session,multi.id)]:{...perfect(multi),selected:[...multi.correctOptionIds!,multi.options!.find(o=>!multi.correctOptionIds!.includes(o.id))!.id]},
      [x20DraftKey(session,numeric.id)]:{selected:[],values:{[stage.id]:String(stage.expected)},units:{[stage.id]:unitPolicy(stage.unit).referenceUnit}},
      [x20DraftKey(session,written.id)]:perfect(written),
    }};
    expect(x20ProgressCounts(session,paper,data)).toEqual({filled:3,partial:1,skipped:16});
    const completed=submitX20Session(data,paper,session.id,at);
    expect(x20Objective(examSessionRecords(completed.exam!,completed.answers))).toEqual({choice:1,numeric:0.5,written:1});
    expect(completed.answers).toHaveLength(20);
    expect(validProgress(completed)).toBe(true);
    const empty=submitX20Session(initial,paper,session.id,at);
    expect(x20Objective(examSessionRecords(empty.exam!,empty.answers))).toEqual({choice:0,numeric:0,written:0});
    expect(empty.answers).toHaveLength(20);
  });
});
