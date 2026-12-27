import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Problem } from "../../content/types";
import type { AnswerRecord, Draft, ExamSession, Progress } from "../../storage/progress";
import { Link } from "../../components/Common";
import { MathFormula } from "../../components/Math";
import { ProblemContext, QuestionFields, Workpad } from "../../components/Problem";
import { unitLabel, unitPolicy } from "../../engine/grading/units";
import { examSessionRecords, hasReadyResponse, isFreeTextProblem, readyAnswerComplete } from "../../exam/ready-answer";
import { x20Paper, x20Papers, x20SubstitutionLatex, type X20Problem } from "../../exam/x20-bank";
import { compatibleX20Session, restoreX20Session, startX20Session, submitX20Session,
  type X20Paper, x20DraftFor, x20DraftKey, x20Objective, x20ProgressCounts, x20Sessions } from "../../exam/x20-session";
import { formatStageAnswer } from "../../pedagogy/answer-format";
import { journalExamPosition, journalReturnContext } from "../../storage/draftJournal";
import { flushPendingDrafts, useEditableDraft } from "../../storage/useEditableDraft";
import { FreeTextEditor, FreeTextFeedback } from "./ReadyAnswer";
import "./X20Exam.css";

const listRoute = "exam/FINAL/x20";
const numberFor = (paper: X20Paper) => paper.id.slice(-2);
const routeFor = (paper: X20Paper) => `${listRoute}/${numberFor(paper)}`;
const points = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" });

// Acknowledgement lives for the browser document, across hash-route mounts.
// A full reload instead reads the canonical persisted progress.
type SubmissionState = { status: "idle" | "saving" | "error"; error?: string };
const idleSubmission: SubmissionState = { status: "idle" };
const submissions = new Map<string, SubmissionState>();
const submissionListeners = new Set<() => void>();
let submissionRevision = 0;
function readSubmission(sessionId: string): SubmissionState {
  return submissions.get(sessionId) ?? idleSubmission;
}
function writeSubmission(sessionId: string, value: SubmissionState) {
  if (value.status === "idle") submissions.delete(sessionId);
  else submissions.set(sessionId, value);
  submissionRevision++;
  submissionListeners.forEach(listener => listener());
}
const subscribeSubmissions = (listener: () => void) => {
  submissionListeners.add(listener);
  return () => { submissionListeners.delete(listener); };
};
const getSubmissionRevision = () => submissionRevision;
const confirmedFinished = (session: ExamSession) =>
  Boolean(session.finishedAt && readSubmission(session.id).status === "idle");
const sessionLabel = (session: ExamSession) =>
  readSubmission(session.id).status !== "idle" ? "Открыть" : confirmedFinished(session) ? "Разбор" : "Продолжить";

type Update = (fn: (p: Progress) => Progress) => void;
interface Props {
  number?: string;
  data: Progress;
  update: Update;
  saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>;
  getCurrent?: () => Progress;
  returnScroll?: number;
}

function start(paper: X20Paper, update: Update) {
  flushPendingDrafts("navigation");
  const id = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  update(data => startX20Session(data, paper, id, startedAt));
}

function restore(paper: X20Paper, session: ExamSession, update: Update) {
  flushPendingDrafts("navigation");
  update(data => restoreX20Session(data, paper.id, session.id));
}

function StateNotice({ session, paper, data }: {session: ExamSession; paper: X20Paper; data: Progress}) {
  const counts = x20ProgressCounts(session, paper, data);
  const status = readSubmission(session.id).status;
  return <p className="x20-status">
    {status === "saving" ? "Сохраняется результат" : status === "error" ? "Сохранение результата не подтверждено" : session.finishedAt ? "Сдано" : "В работе"} · Заполнено {counts.filled} из 20
    {counts.partial > 0 && ` · Неполных: ${counts.partial}`}
  </p>;
}

function X20List({ data, update }: Pick<Props, "data" | "update">) {
  const [repeat, setRepeat] = useState<string | null>(null);
  return <>
    <h1 className="x20-list-heading">Экзаменационные варианты</h1>
    <p>10 вариантов по 20 заданий · 10 вопросов по теории и 10 расчётных задач</p>
    <p>Тренировочные материалы. Формат основан на сведениях студента; два открытых вопроса проверяются по рубрике.</p>
    <p>Можно продолжить любую сохранённую работу. При переключении вариантов черновики сохраняются.</p>
    <div className="x20-list">
      {x20Papers.map(paper => {
        const sessions = x20Sessions(data, paper.id);
        const session = sessions[0];
        const label = session ? sessionLabel(session) : "Начать";
        return <section className="panel x20-list-card" key={paper.id}>
          <h2>{paper.title}</h2>
          {session ? <StateNotice session={session} paper={paper} data={data} /> : <p>Ещё не начат · Заполнено 0 из 20</p>}
          <div>
            <Link className="button" to={routeFor(paper)} onClick={() => session ? restore(paper, session, update) : start(paper, update)}>
              {label} · {paper.title}
            </Link>
          </div>
          {session && confirmedFinished(session) && (repeat === paper.id ? <div className="x20-repeat">
            <p>Создать новую попытку с теми же условиями? Разбор останется в истории.</p>
            <div className="row">
              <Link className="button" to={routeFor(paper)} onClick={() => start(paper,update)}>Начать новую попытку</Link>
              <button type="button" className="button outline" onClick={() => setRepeat(null)}>Отмена</button>
            </div>
          </div> : <button type="button" className="button outline x20-repeat" onClick={() => setRepeat(paper.id)}>Повторить · {paper.title}</button>)}
          {sessions.length > 1 && <details className="x20-history">
            <summary>История попыток</summary>
            <ul>{sessions.slice(1).map(saved => <li key={saved.id}>
              <Link to={routeFor(paper)} onClick={() => restore(paper, saved, update)}>
                {sessionLabel(saved)} · {date.format(new Date(saved.startedAt))}
              </Link>
            </li>)}</ul>
          </details>}
        </section>;
      })}
    </div>
  </>;
}

export default function X20Exam({ number, data, update, saveUpdate, getCurrent, returnScroll }: Props) {
  useSyncExternalStore(subscribeSubmissions, getSubmissionRevision, getSubmissionRevision);
  const paper = number ? x20Paper(number) : undefined;
  const active = paper && data.exam?.paper?.blueprint.id === paper.id ? data.exam : undefined;
  const preferred = paper ? x20Sessions(data, paper.id)[0] : undefined;
  const archived = preferred && (!active || (!active.finishedAt && preferred.finishedAt)) ? preferred : undefined;
  const archivedId = archived?.id;
  const archivedFinished = archived?.finishedAt;
  useEffect(() => {
    if (!paper || !archivedId) return;
    flushPendingDrafts("navigation");
    update(state => restoreX20Session(state, paper.id, archivedId));
  }, [paper, archivedId, archivedFinished, update]);
  if (number === undefined) return <X20List data={data} update={update}/>;
  if (!paper) return <section className="panel">
    <h1>Вариант недоступен</h1>
    <p>Выберите номер от 01 до 10.</p>
    <Link className="button" to={listRoute}>К списку экзаменационных вариантов</Link>
  </section>;
  if (!active || archived) return <section className="panel">
    <h1>{paper.title}</h1>
    <p>20 заданий; автоматический балл за выбор и расчёты — из 18. Два открытых вопроса проверяются по отдельной рубрике.</p>
    {data.exam && !data.exam.finishedAt && <p>Текущая незавершённая работа сохранится вместе с черновиками.</p>}
    <button className="button" type="button" onClick={() => archived ? restore(paper, archived, update) : start(paper, update)}>
      {archived ? readSubmission(archived.id).status !== "idle" ? "Открыть сохранение результата" : confirmedFinished(archived) ? "Открыть сохранённый разбор" : "Продолжить сохранённую работу" : `Начать вариант ${numberFor(paper)}`}
    </button>
    <p><Link to={listRoute}>К списку экзаменационных вариантов</Link></p>
  </section>;
  return <X20Active key={active.id} {...{paper,data,update,saveUpdate,getCurrent,returnScroll}} session={active} />;
}

function completion(p: Problem, draft: Draft | undefined) {
  return readyAnswerComplete(p, draft) ? "filled" : hasReadyResponse(p, draft) ? "partial" : "empty";
}
const stateLabels = { filled: "заполнено", partial: "неполный ответ", empty: "пропущено",
  correct: "верно", error: "есть ошибка", manual: "ручная самопроверка" } as const;

function Navigation({ states, index, move, count }: {
  states: (keyof typeof stateLabels)[]; index: number; move: (position: number) => void;
  count?: {filled: number; partial: number; skipped: number};
}) {
  return <nav className="exam-navigation x20-navigation" aria-label="Номера заданий">
    {states.map((state, i) => <button type="button" key={i} className={`is-${state}${i === index ? " current" : ""}`}
      aria-current={i === index ? "step" : undefined} aria-label={`Вопрос ${i+1}`}
      aria-describedby={`x20-state-${i}`} onClick={() => move(i)}>
      {i + 1}
      <span className="x20-sr-only" id={`x20-state-${i}`}>{stateLabels[state]}</span>
    </button>)}
    {count && <p className="x20-progress" role="status">Заполнено {count.filled} из 20 · Неполных: {count.partial} · Пропущено: {count.skipped}</p>}
  </nav>;
}

function X20Active({ paper, session, data, update, saveUpdate, getCurrent, returnScroll }: Omit<Props,"number"> & {paper: X20Paper; session: ExamSession}) {
  const [confirmation, setConfirmation] = useState<ReturnType<typeof x20ProgressCounts> | null>(null);
  const [pending, setPending] = useState<{key: string; draft: Draft} | null>(null);
  const submission = readSubmission(session.id);
  const index = Math.min(session.questionIndex ?? 0, session.problemIds.length - 1);
  const p = paper.problems[index];
  const compatible = compatibleX20Session(session, paper);

  useEffect(() => {
    if (returnScroll === undefined) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, returnScroll));
    return () => cancelAnimationFrame(frame);
  }, [returnScroll]);
  useEffect(() => {
    if (session.finishedAt || !compatible || !p) return;
    const key = `${p.id}@${p.version}`;
    update(state => {
      const old = state.exposures?.[key];
      if (old?.modes.includes("exam")) return state;
      return { ...state, exposures: { ...state.exposures, [key]: {
        firstSeenAt: old?.firstSeenAt ?? new Date().toISOString(),
        assistanceUsed: old?.assistanceUsed ?? false,
        modes: [...(old?.modes ?? []), "exam" as const],
      } } };
    });
  }, [p?.id, p?.version, session.finishedAt, compatible, update]);
  const move = (position: number) => {
    flushPendingDrafts("question-change");
    setPending(null);
    setConfirmation(null);
    journalExamPosition(session.id, position);
    update(data => data.exam?.id === session.id ? { ...data, exam: { ...data.exam, questionIndex: position } } : data);
  };
  const submit = () => {
    if (readSubmission(session.id).status === "saving") return;
    if (!saveUpdate) {
      writeSubmission(session.id, { status: "error", error: "Постоянное хранилище недоступно. Экспортируйте прогресс и повторите сохранение." });
      return;
    }
    flushPendingDrafts("grade");
    writeSubmission(session.id, { status: "saving" });
    setConfirmation(null);
    setPending(null);
    const stamp = new Date().toISOString();
    // updateAndSave immediately updates the in-memory profile. Keep the result
    // behind this acknowledgement until the corresponding transaction succeeds.
    void saveUpdate(state => {
      if (state.exam?.id !== session.id) throw new Error("Текущая работа изменилась. Откройте сохранённую сессию.");
      if (state.exam.finishedAt) return state; // Retry the same write after an acknowledgement failure.
      const completed = submitX20Session(state,paper,session.id,stamp);
      if (!completed.exam?.finishedAt) throw new Error("Не удалось согласовать записи работы. Экспортируйте прогресс.");
      return completed;
    }).then(() => {
      writeSubmission(session.id, idleSubmission);
    }, error => {
      writeSubmission(session.id, { status: "error", error: error instanceof Error ? error.message : "Запись не завершена." });
    });
  };
  if (submission.status !== "idle") return <section className="panel">
    <h1>{paper.title} · сдача работы</h1>
    {submission.status === "saving" ? <p role="status">Сохраняется результат. Дождитесь подтверждения записи.</p> : <>
      <p role="alert">Сохранение результата не подтверждено. {submission.error}</p>
      <button type="button" className="button" onClick={submit}>Повторить сохранение результата</button>
      <p><Link to="progress/FINAL">Экспортировать прогресс</Link></p>
    </>}
    <p><Link to={listRoute}>К списку вариантов</Link></p>
  </section>;
  if (session.finishedAt) return <Result {...{paper,session,data,update,saveUpdate,index,move}}/>;
  if (!compatible || !p) return <section className="panel">
    <h1>Состав {paper.title.toLowerCase()} обновился</h1>
    <p>Сохранённые черновики и история остаются доступны в профиле.</p>
    <button className="button" type="button" onClick={() => start(paper, update)}>Начать новую версию</button>
    <p><Link to={listRoute}>К списку экзаменационных вариантов</Link></p>
  </section>;

  const draftKey = x20DraftKey(session, p.id);
  const current = pending?.key === draftKey ? { ...data, drafts: { ...data.drafts, [draftKey]: pending.draft } } : data;
  const counts = x20ProgressCounts(session, paper, current);
  const finish = () => {
    flushPendingDrafts("grade");
    const current = getCurrent?.() ?? data;
    if (current.exam?.id !== session.id || current.exam.finishedAt) return;
    setConfirmation(x20ProgressCounts(session, paper, current));
  };

  return <>
    <div className="eyebrow">ЭКЗАМЕНАЦИОННЫЕ ВАРИАНТЫ / {numberFor(paper)} / ВОПРОС {index+1} ИЗ 20</div>
    <div className="x20-top">
      <h1>{paper.title}</h1>
      <Link to={listRoute}>К списку вариантов</Link>
    </div>
    <Navigation states={paper.problems.map(q => completion(q, x20DraftFor(session, current, q.id)))} {...{index,move}} count={counts}/>
    <article className="panel">
      <h2 className="question-title">Задание {index + 1}</h2>
      <ProblemContext p={p} mode="exam"/>
      <X20Editor key={draftKey} {...{p,draftKey,update}} saved={data.drafts[draftKey]} onDraft={draft => {
        setPending({key:draftKey,draft});
        setConfirmation(null);
      }}/>
      <div className="row">
        <button className="button outline" type="button" disabled={index === 0} onClick={()=>move(index-1)}>Назад</button>
        <button className="button outline" type="button" disabled={index === 19} onClick={()=>move(index+1)}>Далее</button>
      </div>
    </article>
    <div className="exam-finish">
      <p>Ответы и разборы становятся доступны после сдачи работы.</p>
      {confirmation ? <section aria-label="Подтверждение сдачи">
        <p role="status">Заполнено {confirmation.filled} из 20 · Неполных: {confirmation.partial} · Пропущено: {confirmation.skipped}. Пропуски дают ноль баллов.</p>
        <button className="button" type="button" onClick={submit}>{confirmation.filled === 20 ? "Сдать работу" : "Сдать неполную работу"}</button>
        <button className="button outline" type="button" onClick={()=>setConfirmation(null)}>Вернуться к заданиям</button>
      </section> : <button className="button" type="button" onClick={finish}>Завершить и проверить</button>}
    </div>
  </>;
}

function X20Editor({p,draftKey,saved,update,onDraft}:{p:Problem;draftKey:string;saved:Draft|undefined;update:Update;onDraft:(d:Draft)=>void}) {
  const fixedUnits = useMemo(() => Object.fromEntries(p.stages.flatMap(stage => {
    const policy = unitPolicy(stage.unit);
    return policy.acceptedUnits.length === 1 ? [[stage.id, policy.referenceUnit]] : [];
  })), [p]);
  // The journal's previous value must reflect the persisted draft, including absence.
  // Defaults are display values only, until the user changes the response.
  const editor = useEditableDraft({key:draftKey,saved,commit:(key,draft)=>update(x=>({...x,drafts:{...x.drafts,[key]:draft}}))});
  const displayed = { ...editor.draft, units: { ...fixedUnits, ...editor.draft.units } };
  const change = (draft: Draft) => { onDraft(draft); editor.change(draft); };
  return <div onBlur={()=>editor.flush("blur")}>
    {isFreeTextProblem(p) ? <FreeTextEditor p={p} draft={displayed} onChange={change}/> :
      <QuestionFields p={p} mode="exam" draft={displayed} onChange={change}/>}
    {!isFreeTextProblem(p) && !!p.stages.length && <Workpad draft={displayed} onChange={change}/>}
  </div>;
}

function Result({paper,session,data,update,saveUpdate,index,move}:{
  paper:X20Paper;session:ExamSession;data:Progress;update:Update;saveUpdate?:Props["saveUpdate"];index:number;move:(i:number)=>void;
}) {
  const [confirmRepeat,setConfirmRepeat] = useState(false);
  const records = examSessionRecords(session, data.answers);
  const recordMap = new Map(records.map(record=>[record.problemId,record]));
  const result = x20Objective(records);
  const counts = x20ProgressCounts(session,paper,data);
  const state = (id:string): keyof typeof stateLabels => {
    const record = recordMap.get(id);
    if (!record) return "empty";
    if ((record.problemSnapshot as Problem).answerFormat === "free-text") return record.userResponse.values.reasoning?.trim() ? "manual" : "empty";
    return (record.objectiveScore ?? record.score) === 1 ? "correct" : "error";
  };
  const selected = recordMap.get(session.problemIds[index]);
  const selectedProblem = selected?.problemSnapshot as X20Problem|undefined;
  const nextMistake = session.problemIds.findIndex((id,i)=>i>index && state(id)==="error");
  const firstMistake = session.problemIds.findIndex(id=>state(id)==="error");
  const following = [...x20Papers.slice(Number(numberFor(paper))),...x20Papers.slice(0,Number(numberFor(paper))-1)]
    .find(candidate => !x20Sessions(data,candidate.id).some(confirmedFinished));
  const openTheory = (targetRoute:string, problemId:string) => {
    const returnContext = { route: routeFor(paper), targetRoute, problemId, scrollY: window.scrollY };
    update(state=>{
      journalReturnContext(returnContext,state.returnContext??null);
      return {...state,returnContext};
    });
  };
  return <>
    <div className="eyebrow">ЭКЗАМЕНАЦИОННЫЙ ВАРИАНТ / РЕЗУЛЬТАТ</div>
    <h1>{paper.title} · разбор</h1>
    <section className="panel x20-result" aria-label="Итог варианта">
      <h2 role="status">Автоматический балл: {points.format(result.choice + result.numeric)} из 18</h2>
      <p>Выбор: {points.format(result.choice)} из 8 · Расчёты: {points.format(result.numeric)} из 10</p>
      <p>Свободные ответы: {result.written} из 2. Отдельная самопроверка по рубрикам.</p>
      <p>Заполнено {counts.filled} из 20 · Неполных: {counts.partial} · Пропущено: {counts.skipped}</p>
      <p>Это тренировочная оценка. Открытые ответы сверяются вручную.</p>
      <Link className="button" to={following ? routeFor(following) : listRoute}>
        {following ? `К следующему непройденному · ${following.title}` : "К списку вариантов"}
      </Link>
      {following && <p><Link to={listRoute}>К списку вариантов</Link></p>}
    </section>
    <Navigation states={session.problemIds.map(state)} index={index} move={move}/>
    {firstMistake !== -1 && <p><button type="button" className="button outline" onClick={()=>move(nextMistake===-1?firstMistake:nextMistake)}>
      {nextMistake===-1 ? "К первой ошибке" : "К следующей ошибке"}
    </button></p>}
    {selected && selectedProblem ? <article className="panel x20-review" key={selected.id}>
      <h2>Задание {index+1} · разбор</h2>
      <ProblemContext p={selectedProblem} mode="exam"/>
      {isFreeTextProblem(selectedProblem) ? <FreeTextFeedback record={selected} {...{data,update,saveUpdate}}/> :
        <ObjectiveFeedback p={selectedProblem} record={selected}/>}
      <div className="x20-review-links">
        <Link to={`learn/${selectedProblem.lessonId}`} onClick={()=>openTheory(`learn/${selectedProblem.lessonId}`,selectedProblem.id)}>К уроку для разбора</Link>
        {selectedProblem.x20?.sheetBlock && <a href={`${import.meta.env.BASE_URL}print/cflos-a4-v2.pdf`} target="_blank" rel="noopener">
          Формулы для печати · блок {selectedProblem.x20.sheetBlock}
        </a>}
      </div>
    </article> : <p>Сохранённый ответ на это задание недоступен.</p>}
    {confirmRepeat ? <section className="panel" aria-label="Повторить с сохранением истории">
      <p>Будет создана новая попытка того же состава. Этот разбор и ответы останутся в истории.</p>
      <button type="button" className="button" onClick={()=>start(paper,update)}>Начать новую попытку</button>
      <button type="button" className="button outline" onClick={()=>setConfirmRepeat(false)}>Отмена</button>
    </section> : <button type="button" className="button outline" onClick={()=>setConfirmRepeat(true)}>{`Повторить вариант ${numberFor(paper)}`}</button>}
    <p><Link to={listRoute}>К списку экзаменационных вариантов</Link></p>
  </>;
}

function ObjectiveFeedback({p,record}:{p:Problem;record:AnswerRecord}) {
  const score = record.objectiveScore ?? record.score;
  const selected = new Set(record.userResponse.selected);
  const correct = new Set(p.correctOptionIds ?? []);
  return <section className={`feedback${score===1?" correct":""}`}>
    <h3 role="status">За это задание {points.format(score)} из 1 балла</h3>
    {[...new Set(p.solution.filter(Boolean))].map(text=><p key={text}>{text}</p>)}
    {p.options ? <ul className="x20-choice-review">
      {p.options.map(option=><li key={option.id}>
        <b>{option.label}</b>
        <p>{selected.has(option.id) ? "Выбрано" : "Не выбрано"} · {correct.has(option.id) ? "Верный вариант" : "Неверный вариант"}</p>
        {option.explanation && <p>{option.explanation}</p>}
      </li>)}
    </ul> : <ol className="x20-fields-review">
      {p.stages.map(stage=>{
        const outcome=record.stageResults.find(value=>value.id===stage.id);
        const raw=record.userResponse.values[stage.id];
        const latex = x20SubstitutionLatex(stage.solution);
        return <li key={stage.id}>
          <h4>{stage.label}</h4>
          {stage.solution && (latex ? <MathFormula latex={latex}/> : <p>{stage.solution}</p>)}
          <p><strong>Эталон: {formatStageAnswer(p.id,stage)} {stage.unit}</strong></p>
          <p>Ваш ответ: {raw?.trim() ? <>{raw} · {unitLabel(record.userResponse.units?.[stage.id])}</> : "пропущено"}.</p>
          <p>{outcome?.correct?"Верно":"Неверно или пропущено"} · {points.format((outcome?.score??0)/p.stages.length)} из {points.format(1/p.stages.length)} балла за поле</p>
        </li>;
      })}
    </ol>}
  </section>;
}
