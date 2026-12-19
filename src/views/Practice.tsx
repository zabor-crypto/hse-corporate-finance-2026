import { MixedPractice } from "./ExamStudy";
import { gradeReadyAnswer, isFreeTextProblem } from "../exam/ready-answer";
import { FreeTextEditor, FreeTextFeedback } from "./exam/ReadyAnswer";
import { remedyRouteFor } from "../curriculum/errors";
import { coverageFor, isExamReserve } from "../exam/coverage";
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
  saveUpdate,
}: {
  id?: string;
  catalog?:boolean;
  initialMode?: Mode;
  data: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  support: (s: string, mode?: Mode) => void;
  returnScroll?: number;
  saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>;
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
  if(p)return <PracticeQuestion key={p.id} p={p} data={data} update={update} support={support} initialMode={initialMode} returnScroll={returnScroll} saveUpdate={saveUpdate}/>;
  if(!catalog)return <>
    <div className="eyebrow">САМОСТОЯТЕЛЬНАЯ ПРАКТИКА · {pack.id}</div><h1>Выберите один следующий шаг.</h1>
    <section className="panel"><h2>Применить механизм к новой ситуации</h2><p>Начните без подсказки формулы. После ответа вы получите разбор; обращение к помощи будет отмечено отдельно.</p><Link className="button" to={`practice/${pack.config.defaultPracticeId}`}>Начать самостоятельную задачу <ArrowRight size={18}/></Link></section>
    <section className="panel"><h2>Проверить решения вместе</h2><p>В тренировочном варианте объяснения открываются после завершения.</p><Link to={`exam/${pack.id}`}>Выбрать тренировочный вариант</Link></section>
    <p><Link to={`catalog/${pack.id}`}>Полный каталог заданий</Link> · <Link to={`learn/${pack.config.primaryLessonId}`}>Вернуться к объяснению</Link></p>
  </>;
  if (!p)
    return (
      <>
        <div className="eyebrow">
          ПРАКТИКУМ /{" "}
          {problems.filter((p) => p.transfer?.seed === undefined).length}{" "}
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
              problems.flatMap((p) =>
                p.transfer?.seed !== undefined ? [p.transfer.familyId] : [],
              ),
            ),
          ].map((f) => {
            const candidates = problems.filter(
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
                    : coverageFor(p.id).some(skill => skill.transfer === p.id) ? "Проверка переноса"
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
function PracticeQuestion({p,data,update,support,initialMode,returnScroll,saveUpdate}:{p:Problem;data:Progress;update:(fn:(p:Progress)=>Progress)=>void;support:(s:string,mode?:Mode)=>void;initialMode:Mode;returnScroll?:number;saveUpdate?: (fn: (p: Progress) => Progress) => Promise<void>}){
  useEffect(() => {
    if (returnScroll === undefined) return;
    const frame = requestAnimationFrame(() => window.scrollTo({ top: returnScroll, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [returnScroll]);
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
  useEffect(()=>{setAttempt(null);setMessage("");},[p.id,mode]);
  useEffect(()=>{const k=`${p.id}@${p.version}`;update(x=>{const old=x.exposures?.[k];if(old?.modes.includes(mode)&&(mode!=="study"||old.assistanceUsed))return x;return {...x,exposures:{...x.exposures,[k]:{firstSeenAt:old?.firstSeenAt??new Date().toISOString(),assistanceUsed:!!old?.assistanceUsed||mode==="study",modes:[...new Set([...(old?.modes??[]),mode])]}}};});},[p.id,mode,update]);
  const key = draftKey(mode, p.id, p.version);
  const editor=useEditableDraft({key,saved:data.drafts[key],commit:(k,d)=>update(x=>({...x,drafts:{...x.drafts,[k]:d}}))});
  const draft=editor.draft;
  const writtenFeedback = isFreeTextProblem(p) && draft.values.reasoning?.trim()
    ? (attempt ?? data.answers.filter(answer =>
      answer.mode === mode && answer.problemId === p.id && answer.version === p.version &&
      answer.userResponse.values.reasoning === draft.values.reasoning
    ).at(-1))
    : undefined;
  const change = (d: Draft) => {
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
    support(target, mode);
  };
  return (
    <>
      <Link to={`catalog/${getActivePack().id}`} className="back-link">
        <ArrowLeft size={16} /> Все задания
      </Link>
      <div className="eyebrow">
        {p.topicId} / {p.difficulty} / ВЕРСИЯ {p.version} · {seenAtEntry ? "УЖЕ ОТКРЫВАЛОСЬ" : "НОВАЯ ПОСТАНОВКА"}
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
              onClick={() => setMode("practice")}
            >
              Практика
            </button>
            <button
              className={mode === "study" ? "selected" : ""}
              onClick={() => setMode("study")}
            >
              Обучение с подсказками
            </button>
          </div>
          <ProblemContext p={p} mode={mode} />
          <form
            onBlur={()=>editor.flush("blur")}
            onSubmit={(e) => {
              e.preventDefault();
              const draft=editor.flush("grade");
              if (
                !draft.selected.length &&
                !Object.values(draft.values).some((x) => x.trim())
              ) {
                setMessage("Сначала введите ответ или выберите вариант.");
                return;
              }
              const record = gradeReadyAnswer(
                p,
                draft,
                mode,
                attemptContext(p, draft, mode, data, seenAtEntry),
              );
              setAttempt(record);
              setMessage("");
              update((x) => ({ ...x, answers: [...x.answers, record] }));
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
            <button className="button" type="submit">
              Проверить ответ <ArrowRight size={17} />
            </button>
          </form>
          {mode === "study" &&
            p.stages.map((s) => (
              <details className="hint" key={s.id}>
                <summary>Подсказка: {s.label}</summary>
                <p>{s.hint}</p>
              </details>
            ))}
          {writtenFeedback && <FreeTextFeedback record={writtenFeedback} data={data} update={update} saveUpdate={saveUpdate}/>}
          {attempt && !isFreeTextProblem(p) &&
            <Feedback
              p={p}
              result={attempt}
              data={data}
              update={update}
              returnRoute={`practice/${p.id}${mode === "study" ? "/study" : ""}`}
            />
          }
          <Sources refs={p.sourceRefs} />
        </article>
        <aside className="support-card">
          <div className="eyebrow">ОПОРА ДЛЯ РЕШЕНИЯ</div>
          <h3>Вспомнить логику</h3>
          <p>Черновик сохранится, пока вы разбираетесь в теории.</p>
          {mode === "practice" && !draft.assistanceUsed ? (
            <>
              <button onClick={() => assist(theory)}>Открыть объяснение · отметить помощь</button>
              <button onClick={markAssistance}>Показать опоры · отметить использование помощи</button>
            </>
          ) : (
            <>
              <button
                onClick={() =>
                  assist(
                    theory,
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
    </>
  );
}
