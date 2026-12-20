import type { Problem } from "../content/types";
import { unitFeedback } from "../engine/grading/units";

const firstSteps: Record<string, string> = {
  "C3-Q06/selection": "Выпишите отдельно CapEx и изменение операционного оборотного капитала для FCFF, затем чистое заимствование для FCFE. Проверьте, можно ли получить каждую величину из указанных остатков и потоков.",
  "C3-Q11/volume-impact": "Распределите фактические 220 изделий в плановых долях 50/50. Сравните с исходным планом по вкладу в покрытие при прежней удельной марже каждого продукта.",
  "C3-Q11/mix-impact": "Сравните два набора с одинаковым общим количеством 220 изделий, по фактическим и плановым долям. Оцените сдвиг по прежней удельной марже каждого продукта.",
};

export function answerFeedback(problem: Problem, stageId: string, code: string | null) {
  const workedStep = firstSteps[`${problem.id}/${stageId}`];
  if (stageId === "selection") return {
    message: code === "SELECTION" ? "Сначала выберите ответ." : "Выбранный вариант не соответствует условию.",
    firstStep: workedStep ?? problem.commonErrors?.[0]?.message ?? "Сопоставьте каждый вариант с тем, что действительно меняется в описанной ситуации.",
  };
  const stage = problem.stages.find(s => s.id === stageId);
  return {
    message: unitFeedback[code ?? "VALUE"] ?? "Число не совпало с расчётом в указанной единице.",
    firstStep: code?.startsWith("UNIT") || code === "SCALE"
      ? "Сначала согласуйте единицу и масштаб с условием, затем повторите проверку."
      : workedStep ?? stage?.hint ?? "Запишите исходные величины и даты отдельно, затем проверьте первый шаг расчёта.",
  };
}
