interface NumericGuide {
  kind: "numeric";
  why: string;
  methodSteps: readonly string[];
  work: readonly { stageIds: readonly string[]; text: string }[];
  sanityCheck: string;
  errorHypothesesPercent?: Readonly<Record<string, string>>;
}

interface ChoiceGuide {
  kind: "single" | "multi";
  why: string;
  optionWhy: Readonly<Record<string, string>>;
  selectFalse: boolean;
}

interface OpenGuide {
  kind: "open";
  outline: string;
  sample: string;
  criteria: readonly string[];
}

export type SolutionGuide = NumericGuide | ChoiceGuide | OpenGuide;
export type SolutionGuides = Readonly<Record<string, SolutionGuide>>;
