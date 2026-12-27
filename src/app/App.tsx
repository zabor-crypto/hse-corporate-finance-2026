import { courseAliases } from "../exam/course-program";
import { afterStudyStep, coursePracticePosition, courseRoute, studyStep } from "../exam/course-path";
import { ExamContents, ExamFormulaIndex, ExamHome, ExamTopic } from "../views/ExamStudy";
import { diagnosticRoute, fullCourseRoute, practiceRoute, practiceRouteContext, studyPracticeRoute, topicPracticeRoute } from "../pedagogy/practice-route";
import { isSupportContext, isSupportTransition } from "../pedagogy/return-context";
import { StorageStatus } from "../components/StorageStatus";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  getActivePack,
  useActivePack,
  ensureModule,
  activateModule,
  moduleIdFromRoute,
  moduleManifest,
} from "../runtime";
import { useProgress } from "../storage/useProgress";
import { flushPendingDrafts } from "../storage/useEditableDraft";
import { journalReturnContext } from "../storage/draftJournal";
import type { Progress } from "../storage/progress";
import { buildInfo } from "./build";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  Menu,
  NotebookPen,
  Route,
  LayoutDashboard,
  Calculator,
  Clock3,
  X,
} from "lucide-react";
import {
  Link,
  href,
  readingProgress,
  publishedLessonContent,
  publishedProblemContent,
} from "../components/Common";
const StudySheets = lazy(() =>
  import("../views/StudySheets").then(m => ({ default: m.StudySheets })),
);
const Home = lazy(() =>
  import("../views/Home").then((m) => ({ default: m.Home })),
);
const LessonView = lazy(() =>
  import("../views/LessonView").then((m) => ({ default: m.LessonView })),
);
const Practice = lazy(() =>
  import("../views/Practice").then((m) => ({ default: m.Practice })),
);
const Formulas = lazy(() =>
  import("../views/Formulas").then((m) => ({ default: m.Formulas })),
);
const Exam = lazy(() =>
  import("../views/Exam").then((m) => ({ default: m.Exam })),
);
const X20Exam = lazy(() => import("../views/exam/X20Exam"));
const Curriculum = lazy(() =>
  import("../views/Curriculum").then((m) => ({ default: m.Curriculum })),
);
const ProgressView = lazy(() =>
  import("../views/ProgressView").then((m) => ({ default: m.ProgressView })),
);
const RatioLab = lazy(() =>
  import("../views/RatioLab").then((m) => ({ default: m.RatioLab })),
);
export default function App() {
  const {
    data,
    update,
    updateAndSave,
    notice,
    importData,
    raw,
    getCurrent,
    ready,
    recovery,
    recoverPending,
  } = useProgress();
  const [route, setRoute] = useState(location.hash.slice(2) || "home/FINAL");
  const routeRef = useRef(route);
  const initialRoute = useRef(route);
  const initialRestored = useRef(false);
  const referenceHop = useRef<string | null>(null);
  const returnPosition = useRef<{ route: string; y: number; fieldId?: string } | null>(null);
  const [mobile, setMobile] = useState(false);
  const active = useActivePack();
  const [loadError, setLoadError] = useState("");
  const [requestedModule, setRequestedModule] = useState<string | null>(null);
  const [page, routeId, routeSuffix] = route.split("/");
  const alias = page === "practice" ? courseAliases[routeId] : undefined;
  useEffect(() => {
    if (alias) location.replace(href(`practice/${alias}${routeSuffix ? `/${routeSuffix}` : ""}`));
  }, [alias, routeSuffix]);
  const wanted = moduleIdFromRoute(page, routeId, active?.id);
  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    setRequestedModule(null);
    ensureModule(wanted)
      .then(() => {
        if (!cancelled) {
          activateModule(wanted);
          setRequestedModule(wanted);
        }
      })
      .catch((e) => {
        if (!cancelled)
          setLoadError(
            e instanceof Error ? e.message : "Не удалось загрузить модуль",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [wanted]);
  const returnTo = isSupportContext(data.returnContext, route) ? data.returnContext?.route : null;
  const saveReference = useCallback((value: NonNullable<Progress["returnContext"]> | null) => {
    update(p => {
      const previous = p.returnContext ?? null;
      if (!previous && !value) return p;
      journalReturnContext(value, previous);
      return { ...p, returnContext: value };
    });
  }, [update]);
  const clearReturnContext = () => saveReference(null);
  useEffect(() => {
    const restoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const nav = () => {
      const previousFocus = document.activeElement;
      flushPendingDrafts("navigation");
      const nextRoute = location.hash.slice(2) || "home/FINAL";
      const context = getCurrent().returnContext;
      returnPosition.current = context?.route === nextRoute && context.scrollY !== undefined &&
        isSupportContext(context, routeRef.current)
        ? { route: nextRoute, y: context.scrollY, fieldId: context.fieldId }
        : null;
      const continuingReference = referenceHop.current === nextRoute && isSupportContext(context, routeRef.current);
      referenceHop.current = null;
      if (context && continuingReference)
        saveReference({ ...context, targetRoute: nextRoute });
      else if (context && !isSupportTransition(context, routeRef.current, nextRoute))
        saveReference(null);
      const path = getCurrent().learningPath;
      const nextStep = courseRoute(nextRoute);
      const currentStep = path?.step ?? path?.route ?? "";
      const inSequence = nextStep === currentStep || nextStep === afterStudyStep(currentStep)?.route;
      const inReference = continuingReference || isSupportContext(context, nextRoute);
      const afterA = /^practice\/[^/]+\/after-a(?:-study)?$/.test(nextRoute);
      if (fullCourseRoute(nextRoute) || topicPracticeRoute(nextRoute)) {
        update(state => ({ ...state, learningPath: { scenario: "course", route: nextRoute, step: nextRoute,
          scroll: path?.route === nextRoute ? path.scroll ?? 0 : 0 } }));
      } else if (diagnosticRoute(nextRoute)) {
        update(state => ({ ...state, learningPath: { scenario: "diagnostic", route: nextRoute, scroll: 0 } }));
      } else if (path && (path.scenario === "course"
        ? inSequence || inReference || afterA : inReference)) {
        update(state => ({ ...state, learningPath: { ...path, route: nextRoute,
          ...(path.scenario === "course" && inSequence && !inReference ? { step: nextStep } : {}), scroll: 0 } }));
      }
      routeRef.current = nextRoute;
      setRoute(nextRoute);
      setMobile(false);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => {
        // A student may already have focused the new question before this frame.
        if ((location.hash.slice(2) || "home/FINAL") === nextRoute &&
          (document.activeElement === document.body || document.activeElement === previousFocus))
          document.getElementById("main")?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("hashchange", nav);
    return () => {
      window.removeEventListener("hashchange", nav);
      history.scrollRestoration = restoration;
    };
  }, [getCurrent, saveReference, update]);
  useEffect(() => {
    if (!ready || !active || requestedModule !== wanted || alias) return;
    const saved = getCurrent().learningPath;
    if (!initialRestored.current) {
      initialRestored.current = true;
      if (route === initialRoute.current && topicPracticeRoute(route) && saved?.route !== route) {
        update(state => ({ ...state, learningPath: { scenario: "course", route, step: route, scroll: 0 } }));
      }
      if (saved?.route === initialRoute.current && saved.scroll) {
        requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, saved.scroll ?? 0)));
      }
    }
    if (!saved || saved.route !== route) return;
    let timeout: number | undefined;
    const persist = () => {
      if (routeRef.current !== route) return;
      const scroll = window.scrollY;
      update(state => state.learningPath?.route === route && state.learningPath.scroll !== scroll
        ? { ...state, learningPath: { ...state.learningPath, scroll } } : state);
    };
    const onScroll = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(persist, 220);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
    };
  }, [route, ready, active, requestedModule, wanted, getCurrent, update]);
  if (!ready || !active || requestedModule !== wanted || alias)
    return (
      <main id="main" tabIndex={-1}>
        <h1>
          {loadError ? "Модуль не загружен" : "Загрузка учебного модуля…"}
        </h1>
        {loadError && (
          <>
            <p role="alert">{loadError}</p>
            <button onClick={() => location.reload()}>
              Повторить загрузку
            </button>
            <a href="#/home/T3">Открыть доступный модуль</a>
          </>
        )}
      </main>
    );
  const { registry: curriculumRegistry, config } = getActivePack();
  const availableLessons = () =>
    curriculumRegistry.lessons.filter((l) => l.availability === "available");
  const publishedModules = () =>
    curriculumRegistry.modules.filter((m) => m.availability === "available");
  const [section, id, anchor] = route.split("/");
  const x20 = section === "exam" && id === "FINAL" && anchor === "x20";
  const x20Number = route.split("/").slice(3).join("/") || undefined;
  const full = fullCourseRoute(route);
  const practiceContext = practiceRouteContext(anchor);
  const doneLessons = readingProgress(data);
  const visibleLessons = publishedLessonContent();
  const modules = publishedModules().filter(
    (m) => m.reviewStatus === "PUBLISHED",
  );
  const activeLesson = visibleLessons.find((l) => l.id === id);
  const lessonNode = availableLessons().find((l) => l.id === activeLesson?.id);
  const currentModule =
    modules.find((m) => m.id === lessonNode?.moduleId) ?? modules[0];
  const moduleLessons = visibleLessons.filter((l) =>
    currentModule?.lessonIds.includes(l.id),
  );
  const doneModuleLessons = currentModule
    ? readingProgress(data, currentModule.id)
    : 0;
  const firstLesson =
    visibleLessons.find((l) => l.id === config.primaryLessonId) ??
    visibleLessons[0];
  const nav = [
    { to: "home/FINAL", label: "Обзор", icon: LayoutDashboard },
    {
      to: `review/${active.id}`,
      label: "Учебник",
      icon: BookOpen,
    },
    { to: `practice/${active.id}`, label: "Практикум", icon: NotebookPen },
    { to: `exam/${active.id}`, label: active.id === "FINAL" ? "Пробный экзамен" : "Мини-контрольная", icon: Clock3 },
    { to: "ratios", label: "Связи коэффициентов", icon: Route },
    {
      to: `formulas/${active.id}`,
      label: "Формулы и модели",
      icon: Calculator,
    },
    { to: "progress", label: "Мой прогресс", icon: ChartNoAxesCombined },
  ];
  const begin = (scenario: "course" | "diagnostic", route: string) => update(state => ({
    ...state, learningPath: { scenario, route, ...(scenario === "course" ? { step: route } : {}), scroll: 0 },
  }));
  const path = data.learningPath;
  const inCourse = path?.scenario === "course" && !returnTo && courseRoute(route) === (path.step ?? path.route)
    && Boolean(studyStep(courseRoute(route)));
  const afterA = section === "practice" && (anchor === "after-a" || anchor === "after-a-study");
  const newCourseStep = afterA ? afterStudyStep("exam/FINAL/variant-a")
    : inCourse ? afterStudyStep(courseRoute(route)) : null;
  const support = (target: string, mode?: "practice" | "study" | "exam", fieldId?: string) => {
    flushPendingDrafts("navigation");
    saveReference(route.startsWith("practice/") && publishedProblemContent().some(p => p.id === route.split("/")[1])
        ? { route: practiceRoute(routeId, practiceContext, mode === "study"), problemId: routeId, targetRoute: target, scrollY: window.scrollY, ...(fieldId ? { fieldId } : {}) } : null,
    );
    location.hash = href(target);
  };
  return (
    <div className="shell">
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        К содержанию
      </a>
      <button
        className="mobile-menu"
        aria-label={
          mobile
            ? "CF · Learning OS · Закрыть меню"
            : "CF · Learning OS · Открыть меню"
        }
        aria-expanded={mobile}
        aria-controls="course-navigation"
        onClick={() => setMobile(!mobile)}
      >
        {mobile ? <X /> : <Menu />}
        <span>CF · Learning OS</span>
      </button>
      <aside
        id="course-navigation"
        onClickCapture={event => { if (event.target instanceof Element && event.target.closest("a")) clearReturnContext(); }}
        className={`sidebar ${mobile ? "is-open" : ""}`}
      >
        <Link to="home/FINAL" className="brand" onClick={clearReturnContext}>
          <span className="brand-mark">
            cf<span>↗</span>
          </span>
          <span>
            Corporate Finance<small>LEARNING OS / 2026</small>
          </span>
        </Link>
        <div className="course-label">ВАШЕ УЧЕБНОЕ ПРОСТРАНСТВО</div>
        <nav aria-label="Основная навигация">
          {nav.map((n) => (
            <Link
              key={n.to}
              onClick={clearReturnContext}
              to={n.to}
              className={`nav-item ${section === n.to.split("/")[0] ? "active" : ""}`}
            >
              <n.icon size={19} />
              {n.label}
              {n.to === "exam" && <span className="nav-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-course">
          <div className="eyebrow">ТЕКУЩИЙ РАЗДЕЛ</div>
          <strong>{currentModule?.title ?? "Программа обучения"}</strong>
          <p>Доступные учебные разделы</p>
          <div className="bar">
            <span
              style={{
                width: `${moduleLessons.length ? (doneModuleLessons / moduleLessons.length) * 100 : 0}%`,
              }}
            />
          </div>
          <small>
            {doneModuleLessons} из {moduleLessons.length} доступных разделов
            прочитано
          </small>
          {modules.map((module) => {
            const entry = visibleLessons.find((l) =>
              module.lessonIds.includes(l.id),
            );
            return entry && modules.length > 1 ? (
              <Link key={module.id} to={`learn/${entry.id}`}>
                {module.title}
              </Link>
            ) : null;
          })}
          {moduleManifest
            .filter((m) => m.id !== active.id)
            .map((m) => (
              <Link key={m.id} to={`home/${m.id}`}>
                {m.title}
              </Link>
            ))}
          <Link to="curriculum">
            Вся программа <ArrowRight size={14} />
          </Link>
        </div>
        <div className="sidebar-bottom">
          <span className="avatar">М</span>
          <div>
            Моё обучение<small>Прогресс на этом устройстве</small>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div>
            {curriculumRegistry.course.title} <ChevronRight size={14} />
            <strong>{currentModule?.id ?? "Учебная программа"}</strong>
          </div>
          <span className="local-badge">
            <span /> Учебная версия · {buildInfo.version}
          </span>
        </header>
        <main id="main" tabIndex={-1} data-learning-route={route} onClickCapture={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const link = event.target instanceof Element ? event.target.closest("a[data-continues-reference]") : null;
          const target = link?.getAttribute("href")?.slice(2);
          if (target && (/^(review|learn|formulas)\//.test(target) || /^sheets\/FINAL\/sheet-[1-3]$/.test(target)) && target !== route
            && isSupportContext(getCurrent().returnContext, route)) referenceHop.current = target;
        }}>
          <StorageStatus notice={notice} />
          {recovery && (
            <button
              onClick={() => {
                flushPendingDrafts("blur");
                void recoverPending().catch(() => {});
              }}
            >
              Восстановить найденный черновик явно
            </button>
          )}
          {returnTo && (
            <>
              <button
                className="return-link"
                onClick={() => {
                  location.hash = href(returnTo);
                }}
              >
                <ArrowLeft size={16} />{" "}
                {returnTo === "exam/FINAL/variant-a"
                  ? "К результату варианта A"
                  : returnTo.startsWith("practice/")
                    ? "К заданию · продолжить с черновиком"
                    : returnTo.startsWith("exam")
                      ? "К результату контрольной"
                      : "Вернуться к предыдущему разделу"}
              </button>
              {returnTo === "exam/FINAL/variant-a" && <Link className="return-link" to="exam/FINAL/variant-b">К пробнику B</Link>}
            </>
          )}
          <Suspense fallback={<p role="status">Загрузка страницы…</p>}>
            {section === "home" && (
              active.id === "FINAL" ? <ExamHome data={data} anchor={anchor} begin={begin} /> : <Home data={data} doneLessons={doneLessons} />
            )}
            {section === "review" && (id === "FINAL" ? <ExamContents /> : <ExamTopic id={id} anchor={full ? undefined : anchor} course={inCourse} full={full} data={data} />)}
            {section === "learn" && (
              <LessonView
                key={id}
                id={id ?? firstLesson?.id ?? ""}
                anchor={full ? undefined : anchor}
                data={data}
                update={update}
                course={inCourse}
                full={full}
              />
            )}
            {(section === "practice" || section === "catalog") && (
              <Practice
                key={(id ?? "catalogue") + (anchor ? `/${anchor}` : "")}
                initialMode={studyPracticeRoute(anchor) ? "study" : "practice"}
                context={practiceContext}
                id={id}
                data={data}
                update={update}
                support={support}
                saveUpdate={updateAndSave}
                returnScroll={returnPosition.current?.route === route ? returnPosition.current.y : undefined}
                courseNext={newCourseStep}
                coursePosition={inCourse ? coursePracticePosition(courseRoute(route)) : undefined}
                afterA={afterA}
                returnField={returnPosition.current?.route === route ? returnPosition.current.fieldId : undefined}
                {...{ catalog: section === "catalog", getCurrent }}
              />
            )}
            {x20 && <X20Exam
              key={route}
              number={x20Number}
              data={data}
              update={update}
              getCurrent={getCurrent}
              saveUpdate={updateAndSave}
              returnScroll={returnPosition.current?.route === route ? returnPosition.current.y : undefined}
            />}
            {section === "exam" && !x20 && (
              <Exam
                key={active.id + (anchor ? `/${anchor}` : "") + (full ? "/full" : "")}
                diagnostic={anchor === "diagnostic"}
                courseCheck={anchor === "course-check"}
                fullCourse={full}
                returnScroll={returnPosition.current?.route === route ? returnPosition.current.y : undefined}
                shortCourse={inCourse}
                comprehensive={anchor === "comprehensive"}
                preferredVariant={anchor === "variant-a" ? "a" : anchor === "variant-b" ? "b" : undefined}
                data={data}
                update={update}
                {...{ getCurrent }}
                saveUpdate={updateAndSave}
              />
            )}
            {section === "formulas" && (
              !active.content.formulas.length && (!id || id === active.id)
                ? <ExamFormulaIndex id={active.id} />
                : <Formulas
                id={id === active.id ? undefined : id}
                support={support}
              />
            )}
            {section === "sheets" && <StudySheets anchor={anchor}/> }
            {section === "curriculum" && <Curriculum />}
            {section === "ratios" && <RatioLab />}
            {section === "progress" && (
              <ProgressView
                data={data}
                update={update}
                raw={raw}
                onImport={importData}
                getCurrent={getCurrent}
              />
            )}
            {![
              "home",
              "learn",
              "review",
              "practice",
              "catalog",
              "exam",
              "formulas",
              "curriculum",
              "sheets",
              "ratios",
              "progress",
            ].includes(section) && (
              <div className="panel">
                <h1>Страница не найдена</h1>
                <Link to="home">К обзору</Link>
              </div>
            )}
            {newCourseStep && (section === "learn" || section === "review") && <p><Link className="button" to={newCourseStep.route} courseNext>
              {newCourseStep.label}
            </Link></p>}
          </Suspense>
          <footer>
            <span data-testid="build-version" title={buildInfo.commit}>
              v{buildInfo.version} Beta · {buildInfo.commit.slice(0, 8)}
              {buildInfo.sourceKind === "review-handoff"
                ? " · review-комплект"
                : buildInfo.dirty
                  ? " · рабочие изменения"
                  : ""}
            </span>
            Corporate Finance Learning OS{" "}
            <a
              className="text-link"
              href="https://github.com/zabor-crypto/hse-corporate-finance-2026/blob/main/LICENSE-CODE"
              target="_blank"
              rel="noreferrer"
            >
              Код · MIT
            </a>
            <a
              className="text-link"
              href="https://github.com/zabor-crypto/hse-corporate-finance-2026/blob/main/LICENSE-CONTENT"
              target="_blank"
              rel="noreferrer"
            >
              Текст · CC BY 4.0
            </a>
            <span>
              Независимый учебный проект · не официальный продукт НИУ ВШЭ
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
