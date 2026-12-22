import { courseTargetExists, assertCourseTarget } from "./course-targets";
import { readProgress, waitForLoadedHeading } from "./helpers";
import { test, expect, chromium, webkit, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { lessons, formulas, problems, seminarMap } from "../../src/content";
const base =
  process.env.CFLOS_UX_BASE_URL ??
  "http://127.0.0.1:5182/hse-corporate-finance-2026/";
const widths = [320, 375, 390, 768, 1024, 1440, 1920];
async function visit(page: Page, route: string) {
  await page.goto(`${base}#/${route}`);
  await assertCourseTarget(page, route);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}
const validRoute = courseTargetExists;
for (const engine of ["chromium", "webkit"] as const) {
  for (const width of widths) {
    test(`C3 UX ${engine} ${width}: reading, navigation, accessibility`, async ({}, info) => {
      test.skip(
        Boolean(info.project.name) && info.project.name !== "desktop-1440",
        "Own isolated two-engine matrix runs once, independent of configured mobile duplication",
      );
      test.setTimeout(150_000);
      const browser = await (engine === "chromium" ? chromium : webkit).launch(
        // A manual WebKit launch must override the Chromium project's executable.
        engine === "webkit" ? { executablePath: webkit.executablePath() } : {},
      );
      const touch = engine === "webkit" && width <= 600;
      const context = await browser.newContext({
        viewport: { width, height: 1000 },
        reducedMotion: "reduce",
        ...(touch ? { isMobile: true, hasTouch: true } : {}),
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400 && r.url().startsWith(base))
          errors.push(`${r.status()} ${r.url()}`);
      });
      const observed = new Set<string>();
      try {
        for (const route of [
          "home/T3",
          "curriculum",
          `learn/${lessons.find((l) => l.id === "T3-07")?.id ?? lessons[0].id}`,
          "formulas",
          "practice",
          "exam",
          "ratios",
          "progress",
        ]) {
          await visit(page, route);
          await fits(page);
          if (route === "home/T3") {
            const column = await page.locator(".hero-content").boundingBox();
            expect(column?.width).toBeGreaterThanOrEqual(180);
          }
          for (const href of await page
            .locator('a[href^="#/"]')
            .evaluateAll((nodes) =>
              nodes.map((n) => n.getAttribute("href")!),
            )) {
            expect(validRoute(href), `Missing target ${href} on ${route}`).toBe(
              true,
            );
            observed.add(href);
          }
          if (["home/T3", "curriculum"].includes(route)) {
            const axe = await new AxeBuilder({ page })
              .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
              .analyze();
            expect(axe.violations).toEqual([]);
          }
          if (
            ["home/T3", "curriculum"].includes(route) ||
            route.startsWith("learn/")
          ) {
            await page.evaluate(async () => {
              window.scrollTo(0, 0);
              await document.fonts.ready;
            });
            const documentSize = await page.evaluate(() => ({
              width: Math.max(document.documentElement.scrollWidth, innerWidth),
              height: Math.max(
                document.documentElement.scrollHeight,
                innerHeight,
              ),
            }));
            // WebKit cannot encode a PNG dimension above 32767 CSS pixels.
            // Keep every route/assertion; record when evidence captures only the viewport.
            const fullPage =
              documentSize.width < 32700 && documentSize.height < 32700;
            await info.attach(`capture-scope-${route.split("/")[0]}`, {
              body: JSON.stringify({
                route,
                viewportWidth: width,
                documentSize,
                fullPage,
                captureScope: fullPage ? "full-page" : "viewport",
                safeDimensionLimit: 32700,
              }),
              contentType: "application/json",
            });
            await page.screenshot({
              path: info.outputPath(
                `${engine}-${width}-${route.split("/")[0]}.png`,
              ),
              fullPage,
              scale: "css",
              animations: "disabled",
            });
          }
        }
        await visit(page, "curriculum");
        await expect(page.locator(".competency-card")).toHaveCount(
          seminarMap.length,
        );
        await expect(page.locator("main")).not.toContainText("MVP");
        const firstLesson = page.locator(".curriculum-list").first()
          .getByRole("link", { name: "Изучить раздел" }).first();
        if (touch) await firstLesson.tap();
        else await firstLesson.click();
        await expect(page.locator("main h1")).toHaveText(lessons[0].title);
        if (width <= 600) {
          const menu = page.getByRole("button", { name: /Открыть меню/ });
          if (touch) await menu.tap();
          else await menu.click();
          await expect(
            page.getByRole("button", { name: /Закрыть меню/ }),
          ).toHaveAttribute("aria-expanded", "true");
        }
        const progressLink = page.getByRole("navigation")
          .getByRole("link", { name: "Мой прогресс", exact: true });
        if (touch) await progressLink.tap();
        else await progressLink.click();
        await expect(page.locator("main h1")).toHaveText(
          "Каждая ошибка — следующий шаг.",
        );
        await visit(page, "home/T3");
        // Establish an explicit starting point, then exercise the actual skip-link keyboard action.
        // WebKit follows the host's tab-to-links preference; that preference is not a product defect.
        await page.locator(".skip").focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("main")).toBeFocused();
        expect(
          await page.evaluate(
            () => matchMedia("(prefers-reduced-motion: reduce)").matches,
          ),
        ).toBe(true);
        // Exhaustive actual route traversal at two representative widths; other widths validate every discovered target.
        if ([390, 1440].includes(width))
          for (const href of observed) {
            await page.goto(`${base}${href}`);
            await assertCourseTarget(page, href);
            await expect(page.locator("main h1")).not.toHaveText(
              "Страница не найдена",
            );
          }
        expect(errors).toEqual([]);
        await info.attach("navigation-crawl", {
          body: JSON.stringify(
            {
              engine,
              width,
              visited: [...observed],
              actualTraversal: [390, 1440].includes(width),
              errors,
            },
            null,
            2,
          ),
          contentType: "application/json",
        });
      } finally {
        await context.close();
        await browser.close();
      }
    });
  }
}

for (const engine of ["chromium", "webkit"] as const) {
  test(`C3 saved question and portable progress ${engine}`, async ({}, info) => {
    test.skip(
      Boolean(info.project.name) && info.project.name !== "desktop-1440",
      "Own engine matrix runs once",
    );
    const browser = await (engine === "chromium" ? chromium : webkit).launch(
      engine === "webkit" ? { executablePath: webkit.executablePath() } : {},
    );
    const context = await browser.newContext({
      viewport: { width: 390, height: 1000 },
      isMobile: true,
      hasTouch: true,
    });
    const p = problems.find((p) => p.id === "T3-Q06")!;
    const stage = p.stages[0];
    const key = "cflos.progress.v1";
    const errors: string[] = [];
    try {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${base}#/practice/${p.id}`);
      await expect(page.locator("main h1")).toHaveText(p.title);
      const field = page.locator(`[id="${p.id}-${stage.id}"]`);
      await field.fill(String(stage.expected));
      await page
        .getByLabel(`Единица ответа: ${stage.label}`, { exact: true })
        .selectOption("million-rub");
      await page
        .getByRole("button", {
          name: "Показать опоры · отметить использование помощи",
        })
        .tap();
      await page
        .getByRole("button", { name: "Открыть учебный раздел" })
        .tap();
      await expect(page.locator("main h1")).toHaveText(
        lessons.find((l) => l.id === p.lessonId)!.title,
      );
      await page
        .getByRole("button", { name: "К заданию · продолжить с черновиком" })
        .tap();
      await expect(page.locator("main h1")).toHaveText(p.title);
      await expect(page.locator(`[id="${p.id}-${stage.id}"]`)).toHaveValue(
        String(stage.expected),
      );
      await expect(
        page.getByLabel(`Единица ответа: ${stage.label}`, { exact: true }),
      ).toHaveValue("million-rub");
      await page.reload();
      await expect(page.locator(`[id="${p.id}-${stage.id}"]`)).toHaveValue(
        String(stage.expected),
      );
      await page.getByRole("button", { name: "Проверить ответ" }).tap();
      await expect
        .poll(() => readProgress(page).then((p) => p?.answers.at(-1)?.score))
        .toBe(1);
      await visit(page, "progress");
      const event = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Экспорт JSON", exact: true })
        .tap();
      const download = await event;
      const exportPath = info.outputPath(`${engine}-synthetic-progress.json`);
      await download.saveAs(exportPath);
      await info.attach("synthetic-progress-export", {
        path: exportPath,
        contentType: "application/json",
      });
      const importedContext = await browser.newContext({
        viewport: { width: 390, height: 1000 },
        isMobile: true,
        hasTouch: true,
      });
      try {
        const imported = await importedContext.newPage();
        imported.on("pageerror", (e) => errors.push(e.message));
        await imported.goto(`${base}#/progress`);
        await imported
          .getByLabel("Импорт прогресса", { exact: true })
          .setInputFiles(exportPath);
        await expect(
          imported
            .getByRole("status")
            .filter({ hasText: "Копия импортирована" }),
        ).toBeVisible();
        const restored = (await readProgress(imported))!;
        expect(restored.answers.at(-1)!.problemId).toBe(p.id);
        expect(restored.answers.at(-1)!.score).toBe(1);
        const bytes = await imported.evaluate(
          (key) => localStorage.getItem(key),
          key,
        );
        await imported
          .getByLabel("Импорт прогресса", { exact: true })
          .setInputFiles({
            name: "synthetic-corrupt.json",
            mimeType: "application/json",
            buffer: Buffer.from('{"broken":'),
          });
        await expect(imported.getByRole("status")).not.toContainText(
          "Копия импортирована",
        );
        await expect
          .poll(() =>
            imported.evaluate((key) => localStorage.getItem(key), key),
          )
          .toBe(bytes);
        await imported.reload();
        expect((await readProgress(imported))!.answers.at(-1)!.score).toBe(1);
        await fits(imported);
      } finally {
        await importedContext.close();
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
      await browser.close();
    }
  });
}
