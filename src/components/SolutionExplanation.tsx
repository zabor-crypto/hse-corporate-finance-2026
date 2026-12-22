import { useEffect, useState } from "react";
import { explanationTerms } from "../content/solution-guides/terms";
import type { SolutionGuide, SolutionGuides } from "../content/solution-guides/types";
import type { Problem } from "../content/types";
import type { AnswerRecord } from "../storage/progress";
import { stageWorkedCalculation } from "../exam/stage-worked-calculations";
import { calculationShowsAnswer, formatStageAnswer } from "../pedagogy/answer-format";

const moduleLoaders = import.meta.glob<{ default: SolutionGuides }>("../content/solution-guides/guides-*.ts");

/** The guide chunks are requested from a submitted answer or an opened historical result. */
export function useSolutionGuide(result: AnswerRecord, compatible: boolean): SolutionGuide | undefined {
  const key = `${result.problemId}@${result.version}`;
  const topic = result.problemId.startsWith("C3-") ? "T3" : result.problemId.split("-")[0];
  const [loaded, setLoaded] = useState<{ key: string; guide: SolutionGuide }>();
  useEffect(() => {
    if (!compatible) return;
    const load = moduleLoaders[`../content/solution-guides/guides-${topic}.ts`];
    if (!load) return;
    let active = true;
    void load().then(({ default: guides }) => {
      if (active && guides[key]) setLoaded({ key, guide: guides[key] });
    }, () => { /* The historical explanation is available if the guide chunk fails. */ });
    return () => { active = false; };
  }, [compatible, key, topic]);
  return compatible && loaded?.key === key ? loaded.guide : undefined;
}

export function SolutionExplanation({ p, result, guide }: { p: Problem; result: AnswerRecord; guide?: SolutionGuide }) {
  const [open, setOpen] = useState(result.mode !== "exam" && result.score < 1);
  const displayed = new Set<string>();
  const unique = (text?: string) => {
    const normalized = text?.normalize().trim().replace(/\s+/g, " ").replace(/[.!]+$/, "");
    if (!normalized || displayed.has(normalized)) return null;
    displayed.add(normalized);
    return text;
  };
  const assessed = new Set(result.stageResults.map(stage => stage.id));
  const stages = p.stages.filter(stage => assessed.has(stage.id));
  const why = guide && guide.kind !== "open" ? unique(guide.why) : null;
  const methods = guide?.kind === "numeric" ? guide.methodSteps.flatMap(step => unique(step) ?? []) : [];
  const work = guide?.kind === "numeric" ? guide.work.flatMap(row => {
    const text = unique(row.text);
    const titles = row.stageIds.flatMap(id => p.stages.find(stage => stage.id === id)?.label ?? [])
      .filter(title => stages.length !== 1 || title !== "Ответ");
    return text ? [{ text, titles }] : [];
  }) : [];
  const general = !guide || guide.kind === "open" ? p.solution.flatMap(text => unique(text) ?? []) : [];
  const stageAnswers = stages.map(stage => {
    const answer = formatStageAnswer(p.id, stage);
    const calculation = guide?.kind !== "numeric" ? unique(stageWorkedCalculation(p, stage)) : null;
    return { stage, answer, calculation };
  });
  const single = stageAnswers.length === 1 ? stageAnswers[0] : undefined;
  const checks = guide?.kind === "numeric" ? unique(guide.sanityCheck) : null;
  const optionGuide = guide?.kind === "single" || guide?.kind === "multi" ? guide : undefined;
  const guideText = [why, ...methods, ...work.map(row => row.text), ...Object.values(optionGuide?.optionWhy ?? {})].filter(Boolean).join(" ");
  const terms = Object.entries(explanationTerms).flatMap(([term, definition]) => {
    const match = new RegExp(`(?<![A-Za-zА-Яа-яЁё])${term}(?![A-Za-zА-Яа-яЁё])`, "u").exec(guideText);
    return match ? [{ term, definition, position: match.index }] : [];
  }).sort((a, b) => a.position - b.position).slice(0, 4);
  return <details className="solution-explanation" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Полный разбор и эталон</summary>
    {why && <p>{why}</p>}
    {methods.length + work.length > 0 && <ol>
      {methods.map(step => <li key={step}>{step}</li>)}
      {work.map(row => <li key={row.text}>
        {row.titles.length > 0 && <b>{row.titles.join(" · ")}</b>}
        <p>{row.text}</p>
      </li>)}
    </ol>}
    {general.map(text => <p key={text}>{text}</p>)}
    {p.options && <ul>{p.options.map(option => {
      const correct = p.correctOptionIds?.includes(option.id);
      const chosen = result.userResponse.selected.includes(option.id);
      const truth = option.statementTrue ?? (optionGuide?.selectFalse ? !correct : undefined);
      const explanation = unique(optionGuide?.optionWhy[option.id] ?? option.explanation);
      return <li key={option.id}>
        {option.label} · {correct ? chosen ? "выбрано верно" : "нужный вариант пропущен" : chosen ? "лишний выбор" : "отвергнуто верно"}
        {truth !== undefined && ` · утверждение ${truth ? "верно" : "неверно"}`}
        {explanation && <p>{explanation}</p>}
      </li>;
    })}</ul>}
    {single && <>
      {single.calculation && <p>{single.calculation}</p>}
      {![...work.map(row => row.text), ...general, single.calculation].some(text =>
        text && calculationShowsAnswer(text, single.answer, single.stage.unit),
      ) && <p><b>Эталон</b> · {single.answer} {single.stage.unit}</p>}
    </>}
    {stageAnswers.length > 1 && <ul>{stageAnswers.map(({ stage, answer, calculation }) =>
      <li key={stage.id}>
        <b>{stage.label} · {answer} {stage.unit} · вес {stage.weight}</b>
        {calculation && <p>{calculation}</p>}
      </li>,
    )}</ul>}
    {checks && <p><b>Проверка результата.</b> {checks}</p>}
    {terms.length > 0 && <details>
      <summary>Обозначения в этом разборе</summary>
      <dl>{terms.map(({ term, definition }) => <div key={term}><dt><b>{term}</b></dt><dd>{definition}</dd></div>)}</dl>
    </details>}
  </details>;
}
