import { useEffect, type MouseEvent } from "react";
import { Link, publishedLessonContent } from "../components/Common";
import { getActivePack } from "../runtime";
import { skillFormula } from "../exam/theory-links";
import { isFreeTextRecord } from "../exam/ready-answer";
import { examSkills, examTopics } from "../exam/coverage";
import type { Progress } from "../storage/progress";

function focusSection(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById(event.currentTarget.hash.slice(1))?.focus();
}

export function ExamContents() {
  return <>
    <div className="page-heading compact"><div><h1>Оглавление учебника</h1>
      <p>Выберите тему, чтобы открыть список уроков и задач.</p></div></div>
    <TopicTiles />
    <p><Link to="home/FINAL">К маршруту подготовки</Link>{" · "}<Link to="sheets/FINAL">Рабочие листы A4</Link></p>
  </>;
}

function TopicTiles() {
  return <div className="lesson-grid">
    {examTopics.map(topic => <Link key={topic.id} to={`review/${topic.id}`} className="lesson-card">
      <span className="tag">{topic.id}</span><h3>{topic.title}</h3>
    </Link>)}
  </div>;
}

export function ExamHome({ data, anchor }: { data: Progress; anchor?: string }) {
  useEffect(() => {
    if (anchor === "weak") document.getElementById("weak")?.focus();
  }, [anchor]);
  const attempted = new Set(data.answers.map(answer => answer.problemId));
  const latest = new Map(data.answers.filter(answer => answer.mode === "practice").map(answer => [answer.problemId, answer]));
  const evidence = (id: string) => {
    const answer = latest.get(id);
    return answer?.score === 1 && answer.assessmentContext?.assistanceUsed === false && answer.assessmentContext?.seenBefore === false;
  };
  const withPractice = examSkills.filter(skill => skill.practice);
  const observed = withPractice.filter(skill => evidence(skill.practice!) || (skill.transfer && evidence(skill.transfer)));
  const latestAny = new Map(data.answers.filter(answer => !isFreeTextRecord(answer)).map(answer => [answer.problemId, answer]));
  const seen = new Set(Object.keys(data.exposures ?? {}).map(key => key.split("@")[0]));
  const unseen = (id: string | undefined) => !!id && !seen.has(id) && !attempted.has(id);
  const candidates = withPractice.filter(skill => unseen(skill.practice) || unseen(skill.transfer));
  const needsWork = candidates.find(skill => {
    const related = [skill.practice!, ...(skill.transfer ? [skill.transfer] : []), ...skill.reserve];
    return related.some(id => (latestAny.get(id)?.score ?? 1) < 1) && !observed.includes(skill);
  });
  const next = needsWork ?? candidates.find(skill => unseen(skill.practice)) ?? candidates[0];
  const nextId = next && [next.practice, next.transfer].find(unseen);
  return <>
    <div className="page-heading compact"><div><h1>Подготовка к экзамену 28 декабря</h1>
      <p>Шесть тем с формулами, разобранными примерами и практикой.</p></div></div>
    <nav aria-label="Маршрут подготовки">
      <ol className="exam-preparation-steps">
        <li><Link className="button" to="exam/FINAL/diagnostic">Пройти диагностику</Link></li>
        <li><Link to="home/FINAL/weak">Повторить слабые темы</Link></li>
        <li><Link to="practice/FINAL">Смешанная тренировка</Link></li>
        <li><Link to="exam/FINAL/variant-a">Пробник A</Link></li>
        <li><Link to="progress">Разобрать ошибки</Link></li>
        <li><Link to="exam/FINAL/variant-b">Пробник B</Link></li>
      </ol>
    </nav>
    <nav className="row exam-entry-links" aria-label="Учебные материалы">
      <a className="button outline" href="#exam-topics" onClick={focusSection}>Оглавление шести тем</a>
      <Link className="button outline" to="sheets/FINAL">Рабочие листы A4</Link>
      <Link className="button outline" to="exam/FINAL">Пробные экзамены</Link>
    </nav>
    <h2 id="exam-topics" tabIndex={-1}>Учебник по темам</h2>
    <TopicTiles />
    <h2 id="exam-training" tabIndex={-1}>Практика по навыкам</h2>
    <section className="panel" aria-labelledby="weak">
      <h2 id="weak" tabIndex={-1}>Что повторить</h2>
      {needsWork ? <p>По истории решений стоит вернуться к навыку «{needsWork.title}».</p>
        : <p>Диагностика подскажет, какие темы повторить. Для начала можно взять новую постановку ниже.</p>}
      {next && nextId ? <><p>{needsWork ? "В истории есть ошибка, которую можно проверить новой постановкой." : "Эта постановка ещё не открывалась в сохранённой истории."}</p>
        <Link to={`practice/${nextId}`}>{next.title}</Link></> :
        <p>Все постановки компактного ядра уже открывались. Выберите повтор в теме или пробник.</p>}
      <p>{attempted.size} задач с попытками в истории. {observed.length} из {withPractice.length} навыков с отдельной практикой имеют верный последний самостоятельный ответ на впервые открытую постановку без помощи. Отметки чтения доступны в профиле.</p>
    </section>
    <p><Link to="exam/FINAL/diagnostic">Короткая диагностика</Link> · шесть вопросов для первого выбора темы.</p>
    <ul className="exam-training-list">{examTopics.map(topic => {
      const first = topic.skills.find(skill => skill.practice);
      return first ? <li key={topic.id}><Link to={`practice/${first.practice}`}>{topic.title} · начать практику</Link></li> : null;
    })}</ul>
    <p><Link to="sheets/FINAL">Листы A4 для повторения и печати</Link></p>
    <p>Репетиция авторская. Число листов A4, способ их заполнения, длительность, состав экзамена, калькулятор и Excel требуют подтверждения.</p>
  </>;
}

export function ExamTopic({ id, anchor }: { id?: string; anchor?: string }) {
  const topic = examTopics.find(item => item.id === id);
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
  return <>
    <Link to="home/FINAL">Все темы экзамена</Link>
    <div className="page-heading compact"><div><h1>{topic.title}</h1></div></div>
    <div className="row textbook-entry">
      <Link continuesReference className="button" to={`learn/${pack.config.primaryLessonId}`}>Открыть урок</Link>
      <Link className="button outline" to={`practice/${topic.skills[0].practice}`}>Начать самостоятельную задачу</Link>
      <Link to={`catalog/${topic.id}`}>Библиотека повторения</Link>
      <Link continuesReference to={`sheets/FINAL/sheet-${topic.skills[0].sheet}`}>Лист A4</Link>
    </div>
    <section className="panel">
      <h2>Что проверить перед расчётом</h2>
      <ul>{topic.points.map(point => <li key={point}>{point}</li>)}</ul>
      <h3>{topic.example.title}</h3>
      <p>{topic.example.calculation} {topic.example.result}</p>
    </section>
    <section className="panel">
      <h2>Оглавление учебника</h2>
      <ul>{publishedLessonContent().map(lesson => <li key={lesson.id}>
        <Link continuesReference to={`learn/${lesson.id}`}>{lesson.title}</Link>
      </li>)}</ul>
      <Link continuesReference to={`formulas/${topic.id}`}>Все карточки формул темы</Link>
    </section>
    <h2>Сделать самому</h2>
    {topic.skills.map(skill => <section className="panel exam-skill" key={skill.id} id={skill.id}>
      <h3>{skill.title}</h3>
      <p><Link to={`sheets/FINAL/sheet-${skill.sheet}`}>Лист A4 №{skill.sheet}</Link></p>
      {skill.id === "credit" && <p>Сначала найдите ожидаемый платёж с учётом доли погашения при дефолте. YTM рассчитывайте отдельно по обещанным платежам.</p>}
      <div className="row">
        {skill.practice && <Link to={`practice/${skill.practice}`}>Самостоятельная задача</Link>}
        {skill.transfer && <Link to={`practice/${skill.transfer}`}>Другая постановка</Link>}
        <Link continuesReference to={referenceRoute(skill.reference)}>Подробный разбор</Link>
        {skillFormula[skill.id] && <Link continuesReference to={`formulas/${skillFormula[skill.id]}`}>Карточка формулы</Link>}
      </div>
      {!skill.practice && <p>Откройте подробный разбор для примера и самопроверки.</p>}
    </section>)}
  </>;
}


export function ExamFormulaIndex({ id }: { id: string }) {
  const topics = id === "FINAL" ? examTopics : examTopics.filter(topic => topic.id === id);
  return <>
    <div className="page-heading compact"><div><h1>Формулы и условия применения</h1>
      <p>Номера соответствуют трём учебным листам A4.</p></div></div>
    {topics.map(topic => <section className="panel" key={topic.id}>
      <h2>{topic.title}</h2>
      <ul>{topic.skills.map(skill => <li key={skill.id}>
        Лист {skill.sheet} · <Link to={skillFormula[skill.id] ? `formulas/${skillFormula[skill.id]}` : `review/${topic.id}/${skill.id}`}>{skill.title}</Link>
      </li>)}</ul>
    </section>)}
  </>;
}

export function MixedPractice({ data }: { data: Progress }) {
  const seen = new Set([
    ...Object.keys(data.exposures ?? {}).map(key => key.split("@")[0]),
    ...data.answers.map(answer => answer.problemId),
  ]);
  const latest = new Map(data.answers.filter(answer => !isFreeTextRecord(answer)).map(answer => [answer.problemId, answer]));
  const candidates = examSkills.flatMap(skill => {
    const ids = [skill.practice, skill.transfer].filter((id): id is string => !!id);
    return ids.map(id => ({ id, skill, priority: ids.some(other => (latest.get(other)?.score ?? 1) < 1) }));
  });
  const lastTopic = data.answers.at(-1)?.problemId?.match(/^T[1-6]/)?.[0];
  const newCase = candidates.filter(item => !seen.has(item.id)).sort((a, b) =>
    Number(b.priority) - Number(a.priority) ||
    Number(a.skill.topicId === lastTopic) - Number(b.skill.topicId === lastTopic)
  )[0];
  return <>
    <Link to="home/FINAL">К учебнику</Link>
    <div className="page-heading compact"><div><h1>Смешанная тренировка</h1>
      <p>Решите задачу до обращения к теории. После ответа разбор подскажет, какой шаг проверить.</p></div></div>
    <section className="panel">
      <h2>{newCase ? "Следующая новая постановка" : "Повторение знакомых постановок"}</h2>
      {newCase ? <>
        <p>{newCase.priority ? "Задание связано с навыком, в котором сохранён неполный результат." :
          "Эта задача ещё не открывалась и не решалась в текущей истории."}</p>
        <Link className="button" to={`practice/${newCase.id}`}>Открыть задачу</Link>
      </> : <p>Все задачи смешанного набора уже открывались. Выберите тему для повтора.</p>}
    </section>
    <section className="panel">
      <h2>Выбрать тему</h2>
      <ul className="exam-training-list">
        {examTopics.map(topic => {
          const inTopic = candidates.filter(item => item.skill.topicId === topic.id);
          const next = inTopic.find(item => !seen.has(item.id)) ?? inTopic[0];
          return next && <li key={topic.id}><Link to={`practice/${next.id}`}>{topic.title}</Link>
            {" · "}{seen.has(next.id) ? "повтор" : "новая задача"}</li>;
        })}
      </ul>
    </section>
    <p><Link to="exam/FINAL/diagnostic">Короткая диагностика</Link> · <Link to="exam/FINAL">Пробные экзамены</Link></p>
  </>;
}
