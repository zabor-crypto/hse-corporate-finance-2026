import { Link, publishedLessonContent, publishedProblemContent, readingProgress } from "./Common";
import { getLessonFlow, getTopicFlow, nextLessonFlow, practiceScopeFor, resolvePracticeFlow } from "../exam/lesson-flow";
import { getProblemLabel } from "../pedagogy/problem-labels";
import { practiceRoute } from "../pedagogy/practice-route";
import { russianCount, taskCount } from "../pedagogy/russian-count";
import type { Progress } from "../storage/progress";

export function LessonContinuation({ id, data, full = false, afterPractice = false, topicPractice = false, deferredIds = [], nextPracticeId, onResumeDeferred }: {
  id: string;
  data: Progress;
  full?: boolean;
  afterPractice?: boolean;
  topicPractice?: boolean;
  deferredIds?: readonly string[];
  nextPracticeId?: string;
  onResumeDeferred?: () => void;
}) {
  const lesson = getLessonFlow(id);
  const topic = lesson && getTopicFlow(lesson.topic);
  if (!lesson || !topic) return null;
  const problems = publishedProblemContent();
  const lessons = publishedLessonContent();
  const lessonStatus = resolvePracticeFlow({ scope: id, data, problems, resume: !afterPractice });
  const topicStatus = resolvePracticeFlow({ scope: topic.topic, data, problems });
  if (!lessonStatus || !topicStatus) return null;
  const last = topic.lessons.at(-1)?.id === id;
  const next = nextLessonFlow(topicPractice ? topic.lessons.at(-1)?.id ?? id : id);
  const nextLabel = next ? `${next.id} · ${next.title}` : "";
  const scope = full ? "full" : "lesson";
  const lessonEntry = lessonStatus.resumeId ?? lessonStatus.remainingIds[0];
  const deferred = new Set(deferredIds);
  const topicEntry = topicStatus.remainingIds.find(problemId => !deferred.has(problemId));
  const nextRoute = next && `learn/${next.id}${full ? "/full" : ""}`;
  const check = `exam/${topic.topic}/course-check${full ? "/full" : ""}`;
  const currentCheck = data.exam?.courseCheck && data.exam.problemIds.every(problemId => topic.checkIds.some(checkId => checkId === problemId));
  const checkLabel = `${currentCheck && !data.exam?.finishedAt ? "Продолжить проверку" : "Проверка"} ${topic.topic} · ${taskCount(topic.checkIds.length)}`;
  const remaining = (topicPractice ? topicStatus.remainingIds : lessonStatus.remainingIds).filter(problemId => !deferred.has(problemId));
  const entryContext = topicPractice ? "topic" : scope;
  const hasCheck = last || topicPractice;
  const atQueueEnd = !topicEntry || (topicPractice && deferredIds.length > 0 && !nextPracticeId);
  const chooseCheck = hasCheck && atQueueEnd && !(currentCheck && data.exam?.finishedAt);
  const titleFor = (problemId: string) => getProblemLabel(problems.find(problem => problem.id === problemId) ?? { id: problemId, title: problemId });
  const nextAction = nextPracticeId ? {
    route: practiceRoute(nextPracticeId, entryContext), label: `Следующее задание темы · ${titleFor(nextPracticeId)}`,
  } : chooseCheck ? { route: check, label: checkLabel } : nextRoute ?
    { route: nextRoute, label: `Перейти к ${nextLabel}` } : { route: "review/FINAL", label: "К оглавлению учебника" };
  const action = !afterPractice && lessonEntry ? {
    route: practiceRoute(lessonEntry, scope, lessonStatus.resumeMode === "study"),
    label: `${lessonStatus.resumeId ? "Продолжить" : "Начать"} практику ${id} · ${taskCount(lesson.practiceIds.length)}`,
  } : nextAction;
  const related = afterPractice ? [] : problems.flatMap(problem => {
    if (problem.lessonId !== id) return [];
    const ownerId = practiceScopeFor(problem.id);
    return ownerId && ownerId !== id ? [{ problem, ownerId }] : [];
  });

  return <section className="panel lesson-continuation" aria-label="Продолжение обучения">
    <h2>{afterPractice ? "Что дальше" : `Практика по уроку ${id}`}</h2>
    <p>Теория {topic.topic} · прочитано {readingProgress(data, topic.topic)} из {lessons.length} уроков</p>
    <p>В этом уроке получены ответы на {lessonStatus.stats.submitted} из {lessonStatus.stats.total} заданий</p>
    {lessonStatus.stats.submitted > 0 && <details>
      <summary>Как учтены ответы</summary>
      <ul>
        <li>Верных самостоятельных · {lessonStatus.stats.correct}</li>
        <li>С использованием помощи · {lessonStatus.stats.assisted}</li>
        <li>С отметкой самопроверки · {lessonStatus.stats.selfReviewed}</li>
        <li>Неполных · {lessonStatus.stats.partial}</li>
      </ul>
    </details>}
    {(last || topicPractice) && <p>Практика {topic.topic} · получены ответы на {topicStatus.stats.submitted} из {topicStatus.stats.total} заданий</p>}
    {deferredIds.length > 0 && <p>Отложено · {russianCount(deferredIds.length, ["вариант", "варианта", "вариантов"])}</p>}
    <p><Link className="button" to={action.route}>{action.label}</Link></p>
    {deferredIds.length > 0 && <details>
      <summary>Вернуться к отложенным вариантам</summary>
      <ul>{deferredIds.map(problemId => <li key={problemId}><Link to={practiceRoute(problemId, entryContext)} onClick={onResumeDeferred}>{titleFor(problemId)}</Link></li>)}</ul>
    </details>}
    {afterPractice && remaining.length > 0 && <details>
      <summary>Осталось {remaining.length} · вернуться к пропущенным</summary>
      <ul>{remaining.map(problemId => <li key={problemId}><Link to={practiceRoute(problemId, entryContext)}>{titleFor(problemId)}</Link></li>)}</ul>
    </details>}
    {!afterPractice && lesson.practiceIds.length > 0 && <details>
      <summary>Задания этого урока · {lesson.practiceIds.length}</summary>
      <ol>{lesson.practiceIds.map(problemId => <li key={problemId}><Link to={practiceRoute(problemId, scope)}>{titleFor(problemId)}</Link></li>)}</ol>
    </details>}
    {related.length > 0 && <details>
      <summary>Связанные задания из других уроков</summary>
      <ul>{related.map(({ problem, ownerId }) => <li key={problem.id}>
        <Link to={practiceRoute(problem.id, scope)}>{getProblemLabel(problem)}</Link> · очередь {ownerId}
      </li>)}</ul>
    </details>}
    <div className="row">
      {topicEntry && (last || afterPractice) && !topicPractice && <Link to={practiceRoute(topicEntry, "topic")}>Все задания {topic.topic} · {topic.practiceIds.length}</Link>}
      {hasCheck && action.route !== check && <Link to={check}>{checkLabel}</Link>}
      {nextRoute && action.route !== nextRoute && <Link to={nextRoute}>Перейти к {nextLabel}</Link>}
      <Link to={`review/${topic.topic}`}>К оглавлению {topic.topic}</Link>
    </div>
  </section>;
}
