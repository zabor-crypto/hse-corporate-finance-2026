import { coverageFor } from "../exam/coverage";
import { getActivePack } from "../runtime";
import { useState } from "react";
import type { Problem } from "../content/types";
import type { AnswerRecord, Draft, Mode, Progress } from "../storage/progress";
import { reasoningStatus, draftKey } from "../storage/progress";
import { assessedStages, gradeAttempt } from "../engine/grading/attempt";
import { unitPolicy, units } from "../engine/grading/units";
import { Link, pct, emptyDraft } from "./Common";
import { remedyRouteFor } from "../curriculum/errors";
import { answerFeedback } from "../pedagogy/feedback";
export const grade = gradeAttempt;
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
              Допуск ±{s.tolerance.toLocaleString("ru-RU", {maximumFractionDigits: 10})} {s.unit === "млн ₽" && s.label.includes("в год") ? "млн ₽ в год" : s.unit}. При выборе другой единицы допуск пересчитывается. Десятичная запятая допустима.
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
}: {
  p: Problem;
  result: AnswerRecord;
  data?: Progress;
  update?: (fn: (p: Progress) => Progress) => void;
  returnRoute?: string;
}) {
  const coverage = coverageFor(p.id);
  const failedStage = result.stageResults.find(stage => !stage.correct)?.id;
  const theoryRoute = remedyRouteFor(p.id, getActivePack().registry, p, failedStage)
    ?? `learn/${p.lessonId}`;
  const openReference = (targetRoute: string) => {
    if (!update || !returnRoute) return;
    update(state => {
      const returnContext = { route: returnRoute, problemId: p.id, targetRoute, scrollY: window.scrollY };
      if (!returnRoute.startsWith("practice/")) return { ...state, returnContext };
      const key = `${p.id}@${p.version}`;
      const old = state.exposures?.[key];
      const mode = returnRoute.endsWith("/study") ? "study" : "practice";
      const draft = draftKey(mode, p.id, p.version);
      return {
        ...state,
        returnContext,
        drafts: {
          ...state.drafts,
          [draft]: { ...(state.drafts[draft] ?? emptyDraft()), assistanceUsed: true },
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
  const next = data && coverage
    .filter(skill => skill.practice === p.id || skill.transfer === p.id || p.id.startsWith("FINAL-"))
    .map(skill => skill.practice === p.id ? skill.transfer : skill.practice)
    .find(id => id && id !== p.id
      && !data.answers.some(answer => answer.problemId === id)
      && !Object.keys(data.exposures ?? {}).some(key => key.startsWith(id + "@")));
  const sheetRoute = coverage.length ? `review/${coverage[0].topicId}/${coverage[0].id}` : null;
  const [checked, setChecked] = useState<number[]>([]);
  const state = data
    ? reasoningStatus(result, data)
    : (result.reasoningStatus ?? "LEGACY_NOT_ASSESSED");
  return (
    <div
      className={`feedback ${result.score === 1 ? "correct" : ""}`}
      role="status"
    >
      <h3>
        Числа и выбор вариантов: {pct(result.objectiveScore ?? result.score)}
      </h3>
      <p>
        {statusLabels[state]}. Автоматический балл не подтверждает понимание; программа не проверяет содержание объяснения.
      </p>
      {result.assessmentContext && <p>{result.assessmentContext.assistanceUsed ? "В этой попытке использовалась помощь." : "В этой попытке обращение к помощи не отмечено."}</p>}
      {sheetRoute && <p>
        {result.mode !== "exam" && `Лист A4 №${coverage[0].sheet} · `}
        <Link to={sheetRoute} onClick={() => openReference(sheetRoute)}>Справочник по механизму</Link>
      </p>}
      {result.unitsStatus === undefined && (
        <p>Историческая запись: единицы ответа отдельно не проверялись.</p>
      )}
      {result.stageResults.map((r) => {
        const help = answerFeedback(p, r.id, r.errorCode);
        return <div key={r.id}>
          <p>{r.correct ? "✓" : "↳"} {p.stages.find(s => s.id === r.id)?.label ?? "Выбор ответа"}: {r.correct ? "верно" : help.message}</p>
          {!r.correct && <p><b>Первый шаг.</b> {help.firstStep}</p>}
        </div>;
      })}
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
      <details>
        <summary>Полный разбор и эталон</summary>
        {p.solution.map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        {p.stages.map((s) => (
          <p key={s.id}>
            <b>
              {s.label}: {s.expected} {s.unit}
            </b>
            <br />
            {s.solution}
          </p>
        ))}
      </details>
      {result.score < 1 && (
        <div className="diagnostic">
          <Link
            to={theoryRoute}
            onClick={() => openReference(theoryRoute)}
          >
            Вернуться к экономической логике
          </Link>
          {coverage.length > 0 && (next ? <p><Link to={`practice/${next}`}>Новая задача на этот механизм</Link></p> :
            <p>В компактном ядре нет другой невиданной постановки на этот шаг. Сверьте разбор перед повтором.</p>)}
        </div>
      )}
    </div>
  );
}
