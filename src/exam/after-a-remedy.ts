import type { Problem } from "../content/types";
import type { AnswerRecord } from "../storage/progress";

const riskOptionTheory = new Map([
  ["a", { skill: "Доходность и волатильность на линии рынка капитала (CML)", route: "learn/T2-03/exam-scenario-beta" }],
  ["b", { skill: "Бета отдельной акции и требуемая доходность по CAPM", route: "learn/T2-03/T2-F-CAPM" }],
  ["c", { skill: "Взвешенная бета и ковариация в риске портфеля", route: "learn/T2-03/T2-F-PORTFOLIO" }],
  ["d", { skill: "Ожидаемая доходность рискованной облигации и обещанная YTM", route: "learn/T2-01/exam-debt-expected" }],
]);

export function afterARiskChoice(record: AnswerRecord) {
  if (record.problemId !== "FINAL-READY-A5-V2") return null;
  const snapshot = record.problemSnapshot as Problem;
  if (snapshot.id !== record.problemId || snapshot.version !== record.version || !snapshot.correctOptionIds) {
    return { kind: "options" } as const;
  }
  const expected = new Set(snapshot.correctOptionIds);
  const selected = new Set(record.userResponse.selected);
  const mismatches = [...new Set([...expected, ...selected])].filter(id => expected.has(id) !== selected.has(id));
  const theory = mismatches.length === 1 ? riskOptionTheory.get(mismatches[0]) : undefined;
  return theory ? { kind: "theory" as const, ...theory } : { kind: "options" as const };
}
