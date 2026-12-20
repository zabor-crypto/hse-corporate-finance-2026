import { expect, test } from "vitest";
import { courseCases } from "../../src/exam/course-cases";
import { courseProgram } from "../../src/exam/course-program";
import { coverageFor } from "../../src/exam/coverage";
import { gradeReadyAnswer } from "../../src/exam/ready-answer";
import { unitPolicy } from "../../src/engine/grading/units";

const extra = courseCases.filter(q => q.id.includes("-EXT-"));
const pv = (rate: number, flows: number[]) =>
  flows.reduce((v, cash, i) => v + cash / (1 + rate) ** (i + 1), 0);
const annuity = (rate: number, years: number) => pv(rate, Array(years).fill(1));
const a = annuity(0.10, 4);
const sale = pv(0.12, [90, 1090]);
const returns = [160/200 - 1, 200/160 - 1, 210/200 - 1];
const squares = returns.reduce((s,x) => s + (x - 1/30) ** 2, 0);
const margin = (200 * .2 - 20) * .75 + 20;
const line = margin * annuity(.12, 5);
const beta = (.25*(-17.5)*(-7) + .5*2.5*(-1) + .25*12.5*9) /
  (.25*17.5**2 + .5*2.5**2 + .25*12.5**2);
const shield = 40 * .08 * .25 / .08;
const equity = 120 + shield;
const re = (160 * .20 - 40 * .08 * .75) / equity;
const reference: Record<string, number[]> = {
  "T1-EXT-01": [pv(.1, [55,72.6,106.48])],
  "T2-EXT-01": [sale, (sale+180)/10 - 100],
  "T2-EXT-02": [4.368662597467303, 7.481121756681675],
  "T2-EXT-03": [7.5, 7, beta],
  "T2-EXT-04": [18-.65*10, 1-.65*.8],
  "T2-EXT-05": [100*Math.sqrt(squares/3), 100*Math.sqrt(squares/2)],
  "T2-EXT-06": [2*50+.5*40, 100*(46/50-1), 100*(52/50-1)],
  "T2-EXT-07": [100*(1.15/1.05-1), 6*1.15/1.05],
  "T3-EXT-01": [240/150, 25/150, 600/120, 70, 100*(44+16*.75)/500, 44/3],
  "T3-EXT-03": [400, 300, (62+9)/4, (62-6+9)/3, 62/2.5],
  "T4-EXT-01": [pv(.06,[0,0,0,-400])/annuity(.06,4) + 2400/annuity(.06,4) + 300],
  "T4-EXT-02": [margin, line-100, line/100],
  "T4-EXT-03": [100/1.1-70,pv(.1,[-72,104])],
  "T4-EXT-04": [40/.4, (80+20*a)/(.4*a)],
  "T5-EXT-01": [equity, re*100, (re*equity+40*.08*.75)*100/(equity+40)],
  "T5-EXT-02": [(80+2.5*a)/(.375*a)],
  "T5-EXT-03": [60+pv(.1,[0,0,-12]),pv(.1,[21,21,21])],
};
const selections: Record<string, string> = { "T3-EXT-02": "ac", "T3-EXT-04": "abd" };

test("extra practice does not change the course, check set or exam reserve", () => {
  const ids = courseProgram.flatMap(t => [
    ...t.lessons.flatMap(l => [...l.practice]), ...t.check.map(([id]) => id),
  ]);
  expect(new Set(ids).size).toBe(180);
  expect(extra.map(q => q.id).sort()).toEqual([...Object.keys(reference), ...Object.keys(selections)].sort());
  for (const q of extra) {
    expect(ids).not.toContain(q.id);
    expect(coverageFor(q.id).length).toBeGreaterThan(0);
  }
});
for (const q of extra) {
  test(q.id + " accepts the rounded solution and rejects a wrong step", () => {
    if (q.options) {
      for (let mask = 0; mask < 16; mask++) {
        const selected = [..."abcd"].filter((_,i) => mask & (1 << i));
        expect(gradeReadyAnswer(q, { selected, values: {} }, "practice").score)
          .toBe(selected.join("") === selections[q.id] ? 1 : 0);
      }
      return;
    }
    const values = reference[q.id];
    expect(q.stages).toHaveLength(values.length);
    if (q.id === "T2-EXT-02") {
      expect(pv(q.stages[0].expected/100,[8,8,8,8,108])).toBeCloseTo(116,7);
      expect(pv(q.stages[1].expected/100,[65,65,65,65,65,65,1065])).toBeCloseTo(948,7);
    }
    const units = Object.fromEntries(q.stages.map(s => [s.id,unitPolicy(s.unit).referenceUnit]));
    const score = (error = -1) => gradeReadyAnswer(q, {
      selected: [], units, values: Object.fromEntries(q.stages.map((s,i) =>
        [s.id,(values[i] + (i === error ? 1 : 0)).toFixed(2).replace(".",",")])),
    }, "practice").score;
    expect(score()).toBe(1);
    q.stages.forEach((s,i) => {
      expect(s.expected).toBeCloseTo(values[i],7);
      expect(score(i)).toBeLessThan(1);
    });
  });
}
