import type { Problem } from "../content/types";

export function c3ChoiceOrder(problems: readonly Problem[], sessionId: string) {
  const singles = problems.filter(problem => problem.type === "single");
  const multis = problems.filter(problem => problem.type === "multi");
  if (singles.length !== 10 || multis.length !== 30 || problems.length !== 40 ||
      problems.some(problem => problem.options?.length !== 4 || problem.correctOptionIds?.length !== (problem.type === "single" ? 1 : 2)))
    throw Error("Состав C3-THEORY-40 изменился: проверьте баланс вариантов.");

  // Stable permutation for a session. It has no role in grading.
  let state = Array.from(sessionId).reduce((value, letter) => Math.imul(value ^ letter.charCodeAt(0), 16777619), 2166136261) >>> 0;
  function shuffle<T>(values: readonly T[]): T[] {
    const shuffled = [...values];
    for (let i = shuffled.length - 1; i > 0; i--) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const j = Math.floor((state / 2 ** 32) * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  const slots = [0, 1, 2, 3];
  const single = shuffle([...slots, ...slots, ...shuffle(slots).slice(0, 2)]).map(position => [position]);
  const pairs = slots.flatMap((first, i) => slots.slice(i + 1).map(second => [first, second]));
  const multi = shuffle(Array.from({ length: 5 }, () => pairs).flat());
  function layout(problem: Problem, correctPositions: number[]) {
    const correct = new Set(problem.correctOptionIds);
    const options = problem.options!.map(option => option.id);
    const right = shuffle(options.filter(id => correct.has(id)));
    const wrong = shuffle(options.filter(id => !correct.has(id)));
    return slots.map(i => correctPositions.includes(i) ? right.shift()! : wrong.shift()!);
  }
  return Object.fromEntries([
    ...singles.map((problem, index) => [problem.id, layout(problem, single[index])]),
    ...multis.map((problem, index) => [problem.id, layout(problem, multi[index])]),
  ]);
}

export function orderForDisplay(problem: Problem, order?: string[]): Problem {
  if (!order || !problem.options || order.length !== problem.options.length || new Set(order).size !== order.length) return problem;
  const byId = new Map(problem.options.map(option => [option.id, option]));
  if (order.some(id => !byId.has(id))) return problem;
  return { ...problem, options: order.map(id => byId.get(id)!) };
}
