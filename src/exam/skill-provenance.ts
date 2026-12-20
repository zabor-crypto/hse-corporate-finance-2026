import { examSkills } from "./coverage";

type SourceStatus = "source-confirmed" | "author-extension" | "needs-confirmation";
type SkillProvenance = {
  source: string;
  status: SourceStatus;
  requires: readonly string[];
  diagnostic: string;
  example?: string;
};

const lecture = (pages: string) => `Курс корпоративных финансов, физические страницы PDF ${pages}`;

const provenance: Record<string, SkillProvenance> = {
  tsr: {
    source: "Авторский пример владения и выплаты акционеру.", status: "author-extension", requires: ["dates"], example: "T2-02/s0",
    diagnostic: "Разделите изменение цены и денежную выплату. Для обоих компонентов используйте цену входа.",
  },
  choices: {
    source: "Авторский пример о риске альтернативы, стимулах руководителя и публичной информации.",
    status: "author-extension", requires: [], example: "T1-01/s0",
    diagnostic: "Сопоставьте доходность проекта с альтернативой того же риска и срока.",
  },
  "share-classes": {
    source: "Авторский пример оценки двух классов акций.", status: "author-extension", requires: [], example: "T2-02/s0",
    diagnostic: "Оцените каждый класс отдельно. Доля свободного обращения не меняет число выпущенных акций в обращении.",
  },
  "bank-balance": {
    source: "Авторский баланс банка и сценарий оттока депозитов.", status: "author-extension", requires: ["statements"], example: "T3-01/balance-and-cash",
    diagnostic: "Различите право банка на платежи от заёмщика и обязательство вернуть депозит.",
  },
  inflation: {
    source: "Авторские примеры полной индексации и фиксированных номинальных расходов.", status: "author-extension", requires: ["rates", "npv", "irr"], example: "T4-05/inflation-financing",
    diagnostic: "Проверьте, можно ли вынести один множитель инфляции из всего чистого потока.",
  },
  "revenue-target": {
    source: "Авторская проверка порога выручки через приведённый операционный поток.", status: "author-extension", requires: ["break-even"], example: "T5-01/s1",
    diagnostic: "Найдите требуемый денежный поток, затем решите уравнение для выручки после учёта налога.",
  },
  lease: {
    source: "Авторское сравнение лизинга и покупки на одинаковом горизонте.", status: "author-extension", requires: ["dates", "flows"], example: "T5-03/s1",
    diagnostic: "Приведите сопоставимые посленалоговые затраты на одну дату и включите остаточную стоимость.",
  },
  "growth-value": {
    source: "Авторская проверка добавочной стоимости от новых вложений.", status: "author-extension", requires: ["npv", "wacc"], example: "T6-01/s0",
    diagnostic: "Сравните доходность новых вложений с ценой капитала для их риска.",
  },
  rates: {
    source: lecture("14–15 и 21–23"), status: "source-confirmed", requires: [],
    diagnostic: "Проверьте частоту начисления и период, за который выражена ставка.",
    example: "T1-01/s3",
  },
  dates: {
    source: lecture("10–15"), status: "source-confirmed", requires: ["rates"],
    diagnostic: "Приведите потоки к одной дате и отдельно поставьте первый платёж.",
    example: "T1-01/exam-dated-balance",
  },
  bonds: {
    source: lecture("17–25"), status: "source-confirmed", requires: ["dates"],
    diagnostic: "Сопоставьте купонную ставку, ставку для оценки и остаток платежей после продажи.",
    example: "T2-01/exam-bond-sale",
  },
  credit: {
    source: `${lecture("17–25 и 41")}. Сопоставление YTM и однолетнего ожидания в данном условии авторское.`,
    status: "author-extension", requires: ["bonds"],
    diagnostic: "Сначала выпишите весь платёж в каждом исходе, затем взвесьте фактические суммы.",
    example: "T2-01/exam-debt-expected",
  },
  ddm: {
    source: lecture("26–32"), status: "source-confirmed", requires: ["dates"],
    diagnostic: "Укажите дату следующего дивиденда и проверьте превышение rE над ростом.",
    example: "T2-02/exam-ddm-inverse",
  },
  pvgo: {
    source: `${lecture("27–32")}. Выделение стоимости роста в авторском примере.`,
    status: "author-extension", requires: ["ddm"],
    diagnostic: "Проверьте прибыль и дивиденды при сравнении роста с политикой без реинвестиций.",
    example: "T2-02/s2",
  },
  capm: {
    source: lecture("39–41 и 57–62"), status: "source-confirmed", requires: ["rates"],
    diagnostic: "Проверьте, дана премия рынка или полная доходность. Не подставляйте σ вместо β.",
    example: "T2-03/exam-scenario-beta",
  },
  portfolio: {
    source: lecture("39–45 и 53–61"), status: "source-confirmed", requires: ["capm"],
    diagnostic: "Дисперсию считайте с ковариациями, а при сценариях учитывайте их вероятности.",
    example: "T2-03/exam-scenario-beta",
  },
  statements: {
    source: lecture("65–72"), status: "source-confirmed", requires: [],
    diagnostic: "Сверьте классификацию затрат и отделите амортизацию и проценты от уровня EBITDA.",
  },
  nwc: {
    source: lecture("68 и 83–87"), status: "source-confirmed", requires: ["statements"],
    diagnostic: "Для запасов используйте себестоимость, для AR продажи в кредит. Рост операционного NWC уменьшает денежный поток.",
  },
  fcf: {
    source: `${lecture("70–73 и 145–147")}. Семинар 3, карта 3.1–3.9.`,
    status: "source-confirmed", requires: ["statements", "nwc"],
    diagnostic: "Выберите получателя потока и проверьте, где отражены проценты после налога и чистый долг.",
  },
  roa: {
    source: lecture("77–81 и 90–91"), status: "source-confirmed", requires: ["statements"],
    diagnostic: "Обоснуйте NI, EBIT или NOPAT в числителе и согласуйте базу капитала с датой.",
  },
  ratio: {
    source: lecture("77–90"), status: "source-confirmed", requires: ["statements", "nwc"],
    diagnostic: "Отделите достаточность оборотных средств от покрытия процентов. Проверьте базу ROE.",
  },
  variance: {
    source: lecture("92–96"), status: "source-confirmed", requires: ["statements"],
    diagnostic: "Проверьте полную сверку сумма эффектов = факт минус план, а также порядок подстановки.",
  },
  flows: {
    source: `${lecture("98–103")}. Семинар 4, построение приростных потоков.`,
    status: "source-confirmed", requires: ["dates", "fcf"],
    diagnostic: "Расположите инвестиции, изменения NWC, налоговую амортизацию и выбытие на своих датах.",
    example: "T4-01/incremental-flow",
  },
  npv: {
    source: lecture("103–105 и 113"), status: "source-confirmed", requires: ["flows"],
    diagnostic: "Проверьте последний явный платёж и первый платёж хвоста. Для валового PI не сальдируйте потоки одной даты.",
    example: "T4-02/tail-and-payback",
  },
  irr: {
    source: lecture("106–112"), status: "source-confirmed", requires: ["npv"],
    diagnostic: "Подставьте корень в NPV. При сменах знака и ограничениях обоснуйте правило выбора.",
    example: "T4-04/fisher-and-scale",
  },
  eaa: {
    source: lecture("114–115"), status: "source-confirmed", requires: ["npv", "dates"],
    diagnostic: "Согласуйте повторяемую услугу, горизонт, ценовую базу и остаточную стоимость.",
  },
  starts: {
    source: `${lecture("99–105")}. Разные календарные старты в одном сравнении проработаны авторски.`,
    status: "author-extension", requires: ["dates", "npv"],
    diagnostic: "Не сравнивайте значения на собственных датах запуска. Учтите денежные последствия ожидания.",
  },
  "break-even": {
    source: `${lecture("103–105")}. Семинар 5, задача 5.5.`,
    status: "source-confirmed", requires: ["flows", "npv"],
    diagnostic: "Назовите нулевую величину. Нулевой EBIT и нулевой NPV дают разные пороги.",
  },
  flexibility: {
    source: "Семинар 5, задача 5.6. Опцион на отказ после раскрытия сценария.",
    status: "source-confirmed", requires: ["npv", "risk"],
    diagnostic: "В будущем узле сопоставьте продолжение и отказ на одной дате. Затраты входа остаются на t₀.",
    example: "T6-03/s2",
  },
  risk: {
    source: lecture("116–126"), status: "source-confirmed", requires: ["npv", "portfolio"],
    diagnostic: "Проверьте сумму вероятностей, знак каждого NPV и отличие вероятности убытка от ожидаемого NPV.",
  },
  model: {
    source: lecture("92–96"), status: "source-confirmed", requires: ["statements", "nwc"],
    diagnostic: "Отделите спонтанные обязательства от долга и отдельно проверьте движение PPE.",
    example: "T5-01/s1",
  },
  wacc: {
    source: `${lecture("116, 128–132 и 139")}. Семинар 5, задачи 5.1–5.4.`,
    status: "source-confirmed", requires: ["bonds", "capm"],
    diagnostic: "Оцените рыночные веса и цену долга отдельно. Применяйте налоговый щит только при согласованных предпосылках.",
    example: "T5-02/s1",
  },
  beta: {
    source: lecture("59 и 135–139"), status: "source-confirmed", requires: ["capm"],
    diagnostic: "Снимите рычаг с беты аналога и примените рычаг цели. D/E отличается от веса D/(D+E).",
    example: "T5-02/s2",
  },
  apv: {
    source: lecture("132 и 145–147"), status: "source-confirmed", requires: ["npv", "fcf", "wacc"],
    diagnostic: "Датируйте щит по фактическому долгу. Не включайте его одновременно отдельным потоком и в WACC.",
    example: "T5-03/s2",
  },
  mm: {
    source: lecture("133–144"), status: "source-confirmed", requires: ["wacc"],
    diagnostic: "Проверьте допущения о налогах, риске долга, сохранении рычага и доступности щита.",
    example: "T5-03/debt-policy",
  },
  tv: {
    source: `${lecture("148")} содержит оглавление темы. Глубина DCF уточняется.`,
    status: "needs-confirmation", requires: ["npv", "fcf", "wacc"],
    diagnostic: "TV стоит за период до первого потока хвоста. Проверьте WACC > g и устойчивость реинвестирования.",
    example: "T6-01/s2",
  },
  bridge: {
    source: `${lecture("148")} содержит оглавление темы. Применение к акциям и мультипликаторам авторское.`,
    status: "author-extension", requires: ["tv"],
    diagnostic: "Согласуйте периметр EV, долга, денег, привилегированных требований и знаменателя.",
    example: "T6-01/s2",
  },
  banks: {
    source: `${lecture("148")} содержит оглавление темы. Нормативы и глубина банковской оценки уточняются.`,
    status: "needs-confirmation", requires: ["roa", "ddm"],
    diagnostic: "Сопоставьте NIM со средними процентными активами. Ликвидность и капитал отвечают на разные вопросы.",
    example: "T6-02/s1",
  },
  payout: {
    source: `${lecture("148")} содержит оглавление темы. Выкуп и оценка EPS представлены авторски.`,
    status: "author-extension", requires: ["bridge", "ddm"],
    diagnostic: "Пересчитайте оставшуюся стоимость капитала и число акций. Рост EPS сам по себе не устанавливает прирост стоимости.",
    example: "T6-02/s2",
  },
  options: {
    source: `${lecture("148")} содержит оглавление темы. Биномиальная репликация представлена авторски.`,
    status: "author-extension", requires: ["dates", "portfolio"],
    diagnostic: "Отделите опционную выплату от результата после премии и проверьте допущения о репликации.",
    example: "T6-03/s1",
  },
  abandon: {
    source: "Семинар 5, задача 5.6. Обобщение на финансовые опционы представлено авторски.",
    status: "source-confirmed", requires: ["flexibility"],
    diagnostic: "Право на отказ добавляет стоимость относительно обязательного продолжения. Плата за право и цена входа сравниваются отдельно.",
    example: "T6-03/s2",
  },
};

export const examSkillProvenance = examSkills.map(skill => ({
  ...skill,
  ...provenance[skill.id],
  example: provenance[skill.id]?.example ?? skill.reference,
  officialAnswerStatus: "unavailable" as const,
}));
