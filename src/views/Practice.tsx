import { dividendPaymentVersions, isPriorDividendWording } from "../exam/dividend-payment-wording";
import { getLessonFlow, getTopicFlow, isCourseCheckPractice, practiceScopeFor, practiceVariantSeries, resolvePracticeFlow } from "../exam/lesson-flow";
import { practiceRoute, type PracticeContext } from "../pedagogy/practice-route";
import { LessonContinuation } from "../components/LessonContinuation";
import { MixedPractice } from "./ExamStudy";
import { gradeReadyAnswer, hasReadyResponse, isFreeTextProblem, readyAnswerComplete } from "../exam/ready-answer";
import { FreeTextEditor, FreeTextFeedback } from "./exam/ReadyAnswer";
import { remedyRouteFor } from "../curriculum/errors";
import { assignmentsFor, coverageFor, isExamReserve } from "../exam/coverage";
import { compareAnswerTime, nextPractice, practiceIndex } from "../exam/next-practice";
import { getProblemLabel } from "../pedagogy/problem-labels";
import { attemptContext } from "../engine/grading/attempt";
import { GuidedSteps } from "../components/StepByStep";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, BookOpen, Calculator } from "lucide-react";
import type { Problem } from "../content/types";
import { draftKey } from "../storage/progress";
import type { Progress, Draft, Mode, AnswerRecord } from "../storage/progress";
import { Link, Sources, publishedProblemContent } from "../components/Common";
import { QuestionFields, ProblemContext, Feedback, Workpad } from "../components/Problem";
import { getActivePack } from "../runtime";
import { useEditableDraft } from "../storage/useEditableDraft";
export function Practice({
  id,
  catalog=false,
  initialMode = "practice",
  data,
  update,
  support,
  returnScroll,
  returnField,
  saveUpdate,
  courseNext,
  coursePosition,
  afterA = false,
  context = "lesson",
}: {
  id?: string;
  catalog?:boolean;
  initialMode?: Mode;
  data: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  support: (s: string, mode?: Mode, fieldId?: string) => void;
  returnScroll?: number;
  returnField?: string;
  saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>;
  courseNext?: { route: string; label: string } | null;
  coursePosition?: { number: number; total: number };
  afterA?: boolean;
  context?: PracticeContext;
}) {
  const pack=getActivePack();
  const problems=publishedProblemContent().filter(problem => !isExamReserve(problem.id));
  if (pack.id === "FINAL") {
    if (!id || id === "FINAL") return <MixedPractice data={data}/>;
    return <section className="panel">
      <h1>Экзаменационные задания</h1>
      <p>Условия открываются в выбранной репетиции или диагностике.</p>
      <Link className="button" to="exam/FINAL">Выбрать пробный экзамен</Link>{" · "}
      <Link to="exam/FINAL/diagnostic">Короткая диагностика</Link>
    </section>;
  }
  const p=problems.find(p=>p.id===id);
  if (p) return <>
    {isCourseCheckPractice(p.id) && <p className="notice" role="note">
      Задание входит в проверку {pack.id}. После просмотра в проверке оно будет отмечено знакомым.
    </p>}
    <PracticeQuestion key={p.id} p={p} {...{data, update, support, initialMode, returnScroll, returnField, saveUpdate, courseNext, coursePosition, afterA, context, problems}}/>
  </>;
  const trainingProblems = problems.filter(problem => !isCourseCheckPractice(problem.id));
  if(!catalog)return <>
    <div className="eyebrow">САМОСТОЯТЕЛЬНАЯ ПРАКТИКА · {pack.id}</div><h1>Выберите один следующий шаг.</h1>
    <section className="panel"><h2>Применить механизм к новой ситуации</h2><p>Начните без подсказки формулы. После ответа вы получите разбор; обращение к помощи будет отмечено отдельно.</p><Link className="button" to={`practice/${getTopicFlow(pack.id)?.practiceIds[0] ?? pack.config.defaultPracticeId}`}>Начать самостоятельную задачу <ArrowRight size={18}/></Link></section>
    <section className="panel"><h2>Проверить решения вместе</h2><p>В тренировочном варианте объяснения открываются после завершения.</p><Link to={`exam/${pack.id}`}>Выбрать тренировочный вариант</Link></section>
    <p><Link to={`catalog/${pack.id}`}>Полный каталог заданий</Link> · <Link to={`learn/${pack.config.primaryLessonId}`}>Вернуться к объяснению</Link></p>
  </>;
  if (!p)
    return (
      <>
        <div className="eyebrow">
          ПРАКТИКУМ /{" "}
          {trainingProblems.filter((p) => p.transfer?.seed === undefined).length}{" "}
          ОСНОВНЫХ ЗАДАНИЙ
        </div>
        <div className="page-heading compact">
          <div>
            <h1>Понимание в действии.</h1>
            <p>
              Решайте самостоятельно, проверяйте шаги и возвращайтесь к теории.
            </p>
          </div>
        </div>
        <div className="panel">
          <h2>Новый вариант без подсказок</h2>
          <p>
            Варианты объединены по проверяемому механизму. Смена чисел не создаёт нового умения. После открытия вариант уже не считается невиданным.
          </p>
          {[
            ...new Set(
              trainingProblems.flatMap((p) =>
                p.transfer?.seed !== undefined ? [p.transfer.familyId] : [],
              ),
            ),
          ].map((f) => {
            const candidates = trainingProblems.filter(
              (p) =>
                p.transfer?.familyId === f && p.transfer.seed !== undefined,
            );
            const fresh = candidates.find(
              (p) =>
                !data.exposures?.[`${p.id}@${p.version}`] &&
                !data.answers.some((a) => a.problemId === p.id),
            );
            return (
              <p key={f}>
                {fresh ? (
                  <Link className="button outline" to={`practice/${fresh.id}`}>
                    Новый набор · {f}
                  </Link>
                ) : (
                  <span>{f}: все наборы уже открывались.</span>
                )}
              </p>
            );
          })}
        </div>
        <div className="problem-list">
          {problems
            .filter((p) => p.transfer?.seed === undefined)
            .map((p, i) => (
              <Link to={`practice/${p.id}`} className="problem-row" key={p.id}>
                <span className="chapter-number">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <span className="eyebrow">
                    {p.topicId} · {p.difficulty} ·{" "}
                    {p.type === "single"
                      ? "Один ответ"
                      : p.type === "multi"
                        ? "Несколько ответов"
                        : p.type === "steps"
                          ? "По шагам"
                          : "Расчёт"}
                  </span>
                  <h3>{getProblemLabel(p)}</h3>
                  <p>{coverageFor(p.id).some(skill => skill.practice === p.id) ? "Основное задание ядра"
                    : coverageFor(p.id).some(skill => assignmentsFor(skill).some(item => item.id === p.id && item.role === "transfer")) ? "Проверка переноса"
                    : "Библиотека повторения · дополнительная постановка или углублённый разбор"}</p>
                  <p>{p.objective}</p>
                </div>
                <ArrowRight size={19} />
              </Link>
            ))}
        </div>
      </>
    );
  return null;
}
function PracticeQuestion({p,data,update,support,initialMode,returnScroll,returnField,saveUpdate,courseNext,coursePosition,afterA,context,problems}: {
  p: Problem;
  data: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  support: (target: string, mode?: Mode, fieldId?: string) => void;
  initialMode: Mode;
  returnScroll?: number;
  returnField?: string;
  saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>;
  courseNext?: { route: string; label: string } | null;
  coursePosition?: { number: number; total: number };
  afterA: boolean;
  context: PracticeContext;
  problems: Problem[];
}) {
  useEffect(() => {
    if (returnScroll === undefined) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: returnScroll, behavior: "instant" });
      const field = returnField?.startsWith(`${p.id}-`) ? document.getElementById(returnField) : null;
      if (field) {
        field.focus({ preventScroll: true });
        const box = field.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) {
          field.scrollIntoView({ block: "center", behavior: "instant" });
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [p.id, returnScroll, returnField]);
  const lastField = useRef<string | undefined>(returnField);
  const pack = getActivePack();
  const formulas = pack.content.formulas;
  const node = pack.registry.problems.find(problem => problem.id === p.id && problem.version === p.version);
  const formulaIds = node?.formulaIds ?? p.formulaIds;
  const firstStage = p.stages[0]?.id ?? (isFreeTextProblem(p) ? "reasoning" : "selection");
  const theory = remedyRouteFor(p.id, pack.registry, p, firstStage) ?? `learn/${p.lessonId}`;
  const [seenAtEntry]=useState(() => Object.keys(data.exposures ?? {}).some(key => key.split("@")[0] === p.id) || data.answers.some(a => a.problemId === p.id));
  const [mode,setMode]=useState<Mode>(initialMode);
  const [attempt,setAttempt]=useState<AnswerRecord|null>(null);
  const [message,setMessage]=useState("");
  const [retrying, setRetrying] = useState(false);
  const submitted = useRef(false);
  useEffect(()=>{setAttempt(null);setMessage("");},[p.id,mode]);
  useEffect(()=>{const k=`${p.id}@${p.version}`;update(x=>{const old=x.exposures?.[k];if(old?.modes.includes(mode)&&(mode!=="study"||old.assistanceUsed))return x;return {...x,exposures:{...x.exposures,[k]:{firstSeenAt:old?.firstSeenAt??new Date().toISOString(),assistanceUsed:!!old?.assistanceUsed||mode==="study",modes:[...new Set([...(old?.modes??[]),mode])]}}};});},[p.id,mode,update]);
  const key = draftKey(mode, p.id, p.version);
  useEffect(() => {
    const oldVersion = dividendPaymentVersions.originalVersion;
    if (!isPriorDividendWording(p, oldVersion)) return;
    const oldKey = draftKey(mode, p.id, oldVersion);
    update(state => {
      const oldDraft = state.drafts[oldKey];
      return oldDraft && !state.drafts[key] ? { ...state, drafts: { ...state.drafts, [key]: oldDraft } } : state;
    });
  }, [p, mode, key, update]);
  const editor=useEditableDraft({key,saved:data.drafts[key],commit:(k,d)=>update(x=>({...x,drafts:{...x.drafts,[k]:d}}))});
  const draft=editor.draft;
  const sameDraft = (answer: AnswerRecord) => {
    const pairs = (value: Record<string, string>) => Object.entries(value).filter(([, text]) => text.trim()).sort();
    return JSON.stringify([pairs(answer.userResponse.values), [...answer.userResponse.selected].sort(), pairs(answer.userResponse.units ?? {})]) ===
      JSON.stringify([pairs(draft.values), [...draft.selected].sort(), pairs(draft.units ?? {})]);
  };
  const afterExam = afterA ? data.exam?.finishedAt : undefined;
  const savedAttempt = data.answers
    .filter(answer => answer.mode === mode && answer.problemId === p.id && answer.version === p.version &&
      (!afterA || (afterExam && Date.parse(answer.timestamp) >= Date.parse(afterExam))) && sameDraft(answer))
    .sort((a, b) => compareAnswerTime(b, a))[0];
  const feedback = attempt ?? (retrying ? undefined : savedAttempt);
  const local = !courseNext && !isCourseCheckPractice(p.id) && (context === "lesson" || context === "full" || context === "topic");
  const owningLesson = local ? practiceScopeFor(p.id) : undefined;
  const scope = owningLesson && (context === "topic" ? getLessonFlow(owningLesson)?.topic : owningLesson);
  const flow = scope ? resolvePracticeFlow({ scope, data, problems, currentId: p.id }) : undefined;
  const position = flow?.position ?? 0;
  const forward = flow?.nextId && flow.practiceIds.indexOf(flow.nextId) >= position ? flow.nextId : undefined;
  const [seriesDeferred, setSeriesDeferred] = useState(false);
  const series = practiceVariantSeries(p.id);
  const deferredIds = series && flow ? flow.remainingIds.filter(id =>
    flow.practiceIds.indexOf(id) >= position - 1 && practiceVariantSeries(id) === series) : [];
  const nextOutsideSeries = seriesDeferred && context === "topic" ? flow?.remainingIds.find(id =>
    flow.practiceIds.indexOf(id) >= position && practiceVariantSeries(id) !== series) : undefined;
  const nextLabel = forward && getProblemLabel(problems.find(problem => problem.id === forward) ?? {id: forward, title: forward});
  const partial = feedback && hasReadyResponse(p, feedback.userResponse, mode) && !readyAnswerComplete(p, feedback.userResponse, mode);
  const failedStage = feedback?.stageResults.find(result => !result.correct)?.id;
  const reference = remedyRouteFor(p.id, pack.registry, p, failedStage ?? firstStage) ?? theory;
  const written = isFreeTextProblem(p);
  const afterHelp = !!feedback && Boolean(draft.assistanceUsed || feedback.assessmentContext?.assistanceUsed);
  const diagnosticDdm = context === "diagnostic" && p.id === "T2-Q-GORDON" &&
    data.answers.some(answer => answer.problemId === "FINAL-D02" && answer.mode === "exam");
  const next = !diagnosticDdm && !courseNext && (context === "mixed" || context === "diagnostic") && feedback && (written || feedback.score === 1)
    ? nextPractice(practiceIndex, data, {
        fromId: p.id,
        afterHelp,
        diagnostic: context === "diagnostic",
        topic: (context === "diagnostic" || afterHelp) ? coverageFor(p.id)[0]?.topicId : undefined,
      })
    : null;
  const questionRoute = (view: Mode) => practiceRoute(p.id, context, view === "study");
  const change = (d: Draft) => {
    submitted.current = false;
    setAttempt(null);
    editor.change(d);
  };
  const markAssistance = () => {
    change({ ...draft, assistanceUsed: true });
    update((x) => {
      const k = `${p.id}@${p.version}`;
      const old = x.exposures?.[k];
      return {
        ...x,
        exposures: {
          ...x.exposures,
          [k]: {
            firstSeenAt: old?.firstSeenAt ?? new Date().toISOString(),
            modes: old?.modes ?? [mode],
            assistanceUsed: true,
          },
        },
      };
    });
  };
  const assist = (target: string) => {
    markAssistance();
    support(target, mode, lastField.current);
  };
  const chooseMode = (chosen: "study" | "practice") => {
    if (mode === chosen) return;
    editor.flush("navigation");
    setMode(chosen);
    location.hash = `#/${questionRoute(chosen)}`;
  };
  const submit = (response: Draft) => {
    if (submitted.current) return;
    submitted.current = true;
    setRetrying(false);
    const record = gradeReadyAnswer(p, response, mode, attemptContext(p, response, mode, data, seenAtEntry));
    setAttempt(record);
    setMessage("");
    update(current => ({ ...current, answers: [...current.answers, record] }));
    const wrong = record.stageResults.find(stage => !stage.correct);
    if (wrong) {
      const fieldId = `${p.id}-${wrong.id}${wrong.errorCode?.startsWith("UNIT_") ? "-unit" : ""}`;
      const field = document.getElementById(fieldId) ?? document.querySelector<HTMLInputElement>(`input[name="${p.id}"]`);
      field?.focus();
    }
  };
  return (
    <>
      <Link to={`catalog/${getActivePack().id}`} className="back-link">
        <ArrowLeft size={16} /> Все задания
      </Link>
      <div className="eyebrow">
        {flow ? `Задание ${flow.position} из ${flow.practiceIds.length} · ${scope}` : p.topicId} · {coursePosition ? `Задача ${coursePosition.number} из ${coursePosition.total}` :
          `${p.difficulty} · версия ${p.version} · ${seenAtEntry ? "Уже открывалось" : "Новая постановка"}`}
      </div>
      <div className="page-heading compact">
        <div>
          <h1>
            {getProblemLabel(p)}
          </h1>
        </div>
      </div>
      <div className="practice-layout">
        <article className="panel">
          <div className="mode-tabs" aria-label="Режим практики">
            <button
              className={mode === "practice" ? "selected" : ""}
              onClick={() => chooseMode("practice")}
            >
              Практика
            </button>
            <button
              className={mode === "study" ? "selected" : ""}
              onClick={() => chooseMode("study")}
            >
              Обучение с подсказками
            </button>
          </div>
          <ProblemContext p={p} mode={mode} />
          <form
            onFocusCapture={event => {
              if (event.target.id.startsWith(`${p.id}-`)) lastField.current = event.target.id;
            }}
            onBlur={()=>editor.flush("blur")}
            onSubmit={(e) => {
              e.preventDefault();
              const draft=editor.flush("grade");
              if (!hasReadyResponse(p, draft, mode)) {
                setMessage("Сначала введите ответ или выберите вариант.");
                return;
              }
              submit(draft);
            }}
          >
            {isFreeTextProblem(p) ? <FreeTextEditor p={p} draft={draft} onChange={change}/> : mode === "study" && p.stages.length > 1 ? (
              <GuidedSteps
                key={p.id}
                problem={p}
                draft={draft}
                onChange={change}
              />
            ) : (
              <QuestionFields
                p={p}
                draft={draft}
                onChange={change}
                mode={mode}
              />
            )}
            <Workpad draft={draft} onChange={change} />
            {message && <p role="alert">{message}</p>}
            {(!feedback || (!flow && !courseNext)) && <button className="button" type="submit">
              Проверить ответ <ArrowRight size={17} />
            </button>}
            {flow && feedback && <button className="text-button" type="button" onClick={() => {
              submitted.current = false;
              setAttempt(null);
              setRetrying(true);
            }}>Попробовать ещё раз</button>}
          </form>
          {mode === "study" &&
            p.stages.map((s) => (
              <details className="hint" key={s.id}>
                <summary>Подсказка: {s.label}</summary>
                <p>{s.hint}</p>
              </details>
            ))}
          {partial && <p role="status">Ответ отправлен частично. Оставшиеся поля можно заполнить при повторной попытке.</p>}
          {feedback && isFreeTextProblem(p) && <FreeTextFeedback record={feedback} data={data} update={update} saveUpdate={saveUpdate}/>}
          {feedback && !isFreeTextProblem(p) &&
            <Feedback
              p={p}
              result={feedback}
              data={data}
              update={update}
              returnField={lastField.current}
              returnRoute={questionRoute(mode)}
              showTransfer={!courseNext && (!flow || context === "lesson")}
            />
          }
          {courseNext ? <p><Link className={feedback ? "button" : "text-link"} to={courseNext.route} courseNext>
            {feedback ? courseNext.label : afterA ? "К пробнику B без отработки" : "Перейти дальше без ответа"}
          </Link></p> : forward && flow && !seriesDeferred ? <p>
            <Link className={feedback ? "button" : "text-link"} to={practiceRoute(forward, context)}>
              {feedback ? `Следующее задание · ${nextLabel}` : `Пропустить · ${nextLabel}`}
            </Link>
          </p> : next && <p>
            <Link className="button outline" to={practiceRoute(next.id, context)}>
              {context === "diagnostic" && isCourseCheckPractice(next.id)
                ? "Продолжить практику · задание также входит в проверку темы"
                : next.reason === "repeat" ? "Перейти к повтору" : "Продолжить практику"}
            </Link>
          </p>}
          {afterA && <p><Link to="exam/FINAL/variant-a">К результату варианта A</Link></p>}
          {diagnosticDdm && feedback?.score === 1 && <div className="row">
            <Link className="button" to={practiceRoute("T2-EXT-07", "diagnostic")}>Продолжить практику · рост, заложенный в цене</Link>
            <Link to={practiceRoute("T2-CFX-N1", "diagnostic")}>Задание с другой датой дивиденда · входит в проверку темы</Link>
          </div>}
          {context === "lesson" && !courseNext && afterHelp && feedback && p.id === "T4-CFX-N5" && <p>
            <Link to={practiceRoute("T4-CFX-O2")}>Дополнительное объяснение · инфляция и номинальный поток</Link>
          </p>}
          {owningLesson && deferredIds.length > 0 && <>
            <p><button className="text-link" type="button" aria-expanded={seriesDeferred}
              onClick={() => setSeriesDeferred(value => !value)}>
              {seriesDeferred ? "Отменить пропуск серии" : "Отложить оставшиеся варианты серии"}
            </button></p>
            {seriesDeferred && <LessonContinuation id={owningLesson} data={data} full={context === "full"}
              topicPractice={context === "topic"} afterPractice deferredIds={deferredIds} nextPracticeId={nextOutsideSeries}
              onResumeDeferred={() => setSeriesDeferred(false)}/>}
          </>}
          <Sources refs={p.sourceRefs} />
        </article>
        <aside className="support-card">
          <div className="eyebrow">ОПОРА ДЛЯ РЕШЕНИЯ</div>
          <h3>Вспомнить логику</h3>
          <p>Черновик сохранится, пока вы разбираетесь в теории.</p>
          {mode === "practice" && !draft.assistanceUsed ? (
            <>
              <button onClick={() => assist(reference)}>Открыть объяснение · отметить помощь</button>
              <button onClick={markAssistance}>Показать опоры · отметить использование помощи</button>
            </>
          ) : (
            <>
              <button
                onClick={() =>
                  assist(
                    reference,
                  )
                }
              >
                <BookOpen size={17} /> Открыть учебный раздел{" "}
                <ArrowRight size={16} />
              </button>
              {formulaIds.map((f) => (
                <button key={f} onClick={() => assist(`formulas/${f}`)}>
                  <Calculator size={17} />
                  {formulas.find((x) => x.id === f)?.title ?? f}
                </button>
              ))}
            </>
          )}
          <small>
            В практике ответы открываются после попытки. Результаты обучения и
            контрольной учитываются отдельно.
          </small>
        </aside>
      </div>
      {flow && !forward && owningLesson && !(seriesDeferred && deferredIds.length) && <LessonContinuation id={owningLesson} data={data}
        full={context === "full"} topicPractice={context === "topic"} afterPractice/>}
    </>
  );
}
