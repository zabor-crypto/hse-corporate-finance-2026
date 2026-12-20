import type { Problem, ProblemStage } from "../content/types";

const referencedInSolution = "Подстановка приведена в разборе.";

// The full solution already contains the computation for the other referenced stages.
const missingCalculations: Record<string, Record<string, string>> = {
  "T2-CFX-N1@1.1.0": {
    f2: "На t0 цена равна 5/1,12 + 6/1,12² + (7,2 + 93,6)/1,12³ ≈ 80,99 ₽. Дивиденд t3 и хвост после t3 учтены один раз каждый.",
  },
  "T2-CFX-N3@1.1.0": {
    f3: "Вычтите требуемые 15,60% из прогнозных 17,00%. Разность равна +1,40 п.п.; она положительна при заданных прогнозе и β.",
  },
  "T4-CFX-N4@1.1.0": {
    f2: "Сравните A также с отказом: −30 + 7,2/r = 0, значит r = 7,2/30 = 24,00% годовых. При большей ставке оба проекта дают отрицательную NPV.",
  },
  "T5-CFX-N2@1.1.0": {
    f3: "NPV = −65 + 31,25/(1 + r) + 31,25/(1 + r)² + 36,25/(1 + r)³ при r = (2 × 0,14 + 0,08 × 0,75)/3. Итог +14,55 млн ₽; по NPV проект проходит.",
  },
  "T6-CFX-N2@1.1.0": {
    f1: "При обязательном продолжении приведите к t0 оба будущих результата: (0,60 × 50 + 0,40 × (−30))/1,10 − 18 ≈ −1,64 млн ₽.",
    f2: "При гибкости отказ даёт ноль в плохом состоянии: (0,60 × 50 + 0,40 × 0)/1,10 − 18 ≈ 9,27 млн ₽. По NPV вход оправдан при этих допущениях.",
    f3: "На t0 стоимость права равна (0,40 × 30)/1,10 ≈ 10,91 млн ₽. Она совпадает с разностью двух NPV без промежуточного округления.",
  },
};

export function stageWorkedCalculation(
  problem: Pick<Problem, "id" | "version" | "solution">,
  stage: Pick<ProblemStage, "id" | "solution">,
) {
  if (stage.solution !== referencedInSolution) return stage.solution;
  return missingCalculations[`${problem.id}@${problem.version}`]?.[stage.id] ??
    (problem.solution.some(text => text.trim()) ? undefined : stage.solution);
}
