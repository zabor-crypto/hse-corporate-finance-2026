import type { Problem, ProblemStage } from "../content/types";
import type { ModulePack } from "../runtime/types";
import { courseCases } from "./course-cases";

function stage(id: string, label: string, expected: number, unit: string, tolerance: number, solution: string): ProblemStage {
  return { id, label, expected, unit, tolerance, solution, hint: "Сверьте исходные данные, дату и единицу.", errorCode: "VALUE", weight: 1 };
}

type Case = Pick<Problem, "id" | "title" | "prompt" | "type" | "lessonId" | "theorySectionId" | "formulaIds" | "solution"> &
  Partial<Pick<Problem, "stages" | "assumptions" | "options" | "correctOptionIds" | "answerFormat" | "reasoning">>;

function exercise(item: Case): Problem {
  return {
    version: "1.0.0", topicId: item.lessonId, difficulty: item.type === "steps" ? "L3" : "L2",
    objective: "Проверьте решение и объясните использованные предпосылки.",
    inputs: [], assumptions: [], stages: [], commonErrors: [], alternativeMethods: [],
    sourceRefs: [{ kind: "original", label: "Авторское условие CFLOS. Данные синтетические.", sourceVersionId: "CFLOS-CONTINUOUS-AUTHOR-V1" }],
    reviewStatus: "CONTENT_REVIEWED", oracleId: `continuous-${item.id}`, ...item,
  };
}

export const continuousCases: readonly Problem[] = [
  exercise({
    id: "T1-CP-02", title: "Условия покупки", type: "numeric", lessonId: "T1-01", theorySectionId: "s2",
    prompt: "Цена покупки 175 тыс. ₽. Первый взнос 45 тыс. ₽ вносится сегодня, остальное финансирует банк по ставке 2% за квартал. Четыре равных платежа приходятся на концы кварталов 2, 3, 4 и 5. Найдите размер одного платежа в тыс. ₽ до сотых.",
    assumptions: ["Договор не содержит комиссий. Проценты начисляются в каждом квартале, в том числе до первого платежа."],
    formulaIds: ["T1-F-ANNUITY"], stages: [
      stage("payment", "Размер платежа", 34.82390960421272, "тыс. ₽", 0.01, "130 = C·(1,02⁻² + 1,02⁻³ + 1,02⁻⁴ + 1,02⁻⁵)."),
    ],
    solution: ["Тело кредита равно 130 тыс. ₽. Проверка на дате 5: долг с процентами 130·1,02⁵ равен сумме четырёх платежей, перенесённых на конец пятого квартала."],
  }),
  exercise({
    id: "T1-CP-03", title: "Изменение остатка", type: "numeric", lessonId: "T1-01", theorySectionId: "s1",
    prompt: "За 36 месяцев стоимость счёта выросла в 1,728 раза без пополнений и изъятий. Какой постоянный годовой темп дал бы тот же результат? Ответ в процентах до сотых.",
    formulaIds: ["T1-F-PV"], stages: [
      stage("growth", "Годовой темп", 20, "%", 0.01, "За три года: (1+g)³=1,728, поэтому 1+g=1,2."),
    ],
    solution: ["Между измерениями три годовых интервала. Проверка: 1,2 × 1,2 × 1,2 = 1,728. Деление суммарного роста на три игнорирует накопление."],
  }),
  exercise({
    id: "T3-CP-01", title: "Две строки отчётности", type: "steps", answerFormat: "free-text", lessonId: "T3-07", theorySectionId: "inventory-payables",
    prompt: "Известны годовая выручка 900 млн ₽ и запасы на конец года 40 млн ₽. Можно ли найти дни хранения DIH по средней базе за 365 дней? Назовите недостающие данные. Приведите условный расчёт или два примера с разным DIH при заданных цифрах.",
    formulaIds: ["dih-days"],
    reasoning: {
      prompt: "Укажите числитель, знаменатель и хотя бы один способ показать неопределённость.",
      rubric: ["Средняя база требует начального запаса.", "Поток в знаменателе: годовая себестоимость, а не выручка.", "Условный расчёт или контрпример совместим с исходными данными."],
      sampleAnswer: "Даже если предположить COGS = 365 млн ₽, начальные запасы 20 и 60 млн ₽ дают средние запасы 30 и 50 млн ₽, то есть DIH 30 или 50 дней. Без предположений о COGS и начале года одного ответа нет.",
    },
    solution: ["Выручка измеряет продажную стоимость, а запасы учтены по себестоимости. Один конечный остаток не задаёт среднюю базу."],
  }),
  exercise({
    id: "T5-CP-01", title: "Рыночные данные компании", type: "steps", lessonId: "T5-02", theorySectionId: "s0",
    prompt: "Обыкновенный капитал стоит на рынке 150 млн ₽, требуемая доходность акционеров 16%. Единственный долг обещает 121 млн ₽ ровно через два года, промежуточных выплат нет. Требуемая доходность долга 10% годовых. Налог 25%, щит доступен полностью. Найдите рыночную стоимость долга в млн ₽, долю долга и WACC в процентах до сотых. В черновике объясните, для какого потока подходит ставка, затем сверьте вывод с разбором.",
    formulaIds: ["T5-F-WACC"], stages: [
      stage("debt", "Рыночная стоимость долга", 100, "млн ₽", 0.01, "121/1,1²=100."),
      stage("weight", "Доля долга", 40, "%", 0.01, "100/(100+150)=40%."),
      stage("wacc", "WACC", 12.6, "%", 0.01, "0,6·16%+0,4·10%·(1−0,25)=12,6%."),
    ],
    solution: ["Ставка для FCFF при сопоставимом риске и принятой структуре капитала. Вклад рыночного капитала 150·0,16=24, вклад долга после налога 100·0,10·0,75=7,5; (24+7,5)/250=12,6%. Щит уже учтён в ставке."],
  }),
];

export function addContinuousPractice(pack: ModulePack): ModulePack {
  const problems = [...continuousCases, ...courseCases].filter(problem => pack.content.lessons.some(lesson => lesson.id === problem.lessonId));
  if (!problems.length) return pack;
  const sourceVersionId = "CFLOS-CONTINUOUS-AUTHOR-V1";
  const nodes = problems.map(problem => {
    if (!pack.registry.lessons.some(lesson => lesson.id === problem.lessonId && lesson.availability === "available") ||
        !problem.formulaIds.every(id => pack.registry.formulas.some(formula => formula.id === id && formula.availability === "available")))
      throw Error(`Не найдена учебная опора ${problem.id}`);
    return {
      id: problem.id, version: problem.version, familyId: problem.id,
      competencyIds: [], sourceVersionIds: [sourceVersionId],
      lessonId: problem.lessonId, difficulty: problem.difficulty, kind: problem.type,
      answerFormat: problem.answerFormat, formulaIds: problem.formulaIds,
      sectionId: `${problem.lessonId}/${problem.theorySectionId}`,
      stageIds: problem.answerFormat === "free-text" ? ["reasoning"] : problem.options ? ["selection"] : problem.stages.map(item => item.id),
      reviewStatus: "PUBLISHED" as const, availability: "available" as const,
    };
  });
  return {
    ...pack,
    content: { ...pack.content, get problems() { return [...pack.content.problems, ...problems]; } },
    registry: {
      ...pack.registry, problems: [...pack.registry.problems, ...nodes],
      sourceVersions: [...pack.registry.sourceVersions, { id: sourceVersionId, version: "1.0.0", label: "Синтетические условия практики CFLOS", visibility: "public", asset: "src/exam/continuous-cases.ts" }],
      families: [...pack.registry.families, ...nodes.map(node => ({
        id: node.familyId, version: node.version, competencyIds: [], sourceVersionIds: [sourceVersionId], problemIds: [node.id],
      }))],
    },
  };
}
