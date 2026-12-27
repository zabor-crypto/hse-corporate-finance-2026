import t3 from "../../src/runtime/t3-pack";
import t4 from "../../src/runtime/t4-pack";
import t1 from "../../src/runtime/t1-pack";
import t2 from "../../src/runtime/t2-pack";
import t5 from "../../src/runtime/t5-pack";
import t6 from "../../src/runtime/t6-pack";
import final from "../../src/runtime/final-pack";
import { courseAliases } from "../../src/exam/course-program";
import { examTopics, isExamReserve } from "../../src/exam/coverage";
import { readyT123Sections } from "../../src/exam/ready-t123-theory";
import { readyT456Sections } from "../../src/exam/ready-t456-theory";
import { investmentSupplements } from "../../src/content/textbook/investment-supplements";
import { practiceRoute, practiceRouteContext, studyPracticeRoute } from "../../src/pedagogy/practice-route";
import type { ModulePack } from "../../src/runtime/types";
import { expect, type Page } from "@playwright/test";

/** Resolve only IDs and anchors present in the shipped packs and teaching extensions. */
export const coursePacks: ModulePack[] = [t1, t2, t3, t4, t5, t6, final];

const supplements = [investmentSupplements, readyT123Sections, readyT456Sections];

export function courseTargetExists(href: string) {
  if (href.startsWith("#/exam/FINAL/x20")) {
    return /^#\/exam\/FINAL\/x20(?:\/(?:0[1-9]|10))?$/.test(href);
  }
  const [page, rawId, anchor, extra, overflow] = href.slice(2).split("/");
  if (overflow || (extra && !(page === "exam" && /^T[1-6]$/.test(rawId) && anchor === "course-check" && extra === "full"))) return false;
  const id = page === "practice" ? courseAliases[rawId] ?? rawId : rawId;
  const module = coursePacks.find(pack => pack.id === id);
  switch (page) {
    case "learn":
      return coursePacks.some(pack => pack.content.lessons.some(lesson => {
        if (lesson.id !== id) return false;
        const path = pack.config.teachingPaths?.[id];
        return !anchor || anchor === "full" || lesson.sections.some(section => section.id === anchor || section.formulaIds?.includes(anchor))
          || supplements.some(map => map[id]?.some(section => section.id === anchor))
          || !!(path && (anchor === `reference-${id}` || path.units.some(unit => `path-${unit.id}` === anchor)));
      }));
    case "formulas":
      return !anchor && (!id || !!module || coursePacks.some(pack => pack.content.formulas.some(formula => formula.id === id)));
    case "practice":
      return ((!id || !!module) && !anchor) || Boolean(id &&
        practiceRoute(id, practiceRouteContext(anchor), studyPracticeRoute(anchor)) ===
          (`practice/${id}${anchor ? `/${anchor}` : ""}`) &&
        coursePacks.some(pack => pack.content.problems.some(problem => problem.id === id)));
    case "exam":
      return (!id || !!module) && (!anchor ||
        (id === "FINAL" ? ["diagnostic", "comprehensive", "variant-a", "variant-b"].includes(anchor) : !!module && anchor === "course-check"));
    case "home":
      return (!anchor || id === "FINAL" && anchor === "weak") && (!id || !!module);
    case "catalog":
    case "curriculum":
      return !anchor && (!id || !!module);
    case "review":
      return (id === "FINAL" && !anchor) || examTopics.some(topic => topic.id === id && (!anchor || anchor === "full" || topic.skills.some(skill => skill.id === anchor)));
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
  const [kind, rawId, anchor, extra] = normalized.slice(2).split("/");
  const id = kind === "practice" ? courseAliases[rawId] ?? rawId : rawId;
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
    if (anchor && anchor !== "full") await expect(page.locator(`main [id="${anchor}"]`)).toHaveCount(1);
    return;
  }

  if (kind === "practice" && id && !coursePacks.some(p => p.id === id)) {
    if (isExamReserve(id)) {
      await expect(heading).toHaveText("Экзаменационные задания");
      return;
    }
    const problem = pack!.content.problems.find(item => item.id === id)!;
    await expect(page.locator(".problem-prompt")).toHaveText(studyPracticeRoute(anchor) ? problem.prompt : problem.independent?.prompt ?? problem.prompt);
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
    if (id === "FINAL" && anchor === "x20") {
      if (extra) {
        await expect(heading).toHaveText(new RegExp(`^Вариант ${extra}( · (разбор|сдача работы))?$`));
      } else {
        await expect(heading).toHaveText("Экзаменационные варианты");
        for (let index = 1; index <= 10; index++) {
          const number = String(index).padStart(2, "0");
          await expect(page.locator(`main a[href="#/exam/FINAL/x20/${number}"]`).first()).toBeVisible();
        }
      }
      return;
    }
    await expect(heading).toHaveText(
      /^(Тренировочные работы|Сохранена контрольная другой темы|Задания обновились|Числа и выбор вариантов: \d+%|Задание \d+|Выберите пробный экзамен|Короткая диагностика|Сохранена другая экзаменационная сессия|Проверка по теме|Комплексная проверка|Пробный экзамен [AB].*)$/,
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
