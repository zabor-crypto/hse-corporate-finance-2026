import type { ProblemStage } from "../content/types";

// These conditions ask for hundredths even though their tolerance is wider
// than half a hundredth. The stored keys and grading rules still govern scores.
const hundredthsByCondition = new Set([
  "T1-Q-EAR-SAVINGS", "T1-CP-02", "T1-CP-03", "T6-Q-TV-DEFERRED",
  "FINAL-B01", "FINAL-B02", "FINAL-B03", "FINAL-B04", "FINAL-B05", "FINAL-B06",
  "FINAL-READY-A1", "FINAL-READY-B1",
]);

export function roundingPlacesFromTolerance(tolerance: number): number | undefined {
  const places = Math.round(-Math.log10(2 * tolerance));
  return places >= 0 && places <= 6 && Math.abs(tolerance - 0.5 * 10 ** -places) < 1.1e-9
    ? places
    : undefined;
}

export function formatStageAnswer(problemId: string, stage: Pick<ProblemStage, "id" | "expected" | "tolerance">): string {
  const requestedPlaces = hundredthsByCondition.has(problemId) ||
    (problemId === "T5-CP-01" && (stage.id === "weight" || stage.id === "wacc"))
    ? 2
    : roundingPlacesFromTolerance(stage.tolerance);
  // Keep the rounding error within the grading tolerance in the reference unit.
  const sufficientPlaces = Number.isFinite(stage.tolerance) && stage.tolerance > 0
    ? Math.min(20, Math.max(0, Math.ceil(-Math.log10(2 * stage.tolerance))))
    : 20;
  const formatter = new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: requestedPlaces ?? 0,
    maximumFractionDigits: requestedPlaces ?? sufficientPlaces,
  });
  const formatted = formatter.format(stage.expected);
  return /^-0(?:,0+)?$/.test(formatted) ? formatted.slice(1) : formatted;
}

export function calculationShowsAnswer(calculation: string, answer: string, unit: string): boolean {
  const normalize = (value: string) => value.replace(/−/g, "-").replace(/\s+/g, " ");
  const literal = (value: string) => normalize(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match a result at the end of an equation, rather than an input with the same number.
  const result = new RegExp(`[=≈]\\s*${literal(answer)}\\s*${literal(unit)}(?=$|[.!?](?:\\s|$))`);
  return result.test(normalize(calculation));
}
