import type { Problem } from "../content/types";
import type { ExamBlueprint, PaperSnapshot } from "../curriculum/types";
import bankData from "./x20-bank.json" with { type: "json" };

interface X20ItemBase {
  id: string;
  version: string;
  topic: string;
  lessonId: string;
  sheetBlock: number;
  prompt: string;
}

interface X20ChoiceItem extends X20ItemBase {
  kind: "single" | "multi";
  options: { id: string; text: string; explanation: string }[];
  correct: string[];
}

interface X20OpenItem extends X20ItemBase {
  kind: "open";
  sample: string;
  rubric: string[];
}

interface X20NumericItem extends X20ItemBase {
  kind: "numeric";
  explanation: string;
  fields: {
    id: string;
    label: string;
    unit: string;
    answer: number;
    absTolerance: number;
    substitution: string;
  }[];
}

type X20Item = X20ChoiceItem | X20OpenItem | X20NumericItem;

interface X20Bank {
  version: string;
  schema: string;
  locale: string;
  rules: Record<X20Item["kind"] | "common", string>;
  papers: { id: string; title: string; items: X20Item[] }[];
}

/** Extra provenance remains available in historic problem snapshots. */
export interface X20Metadata {
  paperId: string;
  number: number;
  topic: string;
  sheetBlock: number;
}

export type X20Problem = Problem & { x20: X20Metadata };
export interface X20Paper {
  id: string;
  title: string;
  problems: X20Problem[];
  blueprint: ExamBlueprint;
}

const bank = bankData as X20Bank;
const sourceVersionId = "CFLOS-X20-AUTHOR";

function adaptProblem(item: X20Item, paperId: string, index: number): X20Problem {
  const number = index + 1;
  const problem: X20Problem = {
    id: item.id,
    version: item.version,
    topicId: item.lessonId,
    lessonId: item.lessonId,
    title: `Задание ${number}`,
    prompt: item.prompt,
    difficulty: "L2",
    type: item.kind === "open" ? "steps" : item.kind,
    objective: "Экзаменационная тренировка",
    inputs: [],
    assumptions: [],
    stages: [],
    solution: [],
    formulaIds: [],
    commonErrors: [],
    sourceRefs: [{ kind: "original", label: "Авторский экзаменационный банк CFLOS X20", sourceVersionId }],
    reviewStatus: "CONTENT_REVIEWED",
    oracleId: item.id,
    alternativeMethods: [],
    x20: { paperId, number, topic: item.topic, sheetBlock: item.sheetBlock },
  };
  switch (item.kind) {
    case "single":
    case "multi":
      return {
        ...problem,
        correctOptionIds: item.correct,
        options: item.options.map(option => ({
          id: option.id,
          label: option.text,
          explanation: option.explanation,
        })),
      };
    case "open":
      return {
        ...problem,
        answerFormat: "free-text",
        reasoning: { prompt: item.prompt, rubric: item.rubric, sampleAnswer: item.sample },
      };
    case "numeric":
      return {
        ...problem,
        solution: [item.explanation],
        stages: item.fields.map(field => ({
          id: field.id,
          label: field.label,
          unit: field.unit,
          expected: field.answer,
          tolerance: field.absTolerance,
          weight: 1 / item.fields.length,
          hint: "",
          solution: field.substitution,
          errorCode: "VALUE",
        })),
      };
  }
}

function adaptPaper(paper: X20Bank["papers"][number]): X20Paper {
  const problems = paper.items.map((item, index) => adaptProblem(item, paper.id, index));
  return {
    id: paper.id,
    title: paper.title,
    problems,
    blueprint: {
      id: paper.id,
      title: paper.title,
      version: bank.version,
      moduleIds: ["FINAL"],
      // Required for the existing snapshot schema only. X20 has no timer
      // and the UI does not advertise an official duration.
      minutes: 90,
      unseenPolicy: "allow",
      reviewStatus: "PUBLISHED",
      competencyWeights: {},
      difficultyWeights: {},
      sourceWeights: {},
      slots: problems.map(problem => ({
        id: problem.id,
        competencyIds: [`${problem.lessonId}:core`],
        difficulties: [problem.difficulty],
        problemIds: [problem.id],
      })),
    },
  };
}

/** Keep this module lazy, apart from ordinary lessons, practice and diagnostics. */
export const x20Papers = bank.papers.map(adaptPaper);
export const x20Rules = bank.rules;

export function x20Paper(number: string): X20Paper | undefined {
  return x20Papers.find(paper => paper.id === `FINAL-X20-${number}`);
}

export { x20RouteFromBlueprint, isX20ProblemId } from "./x20-route";

export function x20SheetBlock(problemId: string): number | undefined {
  const paperId = problemId.slice(0, -3);
  return x20Papers.find(paper => paper.id === paperId)?.problems.find(problem => problem.id === problemId)?.x20.sheetBlock;
}

/** Present the author's arithmetic in the shared formula renderer. No
 * evaluation occurs and unknown characters/sequences fall back to plain text. */
export function x20SubstitutionLatex(substitution: string): string | undefined {
  const prefix = "округлить вверх";
  const rounded = substitution.startsWith(prefix);
  const expression = (rounded ? substitution.slice(prefix.length) : substitution).replace(/\s/g, "");
  if (!/^(?:AF|[0-9(),;+−×÷^√])+$/.test(expression)) return undefined;
  let position = 0;
  const group = (): string => {
    if (expression[position++] !== "(") throw new Error("Missing group");
    const value = read();
    if (expression[position++] !== ")") throw new Error("Unclosed group");
    return value;
  };
  const read = (): string => {
    let result = "";
    while (position < expression.length && expression[position] !== ")") {
      const token = expression[position++];
      if (token === "√") result += `\\sqrt{${group()}}`;
      else if (token === "^") {
        if (expression[position] === "(") result += `^{(${group()})}`;
        else {
          const exponent = /^\d+/.exec(expression.slice(position))?.[0];
          if (!exponent) throw new Error("Missing exponent");
          position += exponent.length;
          result += `^{${exponent}}`;
        }
      } else if (token === "(") {
        position--;
        result += `\\left(${group()}\\right)`;
      } else if (token === "A") {
        if (expression[position++] !== "F") throw new Error("Unknown identifier");
        result += "\\operatorname{AF}";
      } else {
        result += token === "×" ? "\\times " : token === "÷" ? "\\div " :
          token === "−" ? "-" : token === "," ? "{,}" : token;
      }
    }
    return result;
  };
  try {
    const latex = read();
    if (position !== expression.length) return undefined;
    return (rounded ? "\\text{округлить вверх}\\," : "") + latex;
  } catch {
    return undefined;
  }
}

/** Fixed reviewed compositions have no randomized selection. Preserve the
 * canonical snapshot contract while keeping their tasks out of ordinary pools. */
export function x20Snapshot(paper: X20Paper, seed: number, assembledAt: string): PaperSnapshot {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !Number.isFinite(Date.parse(assembledAt))) {
    throw new Error("Некорректный идентификатор экзаменационной работы");
  }
  const problemIds = paper.problems.map(problem => problem.id);
  return {
    blueprint: structuredClone(paper.blueprint),
    seed,
    assembledAt,
    problemIds,
    versions: Object.fromEntries(paper.problems.map(problem => [problem.id, problem.version])),
    familyIds: problemIds,
    sourceVersionIds: [sourceVersionId],
  };
}
