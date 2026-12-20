import { expect, test } from "vitest";
import type { Problem } from "../../src/content/types";
import type { UnitId } from "../../src/engine/grading/units";
import { continuousCases } from "../../src/exam/continuous-cases";
import { courseCases } from "../../src/exam/course-cases";
import { gradeReadyAnswer, readyAnswerComplete } from "../../src/exam/ready-answer";

const cases: readonly Problem[] = [...continuousCases, ...courseCases];

function problem(id: string): Problem {
  const matches = cases.filter(item => item.id === id);
  expect(matches).toHaveLength(1);
  return matches[0]!;
}

// Selections from the displayed statements. In reverse questions the truth set
// and the set a student must mark are deliberately kept separate.
const choices = [
  ["T1-ED-S1", "b"],     // (1.10)^2 = 1.21
  ["T1-ED-S2", "d"],     // one year before the first dated payment
  ["T1-ED-S3", "a"],     // agency conflict
  ["T1-CP-04", "ac"],    // annuity due at t0, t1, t2, t3
  ["T1-ED-M2", "bd", true],
  ["T2-ED-S1", "c"],     // some positive present-value weights before maturity
  ["T2-ED-S2", "a"],     // first omitted dividend is D4
  ["T2-ED-S3", "d"],     // 1.50 * 0.50 = 0.75
  ["T2-ED-S4", "b"],
  ["T2-ED-M1", "acd"],   // risk measures on SML and CML are different
  ["T2-ED-M2", "bd", true],
  ["T2-ED-M3", "bd"],    // (1-b)/(r-b*r) = 1/r when ROE=r
  ["T2-ED-M4", "ac"],    // variance is additive here, not standard deviation
  ["T4-ED-S1", "c"],     // (-100 * 1.15^2 + 230 * 1.15 - 132) / 1.15^2 > 0
  ["T4-ED-S2", "b"],
  ["T4-ED-S3", "d"],     // after-tax opportunity cost
  ["T4-ED-M1", "bd", true],
  ["T4-ED-M2", "bcd"],
  ["T5-ED-S1", "a"],     // a perpetuity of τ * rD * D at rD
  ["T5-ED-S2", "c"],
  ["T5-ED-S3", "b"],     // 94/(94+141) = 40%
  ["T5-ED-S4", "d"],
  ["T5-ED-M1", "acd"],
  ["T5-ED-M2", "bd", true],
  ["T5-ED-M3", "bc"],
  ["T6-CP-01", "b"],     // when r=g each discounted term is positive and constant
  ["T6-ED-S2", "c"],
  ["T6-ED-S3", "a"],     // (14-4)/(14-4) = 1
  ["T6-ED-S4", "d"],     // max(48, 42) - 42 = 6
  ["T6-ED-M1", "bd", true],
  ["T6-ED-M2", "acd"],
  ["T6-ED-M3", "bc"],
] as const;

for (const [id, truth, selectFalse = false] of choices) {
  test(`${id}: independent true statements and exact selection grading`, () => {
    const p = problem(id);
    const optionIds = ["a", "b", "c", "d"];
    expect(p.options?.map(option => option.id).sort()).toEqual(optionIds);
    expect(Boolean(p.selectFalse)).toBe(selectFalse);
    for (const option of p.options ?? []) {
      expect(option.statementTrue).toBe(truth.includes(option.id));
      expect(option.explanation?.trim()).toBeTruthy();
    }
    const key = optionIds.filter(option => truth.includes(option) !== selectFalse);
    expect(p.type).toBe(key.length === 1 ? "single" : "multi");
    expect(p.correctOptionIds?.slice().sort()).toEqual(key);

    for (let mask = 0; mask < 16; mask++) {
      const selected = optionIds.filter((_, index) => mask & (1 << index));
      const isKey = selected.length === key.length && key.every(option => selected.includes(option));
      expect(gradeReadyAnswer(p, { selected, values: {} }, "practice").score).toBe(Number(isKey));
    }
    expect(gradeReadyAnswer(p, { selected: [...key, key[0]], values: {} }, "exam").score).toBe(0);
    expect(gradeReadyAnswer(p, { selected: key.slice().reverse(), values: {} }, "exam").score).toBe(1);
  });
}

interface FieldOracle {
  id: string;
  value: number;
  unit: UnitId;
  wrong?: number;
}

interface NumericOracle {
  id: string;
  tolerance?: number;
  fields: FieldOracle[];
}

function presentValue(rate: number, flows: number[]) {
  return flows.reduce((pv, flow, year) => pv + flow / (1 + rate) ** year, 0);
}

function annuityFactor(rate: number, dates: number[]) {
  return dates.reduce((factor, date) => factor + (1 + rate) ** -date, 0);
}

function annualizedReturn(cashFlows: number[], low: number, high: number) {
  for (let iteration = 0; iteration < 65; iteration++) {
    const midpoint = (low + high) / 2;
    if (presentValue(midpoint, cashFlows) > 0) low = midpoint;
    else high = midpoint;
  }
  return (low + high) / 2;
}

const monthlyReturns = [110 / 100 - 1, 99 / 110 - 1, 118.8 / 99 - 1];
const monthlyMean = monthlyReturns.reduce((sum, value) => sum + value, 0) / 3;
const squaredDeviations = monthlyReturns.reduce((sum, value) => sum + (value - monthlyMean) ** 2, 0);
const netSale = 40 - (40 - 90 / 3) * 0.2;
const terminal = 42 + netSale + 8;
const tailValue = 6.7 / (0.10 - 0.02);
// For x=1+r on r>g, (100x-45)(x-1.02)=6.7. The second
// quadratic root gives r<g and is outside the convergence domain.
const tailIrr = ((147 + Math.sqrt(147 ** 2 - 4 * 100 * 39.2)) / 200 - 1) * 100;
const marketDebt = 121 / 1.1 ** 2;
const debtWeight = marketDebt / (marketDebt + 150);
const assetBeta = 1.5 / (1 + (1 - 0.20) * 0.50);
const targetBeta = assetBeta * (1 + (1 - 0.20) * 0.25);
const operatingNwc = 30 + 18 - 12;
const sustainedGrowth = 0.30 * 0.15;
const firstFcff = 60 * (1 - 0.30);

const calculations: NumericOracle[] = [
  { id: "T1-CP-01", fields: [
    { id: "reserve", value: presentValue(0.1, [20, 44, 60.5]), unit: "thousand-rub", wrong: 100 },
  ] },
  { id: "T1-CP-02", tolerance: 0.01, fields: [
    { id: "payment", value: (175 - 45) / annuityFactor(0.02, [2, 3, 4, 5]), unit: "thousand-rub",
      wrong: (175 - 45) / annuityFactor(0.02, [1, 2, 3, 4]) },
  ] },
  { id: "T1-CP-03", tolerance: 0.01, fields: [
    { id: "growth", value: (Math.cbrt(1.728) - 1) * 100, unit: "percent", wrong: (1.728 - 1) * 100 / 3 },
  ] },
  { id: "T1-ED-N4", fields: [
    { id: "f1", value: 300 * 1.1, unit: "thousand-rub", wrong: 300 },
    { id: "f2", value: 300 / annuityFactor(0.1, [2, 3]), unit: "thousand-rub",
      wrong: 300 / annuityFactor(0.1, [1, 2]) },
  ] },
  { id: "T1-ED-N5", fields: [
    { id: "f1", value: ((1 + 0.12 / 12) ** 12 - 1) * 100, unit: "percent", wrong: 12 },
    { id: "f2", value: 200 * (1 + 0.12 / 12) ** 6, unit: "thousand-rub", wrong: 212 },
  ] },
  { id: "T2-CP-01", fields: [
    { id: "yield", value: annualizedReturn([-121, 22.1, 122.1], 0, 1) * 100, unit: "percent",
      wrong: 22.1 / 121 * 100 },
  ] },
  { id: "T2-CP-02", fields: [
    { id: "sigma", value: Math.sqrt(squaredDeviations / 3) * 100, unit: "percent",
      wrong: Math.sqrt(squaredDeviations / 2) * 100 },
  ] },
  { id: "T2-ED-N3", fields: [
    { id: "f1", value: (86 / 80 - 1) * 100, unit: "percent", wrong: 12.5 },
    { id: "f2", value: ((86 + 4) / 80 - 1) * 100, unit: "percent", wrong: 7.5 },
  ] },
  { id: "T4-CP-01", fields: [
    { id: "sale", value: netSale, unit: "million-rub", wrong: 40 * (1 - 0.2) },
    { id: "terminal", value: terminal, unit: "million-rub", wrong: 42 + netSale },
    { id: "npv", value: presentValue(0.1, [-98, 42, terminal]), unit: "million-rub",
      wrong: presentValue(0.1, [-98, 42, 42 + netSale]) },
  ] },
  { id: "T4-CP-02", fields: [
    { id: "value", value: tailValue, unit: "million-rub", wrong: 6.7 / 0.1 },
    { id: "npv", value: presentValue(0.1, [-100, 55 - 10 + tailValue]), unit: "million-rub",
      wrong: presentValue(0.1, [-100, 55 - 10 + 6.7 / 0.1]) },
    { id: "pi", value: (55 + tailValue) / (100 * 1.1 + 10), unit: "multiple", wrong: (45 + tailValue) / 110 },
    { id: "irr", value: tailIrr, unit: "percent", wrong: (45 + tailValue - 100) / 100 * 100 },
  ] },
  { id: "T4-ED-N3", fields: [
    { id: "f1", value: -30 * 0.2 - 4 * 0.5 + 40 * 0.3, unit: "million-rub", wrong: (-30 - 4 + 40) / 3 },
    { id: "f2", value: (0.2 + 0.5) * 100, unit: "percent", wrong: 2 / 3 * 100 },
  ] },
  { id: "T5-CP-01", tolerance: 0.01, fields: [
    { id: "debt", value: marketDebt, unit: "million-rub", wrong: 121 },
    { id: "weight", value: debtWeight * 100, unit: "percent", wrong: marketDebt / 150 * 100 },
    { id: "wacc", value: 16 * (1 - debtWeight) + 10 * (1 - 0.25) * debtWeight, unit: "percent",
      wrong: 16 * (1 - debtWeight) + 10 * debtWeight },
  ] },
  { id: "T5-ED-N2", fields: [
    { id: "f1", value: assetBeta, unit: "multiple", wrong: 1.5 },
    { id: "f2", value: targetBeta, unit: "multiple", wrong: 1.5 },
    { id: "f3", value: 5 + 7 * targetBeta, unit: "percent", wrong: 5 + 7 * 1.5 },
  ] },
  { id: "T5-ED-N3", fields: [
    { id: "f1", value: operatingNwc, unit: "million-rub", wrong: 30 + 18 },
    { id: "f2", value: operatingNwc - (25 - 7), unit: "million-rub", wrong: operatingNwc - 25 },
  ] },
  { id: "T5-ED-N4", fields: [
    { id: "f1", value: 80 * 0.10 * 0.25, unit: "million-rub" },
    { id: "f2", value: 40 * 0.10 * 0.25, unit: "million-rub", wrong: 80 * 0.10 * 0.25 },
    { id: "f3", value: presentValue(0.1, [0, 2, 1]), unit: "million-rub", wrong: presentValue(0.1, [0, 2, 2]) },
  ] },
  { id: "T6-ED-N1", fields: [
    { id: "f1", value: (96 - 56) / 800 * 100, unit: "percent", wrong: 96 / 800 * 100 },
    { id: "f2", value: 24 / 160 * 100, unit: "percent", wrong: 24 / 800 * 100 },
  ] },
  { id: "T6-ED-N2", fields: [
    { id: "f1", value: sustainedGrowth * 100, unit: "percent", wrong: 15 },
    { id: "f2", value: firstFcff, unit: "million-rub", wrong: 60 },
    { id: "f3", value: firstFcff / (0.12 - sustainedGrowth), unit: "million-rub", wrong: 60 / (0.12 - sustainedGrowth) },
  ] },
];

const unitLabel: Partial<Record<UnitId, string>> = {
  "thousand-rub": "тыс. ₽",
  "million-rub": "млн ₽",
  percent: "%",
  multiple: "раз",
};

for (const { id, fields, tolerance = 0.005000001 } of calculations) {
  test(`${id}: independently calculated values, units and tolerance boundaries`, () => {
    const p = problem(id);
    expect(p.stages.map(stage => stage.id)).toEqual(fields.map(field => field.id));
    for (const [index, stage] of p.stages.entries()) {
      const oracle = fields[index];
      expect(stage.unit).toBe(unitLabel[oracle.unit]);
      expect(stage.expected).toBeCloseTo(oracle.value, 8);
      expect(stage.tolerance).toBe(tolerance);
    }

    const response = (format: (field: FieldOracle) => string) => ({
      values: Object.fromEntries(fields.map(field => [field.id, format(field)])),
      units: Object.fromEntries(fields.map(field => [field.id, field.unit])),
      selected: [],
    });
    const rounded = response(field => field.value.toFixed(2).replace(".", ","));
    expect(readyAnswerComplete(p, rounded)).toBe(true);
    expect(gradeReadyAnswer(p, rounded, "exam").score).toBe(1);
    for (const sign of [-1, 1]) {
      expect(gradeReadyAnswer(p, response(field => String(field.value + sign * (tolerance - 1e-7))), "practice").score).toBe(1);
      expect(gradeReadyAnswer(p, response(field => String(field.value + sign * (tolerance + 1e-7))), "practice").score).toBe(0);
    }
    const misconception = response(field => (field.wrong ?? field.value).toFixed(2));
    expect(gradeReadyAnswer(p, misconception, "practice").stageResults.map(stage => stage.correct))
      .toEqual(fields.map(field => field.wrong === undefined));

    const empty = response(() => " ");
    expect(readyAnswerComplete(p, empty)).toBe(false);
    expect(gradeReadyAnswer(p, empty, "practice").score).toBe(0);
  });
}
