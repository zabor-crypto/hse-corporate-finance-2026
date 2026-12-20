import { getActivePack } from "../runtime";
import { flushPendingDrafts } from "../storage/useEditableDraft";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Download,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  Menu,
  NotebookPen,
  Route,
  Upload,
  X,
  Calculator,
  Clock3,
  LockKeyhole,
} from "lucide-react";
import type { Problem, SourceRef } from "../content/types";
import { gradeNumeric, gradeSelection, gradeStages } from "../engine/grading";
import {
  blankProgress,
  draftKey,
  loadProgress,
  mergeProgress,
  saveProgress,
} from "../storage/progress";
import type { Progress, Draft, Mode, AnswerRecord } from "../storage/progress";
import { MathFormula } from "../components/Math";
export const emptyDraft = (): Draft => ({ values: {}, selected: [] });
export const href = (route: string) => `#/${route}`;
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export function Link({
  to,
  children,
  className = "",
  onClick,
  continuesReference = false,
  courseNext = false,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  continuesReference?: boolean;
  courseNext?: boolean;
}) {
  return (
    <a
      className={className}
      href={href(to)}
      data-continues-reference={continuesReference || undefined}
      data-course-next={courseNext || undefined}
      onClick={() => {
        flushPendingDrafts("navigation");
        onClick?.();
      }}
    >
      {children}
    </a>
  );
}

/** Presentation only: private source metadata never becomes a public PDF link. */
export function sourceLabel(s: SourceRef): string {
  const base = s.pages?.length
    ? s.label.replace(/\s*·?\s*слайды?\s+[\d,–—\- ]+/gi, "").trim()
    : s.label;
  const pages = s.pages?.length ? ` · слайды ${s.pages.join(", ")}` : "";
  const task =
    s.seminar && !s.label.includes(s.seminar) ? ` · задача ${s.seminar}` : "";
  return `${base}${pages}${task}`;
}

/** Resolve registry publication decisions to the compiled content, preserving stable URLs. */
export function publishedLessonContent(bank = getActivePack().content.lessons) {
  const modules = new Set(
    getActivePack()
      .registry.modules.filter((m) => m.availability === "available")
      .filter((m) => m.reviewStatus === "PUBLISHED")
      .map((m) => m.id),
  );
  const reviewed = getActivePack()
    .registry.lessons.filter((l) => l.availability === "available")
    .filter((l) => l.reviewStatus === "PUBLISHED" && modules.has(l.moduleId));
  return bank.filter((l) =>
    reviewed.some((node) => node.id === l.id && node.version === l.version),
  );
}
export function publishedProblemContent(
  bank = getActivePack().content.problems,
) {
  const lessonIds = new Set(publishedLessonContent().map((l) => l.id));
  return bank.filter(
    (p) =>
      lessonIds.has(p.lessonId) &&
      getActivePack().registry.problems.some(
        (node) =>
          node.id === p.id &&
          node.version === p.version &&
          node.availability === "available" &&
          node.reviewStatus === "PUBLISHED",
      ),
  );
}
export function publishedFormulaContent() {
  const lessonIds = new Set(publishedLessonContent().map((l) => l.id));
  return getActivePack().content.formulas.filter(
    (f) =>
      lessonIds.has(f.lessonId) &&
      getActivePack().registry.formulas.some(
        (n) =>
          n.id === f.id &&
          n.availability === "available" &&
          n.reviewStatus === "PUBLISHED",
      ),
  );
}

/** Reading is a current-version mark, not a claim of mastery. */
export function readingProgress(data: Progress, moduleId?: string) {
  return publishedLessonContent().filter(
    (l) =>
      Boolean(data.lessons[`${l.id}@${l.version}`]) &&
      (!moduleId ||
        getActivePack().registry.lessons.some(
          (node) => node.id === l.id && node.moduleId === moduleId,
        )),
  ).length;
}

/** Latest current-version objective result includes both numbers and selections. */
export function objectiveProgress(data: Progress) {
  const latest = new Map<string, AnswerRecord>();
  const available = new Map(
    publishedProblemContent().map((p) => [p.id, p.version]),
  );
  for (const a of data.answers) {
    if (a.mode !== "practice" || available.get(a.problemId) !== a.version)
      continue;
    const previous = latest.get(a.problemId);
    if (
      !previous ||
      Date.parse(a.timestamp) > Date.parse(previous.timestamp) ||
      (Date.parse(a.timestamp) === Date.parse(previous.timestamp) &&
        a.id > previous.id)
    )
      latest.set(a.problemId, a);
  }
  return [...latest.values()].filter((a) => a.score === 1).length;
}

export function Sources({ refs }: { refs: SourceRef[] }) {
  if (!refs.length) return null;
  const privateSources = refs.some(
    (s) => s.kind === "lecture" || s.kind === "seminar",
  );
  return (
    <div className="sources">
      <p>
        Источники:{" "}
        {[...new Map(refs.map((s) => [sourceLabel(s), s])).values()].map(
          (s, i) => (
            <span key={sourceLabel(s)}>
              {i > 0 ? "; " : ""}
              {s.kind === "external" && s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {sourceLabel(s)}
                </a>
              ) : (
                sourceLabel(s)
              )}
            </span>
          ),
        )}
      </p>
      {privateSources && (
        <small>Материалы преподавателя — частные PDF; они не размещаются. Номера — страницы PDF.</small>
      )}
    </div>
  );
}

export function FormulaCard({
  id,
  full = false,
  anchor = true,
  inLesson = false,
}: {
  id: string;
  full?: boolean;
  anchor?: boolean;
  inLesson?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const f = publishedFormulaContent().find((x) => x.id === id);
  if (!f) return null;
  const section = !inLesson && full ? getActivePack().registry.sections.find(section => section.formulaIds.includes(f.id)) : undefined;
  const lessonRoute = section ? `learn/${section.lessonId}/${f.id}` : `learn/${f.lessonId}`;
  return (
    <article className="formula-card" id={anchor ? f.id : undefined}>
      <div className="eyebrow">{f.title}</div>
      <MathFormula latex={f.latex} />
      <p>{f.meaning}</p>
      <button
        type="button"
        className="copy-formula"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              `${f.title}\n${f.latex}\n${f.meaning}\nЕдиницы: ${f.units}`,
            );
            setCopyStatus("Скопировано: формула и смысл");
          } catch {
            setCopyStatus(
              "Копирование недоступно; выделите формулу и пояснение.",
            );
          }
        }}
      >
        Скопировать формулу со смыслом
      </button>
      <span role="status">{copyStatus}</span>
      {!full && (
        <Link continuesReference className="text-link" to={`formulas/${f.id}`}>
          Переменные, единицы и ограничения →
        </Link>
      )}
      {full && (
        <>
          <div className="symbol-grid">
            {f.symbols.map((s) => (
              <div key={s.symbol}>
                <b>{s.symbol}</b>
                <span>
                  {s.meaning} · {s.unit}
                </span>
              </div>
            ))}
          </div>
          <p>
            <b>Рамка:</b> {f.framing}
          </p>
          <p>
            <b>Единицы:</b> {f.units}
          </p>
          <ul>
            {f.domain.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <details>
            <summary>Откуда берётся формула</summary>
            {f.derivation.map((d) => (
              <p key={d}>{d}</p>
            ))}
            <p>
              <b>Пример:</b> {f.example}
            </p>
            {f.sanityChecks.map((x) => (
              <p key={x}>Проверка: {x}</p>
            ))}
            {f.alternatives.map((x) => (
              <p key={x}>Другая конвенция: {x}</p>
            ))}
          </details>
          <Sources refs={f.sourceRefs} />
          {!inLesson && <Link continuesReference to={lessonRoute}>
            Разобрать в учебнике <ArrowRight size={14} />
          </Link>}
        </>
      )}
    </article>
  );
}
