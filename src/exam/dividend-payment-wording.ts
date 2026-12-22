import type { Problem } from "../content/types";

const id = "C3-T02";
const originalVersion = "1.0.0";
const clarifiedVersion = "1.1.0";
const original = "Компания выплатила обычные дивиденды из накопленной прибыли. Какие непосредственные последствия следуют при отсутствии других операций?";
const clarified = "Компания объявила и затем выплатила обычные денежные дивиденды из накопленной прибыли. Сравните баланс непосредственно до объявления и после выплаты при отсутствии других операций. Какие последствия следуют за весь этот цикл?";

export function clarifyDividendPayment(problem: Problem): Problem {
  if (problem.id !== id || problem.version !== originalVersion) return problem;
  const prompt = problem.prompt.replace(original, clarified);
  return {
    ...problem,
    version: clarifiedVersion,
    prompt,
    ...(problem.independent ? { independent: { ...problem.independent, prompt } } : {}),
  };
}

export function priorDividendWording(problem: Problem, requestedVersion?: string): Problem | undefined {
  if (problem.id !== id || problem.version !== clarifiedVersion || requestedVersion !== originalVersion) return undefined;
  const prompt = problem.prompt.replace(clarified, original);
  return {
    ...problem,
    version: originalVersion,
    prompt,
    ...(problem.independent ? { independent: { ...problem.independent, prompt } } : {}),
  };
}

export function isPriorDividendWording(problem: Problem, version?: string) {
  return problem.id === id && problem.version === clarifiedVersion && version === originalVersion;
}

export const dividendPaymentVersions = { id, originalVersion, clarifiedVersion } as const;
