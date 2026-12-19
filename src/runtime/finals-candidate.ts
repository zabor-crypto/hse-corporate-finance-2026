import { addTextbook, practiceFormula } from "../content/textbook/lessons";
import { coverageFor } from "../exam/coverage";
import type { Lesson, Problem, Topic } from "../content/types";
import { createCurriculumRegistry } from "../curriculum/factory";
import type { ExamBlueprint } from "../curriculum/types";
import type { ModulePack } from "./types";

export function createCandidatePack(
  id: string,
  title: string,
  originalLessons: Lesson[],
  problems: Problem[],
  paper?: { title: string; minutes: number; problemIds: string[] },
): ModulePack {
  const { lessons, formulas } = addTextbook(id, originalLessons);
  const topics: Topic[] = lessons.map((lesson, index) => ({
    id: lesson.id, title: lesson.title, summary: lesson.summary,
    prerequisites: index ? [lessons[index - 1].id] : [],
    outcomes: lesson.outcomes, sourceRefs: lesson.sourceRefs,
    lessonIds: [lesson.id], questionIds: lesson.practiceIds ?? [],
    status: "implemented", seminarIds: [],
  }));
  const source = { id: "FINALS-2026-AUTHOR", version: "1.0.0",
    label: "Авторские задания CFLOS для частного просмотра", visibility: "private" } as const;
  const syllabus = { id: `LMS-${id}-OUTLINE`, version: "1.0.0",
    label: `Smart LMS, оглавление ${id}`, visibility: "private" } as const;
  const sampleExamIds = paper?.problemIds ?? lessons.map(lesson => lesson.practiceIds![1]);
  const blueprint: ExamBlueprint = {
    id: `${id}-FINALS-REHEARSAL`, version: "1.0.0",
    title: paper?.title ?? "Тренировочная работа по теме", moduleIds: [id], minutes: paper?.minutes ?? 15,
    unseenPolicy: "allow", reviewStatus: "PUBLISHED",
    competencyWeights: {}, difficultyWeights: {}, sourceWeights: {},
    slots: sampleExamIds.map(problemId => {
      const problem = problems.find(item => item.id === problemId);
      if (!problem) throw new Error(`Вариант ссылается на отсутствующую задачу ${problemId}`);
      return {
        id: problemId, competencyIds: [`${problem.topicId}:core`],
        difficulties: [problem.difficulty], problemIds: [problemId],
      };
    }),
  };
  const content = { topics, lessons, formulas, problems, sampleExamIds };
  // These version gates enable the private preview. The candidate requires a separate release review.
  const registry = createCurriculumRegistry(content, {
    modules: [{ id, title, lessonIds: lessons.map(lesson => lesson.id) }],
    reviewedFormulaVersions: Object.fromEntries(formulas.map(formula => [formula.id, formula.version ?? "1.0.0"])),
    reviewedLessonVersions: Object.fromEntries(lessons.map(lesson => [lesson.id, lesson.version])),
    reviewedProblemVersions: Object.fromEntries(problems.map(problem => [problem.id, problem.version])),
    authorSourceVersionIds: [source.id], sourceVersions: [source, syllabus],
    blueprints: [blueprint],
  });
  for (const problem of registry.problems) {
    const formula = practiceFormula[problem.id];
    if (formula) {
      problem.formulaIds = [formula];
      problem.stageTheoryIds = Object.fromEntries(problem.stageIds.map(stage => [stage, [formula]]));
    }
    const skills = coverageFor(problem.id)
      .filter(skill => skill.practice === problem.id || skill.transfer === problem.id);
    problem.assessmentCompetencyIds = skills.length
      ? skills.map(skill => `${skill.topicId}:exam:${skill.id}`)
      : [];
  }
  const primary = lessons[0];
  return { id, content, registry, config: {
    id, title, primaryLessonId: primary.id, defaultPracticeId: problems[0].id,
    nextAction: paper ? { label: "Открыть пробный экзамен", route: `exam/${id}` }
      : { label: primary.title, route: `learn/${primary.id}` },
    currentTopic: { title, summary: "Частная версия для подготовки к итоговому экзамену" },
    nearestAssessment: { title: "Итоговый экзамен", date: null, dateStatus: "UNKNOWN",
      note: "Тренировочная работа авторская. Официальный состав экзамена уточняется." },
    blueprintIds: [blueprint.id],
    learningPaths: Object.fromEntries(lessons.map((lesson,index) =>
      [lesson.id,{ nextLessonId:lessons[index+1]?.id, practiceIds:lesson.practiceIds }])),
  }};
}
