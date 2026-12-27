import { replacementA4, replacementA8, replacementA08 } from "../exam/final-transfer-replacements";
import { appliedRiskSleeve } from "../exam/applied-risk-sleeve";
import { inverseCredit } from "../exam/polish-cases";
import { readyT123Problems } from "../exam/ready-t123";
import { readyT456Problems } from "../exam/ready-t456";
import { lessons, problems } from "../content/finals/final";
import { diagnostic, paperATheory, paperB } from "../content/finals/rehearsal";
import { createCandidatePack } from "./finals-candidate";
import type { ExamBlueprint } from "../curriculum/types";

const paperA = [...problems, paperATheory];
const reserve = [...readyT123Problems, ...readyT456Problems]
  .filter(problem => /^FINAL-READY-[AB]\d+$/.test(problem.id))
  .map(({ theorySectionId, ...problem }): typeof problem => ({
    ...problem,
    topicId: "FINAL-01",
    lessonId: "FINAL-01",
    reviewStatus: "CONTENT_REVIEWED",
    sourceRefs: problem.sourceRefs.map(source => ({ ...source, sourceVersionId: "FINALS-2026-AUTHOR" })),
  }));
const readyA = reserve.filter(problem => problem.id.startsWith("FINAL-READY-A")).sort((a,b) => a.id.localeCompare(b.id, "en", { numeric: true }));
const readyB = reserve.filter(problem => problem.id.startsWith("FINAL-READY-B")).sort((a,b) => a.id.localeCompare(b.id, "en", { numeric: true }));
const pack = createCandidatePack("FINAL", "Подготовка к экзамену", lessons, [...paperA, ...paperB, ...diagnostic, ...reserve, inverseCredit, appliedRiskSleeve, replacementA4, replacementA8, replacementA08], {
  title: "Сквозной вариант A", minutes: 75, problemIds: paperA.map(problem => problem.id),
});

const first = pack.registry.blueprints[0];
first.version = "1.1.0";
first.unseenPolicy = "require";

function paper(id: string, title: string, questions: typeof paperA, minutes: number): ExamBlueprint {
  return {
    ...first, id, title, minutes, version: "1.0.0",
    slots: questions.map(problem => ({
      id: problem.id, competencyIds: ["FINAL-01:core"],
      difficulties: [problem.difficulty], problemIds: [problem.id],
    })),
  };
}

const version2A = readyA.map(problem => problem.id === "FINAL-READY-A2" ? inverseCredit : problem);
const currentA = version2A.map(problem => {
  switch (problem.id) {
    case "FINAL-READY-A4": return replacementA4;
    case "FINAL-READY-A5": return appliedRiskSleeve;
    case "FINAL-READY-A8": return replacementA8;
    default: return problem;
  }
});
const currentComprehensive = paperA.map(problem => problem.id === "FINAL-A08" ? replacementA08 : problem);

pack.registry.blueprints.push(
  { ...paper("FINAL-FINALS-REHEARSAL-V2", "Комплексная проверка · 8 заданий", currentComprehensive, 75), version: "2.0.0" },
  paper("FINAL-REHEARSAL-B", "Сквозной вариант B", paperB, 75),
  paper("FINAL-DIAGNOSTIC", "Короткая диагностика", diagnostic, 15),
  paper("FINAL-READY-A", "Пробный экзамен A · подготовка к 28 декабря", readyA, 80),
  { ...paper("FINAL-READY-A-V2", "Пробный экзамен A · подготовка к 28 декабря", version2A, 80), version: "2.0.0" },
  { ...paper("FINAL-READY-A-V3", "Пробный экзамен A · подготовка к 28 декабря", currentA, 80), version: "3.0.0" },
  paper("FINAL-READY-B", "Пробный экзамен B · подготовка к 28 декабря", readyB, 85),
);
pack.config.blueprintIds = pack.registry.blueprints.map(item => item.id);
pack.config.nearestAssessment = {
  title: "Экзамен 28 декабря", date: "28.12.2026", dateStatus: "OWNER_CONFIRMED",
  note: "Подготовка с одним двусторонним листом A4. Длительность, состав, калькулятор и Excel уточняются.",
};
export default pack;
