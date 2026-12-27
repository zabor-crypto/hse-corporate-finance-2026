import { useEffect } from "react";
import { Link, publishedLessonContent, publishedProblemContent } from "../components/Common";
import { getActivePack, moduleIdFromRoute } from "../runtime";
import { skillFormula } from "../exam/theory-links";
import { examTopics } from "../exam/coverage";
import { getTopicFlow, isCourseCheckPractice, resolvePracticeFlow } from "../exam/lesson-flow";
import { practiceRoute, topicPracticeRoute } from "../pedagogy/practice-route";
import { taskCount } from "../pedagogy/russian-count";
import { x20ListRoute, x20RouteFromBlueprint } from "../exam/x20-route";
import { nextPractice, practiceIndex, practiceIndicators } from "../exam/next-practice";
import type { Progress } from "../storage/progress";

export function ExamContents() {
  return <>
    <div className="page-heading compact"><div><h1>Оглавление учебника</h1>
      <p>Выберите тему, чтобы открыть список уроков и задач.</p></div></div>
    <TopicTiles />
    <p><Link to="home/FINAL">К маршруту подготовки</Link>{" · "}<Link to="sheets/FINAL">Рабочие листы A4</Link></p>
  </>;
}

function TopicTiles({ enter }: { enter?: (route: string) => void } = {}) {
  return <div className="lesson-grid">
    {examTopics.map(topic => <Link key={topic.id} to={`review/${topic.id}`} className="lesson-card" onClick={enter ? () => enter(`review/${topic.id}`) : undefined}>
      <span className="tag">{topic.id}</span><h3>{topic.title}</h3>
    </Link>)}
  </div>;
}

export function ExamHome({ data, anchor, begin }: { data: Progress; anchor?: string;
  begin: (scenario: "course" | "diagnostic", route: string) => void }) {
  useEffect(() => {
    if (anchor === "weak") document.getElementById("weak")?.focus();
  }, [anchor]);
  const next = nextPractice(practiceIndex, data);
  const indicator = practiceIndicators(practiceIndex, data);
  const unfinished = data.exam && !data.exam.finishedAt ? data.exam : null;
  const savedModule = unfinished && moduleIdFromRoute("practice", unfinished.problemIds[0]);
  const learningRoute = data.learningPath?.route;
  const checkRoute = unfinished?.courseCheck && savedModule ? `exam/${savedModule}/course-check` : undefined;
  const savedPaperRoute = x20RouteFromBlueprint(unfinished?.paper?.blueprint.id) ?? (unfinished?.paper?.blueprint.id === "FINAL-DIAGNOSTIC" ? "exam/FINAL/diagnostic" :
    checkRoute ? learningRoute === `${checkRoute}/full` ? learningRoute : checkRoute :
    savedModule ? `exam/${savedModule}` : undefined);
  const resume = learningRoute && topicPracticeRoute(learningRoute) ? learningRoute : savedPaperRoute ?? learningRoute;
  const alternate = resume === savedPaperRoute ? learningRoute : savedPaperRoute;
  const skill = examTopics.find(topic => topic.id === next?.skill.topic)?.skills.find(item => item.id === next?.skill.id);
  const reason = next?.reason === "draft" ? "Остался черновик." : next?.reason === "repair" ? "Можно проверить навык, в котором была ошибка." :
    next?.reason === "transfer" ? "Попробуйте применить навык в другой ситуации." : next?.reason === "repeat" ? "Доступные условия уже встречались." : "Доступна новая задача.";
  return <>
    <div className="page-heading compact"><div><h1>Подготовка к экзамену 28 декабря</h1>
      <p>Начните с первой темы или ответьте на шесть вопросов, чтобы выбрать тему для повторения.</p></div></div>
    <nav className="row exam-start-links" aria-label="Маршрут подготовки">
      {resume && <Link className="button" to={resume}>Продолжить</Link>}
      {alternate && alternate !== resume && <Link to={alternate}>
        {alternate === savedPaperRoute ? "К незавершённой работе" : "Продолжить обучение"}
      </Link>}
      <Link to="review/T1/full" className={resume ? "button outline" : "button"}>Начать полный курс с T1</Link>
      <Link to="exam/FINAL/diagnostic" onClick={() => begin("diagnostic", "exam/FINAL/diagnostic")}>Найти слабые темы</Link>
      <Link to="exam/FINAL/variant-a">Пробник A</Link>
      <Link to="exam/FINAL/variant-b">Пробник B</Link>
      <Link to={x20ListRoute}>Экзаменационные варианты · 10 × 20</Link>
    </nav>
    {savedPaperRoute && <p>Осталась незавершённая работа.</p>}
    <p>Короткий курс · 155 задач <button type="button" className="text-button" onClick={() => {
      begin("course", "review/T1");
      location.hash = "#/review/T1";
    }}>Начать с первой темы</button></p>
    <h2 id="exam-topics" tabIndex={-1}>Учебник по темам</h2>
    <TopicTiles />
    <section className="panel" aria-labelledby="weak">
      <h2 id="weak" tabIndex={-1}>Что повторить</h2>
      {next && (data.answers.length > 0 || next.reason === "draft") && <><p>{reason}</p><Link to={practiceRoute(next.id, "mixed")}>{skill?.title ?? "Открыть задачу"}</Link></>}
      <p>{indicator.passed} из {indicator.objective} навыков с верным первым самостоятельным ответом без помощи.</p>
      <p>По последним ответам актуальных версий: {indicator.lastPassed} из {indicator.objective} навыков. Самопроверка текста: {indicator.selfReviewed} из {indicator.written}.</p>
      <div className="row"><Link to="practice/FINAL">Смешанная тренировка</Link><Link to="sheets/FINAL">Листы A4</Link></div>
    </section>
  </>;
}

export function ExamTopic({ id, anchor, course = false, full = false, data }: {
  id?: string;
  anchor?: string;
  course?: boolean;
  full?: boolean;
  data: Progress;
}) {
  const topic = examTopics.find(item => item.id === id);
  const plan = id ? getTopicFlow(id) : undefined;
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
  }, [id, anchor]);
  const pack = getActivePack();
  const referenceRoute = (ref: string) => {
    if (ref === "T3-05") return "learn/T3-05/three-numerators";
    if (pack.config.teachingPaths?.[ref]) return `learn/${ref}/reference-${ref}`;
    return `learn/${ref}`;
  };
  if (!topic) return <section className="panel"><h1>Выберите тему</h1><Link to="home/FINAL">К подготовке к экзамену</Link></section>;
  const practice = plan && resolvePracticeFlow({ scope: topic.id, data, problems: publishedProblemContent() });
  const firstLesson = plan?.lessons[0]?.id ?? pack.config.primaryLessonId;
  const firstPractice = practice?.firstRemainingId;
  const reference = <>
    <section className="panel">
      <h2>Что проверить перед расчётом</h2>
      <ul>{topic.points.map(point => <li key={point}>{point}</li>)}</ul>
      <h3>{topic.example.title}</h3>
      <p>{topic.example.calculation} {topic.example.result}</p>
    </section>
    <section className="panel">
      <h2>Оглавление учебника</h2>
      <ul>{publishedLessonContent().map(lesson => <li key={lesson.id}>
        <Link continuesReference to={`learn/${lesson.id}${full ? "/full" : ""}`}>{lesson.title}</Link>
      </li>)}</ul>
      <Link continuesReference to={`formulas/${topic.id}`}>Все карточки формул темы</Link>
    </section>
    <h2>Справочник по навыкам</h2>
    {topic.skills.map(skill => {
      const practice = skill.practice && !isCourseCheckPractice(skill.practice) ? skill.practice : undefined;
      return <section className="panel exam-skill" key={skill.id} id={skill.id}>
      <h3>{skill.title}</h3>
      <p><Link to={`sheets/FINAL/sheet-${skill.sheet}`}>Лист A4 №{skill.sheet}</Link></p>
      {skill.id === "credit" && <p>Сначала найдите ожидаемый платёж с учётом доли погашения при дефолте. YTM рассчитывайте отдельно по обещанным платежам.</p>}
      <div className="row">
        {!course && practice && <Link to={`practice/${practice}`}>Самостоятельная задача</Link>}
        <Link continuesReference to={referenceRoute(skill.reference)}>Подробный разбор</Link>
        {skillFormula[skill.id] && <Link continuesReference to={`formulas/${skillFormula[skill.id]}`}>Карточка формулы</Link>}
      </div>
      </section>;
    })}
    <p><Link to={`catalog/${topic.id}`}>Библиотека повторения</Link></p>
  </>;
  return <>
    <Link to="home/FINAL">Все темы экзамена</Link>
    <div className="page-heading compact"><div><h1>{topic.title}</h1></div></div>
    {course ? <>
      <p>{topic.points[0]}</p>
      {plan && <p>Уроков в теме: {plan.lessons.length}. Учебных задач: {plan.lessons.reduce((n, lesson) => n + lesson.coreIds.length, 0)}. В конце темы — проверка.</p>}
      <p>Если тема новая, раскройте «Полный урок и пояснения» под кратким примером.</p>
      <details className="lesson-reference" open={anchor ? true : undefined}>
        <summary>Оглавление, формулы и справочник</summary>
        {reference}
      </details>
    </> : <>
      <div className="row textbook-entry">
        <Link continuesReference className="button" to={`learn/${firstLesson}${full ? "/full" : ""}`}>{full ? "Начать урок" : "Открыть урок"}</Link>
        {firstPractice && <Link to={practiceRoute(firstPractice, "topic")}>Все задания {topic.id} · {plan?.practiceIds.length}</Link>}
        {plan && <Link to={`exam/${topic.id}/course-check${full ? "/full" : ""}`}>Проверка {topic.id} · {taskCount(plan.checkIds.length)}</Link>}
        <Link continuesReference to={`sheets/FINAL/sheet-${topic.skills[0].sheet}`}>Лист A4</Link>
      </div>
      {practice && <p>Получены ответы на {practice.stats.submitted} из {practice.stats.total} учебных заданий темы.</p>}
      {reference}
    </>}
  </>;
}


export function ExamFormulaIndex({ id }: { id: string }) {
  const topics = id === "FINAL" ? examTopics : examTopics.filter(topic => topic.id === id);
  return <>
    <div className="page-heading compact"><div><h1>Формулы и условия применения</h1>
      <p>Номера соответствуют расширенному учебному справочнику.</p></div></div>
    {topics.map(topic => <section className="panel" key={topic.id}>
      <h2>{topic.title}</h2>
      <ul>{topic.skills.map(skill => <li key={skill.id}>
        Лист {skill.sheet} · <Link to={skillFormula[skill.id] ? `formulas/${skillFormula[skill.id]}` : `review/${topic.id}/${skill.id}`}>{skill.title}</Link>
      </li>)}</ul>
    </section>)}
  </>;
}

export function MixedPractice({ data }: { data: Progress }) {
  const next = nextPractice(practiceIndex, data);
  return <>
    <Link to="home/FINAL">К учебнику</Link>
    <div className="page-heading compact"><div><h1>Смешанная тренировка</h1>
      <p>Решите задачу до обращения к теории. После ответа разбор подскажет, какой шаг проверить.</p></div></div>
    <section className="panel">
      <h2>{next?.reason === "repeat" ? "Повторение знакомых постановок" : "Следующий шаг"}</h2>
      {next ? <>
        <p>{next.reason === "draft" ? "Есть незавершённое решение." :
          next.reason === "repair" ? "Задание связано с навыком, в котором сохранён неполный результат." :
          next.reason === "repeat" ? "Это повтор уже встречавшегося метода." :
          "Эта задача ещё не открывалась и не решалась в текущей истории."}</p>
        <Link className="button" to={practiceRoute(next.id, "mixed")}>Открыть задачу</Link>
      </> : <p>Выберите тему из учебника.</p>}
    </section>
    <section className="panel">
      <h2>Выбрать тему</h2>
      <ul className="exam-training-list">
        {examTopics.map(topic => {
          const nextInTopic = nextPractice(practiceIndex, data, { topic: topic.id });
          return nextInTopic && <li key={topic.id}><Link to={practiceRoute(nextInTopic.id, "mixed")}>{topic.title}</Link>
            {" · "}{nextInTopic.reason === "repeat" ? "повтор" : nextInTopic.reason === "draft" ? "продолжение" : "новая задача"}</li>;
        })}
      </ul>
    </section>
    <p><Link to="exam/FINAL/diagnostic">Короткая диагностика</Link> · <Link to="exam/FINAL">Пробные экзамены</Link></p>
  </>;
}
