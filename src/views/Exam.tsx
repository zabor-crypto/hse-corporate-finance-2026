import { priorDividendWording } from "../exam/dividend-payment-wording";
import { assessmentFreshness, fixedAssessmentOverlap, fixedAssessmentProblems } from "../exam/assessment-freshness";
import { allCourseLessonsComplete, getTopicFlow, isCourseCheckPractice, nextLessonFlow } from "../exam/lesson-flow";
import { practiceRoute } from "../pedagogy/practice-route";
import { afterStudyStep, courseCheckCount, courseCheckExposures, courseCheckQuestions } from "../exam/course-path";
import { courseCheckSummary, examSessionRecords, firstExamMistake, hasReadyResponse, isFreeTextProblem, isFreeTextRecord, readyAnswerComplete, gradeReadyAnswer, readyObjectiveSummary } from '../exam/ready-answer';
import { afterARiskChoice } from "../exam/after-a-remedy";
import { FreeTextEditor, FreeTextFeedback } from './exam/ReadyAnswer';
import { remedyRouteFor } from "../curriculum/errors";
import { coverageFor, examSkills } from "../exam/coverage";
import { nextPractice, practiceIndex } from "../exam/next-practice";
import { c3ChoiceOrder, orderForDisplay } from "../exam/theory-choice-order";
import { attemptContext } from "../engine/grading/attempt";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Problem } from "../content/types";
import { assemblePaper } from "../curriculum/assembly";
import type { ExamBlueprint, PaperSnapshot } from "../curriculum/types";
import { unseenHistory } from "../curriculum/errors";
import { blankProgress, validProgress, type Progress, type Draft, type ExamSession } from "../storage/progress";
import { Link, emptyDraft, pct, publishedProblemContent } from "../components/Common";
import { QuestionFields, ProblemContext, Feedback, Workpad } from "../components/Problem";
import { getActivePack, moduleIdFromRoute } from "../runtime";
import { useEditableDraft, flushPendingDrafts } from "../storage/useEditableDraft";
import { journalExamPosition, journalReturnContext } from "../storage/draftJournal";
import { x20ListRoute, x20RouteFromBlueprint } from "../exam/x20-route";

const diagnosticId = "FINAL-DIAGNOSTIC";
const integratedId = "FINAL-FINALS-REHEARSAL-V2";
const integratedIds = new Set(["FINAL-FINALS-REHEARSAL", integratedId]);
const variantIds = { a: "FINAL-READY-A-V3", b: "FINAL-READY-B" } as const;
const variantAIds = new Set(["FINAL-READY-A", "FINAL-READY-A-V2", variantIds.a]);
const practiceByAStage: Record<string, Record<string, readonly string[]>> = {
  "FINAL-READY-A1": { payment: ["T1-CP-02"] },
  "FINAL-READY-A2-V2": { ytm: ["T2-Q-READY-CREDIT", "T2-CP-01"] },
  "FINAL-READY-A3": { growth: ["T2-EXT-07"], dividend: ["T2-EXT-07", "T2-ED-O2"], tsr: ["T2-ED-N3"] },
  "FINAL-READY-A4": { ebit: ["T3-Q08"], nopat: ["T3-Q08", "C3-RF01"], "delta-nwc": ["T3-Q06", "C3-RF03"], fcff: ["T3-Q07", "C3-Q04", "T3-Q10"] },
  "FINAL-READY-A6": { npv: ["T4-L2-02", "T4-CFX-N1"] },
  "FINAL-READY-A7": { beta: ["T5-ED-N2", "T5-Q-BETA"], wacc: ["T5-CP-01", "T5-CFX-N3"] },
  "FINAL-READY-A8": { tv: ["T6-READY-DCF", "T6-Q-TV"], ev: ["T6-READY-DCF", "T6-ED-N2"], price: ["T6-CFX-N1", "T6-Q-BRIDGE"] },
};

function examRoute(session: ExamSession) {
  const x20Route = x20RouteFromBlueprint(session.paper?.blueprint.id);
  if (x20Route) return x20Route;
  const module = moduleIdFromRoute("practice", session.problemIds[0]);
  if (session.courseCheck) return `exam/${module}/course-check`;
  const paperId = session.paper?.blueprint.id;
  if (paperId === diagnosticId) return "exam/FINAL/diagnostic";
  if (paperId && integratedIds.has(paperId)) return "exam/FINAL/comprehensive";
  if (paperId && variantAIds.has(paperId)) return "exam/FINAL/variant-a";
  if (paperId === variantIds.b) return "exam/FINAL/variant-b";
  return `exam/${module}`;
}

function archivedExam(archives: readonly unknown[], route: string) {
  for (let index = archives.length - 1; index >= 0; index--) {
    const archive = archives[index];
    if (!archive || typeof archive !== "object" || !("kind" in archive) ||
      archive.kind !== "exam-session" || !("session" in archive)) continue;
    const candidate = { ...blankProgress(), exam: archive.session };
    if (validProgress(candidate) && candidate.exam && examRoute(candidate.exam) === route) {
      return { index, session: candidate.exam };
    }
  }
  return null;
}
/** A seed identifies reproducible selection; it never generates new conditions. */
export function parseExamSeed(raw: string): number {
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) > 0xffffffff)
    throw new Error("Invalid assembly identity");
  return Number(raw);
}
export function fixedExamComposition(blueprint: ExamBlueprint): boolean {
  return blueprint.slots.length > 0 && blueprint.slots.every(slot => slot.problemIds?.length === 1);
}
export function authorTimerRemaining(startedAt: number, minutes: number, now: number): number {
  return Math.max(0, Math.ceil((startedAt + minutes * 60000 - now) / 1000));
}
export function Exam({
  data,
  update,
  getCurrent,
  saveUpdate,
  preferredVariant,
  diagnostic = false,
  courseCheck = false,
  fullCourse = false,
  shortCourse = false,
  returnScroll,
  comprehensive = false,
}: {
  data: Progress;
  diagnostic?: boolean;
  courseCheck?: boolean;
  fullCourse?: boolean;
  shortCourse?: boolean;
  returnScroll?: number;
  comprehensive?: boolean;
  preferredVariant?: "a" | "b";
  saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>;
  getCurrent?:()=>Progress;
  update: (fn: (p: Progress) => Progress) => void;
}) {
  const pack=getActivePack();
  const curriculumRegistry=pack.registry;
  const problems=publishedProblemContent();
  const sampleExamIds=pack.content.sampleExamIds??[];
  const pendingDrafts=useRef<Record<string,Draft>>({});
  const snapshot=()=>{flushPendingDrafts("grade");const current=getCurrent?.()??data;return {...current,drafts:{...current.drafts,...pendingDrafts.current}};};
  const session = data.exam;
  const index = session?.questionIndex ?? 0;
  const [confirmation, setConfirmation] = useState<{ filled: number; partial: number; skipped: number } | null>(null);
  const move = (position: number) => {
    flushPendingDrafts("question-change");
    setConfirmation(null);
    if (session) {
      journalExamPosition(session.id, position);
      update(state => state.exam?.id === session.id ? { ...state, exam: { ...state.exam, questionIndex: position } } : state);
    }
  };
  const [error, setError] = useState("");
  const [seed, setSeed] = useState("20261107");
  const [unseenOnly, setUnseenOnly] = useState(pack.id === "FINAL");
  const [clock, setClock] = useState(Date.now());
  const [useAuthorTimer, setUseAuthorTimer] = useState(false);
  const [timer, setTimer] = useState<{ sessionId: string; startedAt: number } | null>(null);
  const [fallbackBlueprintId, setFallbackBlueprintId] = useState<string | null>(null);
  const isFinal = pack.id === "FINAL";
  const isCourseCheck = session?.courseCheck === true;
  const nextLesson = nextLessonFlow(getTopicFlow(pack.id)?.lessons.at(-1)?.id ?? "");
  const courseNext = nextLesson ? shortCourse ? afterStudyStep(`exam/${pack.id}/course-check`) :
    { route: `learn/${nextLesson.id}${fullCourse ? "/full" : ""}`, label: `Начать ${nextLesson.id} · ${nextLesson.title}` } :
    allCourseLessonsComplete(data, fullCourse) ? { route: "exam/FINAL/comprehensive", label: "К комплексной проверке" } :
    { route: "review/FINAL", label: "Продолжить с оглавления" };
  const requestedPaper = isFinal ? diagnostic ? diagnosticId : comprehensive ? integratedId :
    preferredVariant ? variantIds[preferredVariant] : undefined : undefined;
  const requestedRoute = courseCheck ? `exam/${pack.id}/course-check` :
    requestedPaper ? `exam/FINAL/${diagnostic ? "diagnostic" : comprehensive ? "comprehensive" : `variant-${preferredVariant}`}` : undefined;
  const returnRoute = (requestedRoute ?? `exam/${pack.id}`) + (courseCheck && fullCourse ? "/full" : "");
  useEffect(() => {
    if (returnScroll === undefined) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, returnScroll));
    return () => cancelAnimationFrame(frame);
  }, [returnScroll]);
  const publishedBlueprints = curriculumRegistry.blueprints.filter(b => b.reviewStatus === "PUBLISHED"
    && pack.config.blueprintIds.includes(b.id) && (!isFinal || (b.id === diagnosticId) === diagnostic));
  const variantLabels: Record<string, "A" | "B"> = { [variantIds.a]: "A", [variantIds.b]: "B" };
  const readyIds = new Set(Object.keys(variantLabels));
  const isReadyExam = isFinal && publishedBlueprints.some(b => readyIds.has(b.id));
  const primaryBlueprints = isReadyExam ? publishedBlueprints.filter(b=>readyIds.has(b.id)) : publishedBlueprints;
  const secondaryBlueprints = isReadyExam ? publishedBlueprints.filter(b=>!readyIds.has(b.id)) : [];
  const SeedContainer = isReadyExam ? "details" : "div";
  const fallbackBlueprint = publishedBlueprints.find(b => b.id === fallbackBlueprintId);
  useEffect(() => { setError(""); setFallbackBlueprintId(null); setConfirmation(null); }, [pack.id, requestedRoute, session?.id]);
  useEffect(() => {
    if (!session || session.finishedAt || timer?.sessionId !== session.id) return;
    setClock(Date.now());
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session?.id, session?.finishedAt, timer?.sessionId]);
  const remaining = session?.paper && timer?.sessionId === session.id
    ? authorTimerRemaining(timer.startedAt, session.paper.blueprint.minutes, clock)
    : null;
  const expired = remaining === 0;
  const ids = session?.problemIds ?? sampleExamIds;
  const bank = ids
    .map(id => {
      const problem = problems.find(candidate => candidate.id === id);
      return problem && (priorDividendWording(problem, session?.versions[id]) ?? problem);
    })
    .filter((p): p is Problem => !!p);
  const incompatible =
    !!session &&
    (bank.length !== session.problemIds.length ||
      bank.length === 0 ||
      bank.some((p) => session.versions[p.id] !== p.version));
  const matchesRoute = session && (requestedRoute ? examRoute(session) === requestedRoute :
    moduleIdFromRoute("practice", session.problemIds[0]) === pack.id &&
    !x20RouteFromBlueprint(session.paper?.blueprint.id) &&
    (!isFinal || session.paper?.blueprint.id !== diagnosticId));
  const savedRoute = session ? examRoute(session) : null;
  const freshPolicy=pack.config.freshPaper;
  const freshVariants=(freshPolicy?.familyIds??[]).map(f=>problems.find(p=>p.transfer?.familyId===f&&p.transfer?.seed!==undefined&&!data.exposures?.[`${p.id}@${p.version}`]&&!data.answers.some(a=>a.problemId===p.id)));
  const start = (
    problemIds: string[] = session?.problemIds ?? sampleExamIds,
    paper?: PaperSnapshot,
    topicCheck = false,
  ) => {
    if (
      !problemIds.length ||
      new Set(problemIds).size !== problemIds.length ||
      problemIds.some((id) => (topicCheck && id.startsWith("FINAL-")) || !problems.some((p) => p.id === id))
    ) {
      setError(
        "Сохранённый состав недоступен. Выберите проверенный вариант; исходная сессия сохранена.",
      );
      return;
    }
    if (
      paper &&
      (JSON.stringify(paper.problemIds) !== JSON.stringify(problemIds) ||
        problemIds.some(
          (id) =>
            problems.find((p) => p.id === id)?.version !== paper.versions[id],
        ))
    ) {
      setError(
        "Версия состава изменилась. Выберите новый вариант; исходная сессия сохранена.",
      );
      return;
    }
    flushPendingDrafts("navigation");
    const sessionId = crypto.randomUUID();
    const delivered = problemIds.map(id => problems.find(p => p.id === id)!);
    const choiceOrder = paper?.blueprint.id === "C3-THEORY-40"
      ? c3ChoiceOrder(problemIds.map(id => problems.find(problem => problem.id === id)!), sessionId)
      : undefined;
    setError("");
    setConfirmation(null);
    setFallbackBlueprintId(null);
    setTimer(paper && useAuthorTimer ? { sessionId, startedAt: Date.now() } : null);
    update((x) => ({
      ...x,
      archives: x.exam
        ? [
            ...x.archives,
            { kind: "exam-session", session: structuredClone(x.exam) },
          ]
        : x.archives,
      exam: {
        id: sessionId,
        problemIds: [...problemIds],
        versions: Object.fromEntries(delivered.map(p => [p.id, p.version])),
        seenProblemIds: [...new Set([
          ...unseenHistory(x, curriculumRegistry).seenKeys,
          ...assessmentFreshness(delivered, x, problems).seenKeys,
          ...(topicCheck ? courseCheckExposures(delivered, x) : []),
        ])],
        startedAt: new Date().toISOString(),
        ...(paper ? { paper: structuredClone(paper) } : {}),
        ...(topicCheck ? { courseCheck: true as const, writtenProblemIds: delivered.filter(isFreeTextProblem).map(p => p.id) } : {}),
        questionIndex: 0,
        ...(choiceOrder ? { choiceOrder } : {}),
      },
    }));
  };
  const startBlueprint = (blueprint: ExamBlueprint, allowSeen = false) => {
    try {
      const profile = getCurrent?.() ?? data;
      const previousExposure = unseenHistory(profile, curriculumRegistry);
      const seenKeys = assessmentFreshness(problems, profile).seenKeys;
      const paper = assemblePaper(
        curriculumRegistry,
        { ...blueprint, ...(allowSeen ? { unseenPolicy: "prefer" as const } : unseenOnly ? { unseenPolicy: "require" as const } : isFinal ? { unseenPolicy: "prefer" as const } : {}) },
        parseExamSeed(seed),
        { ...previousExposure, seenKeys: [...new Set([...previousExposure.seenKeys, ...seenKeys])] },
        new Date().toISOString(),
      );
      if (allowSeen) setUnseenOnly(false);
      start(paper.problemIds, paper);
    } catch (e) {
      const invalidSeed = e instanceof Error && e.message.includes("assembly identity");
      setFallbackBlueprintId(!invalidSeed && unseenOnly ? blueprint.id : null);
      setError(invalidSeed
        ? "Номер набора должен быть целым числом от 0 до 4294967295."
        : unseenOnly
          ? "Для этого состава не хватает невиданных заданий. История сохранена. Можно явно разрешить знакомые задания и продолжить тренировку."
          : "Недостаточно подходящих проверенных заданий для этого состава. Выберите другой вариант; прежняя история сохранена.");
    }
  };
  const current = bank[Math.min(index, bank.length - 1)];
  useEffect(() => {
    if (!session || session.finishedAt || !current || incompatible || !matchesRoute) return;
    const k = `${current.id}@${current.version}`;
    update((x) => {
      const old = x.exposures?.[k];
      if (old?.modes.includes("exam")) return x;
      return {
        ...x,
        exposures: {
          ...x.exposures,
          [k]: {
            firstSeenAt: old?.firstSeenAt ?? new Date().toISOString(),
            assistanceUsed: old?.assistanceUsed ?? false,
            modes: [...(old?.modes ?? []), "exam"],
          },
        },
      };
    });
  }, [current?.id, session?.id, session?.finishedAt, matchesRoute, incompatible, update]);
  const startCourseCheck = () => {
    const ids = courseCheckQuestions(pack.id, problems);
    if (ids.length !== courseCheckCount(pack.id) || ids.length === 0) {
      setError("Для проверки недоступны задания одного из форматов.");
    } else start(ids, undefined, true);
  };
  if (requestedRoute && (!matchesRoute || (incompatible && !session?.finishedAt))) {
    const blueprint = publishedBlueprints.find(b => b.id === requestedPaper);
    const count = courseCheck ? courseCheckCount(pack.id) : blueprint?.slots.length;
    const label = courseCheck ? "Начать проверку по теме" : comprehensive ? "Начать комплексную проверку" :
      diagnostic ? "Собрать FINAL-DIAGNOSTIC" : `Начать вариант ${preferredVariant?.toUpperCase()}`;
    const previous = archivedExam(data.archives, requestedRoute);
    const conflicts = session && !session.finishedAt;
    const resume = () => {
      if (!previous) return;
      flushPendingDrafts("navigation");
      update(state => {
        const archived = state.archives[previous.index];
        if (archived !== data.archives[previous.index]) return state;
        return {
          ...state,
          exam: previous.session,
          archives: [
            ...state.archives.filter((_, index) => index !== previous.index),
            ...(state.exam ? [{ kind: "exam-session", session: structuredClone(state.exam) }] : []),
          ],
        };
      });
    };
    const checkIds = courseCheck ? new Set<string>(courseCheckQuestions(pack.id, problems)) : null;
    const delivered = checkIds ? problems.filter(problem => checkIds.has(problem.id))
      : blueprint ? fixedAssessmentProblems(blueprint, problems) : undefined;
    const freshness = delivered && !diagnostic ? assessmentFreshness(delivered, data, problems) : undefined;
    const repeated = Boolean(freshness && (freshness.familiar || freshness.uncertain));
    const startLabel = repeated ? `${label} с возможными повторами` : label;
    const alternative = preferredVariant === "a" ? "b" : preferredVariant === "b" ? "a" : undefined;
    const alternateForm = alternative && publishedBlueprints.find(form => form.id === variantIds[alternative]);
    const alternateProblems = alternateForm && fixedAssessmentProblems(alternateForm, problems);
    const alternateFreshness = alternateProblems ? assessmentFreshness(alternateProblems, data, problems) : undefined;
    return <section className="panel">
      <h1>{courseCheck ? "Проверка по теме" : comprehensive ? "Комплексная проверка" : blueprint?.title ?? "Работа недоступна"}</h1>
      {count !== undefined && <p>Заданий: {count}. Разбор откроется после отправки.</p>}
      {conflicts && <p>Есть незавершённая работа. При переходе её состав и черновики сохранятся в архиве.</p>}
      {freshness && <p>По истории профиля · не встречались {freshness.unseen}, знакомые {freshness.familiar}
        {freshness.uncertain ? `, новизна не подтверждена у ${freshness.uncertain}` : ""}.</p>}
      {repeated && alternative && alternateFreshness?.unseen === alternateFreshness?.total && alternateFreshness &&
        <p><Link to={`exam/FINAL/variant-${alternative}`}>Открыть другой пробник без знакомых условий</Link></p>}
      {previous && <button className="button" onClick={resume}>
        {conflicts ? "Сохранить текущую и открыть" : "Открыть"} {previous.session.finishedAt ? "сохранённый результат" : "сохранённую работу"}
      </button>}
      {(courseCheck || blueprint) && <button className={previous ? "button outline" : "button"} onClick={() => {
        if (courseCheck) startCourseCheck();
        else if (blueprint) startBlueprint(blueprint, repeated || diagnostic || !freshness);
      }}>{conflicts ? `Сохранить текущую и ${diagnostic ? "начать диагностику" : startLabel[0].toLowerCase() + startLabel.slice(1)}` : startLabel}</button>}
      <p>{conflicts && savedRoute && savedRoute !== requestedRoute &&
        <Link to={savedRoute}>Вернуться к незавершённой работе</Link>}</p>
      {error && <p role="alert">{error}</p>}
    </section>;
  }
  const listFreshness = (blueprint: ExamBlueprint) => {
    const selected = fixedAssessmentProblems(blueprint, problems);
    return selected && assessmentFreshness(selected, data, problems);
  };
  const currentFormA = publishedBlueprints.find(form => form.id === variantIds.a);
  const originalFormA = publishedBlueprints.find(form => form.id === "FINAL-READY-A");
  const originalOverlap = originalFormA && currentFormA ? fixedAssessmentOverlap(originalFormA, currentFormA) : undefined;
  if (session && isFinal && x20RouteFromBlueprint(session.paper?.blueprint.id)) return <section className="panel">
    <h1>Экзаменационные варианты</h1>
    <p>Состав, ответы и черновики сохранены.</p>
    <p><Link className="button" to={examRoute(session)}>Открыть сохранённую работу</Link></p>
    <p><Link to={x20ListRoute}>Все экзаменационные варианты · 10 × 20</Link></p>
    <p><Link to="exam/FINAL/variant-a">Пробник A</Link>{" · "}<Link to="exam/FINAL/variant-b">Пробник B</Link></p>
    <button className="button outline" onClick={() => {
      flushPendingDrafts("navigation");
      update(x => x.exam ? {...x, exam:null, archives:[...x.archives, {kind:"exam-session",session:x.exam}]} : x);
    }}>Сохранить в архив и открыть прежние варианты</button>
  </section>;
  if (!session) return <>
    <div className="eyebrow">САМОСТОЯТЕЛЬНАЯ ПРОВЕРКА · {pack.id}</div><h1>{isFinal ? diagnostic ? "Короткая диагностика" : "Выберите пробный экзамен" : "Тренировочные работы"}</h1>
    <section className="exam-intro"><h2>{pack.config.nearestAssessment.title}</h2>
      <p>{isFinal ? "Авторская тренировка, формат экзамена уточняется. Ответы и объяснения откроются после сдачи." : "Авторская тренировка, не официальный формат контрольной. Ответы и объяснения откроются после завершения."}</p>
      {isFinal && !diagnostic && <>
        <p><Link className="button" to={x20ListRoute}>Экзаменационные варианты · 10 × 20</Link></p>
        <p>Для репетиции распечатайте один лист A4 с двух сторон. Развёрнутый справочник доступен для повторения.</p>
      </>}
      <div className="exam-settings">
        <SeedContainer className="exam-seed-field">
          {isReadyExam && <summary>Настройки сборки · номер набора</summary>}
          <label htmlFor="exam-seed">Номер набора (seed)</label>
          <input id="exam-seed" inputMode="numeric" pattern="[0-9]*" value={seed} onChange={e => { setSeed(e.target.value); setError(""); setFallbackBlueprintId(null); }} aria-describedby="exam-seed-help" />
          <p id="exam-seed-help">Номер позволяет повторить сборку. Он не создаёт новые условия или числа; в фиксированном составе набор заданий останется тем же.</p>
        </SeedContainer>
        <label className="exam-checkbox"><input type="checkbox" tabIndex={0} checked={unseenOnly} onChange={e => { setUnseenOnly(e.target.checked); setError(""); setFallbackBlueprintId(null); }} /><span>Только задания без прежних показов и попыток в этой истории</span></label>
        <p className="exam-settings-note">Без фильтра сборщик предпочитает новые задания, но может включить знакомые. Повтор не считается новым переносом навыка.</p>
        <label className="exam-checkbox"><input type="checkbox" tabIndex={0} checked={useAuthorTimer} onChange={e => setUseAuthorTimer(e.target.checked)} /><span>Включить авторский таймер · по желанию</span></label>
        <p className="exam-settings-note">По умолчанию ограничения времени нет. Таймер — авторский ориентир, официальный темп неизвестен. Он не закрывает ввод и после перезагрузки выключается.</p>
      </div>
      {primaryBlueprints.map(b => {
        const freshness = listFreshness(b);
        return <div className="panel exam-variant" key={b.id} id={variantLabels[b.id] && `variant-${variantLabels[b.id].toLowerCase()}`}><h3>{b.title}</h3><p>{b.slots.length} заданий · без ограничения времени · разбор после отправки</p>{fixedExamComposition(b) && <p className="exam-fixed-composition">Состав фиксирован: смена номера не даст новых заданий. Вариант может включать уже решённые задачи.</p>}{useAuthorTimer && <p>Авторский ориентир: {b.minutes} минут, без блокировки ответа.</p>}<button className="button" onClick={() => startBlueprint(b)}>{variantLabels[b.id] ? `Начать вариант ${variantLabels[b.id]}` : `Собрать ${b.id}`}</button>
          {!!freshness && <p>Не встречались в профиле {freshness.unseen} из {freshness.total} · знакомые {freshness.familiar}{freshness.uncertain ? ` · новизна не подтверждена у ${freshness.uncertain}` : ""}.</p>}
        </div>;
      })}
      {secondaryBlueprints.length>0 && <details><summary>Прежние варианты и дополнительные тренировки</summary>{originalOverlap && <p>Первый вариант A и текущий совпадают по {originalOverlap.length} заданиям.</p>}      {secondaryBlueprints.map(b => <div className="panel" key={b.id}><h3>{b.title}</h3><p>{b.slots.length} заданий · без ограничения времени · разбор после отправки</p>{fixedExamComposition(b) && <p className="exam-fixed-composition">Состав фиксирован: смена номера не даст новых заданий. Вариант может включать уже решённые задачи.</p>}{useAuthorTimer && <p>Авторский ориентир: {b.minutes} минут, без блокировки ответа.</p>}<button className="button" onClick={() => startBlueprint(b)}>Собрать {b.id}</button></div>)}</details>}
      {error && <p role="alert">{error}</p>}
      {fallbackBlueprint && <button className="button outline" onClick={() => startBlueprint(fallbackBlueprint, true)}>Разрешить знакомые и собрать {fallbackBlueprint.id}</button>}
    </section>
    {!!freshPolicy&&<section className="exam-intro"><h2>Контрольная на новых наборах</h2><p>По одному ещё не открывавшемуся набору каждого семейства. Повтор знакомой задачи не доказывает перенос.</p><button className="button" disabled={freshVariants.some(p=>!p)} onClick={()=>start([...(freshPolicy.fixedProblemIds),...freshVariants.map(p=>p!.id)])}>Начать на новых наборах</button>{freshVariants.some(p=>!p)&&<p>В одном из семейств все наборы уже открывались.</p>}</section>}
    {(pack.config.examPresets??[]).map(p=><section className="exam-intro" key={p.id}><h2>{p.title}</h2><p>{p.description}</p><button className="button" onClick={()=>start(p.problemIds)}>{p.buttonLabel??`Начать ${p.title.toLowerCase()}`}</button></section>)}
  </>;
  const sessionModule=moduleIdFromRoute("practice",session.problemIds[0]);
  if(sessionModule!==pack.id)return <section className="panel"><h1>Сохранена контрольная другой темы</h1><p>Состав, версии, ответы и черновики сохранены. Продолжите её в исходной теме либо перенесите в архив перед выбором нового варианта.</p><Link className="button" to={examRoute(session)}>Открыть сохранённую контрольную</Link><button className="button outline" onClick={()=>update(x=>({...x,exam:null,archives:[...x.archives,{kind:"exam-session",session:x.exam}]}))}>Сохранить в архив и выбрать новый вариант</button></section>;
  const savedDiagnostic = session.paper?.blueprint.id === diagnosticId;
  if (isFinal && savedDiagnostic !== diagnostic) {
    return <section className="panel"><h1>В истории есть другая сессия</h1>
      <p>Можно вернуться к её черновикам или выбрать новый состав. Сохранённая работа останется в архиве.</p>
      <div className="row">
        <Link className="button" to={savedDiagnostic ? "exam/FINAL/diagnostic" : "exam/FINAL"}>Открыть сохранённую сессию</Link>
        <button className="button outline" onClick={() => update(x => x.exam ? {
          ...x, exam: null, archives: [...x.archives, { kind: "exam-session", session: x.exam }],
        } : x)}>Сохранить в архив и выбрать новый вариант</button>
      </div>
    </section>;
  }
  const records = examSessionRecords(session, data.answers);
  const objective = readyObjectiveSummary(records);
  if (session.finishedAt) {
    const summary = isCourseCheck ? courseCheckSummary(session, bank, records) : null;
    const saveResultReference = (problemId: string, targetRoute: string) => {
      const returnContext = { route: returnRoute, problemId, targetRoute, scrollY: window.scrollY };
      update(state => {
        journalReturnContext(returnContext, state.returnContext ?? null);
        return { ...state, returnContext };
      });
    };
    const mistake = firstExamMistake(records);
    const isVariantA = !!session.paper && variantAIds.has(session.paper.blueprint.id);
    const incompleteA = isVariantA && (incompatible || bank.some(problem =>
      !readyAnswerComplete(problem, records.find(record => record.problemId === problem.id)?.userResponse)));
    const riskChoice = isVariantA && mistake ? afterARiskChoice(mistake.record) : null;
    const showChoiceSolution = riskChoice?.kind === "options";
    const choiceSolution = () => {
      const details = document.getElementById(`exam-answer-${mistake?.record.id}`)
        ?.querySelector<HTMLDetailsElement>("details.solution-explanation");
      if (!details) return;
      details.open = true;
      details.querySelector("summary")?.focus({ preventScroll: true });
      details.scrollIntoView({ block: "start" });
    };
    let afterA: string | undefined;
    let repeatAfterA = false;
    if (riskChoice?.kind === "theory") {
      afterA = riskChoice.route;
    } else if (isVariantA && mistake && !showChoiceSolution) {
      const { record, stage } = mistake;
      const practice = (practiceByAStage[record.problemId]?.[stage.id] ?? []).filter(id =>
        !id.startsWith("FINAL-") && !isCourseCheckPractice(id) && practiceIndex.some(entry => entry.id === id && !entry.courseCheck &&
          entry.skills.some(skill => skill.role !== "reserve")));
      const seen = new Set([
        ...data.answers.map(answer => answer.problemId),
        ...Object.keys(data.exposures ?? {}).map(key => key.split("@")[0]),
      ]);
      const fresh = practice.find(id => !seen.has(id));
      const chosen = fresh ?? practice[0];
      if (chosen && !(seen.has(chosen) && record.problemId === "FINAL-READY-A3" && stage.id === "growth")) {
        afterA = `practice/${chosen}/after-a`;
        repeatAfterA = !fresh;
      } else {
        afterA = remedyRouteFor(record.problemId, curriculumRegistry, record.problemSnapshot as Problem, stage.id) ??
          undefined;
      }
    }
    return (
      <>
        <div className="eyebrow">МИНИ-КОНТРОЛЬНАЯ / РЕЗУЛЬТАТ</div>
        {summary ? <h1>{summary.skipped === summary.total && !records.length ? "Работа не выполнена" : "Итог проверки по теме"}</h1> : <h1>
          Числа и выбор вариантов:{" "}
          {objective.freeCount > 0
            ? objective.score === null ? "не выставляются за свободный текст" : pct(objective.score)
            : pct(records.reduce((s,r)=>s+r.score,0)/Math.max(1,ids.length))}
        </h1>}
        {!summary && <p>
          Каждое объективно проверяемое задание весит 1 балл. В кейсе — частичные баллы за независимые шаги.
          {objective.freeCount > 0 && ` Свободных ответов: ${objective.freeCount}; представлены ${objective.submittedFreeCount}. Они проверяются по рубрике отдельно и не входят в этот процент.`}
        </p>}
        {summary && <section className="panel" aria-label="Итог проверки по теме">
          {summary.objectiveCount !== null && <p>Заполнено {summary.filled} из {summary.total} · Пропущено {summary.skipped}
            {summary.partial > 0 && ` · Неполных ответов ${summary.partial}`}</p>}
          {summary.objectiveCount === null ? <p>Точный состав старой работы недоступен. Сохранённые ответы показаны ниже.</p> :
            summary.objectiveCount > 0 && (summary.submittedObjective ?
              <p>За расчёты и выбор {new Intl.NumberFormat("ru", { maximumFractionDigits: 2 }).format(summary.objectiveEarned)} из {summary.objectiveCount} баллов · {pct(summary.score!)}</p> :
              <p>Расчёты и выбор не выполнены.</p>)}
          {summary.writtenCount !== null && summary.writtenCount > 0 &&
            <p>Свободный ответ {summary.submittedWritten} из {summary.writtenCount}. Текст проверяется самостоятельно по рубрике.</p>}
          <p>Верных первых самостоятельных ответов: {records.filter(record => !isFreeTextRecord(record) &&
            (record.objectiveScore ?? record.score) === 1 && record.assessmentContext?.assistanceUsed === false &&
            record.assessmentContext.seenBefore === false && record.assessmentContext.firstIndependentAttempt).length}.</p>
          {mistake && <p>Разберите отмеченные ниже ошибки.</p>}
          {courseNext && <Link className="button" to={courseNext.route} courseNext>{courseNext.label}</Link>}
          {pack.id === "T6" && <p><Link to={x20ListRoute}>Экзаменационные варианты · 10 × 20</Link></p>}
        </section>}
        {comprehensive && <p><Link className="button" to="exam/FINAL/variant-a" courseNext>К пробнику A</Link></p>}
        {session.paper?.blueprint.id === diagnosticId && <section className="panel">
          <h2>Что потренировать</h2>
          {(() => {
            const step = nextPractice(practiceIndex, data);
            const skill = examSkills.find(item => item.id === step?.skill.id);
            return step ? <p>
              {records.every(record => record.score === 1) ? "Понятия распознаны. Проверьте применение на задаче. " : ""}
              <Link to={practiceRoute(step.id, "diagnostic")}>{skill?.title ?? "Открыть задачу"}</Link>
              {step.reason === "repeat" ? " · повтор" : ""}
            </p> : null;
          })()}
          <Link to="practice/FINAL">Перейти к смешанной тренировке</Link>{" · "}<Link to="exam/FINAL">Перейти к сквозным вариантам</Link>
        </section>}
        {isVariantA && <section aria-label="Дальше после варианта A">
          {incompleteA && <p>В варианте A остались пропуски или незаполненные поля. Они учтены в результате.</p>}
          {afterA && mistake && <p>
            {riskChoice?.kind === "theory" ? riskChoice.skill :
              (mistake.record.problemSnapshot as Problem).stages.find(stage => stage.id === mistake.stage.id)?.label ??
                (mistake.record.problemSnapshot as Problem).title}.
            {" "}<Link className="button" to={afterA} onClick={afterA.startsWith("learn/") ? () => {
              const scrollY = window.scrollY;
              update(state => {
                const returnContext = { route: returnRoute, problemId: mistake.record.problemId, targetRoute: afterA, scrollY };
                journalReturnContext(returnContext, state.returnContext ?? null);
                return { ...state, returnContext };
              });
            } : undefined}>
              {afterA.startsWith("practice/") ? "Практика после варианта A" : "Разобрать ошибку в учебнике"}
            </Link>
            {repeatAfterA && " · Повтор знакомого условия"}
          </p>}
          {showChoiceSolution && <p><button type="button" className="button" onClick={choiceSolution}>Разобрать все утверждения</button></p>}
          <p><Link className={afterA || showChoiceSolution ? "button outline" : "button"} to="exam/FINAL/variant-b">Перейти к варианту B</Link></p>
        </section>}
        {isFinal && !isVariantA && !diagnostic && <p><Link to={x20ListRoute}>Экзаменационные варианты · 10 × 20</Link></p>}
        {error && <p role="alert">{error}</p>}
        <div className="panel">
          {records.map((r) => {
            const skills = coverageFor(r.problemId);
            const sheets = [...new Set(skills.map(skill => skill.sheet))];
            const savedProblem = r.problemSnapshot as Problem;
            const writtenReference = isFreeTextRecord(r) && savedProblem.lessonId &&
              (remedyRouteFor(r.problemId, curriculumRegistry, savedProblem, "reasoning") ?? `learn/${savedProblem.lessonId}`);
            const choice = isVariantA ? afterARiskChoice(r) : null;
            return <div key={r.id} id={choice ? `exam-answer-${r.id}` : undefined}>
              <h2>{(r.problemSnapshot as Problem).title}</h2>
              {sheets.map(sheet => <p key={sheet}><Link to={`sheets/FINAL/sheet-${sheet}`}
                onClick={() => saveResultReference(r.problemId, `sheets/FINAL/sheet-${sheet}`)}>
                Лист A4 №{sheet} · {skills.filter(skill => skill.sheet === sheet).map(skill => skill.title).join(" · ")}
              </Link></p>)}
              {r.problemId === "FINAL-READY-A9" && <p>При самопроверке сравнение двух NPV на общей дате с альтернативой отказа эквивалентно расчёту приростного NPV между теми же проектами.</p>}
              {r.problemId === "FINAL-READY-B5" && <p>В FCFF учитывают требования всех поставщиков капитала: кредиторов и собственников, включая привилегированных акционеров при их наличии.</p>}
              {writtenReference && <p><Link to={writtenReference} onClick={() => saveResultReference(r.problemId, writtenReference)}>
                Разобрать механизм в учебнике
              </Link></p>}
              {isFreeTextRecord(r) ? <FreeTextFeedback record={r} data={data} update={update} saveUpdate={saveUpdate}/> : <Feedback
                returnRoute={returnRoute}
                diagnosticRoute={choice?.kind === "theory" ? choice.route : choice ? null : undefined}
                showTransfer={!isVariantA}
                showQuestionPoints={isCourseCheck}
                p={session.choiceOrder?.[r.problemId] && r.problemId === "C3-T01"
                  ? { ...(r.problemSnapshot as Problem), solution: [
                    "Дебиторская задолженность измерена на дату, выручка за год является потоком.",
                    "Выручка и CFO за год, как расходы и прибыль за год, являются парами потоков. В паре годового CFO и остатка денег первым стоит поток, вторым остаток.",
                  ] }
                  : r.problemSnapshot as Problem}
                result={r}
                data={data}
                update={update}
              />}
            </div>;
          })}
        </div>
        {!session.paper && (
          <button className={isCourseCheck ? "button outline" : "button"} onClick={() => isCourseCheck ? startCourseCheck() : start()}>
            Новая попытка
          </button>
        )}
        <button
          className="button outline"
          style={{ marginLeft: 10 }}
          onClick={() =>
            update((x) => ({
              ...x,
              exam: null,
              archives: [
                ...x.archives,
                { kind: "exam-session", session: x.exam },
              ],
            }))
          }
        >
          {session.paper
            ? "Выбрать новый вариант"
            : "Выбрать другую контрольную"}
        </button>
        <p>Предыдущий результат останется в истории.</p>
      </>
    );
  }
  if (incompatible)
    return (
      <div className="panel">
        <h1>Задания обновились</h1>
        <p>
          Сохранённая сессия относится к предыдущей версии. Её черновики
          сохраняются. Начните новую попытку на текущих заданиях.
        </p>
        <button className="button" onClick={() => start(sampleExamIds)}>
          Начать новую версию
        </button>
      </div>
    );
  const p = bank[Math.min(index, bank.length - 1)];
  const key = `exam:${session.id}:${p.id}@${p.version}`;
  const answered = bank.filter((q) => {
    const d = data.drafts[`exam:${session.id}:${q.id}@${q.version}`];
    return readyAnswerComplete(q,d,"exam");
  }).length;
  const finish = (confirmed = false) => {
    const latest = snapshot();
    if (latest.exam?.id !== session.id || latest.exam.finishedAt) return;
    const answerIds = new Set(latest.answers.map(answer => answer.id));
    if (session.problemIds.some(id => answerIds.has(`${session.id}:${id}`))) {
      setError("В истории уже есть ответы этой попытки. Повторная сдача отменена. Импортируйте завершённую попытку или начните новую.");
      return;
    }
    const draftFor = (q: Problem) => latest.drafts[`exam:${session.id}:${q.id}@${q.version}`];
    const filled = bank.filter(q => readyAnswerComplete(q, draftFor(q))).length;
    if (!session.paper && !isCourseCheck && filled < bank.length) {
      setError("Заполните все задания перед отправкой. Можно переключаться по номерам сверху.");
      return;
    }
    const submitted = isCourseCheck ? bank.filter(q => hasReadyResponse(q, draftFor(q))) : bank;
    if (isCourseCheck && filled < bank.length && !confirmed) {
      setConfirmation({ filled, partial: submitted.length - filled, skipped: bank.length - submitted.length });
      return;
    }
    const timestamp = new Date().toISOString();
    const results = submitted.map(q => {
      const draft = draftFor(q) ?? emptyDraft();
      const context = attemptContext(q, draft, "exam", latest,
        session.seenProblemIds === undefined || session.seenProblemIds.includes(`${q.id}@${q.version}`));
      return { ...gradeReadyAnswer(q, draft, "exam", context), id: `${session.id}:${q.id}`, timestamp };
    });
    setConfirmation(null);
    // A stale event or a second click cannot append another copy of this session.
    update(state => state.exam?.id === session.id && !state.exam.finishedAt ? {
      ...state,
      answers: [...state.answers, ...results],
      exam: { ...state.exam, finishedAt: timestamp },
    } : state);
  };
  return (
    <>
      <div className="eyebrow">
        МИНИ-КОНТРОЛЬНАЯ / ВОПРОС {index + 1} ИЗ {bank.length}
      </div>
      {session.paper && (
        <section className="panel" aria-label="Паспорт контрольной">
          <p>
            {session.paper.blueprint.title} · {session.paper.blueprint.id}@
            {session.paper.blueprint.version} · номер {session.paper.seed}
          </p>
          {fixedExamComposition(session.paper.blueprint) && <p>Фиксированный состав; другой номер не создаёт новые условия.</p>}
          {remaining === null ? <>
            <p>Без ограничения времени. Завершите работу, когда будете готовы.</p>
            <button className="button outline" onClick={() => { setClock(Date.now()); setTimer({ sessionId: session.id, startedAt: Date.now() }); }}>Включить авторский таймер на {session.paper.blueprint.minutes} мин</button>
          </> : <>
            <p role="timer" aria-live="off">Авторский ориентир: {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}. {expired ? "Ориентир истёк. Можно продолжать; ответы откроются после вашей отправки." : "Это не официальный темп контрольной."}</p>
            <button className="button outline" onClick={() => setTimer(null)}>Выключить таймер</button>
          </>}
          <p className="exam-timer-note">Таймер не блокирует ввод и выключается после перезагрузки. Черновики и состав сохраняются.</p>
          <p>
            Ранее открывались:{" "}
            {
              session.paper.problemIds.filter((id) =>
                session.seenProblemIds?.includes(
                  `${id}@${session.versions[id]}`,
                ),
              ).length
            }{" "}
            из {bank.length}. Состав и версии сохранены; старые попытки не
            переоцениваются.
          </p>
        </section>
      )}
      {isCourseCheck && session.seenProblemIds?.includes(`${p.id}@${p.version}`) && <p>Это условие или близкий вариант уже встречались.</p>}
      <div className="exam-navigation">
        {bank.map((q, i) => (
          <button
            className={i === index ? "current" : ""}
            key={q.id}
            onClick={() => move(i)}
            aria-label={`Вопрос ${i + 1}`}
          >
            {i + 1}
          </button>
        ))}
        <span>
          Заполнено {answered} / {bank.length}
        </span>
      </div>
      <article className="panel">
        <h1 className="question-title">Задание {index + 1}</h1>
        <ProblemContext p={p} mode="exam" />
        <ExamEditor key={key} draftKey={key} p={orderForDisplay(p, session.choiceOrder?.[p.id])} saved={data.drafts[key]} update={update} onDraft={d=>{pendingDrafts.current[key]=d;setError("");setConfirmation(null);}}/>
        <div className="row">
          <button
            className="button outline"
            disabled={index === 0}
            onClick={() => move(index - 1)}
          >
            Назад
          </button>
          <button
            className="button outline"
            disabled={index === bank.length - 1}
            onClick={() => move(index + 1)}
          >
            Далее <ArrowRight size={16} />
          </button>
        </div>
      </article>
      <div className="exam-finish">
        <p>
          Ответы и разборы откроются после завершения. Неотвеченные задания:{" "}
          {bank.length - answered}.
        </p>
        {confirmation ? <section aria-label="Подтверждение неполной сдачи">
          <p role="status">Заполнено {confirmation.filled} из {bank.length} · Пропущено {confirmation.skipped}
            {confirmation.partial > 0 && ` · Неполных ответов ${confirmation.partial}`}.
            {" "}Пропуски дадут ноль баллов.</p>
          <button className="button" onClick={() => finish(true)}>Сдать неполную работу</button>
          <button className="button outline" onClick={() => setConfirmation(null)}>Вернуться к заданиям</button>
        </section> : <button className="button" onClick={() => finish()}>
          Завершить и проверить
        </button>}
        {error && <p role="alert">{error}</p>}
      </div>
    </>
  );
}

function ExamEditor({draftKey,p,saved,update,onDraft}:{draftKey:string;p:Problem;saved:Draft|undefined;update:(fn:(p:Progress)=>Progress)=>void;onDraft:(d:Draft)=>void}){
 const editor=useEditableDraft({key:draftKey,saved,commit:(k,d)=>update(x=>({...x,drafts:{...x.drafts,[k]:d}}))});
 const change=(d:Draft)=>{onDraft(d);editor.change(d);};
 return <div onBlur={()=>editor.flush("blur")}>{isFreeTextProblem(p)?<FreeTextEditor p={p} draft={editor.draft} onChange={change}/>:<QuestionFields p={p} mode="exam" draft={editor.draft} onChange={change}/>}<Workpad draft={editor.draft} onChange={change}/></div>;
}
