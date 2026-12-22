import { coverageFor } from "../exam/coverage";
import { nextPractice, practiceIndex } from "../exam/next-practice";
import { getActivePack } from "../runtime";
import { useState } from "react";
import type { Problem } from "../content/types";
import type { AnswerRecord, Draft, Mode, Progress } from "../storage/progress";
import { reasoningStatus, draftKey } from "../storage/progress";
import { journalDraft, journalReturnContext } from "../storage/draftJournal";
import { assessedStages, gradeAttempt } from "../engine/grading/attempt";
import { gradeWithUnits, unitPolicy, units, type UnitId } from "../engine/grading/units";
import { Link, pct, emptyDraft } from "./Common";
import { remedyRouteFor } from "../curriculum/errors";
import { answerFeedback } from "../pedagogy/feedback";
import { roundingPlacesFromTolerance } from "../pedagogy/answer-format";
import { SolutionExplanation, useSolutionGuide } from "./SolutionExplanation";
import { studyPracticeRoute } from "../pedagogy/practice-route";
export const grade = gradeAttempt;

function numericInputNote(tolerance: number, unit: string) {
  const places = roundingPlacesFromTolerance(tolerance);
  if (places !== undefined) {
    return places === 0 ? "Округлите до целого в выбранной единице." :
      `Округлите до ${places} знаков после запятой (${unit}).`;
  }
  if (tolerance <= 1e-8) return "Введите точное значение в выбранной единице.";
  const display = tolerance.toLocaleString("ru-RU", { maximumSignificantDigits: 3 });
  return `Допуск ±${display} ${unit}. При выборе другой единицы допуск пересчитывается.`;
}

export function QuestionFields({
  p,
  draft,
  onChange,
  disabled = false,
  mode = "study",
}: {
  p: Problem;
  draft: Draft;
  onChange: (d: Draft) => void;
  disabled?: boolean;
  mode?: Mode;
}) {
  const assessed = assessedStages(p, mode);
  // This changes the visual sequence only. Historic assessment and snapshot order is preserved.
  const stages = p.id === "T4-A09" && mode !== "study" && p.independent
    ? p.independent.stageIds.flatMap(id => assessed.filter(stage => stage.id === id))
    : assessed;
  return (
    <>
      {p.options && <p>{p.selectFalse ? <>Отметьте точный набор <strong>неверных</strong> утверждений.</> :
        p.type === "multi" ? "Отметьте точный набор верных утверждений." : "Выберите один вариант."}</p>}
      {p.options?.map((o) => (
        <label
          className={`option ${draft.selected.includes(o.id) ? "chosen" : ""}`}
          key={o.id}
        >
          <input
            type={p.type === "single" ? "radio" : "checkbox"}
            name={p.id}
            value={o.id}
            checked={draft.selected.includes(o.id)}
            disabled={disabled}
            onChange={() =>
              onChange({
                ...draft,
                selected:
                  p.type === "single"
                    ? [o.id]
                    : draft.selected.includes(o.id)
                      ? draft.selected.filter((x) => x !== o.id)
                      : [...draft.selected, o.id],
              })
            }
          />
          <span>{o.label}</span>
        </label>
      ))}
      {stages.map((s, i) => {
        const policy = unitPolicy(s.unit);
        return (
          <div className="answer-stage" key={s.id}>
            <label htmlFor={`${p.id}-${s.id}`}>
              <span className="stage-number" aria-hidden="true">
                {i + 1}
              </span>
              {s.label}
            </label>
            <div className="number-field">
              <input
                id={`${p.id}-${s.id}`}
                inputMode="decimal"
                autoComplete="off"
                disabled={disabled}
                value={draft.values[s.id] ?? ""}
                placeholder="Ваш расчёт"
                onChange={(e) =>
                  onChange({
                    ...draft,
                    values: { ...draft.values, [s.id]: e.target.value },
                  })
                }
              />
              <select
                id={`${p.id}-${s.id}-unit`}
                aria-label={`Единица ответа: ${s.label}`}
                disabled={disabled}
                value={draft.units?.[s.id] ?? ""}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    units: { ...draft.units, [s.id]: e.target.value },
                  })
                }
              >
                <option value="">Выберите единицу</option>
                {policy.acceptedUnits.map((u) => (
                  <option key={u} value={u}>
                    {units[u].label}
                  </option>
                ))}
              </select>
            </div>
            <small>
              {numericInputNote(s.tolerance, s.unit === "млн ₽" && s.label.includes("в год") ? "млн ₽ в год" : s.unit)} Десятичная запятая допустима.
            </small>
          </div>
        );
      })}
      {p.reasoning && (
        <details
          className="reasoning-box"
          open={p.type === "single" || p.type === "multi" ? undefined : true}
        >
          <summary>
            {p.type === "single" || p.type === "multi"
              ? "Объяснить выбор · по желанию"
              : "Пояснение решения · для самопроверки"}
          </summary>
          <label htmlFor={`${p.id}-reasoning`}>
            {mode === "study"
              ? p.reasoning.prompt
              : "Обоснуйте выбранные показатели и полученные выводы; укажите условия, при которых они применимы."}
          </label>
          <textarea
            id={`${p.id}-reasoning`}
            className="reasoning-input"
            aria-label="Ваше объяснение"
            value={draft.values.reasoning ?? ""}
            disabled={disabled}
            onChange={(e) =>
              onChange({
                ...draft,
                values: { ...draft.values, reasoning: e.target.value },
              })
            }
          />
          <small>
            Текст сохраняется. Содержательную правильность программа не
            оценивает.
          </small>
        </details>
      )}
    </>
  );
}
export function Workpad({
  draft,
  onChange,
  disabled = false,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  disabled?: boolean;
}) {
  return (
    <details className="workpad">
      <summary>Черновик расчётов · сохраняется</summary>
      <label>
        Промежуточные расчёты
        <textarea
          aria-label="Черновик расчётов"
          disabled={disabled}
          value={draft.workpad ?? ""}
          onChange={(e) => onChange({ ...draft, workpad: e.target.value })}
        />
      </label>
      <small>Черновик не участвует в балле.</small>
    </details>
  );
}
export function ProblemContext({
  p,
  mode = "study",
}: {
  p: Problem;
  mode?: Mode;
}) {
  return (
    <>
      <p className="problem-prompt">
        {mode === "study" ? p.prompt : (p.independent?.prompt ?? p.prompt)}
      </p>
      {mode === "study" && p.inputs.length > 0 && (
        <dl className="inputs-grid">
          {p.inputs.map((x, i) => (
            <div key={i}>
              <dt>{x.label}</dt>
              <dd>
                {x.value} <small>{x.unit}</small>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {mode === "study" && (
        <details className="assumptions">
          <summary>Условия и допущения</summary>
          <ul>
            {p.assumptions.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
const statusLabels: Record<string, string> = {
  NOT_REQUESTED: "Объяснение не запрашивалось",
  NOT_SUBMITTED: "Объяснение не представлено",
  SUBMITTED_NOT_REVIEWED: "Объяснение сохранено, не проверено",
  SELF_REVIEWED: "Самопроверка по рубрике отмечена",
  LEGACY_NOT_ASSESSED: "В старой записи статус объяснения не фиксировался",
};
export function Feedback({
  p,
  result,
  data,
  update,
  returnRoute,
  returnField,
  diagnosticRoute,
  showTransfer = true,
  showQuestionPoints = false,
}: {
  p: Problem;
  result: AnswerRecord;
  data?: Progress;
  update?: (fn: (p: Progress) => Progress) => void;
  returnRoute?: string;
  returnField?: string;
  diagnosticRoute?: string | null;
  showTransfer?: boolean;
  showQuestionPoints?: boolean;
}) {
  const coverage = coverageFor(p.id);
  const failedStage = result.stageResults.find(stage => !stage.correct)?.id;
  const theoryRoute = diagnosticRoute === undefined
    ? remedyRouteFor(p.id, getActivePack().registry, p, failedStage) ?? `learn/${p.lessonId}`
    : diagnosticRoute;
  const openReference = (targetRoute: string) => {
    if (!update || !returnRoute) return;
    update(state => {
      const returnContext = { route: returnRoute, problemId: p.id, targetRoute, scrollY: window.scrollY, ...(returnField ? { fieldId: returnField } : {}) };
      journalReturnContext(returnContext, state.returnContext ?? null);
      if (!returnRoute.startsWith("practice/")) return { ...state, returnContext };
      const key = `${p.id}@${p.version}`;
      const old = state.exposures?.[key];
      const mode = studyPracticeRoute(returnRoute.split("/")[2]) ? "study" : "practice";
      const draft = draftKey(mode, p.id, p.version);
      const previousDraft = state.drafts[draft] ?? null;
      const assistedDraft = { ...(previousDraft ?? emptyDraft()), assistanceUsed: true };
      journalDraft(draft, assistedDraft, previousDraft);
      return {
        ...state,
        returnContext,
        drafts: {
          ...state.drafts,
          [draft]: assistedDraft,
        },
        exposures: {
          ...state.exposures,
          [key]: {
            firstSeenAt: old?.firstSeenAt ?? new Date().toISOString(),
            modes: old?.modes ?? [mode],
            assistanceUsed: true,
          },
        },
      };
    });
  };
  const step = showTransfer && data && nextPractice(practiceIndex, data, { fromId: p.id, topic: coverage[0]?.topicId, afterHelp: true, diagnostic: returnRoute?.split("/")[2]?.startsWith("diagnostic") ?? false });
  const next = step && step.reason === "transfer" ? step.id : undefined;
  const sheetRoute = coverage.length ? `review/${coverage[0].topicId}/${coverage[0].id}` : null;
  const [checked, setChecked] = useState<number[]>([]);
  const guide = useSolutionGuide(result, p.id === result.problemId && p.version === result.version);
  const state = data
    ? reasoningStatus(result, data)
    : (result.reasoningStatus ?? "LEGACY_NOT_ASSESSED");
  return (
    <div
      className={`feedback ${result.score === 1 ? "correct" : ""}`}
    >
      <h3 role="status">
        {showQuestionPoints
          ? `За это задание ${(result.objectiveScore ?? result.score).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} из 1 балла`
          : `Числа и выбор вариантов: ${pct(result.objectiveScore ?? result.score)}`}
      </h3>
      {p.reasoning && <p>{statusLabels[state]}. Обоснование проверяется отдельно по рубрике.</p>}
      {result.assessmentContext && <p>{result.assessmentContext.assistanceUsed ? "В этой попытке использовалась помощь." : "В этой попытке обращение к помощи не отмечено."}</p>}
      {sheetRoute && <p>
        {result.mode !== "exam" && `Лист A4 №${coverage[0].sheet} · `}
        <Link to={sheetRoute} onClick={() => openReference(sheetRoute)}>Справочник по механизму</Link>
        {" · "}<Link to={`sheets/FINAL/sheet-${coverage[0].sheet}`}
          onClick={() => openReference(`sheets/FINAL/sheet-${coverage[0].sheet}`)}>Открыть A4</Link>
      </p>}
      {result.unitsStatus === undefined && (
        <p>Историческая запись: единицы ответа отдельно не проверялись.</p>
      )}
      {result.stageResults.map(r => {
        const help = answerFeedback(p, r.id, r.errorCode);
        const stage = p.stages.find(stage => stage.id === r.id);
        const raw = result.userResponse.values[r.id];
        const unit = result.userResponse.units?.[r.id];
        const unitLabel = unit && Object.hasOwn(units, unit) ? units[unit as UnitId].label : unit;
        let hypothesis: string | undefined;
        if (guide?.kind === "numeric" && guide.errorHypothesesPercent && stage?.unit === "%" && r.errorCode === "VALUE" && raw?.trim()) {
          const normalized = gradeWithUnits({ response: raw, responseUnit: unit, expected: stage.expected, referenceUnit: stage.unit, tolerance: stage.tolerance });
          if (normalized.unitStatus === "ASSESSED" && normalized.canonicalResponse !== null) {
            const percent = normalized.canonicalResponse * 100;
            const match = Object.keys(guide.errorHypothesesPercent).find(value => Math.abs(Number(value) - percent) < 1e-9);
            if (match) hypothesis = guide.errorHypothesesPercent[match];
          }
        }
        return <div key={r.id}>
          <p>{r.correct ? "✓" : "↳"} {stage?.label ?? "Выбор ответа"}: {r.correct ? "верно" : help.message}</p>
          {stage && raw?.trim() && <p>Введено {raw}{unitLabel ? ` ${unitLabel}` : ""}.</p>}
          {!r.correct && <p><b>Первый шаг.</b> {hypothesis ?? help.firstStep}</p>}
        </div>;
      })}
      {!!p.commonErrors?.length && result.stageResults.some(stage => !stage.correct && stage.errorCode === "VALUE") &&
        <details><summary>Что стоит перепроверить</summary><ul>{p.commonErrors.map(error => <li key={error.code}>{error.message}</li>)}</ul></details>}
      {p.id === "T4-READY-RISK" && <p>Самопроверка решения: вероятность отрицательного NPV 25% выше лимита 20%. По правилу задачи проект отклоняется.</p>}
      {p.stages.length > 1 && <p>Вес видимого шага указан в разборе. Следующий шаг сверяется со своим эталоном, ошибка из предыдущего поля в него не переносится.</p>}
      {p.reasoning && (
        <details className="reasoning-box">
          <summary>Самопроверка объяснения — отдельно от балла</summary>
          {p.reasoning.rubric.map((r, i) => (
            <label className="rubric-item" key={r}>
              <input
                type="checkbox"
                checked={checked.includes(i)}
                onChange={() =>
                  setChecked((v) =>
                    v.includes(i) ? v.filter((x) => x !== i) : [...v, i],
                  )
                }
              />
              {r}
            </label>
          ))}
          <p>{p.reasoning.sampleAnswer}</p>
          {update && (
            <button
              type="button"
              disabled={
                checked.length !== p.reasoning.rubric.length ||
                !result.userResponse.values.reasoning?.trim()
              }
              onClick={() =>
                update((x) => ({
                  ...x,
                  reasoningReviews: [
                    ...(x.reasoningReviews ?? []),
                    {
                      answerId: result.id,
                      timestamp: new Date().toISOString(),
                      checkedIndices: checked,
                    },
                  ],
                }))
              }
            >
              Отметить самопроверку по всем пунктам
            </button>
          )}
          <small>Это ваша отметка, а не оценка преподавателя.</small>
        </details>
      )}
      <SolutionExplanation key={result.id} p={p} result={result} guide={guide}/>
      {result.score < 1 && (theoryRoute || showTransfer) && (
        <div className="diagnostic">
          {theoryRoute && <Link
            to={theoryRoute}
            onClick={() => openReference(theoryRoute)}
          >
            Вернуться к экономической логике
          </Link>}
          {showTransfer && coverage.length > 0 && (next ? <p><Link to={`practice/${next}`}>Новая задача на этот механизм</Link></p> :
            <p>В компактном ядре нет другой невиданной постановки на этот шаг. Сверьте разбор перед повтором.</p>)}
        </div>
      )}
    </div>
  );
}
