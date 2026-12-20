import { enrichCourseLesson } from "../exam/course-lessons";
import { chapterQuestion } from "../exam/theory-links";
import { readyT123Sections } from "../exam/ready-t123-theory";
import { readyT456Sections } from "../exam/ready-t456-theory";
import { investmentSupplements } from "../content/textbook/investment-supplements";
import { MathFormula } from "../components/Math";
import { getProblemLabel } from "../pedagogy/problem-labels";
import { CourseLessonBrief, TeachingLesson } from "../components/TeachingLesson";
import {LessonSections} from "../components/LessonSections";
import { WorkedExample } from "../components/StepByStep";
import { useEffect } from "react";
import { ArrowRight, Check, Clock3 } from "lucide-react";
import type { Progress } from "../storage/progress";
import { Link, Sources, publishedLessonContent, publishedProblemContent } from "../components/Common";
import { getActivePack } from "../runtime";
import { Curriculum } from "./Curriculum";
export function LessonView({
  id,
  anchor,
  data,
  update,
  course = false,
}: {
  id: string;
  anchor?: string;
  data: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  course?: boolean;
}) {
  const pack=getActivePack();
  const enhancements=pack.config.lessonEnhancements?.[id];
  const problems=pack.content.problems;
  const path=pack.config.learningPaths?.[id];
  const sourceLesson = publishedLessonContent().find((l) => l.id === id);
  const availableProblems = publishedProblemContent();
  const l = sourceLesson ? enrichCourseLesson(sourceLesson) : undefined;
  const teaching=pack.config.teachingPaths?.[id];
  useEffect(() => {
    // TeachingLesson places the ratio map after its lazy diagram is mounted.
    if (anchor && !teaching)
      document.getElementById(anchor)?.scrollIntoView({ behavior: "instant" });
  }, [id, anchor, teaching]);
  if (!l)
    return (
      <>
        <div className="notice" role="status">
          Этот раздел пока недоступен. Выберите опубликованный урок в карте
          программы.
        </div>
        <Curriculum />
      </>
    );
  const supplements = investmentSupplements[l.id] ?? [];
  const extraSections = readyT123Sections[l.id] ?? readyT456Sections[l.id] ?? [];
  const isProjectModel = l.id === "T4-05";
  const primarySections = isProjectModel ? l.sections.filter(section => section.id === "project-bridge") : l.sections;
  const extraModelSections = isProjectModel ? l.sections.filter(section => section.id !== "project-bridge") : [];
  const detailedModel = isProjectModel && !!anchor && (
    anchor === `reference-${l.id}` ||
    extraModelSections.some(section => section.id === anchor || section.formulaIds?.includes(anchor)) ||
    extraSections.some(section => section.id === anchor || section.formulaIds?.includes(anchor)) ||
    supplements.some(section => section.id === anchor && section.id !== "exam-scenario-risk")
  );
  const renderSupplement = (supplement: (typeof supplements)[number]) => (
    <section className="lesson-section textbook-supplement" id={supplement.id} key={supplement.id}>
            <h2>{supplement.title}</h2>
            {supplement.theory.map(text => <p key={text}>{text}</p>)}
            <MathFormula latex={supplement.latex}/>
            <p>{supplement.units}</p>
            <WorkedExample example={supplement.example} showFirstStep />
            {!course && supplement.id === "exam-calendar-start" && <Link to="practice/T4-READY-START">Сравнить другую пару контрактов</Link>}
            {!course && supplement.id === "exam-scenario-risk" && <Link to="practice/T4-READY-RISK">Проверить решение при лимите на риск</Link>}
          </section>
  );
  if(teaching)return <TeachingLesson key={l.id} lesson={l} path={teaching} anchor={anchor} data={data} update={update} course={course}/>;
  const compact = course && !anchor;
  const firstTopic = l.id === "T1-01";
  const fundingIntro = l.id === "T5-01";
  const introductorySection = isProjectModel ? extraModelSections[0] : primarySections[0];
  const hasExample = (section: (typeof l.sections)[number]) => section.example || section.examples?.length;
  const exampleSection = introductorySection && hasExample(introductorySection) ? introductorySection : l.sections.find(hasExample);
  const example = exampleSection?.example ?? exampleSection?.examples?.[0];
  const formulaId = exampleSection?.formulaIds?.[0] ?? introductorySection?.formulaIds?.[0];
  const exampleFormula = pack.content.formulas.find(formula => formula.id === formulaId);
  const fundingRecall = fundingIntro ? l.sections.find(section => section.id === "s1")?.recall : undefined;
  const fullLesson = <>
      <details className="mobile-toc">
        <summary>Содержание раздела · {l.sections.length + supplements.length + extraSections.length}</summary>
        {l.sections.map((s, i) => (
          <a key={s.id} href={`#/learn/${l.id}/${s.id}`}>
            {i + 1}. {chapterQuestion[`${l.id}/${s.id}`] ?? s.title.replace(/^\d+[.)]?\s*/, "")}
          </a>
        ))}
        {extraSections.map(s => <Link key={s.id} to={`learn/${l.id}/${s.id}`}>{s.title}</Link>)}
        {supplements.map(s => <Link key={s.id} to={`learn/${l.id}/${s.id}`}>{s.title}</Link>)}
      </details>
      <div className="reading-layout">
        <article className="lesson-body">
          {!isProjectModel && l.sections[0]?.businessScenario && (
            <div className="business-scenario">
              <b>Начнём с решения в бизнесе.</b>{" "}
              {l.sections[0].businessScenario}
            </div>
          )}
          {l.mentalModel !== l.summary && <div className="mental-model">
            <span className="eyebrow">ГЛАВНАЯ ИДЕЯ</span>
            <p>{l.mentalModel}</p>
          </div>}
          {!l.outcomes.every(outcome => outcome === l.summary || outcome === l.mentalModel) && <section>
            <h2>После этого раздела вы сможете</h2>
            <ul>
              {l.outcomes.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </section>}
          {enhancements?.beforeSections}
          <LessonSections sections={primarySections} lessonId={l.id} textbook={l.sections.some(section => section.formulaIds?.length)}/>
          {enhancements?.afterSections}
          {supplements.filter(s => !isProjectModel || s.id === "exam-scenario-risk").map(renderSupplement)}
          {isProjectModel ? <details id={`reference-${l.id}`} open={detailedModel} className="lesson-reference">
            <summary>Дополнительные разборы · цены, ставка, пороги и опционы</summary>
            <LessonSections sections={extraModelSections} lessonId={l.id} textbook/>
            {supplements.filter(s => s.id !== "exam-scenario-risk").map(renderSupplement)}
            <LessonSections lessonId={l.id} sections={extraSections} textbook/>
          </details> : <LessonSections lessonId={l.id} sections={extraSections} textbook/>}
          {!course && l.id === "T2-01" && <div className="row textbook-entry">
            <Link to="practice/T2-Q-READY-CREDIT">Сравнить YTM и ожидаемую доходность</Link>
            <Link to="practice/T2-READY-RESALE">Оценить продажу облигации после купона</Link>
          </div>}
          {!course && l.id === "T2-03" && <p><Link to="practice/T2-READY-SCENARIO-BETA">Подобрать долю фонда по сценарной бете</Link></p>}
          {l.id === "T4-05" && <p>{!course && <><Link to="practice/T4-READY-CHOICE">Объяснить право отказа своими словами</Link>{" · "}</>}
            <Link continuesReference to="learn/T6-03/s2">Сопоставить с моделью опциона</Link></p>}
          {l.id === "T6-03" && <p><Link continuesReference to="learn/T4-05/decision-after-information">Вернуться к инвестиционному решению · семинар 5.6</Link></p>}
          {!course && l.id === "T5-03" && <p><Link to="practice/T5-READY-APV">Рассчитать проект с конечным графиком долга</Link></p>}
          {!course && l.id === "T6-01" && <p><Link to="practice/T6-READY-DCF">Оценить компанию с паузой в потоках</Link></p>}
          <Sources refs={l.sourceRefs} />
          {Object.keys(data.lessons).some(
            (k) => k.startsWith(`${l.id}@`) && k !== `${l.id}@${l.version}`,
          ) && (
            <p>
              Сохранена отметка чтения предыдущей версии; она остаётся в
              истории.
            </p>
          )}
          {!course && <div className="panel">
            <h2>Самостоятельная практика</h2>
            <p>
              Начните с одного задания без подсказок. После ответа можно открыть разбор и проверить ход решения.
            </p>
            {(path?.practiceIds ?? l.practiceIds ?? [])
              .filter((pid) => availableProblems.some((p) => p.id === pid))
              .map((pid) => (
                <p key={pid}>
                  <Link to={`practice/${pid}`}>
                    {getProblemLabel(problems.find((p) => p.id === pid) ?? {id: pid, title: pid})}
                  </Link>
                </p>
              ))}
          </div>}
          {!course && path?.nextLessonId && <p><Link className="button" to={`learn/${path.nextLessonId}`}>Следующий механизм →</Link></p>}
          <div className="row">
            <button
              className={course ? "text-button" : "button"}
              onClick={() =>
                update((p) => ({
                  ...p,
                  lessons: {
                    ...p.lessons,
                    [`${l.id}@${l.version}`]: new Date().toISOString(),
                  },
                }))
              }
            >
              {data.lessons[`${l.id}@${l.version}`] ? (
                <>
                  <Check size={17} /> Прочитано · текущая версия
                </>
              ) : (
                <>
                  Отметить прочитанным <Check size={17} />
                </>
              )}
            </button>
            {!course && <Link
              to={`practice/${(path?.practiceIds ?? l.practiceIds ?? []).find(pid=>availableProblems.some(p=>p.id===pid)) ?? availableProblems.find((p) => p.lessonId === l.id)?.id ?? ""}`}
              className="button outline"
            >
              Закрепить в практике <ArrowRight size={17} />
            </Link>}
          </div>
        </article>
        <aside className="toc">
          <span className="eyebrow">В ЭТОМ РАЗДЕЛЕ</span>
          {l.sections.map((s, i) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(s.id)?.scrollIntoView({
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              <span>{i + 1}</span>
              {chapterQuestion[`${l.id}/${s.id}`] ?? s.title.replace(/^\d+[.)]?\s*/, "")}
            </a>
          ))}
          {extraSections.map(s => <Link key={s.id} to={`learn/${l.id}/${s.id}`}>{s.title}</Link>)}
        {supplements.map(s => <Link key={s.id} to={`learn/${l.id}/${s.id}`}>{s.title}</Link>)}
          <small>
            <Clock3 size={14} /> {l.minutes} минут · версия {l.version}
          </small>
          <Link to="curriculum">
            Все подразделы <ArrowRight size={14} />
          </Link>
        </aside>
      </div>
  </>;
  return <>
    <div className="page-heading compact">
      <div>
        <h1>{l.title}</h1>
        <p>{l.summary}</p>
        {(l.id === "T6-02" || l.id === "T6-03") &&
          <p className="source-level">Авторское углубление. Глубина темы в материалах курса требует подтверждения.</p>}
        {!course && pack.id !== "FINAL" && <Link to={`review/${pack.id}`}>К оглавлению темы</Link>}
      </div>
    </div>
    {compact ? <>
      <CourseLessonBrief lessonId={l.id}
        principle={firstTopic ? "Инвестиции меняют будущие потоки. Финансирование определяет источники денег. Дивиденды и выкуп возвращают часть капитала собственникам."
          : fundingIntro ? "Спрогнозируйте выручку, затраты и статьи баланса. Затем найдите денежный поток и определите, сколько внешних денег нужно компании."
          : introductorySection?.paragraphs[0] ?? l.mentalModel}
        formula={firstTopic ? String.raw`PV_0=\frac{CF_1}{1+r}` : exampleFormula?.latex}
        recall={fundingRecall?.length ? { items: fundingRecall, mechanism: "Для равных годовых потоков найдите требуемый CF = I/A(n,r), где A — фактор ренты. Затем выразите выручку из CF = (S − VC − FC − D)(1 − T) + D." } : undefined}
        example={example} illustration={firstTopic ? "Цех стоит 50 млн ₽ и принесёт 56 млн ₽ через год. При ставке 15% этот приток стоит 48,70 млн ₽ сегодня. Цех уменьшает стоимость на 1,30 млн ₽, даже если банк готов его профинансировать." : undefined}/>
      <details className="lesson-reference">
        <summary>Полный урок и пояснения</summary>
        {fullLesson}
      </details>
    </> : fullLesson}
  </>;
}
