import { content as t3Content, teachingPaths } from "../../src/runtime/t3-data";
import { content as t4Content } from "../../src/runtime/t4-data";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";
import final from "../../src/runtime/final-pack";
import { examTopics, isExamReserve } from "../../src/exam/coverage";
import { readyT123Sections } from "../../src/exam/ready-t123-theory";
import { readyT456Sections } from "../../src/exam/ready-t456-theory";
import { investmentSupplements } from "../../src/content/textbook/investment-supplements";
import type { ModulePack } from "../../src/runtime/types";
import { expect, type Page } from "@playwright/test";

type RoutePack = Pick<ModulePack, "id" | "content"> & {
  config: Pick<ModulePack["config"], "teachingPaths">;
};

/** Resolve only IDs and anchors present in the shipped packs and teaching extensions. */
export const coursePacks: RoutePack[] = [
  t1, t2,
  { id: "T3", content: t3Content, config: { teachingPaths } },
  { id: "T4", content: t4Content, config: {} },
  t5, t6, final,
];

const supplements = [investmentSupplements, readyT123Sections, readyT456Sections];

export function courseTargetExists(href: string) {
  const [page, id, anchor, extra] = href.slice(2).split("/");
  if (extra) return false;
  const module = coursePacks.find(pack => pack.id === id);
  switch (page) {
    case "learn":
      return coursePacks.some(pack => pack.content.lessons.some(lesson => {
        if (lesson.id !== id) return false;
        const path = pack.config.teachingPaths?.[id];
        return !anchor || lesson.sections.some(section => section.id === anchor || section.formulaIds?.includes(anchor))
          || supplements.some(map => map[id]?.some(section => section.id === anchor))
          || !!(path && (anchor === `reference-${id}` || path.units.some(unit => `path-${unit.id}` === anchor)));
      }));
    case "formulas":
      return !anchor && (!id || !!module || coursePacks.some(pack => pack.content.formulas.some(formula => formula.id === id)));
    case "practice":
      return (!anchor || anchor === "study") && (!id || !!module || coursePacks.some(pack => pack.content.problems.some(problem => problem.id === id)));
    case "exam":
      return (!id || !!module) && (!anchor || id === "FINAL" && ["diagnostic", "variant-a", "variant-b"].includes(anchor));
    case "home":
      return (!anchor || id === "FINAL" && anchor === "weak") && (!id || !!module);
    case "catalog":
    case "curriculum":
      return !anchor && (!id || !!module);
    case "review":
      return (id === "FINAL" && !anchor) || examTopics.some(topic => topic.id === id && (!anchor || topic.skills.some(skill => skill.id === anchor)));
    case "sheets":
      return id === "FINAL" && (!anchor || /^(sheet-)[123]$/.test(anchor));
    case "ratios":
    case "progress":
      return !id;
    default:
      return false;
  }
}

export async function assertCourseTarget(page: Page, path: string) {
  const normalized = path.startsWith("#/") ? path : `#/${path.replace(/^\/+/, "")}`;
  expect(courseTargetExists(normalized), `Unknown course target ${normalized}`).toBe(true);
  const [kind, id, anchor] = normalized.slice(2).split("/");
  let pack = coursePacks.find(p => p.id === id) ?? coursePacks.find(p =>
    p.content.lessons.some(lesson => lesson.id === id) ||
    p.content.problems.some(problem => problem.id === id) ||
    p.content.formulas.some(formula => formula.id === id),
  );
  if (!pack && ["exam", "practice", "ratios"].includes(kind)) pack = coursePacks.find(p => p.id === "T3");
  if (pack) await expect(page.locator(".topbar strong")).toHaveText(pack.id);

  const heading = page.locator("main h1");
  if (kind === "learn") {
    const lesson = pack!.content.lessons.find(item => item.id === id)!;
    await expect(heading).toHaveText(lesson.title);
    if (anchor) await expect(page.locator(`main [id="${anchor}"]`)).toHaveCount(1);
    return;
  }

  if (kind === "practice" && id && !coursePacks.some(p => p.id === id)) {
    if (isExamReserve(id)) {
      await expect(heading).toHaveText("Экзаменационные задания");
      return;
    }
    const problem = pack!.content.problems.find(item => item.id === id)!;
    await expect(page.locator(".problem-prompt")).toHaveText(anchor ? problem.prompt : problem.independent?.prompt ?? problem.prompt);
    return;
  }

  if (kind === "formulas") {
    if (!pack) {
      await expect(heading).toHaveText(/^(За формулой — смысл\.|Формулы и условия применения)$/);
      const current = await page.locator(".topbar strong").textContent();
      pack = coursePacks.find(p => p.id === current);
    }
    if (pack?.id === "FINAL") await expect(heading).toHaveText("Формулы и условия применения");
    else {
      await expect(heading).toHaveText("За формулой — смысл.");
      await expect(page.locator(".formula-card")).toHaveCount(
        id && !coursePacks.some(p => p.id === id) ? 1 : pack!.content.formulas.length,
      );
    }
    return;
  }

  if (kind === "home") {
    await expect(heading).toHaveText(id && id !== "FINAL"
      ? /^От вопроса бизнеса\s*к обоснованному решению\.$/
      : "Подготовка к экзамену 28 декабря");
    return;
  }

  if (kind === "exam") {
    await expect(heading).toHaveText(
      /^(Соберите всё вместе\.|Сохранена контрольная другой темы|Задания обновились|Числа и выбор вариантов: \d+%|Задание \d+|Выберите пробный экзамен|Короткая диагностика|Сохранена другая экзаменационная сессия)$/,
    );
    return;
  }

  const titles: Record<string, string> = {
    curriculum: "Большая картина.",
    practice: id === "FINAL" ? "Смешанная тренировка" : "Выберите один следующий шаг.",
    catalog: id === "FINAL" ? "Смешанная тренировка" : "Понимание в действии.",
    progress: "Каждая ошибка — следующий шаг.",
    ratios: "Как связаны коэффициенты",
    sheets: "Рабочие листы A4",
  };
  const title = kind === "review" ? id === "FINAL" ? "Оглавление учебника" : examTopics.find(topic => topic.id === id)?.title : titles[kind];
  if (title) await expect(heading).toHaveText(title);
  else await expect(heading).toBeVisible();
}
