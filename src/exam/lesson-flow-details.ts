// Routing needs only lesson labels and the additions to the core program before a topic pack loads.
const variants = (family: "NWC" | "LIQ" | "RET" | "DDM") =>
  Array.from({ length: 8 }, (_, seed) => `T3-V-${family}-${seed}`);

type LessonFlowDetail = { title: string; extraIds?: readonly string[] };
export const lessonFlowDetails: Readonly<Partial<Record<string, LessonFlowDetail>>> = {
  "T1-01": {
    title: "Финансовые решения и стоимость денег",
    extraIds: ["T1-CFX-O3", "T1-EXT-01"],
  },
  "T2-01": {
    title: "Облигации, YTM и временная структура ставок",
    extraIds: ["T2-EXT-01", "T2-EXT-02"],
  },
  "T2-02": {
    title: "Акции, TSR, DDM, EPS и ценность роста",
    extraIds: ["T2-EXT-06", "T2-EXT-07"],
  },
  "T2-03": {
    title: "Риск, портфель из двух активов и CAPM",
    extraIds: ["T2-READY-SCENARIO-BETA", "T2-EXT-03", "T2-EXT-04", "T2-EXT-05"],
  },
  "T3-01": {
    title: "Три отчёта — одна компания",
    extraIds: ["T3-Q05", "C3-T01", "C3-T02", "C3-T03", "T3-EXT-04"],
  },
  "T3-02": {
    title: "Как затраты превращаются в себестоимость и прибыль",
    extraIds: ["C3-Q02", "C3-T04", "C3-T05", "C3-T06", "C3-T07", "T3-HV01"],
  },
  "T3-03": {
    title: "Где застревают деньги: баланс и NWC",
    extraIds: ["T3-Q09", "C3-T09", "C3-T10"],
  },
  "T3-04": {
    title: "Денежные потоки: от платежей к FCFF и FCFE",
    extraIds: ["T3-Q10", "T3-Q23", "C3-Q05", "C3-T11", "C3-T12", "C3-T13", "C3-T14", ...variants("NWC")],
  },
  "T3-05": {
    title: "Рентабельность: чей результат и на какой капитал?",
    extraIds: ["T3-Q12", "T3-Q13", "T3-Q22", "C3-T15", "C3-T16", "C3-T17", "C3-T18"],
  },
  "T3-06": {
    title: "Долг: усилитель доходности и риска",
    extraIds: ["T3-Q15", "T3-Q17", "T3-Q19", "C3-T19", "C3-T20", "C3-T21", "C3-T22", "C3-R01", "C3-RF02", "T3-EXT-03"],
  },
  "T3-07": {
    title: "Ликвидность и цикл: когда прибыль превращается в деньги",
    extraIds: ["T3-Q25", "C3-T23", "C3-T24", "C3-T25", "T3-EXT-01", "T3-EXT-02", ...variants("LIQ")],
  },
  "T3-08": {
    title: "DuPont: восстановить историю за коэффициентами",
    extraIds: ["T3-Q24", "T3-Q27", "C3-T27", "C3-T28", "C3-T29", "C3-T30", "C3-C01", "C3-RF01", ...variants("RET")],
  },
  "T3-09": {
    title: "Дивиденды, рост и стоимость собственного капитала",
    extraIds: ["C3-Q07", "C3-Q08", "C3-Q09", "C3-T31", "C3-T32", "C3-T33", "C3-T34", "C3-RF04", "C3-RF06", ...variants("DDM")],
  },
  "T3-10": {
    title: "План, гибкий бюджет и причины отклонений",
    extraIds: ["C3-T35", "C3-T36", "C3-T37"],
  },
  "T3-11": {
    title: "Три года: прибыль, деньги и потребность в финансировании",
    extraIds: ["C3-T38", "C3-T39", "C3-T40", "C3-M02"],
  },
  "T4-01": { title: "Сначала решение, затем денежный поток" },
  "T4-02": { title: "Что проект стоит сегодня: NPV и PI" },
  "T4-03": {
    title: "IRR: сначала тип потока, потом вывод",
    extraIds: ["T4-A02"],
  },
  "T4-04": {
    title: "Как сравнить проекты разных размеров и сроков",
    extraIds: ["T4-A10", "T4-A12", "T4-C04", "T4-EXT-01", "T4-EXT-03"],
  },
  "T4-05": {
    title: "Собрать модель: цены, налог, NWC и кредит",
    extraIds: ["T4-A06", "T4-A03", "T4-A07", "T4-A08", "T4-A11", "T4-CFX-O2", "T4-EXT-02", "T4-EXT-04"],
  },
  "T5-01": {
    title: "Финансовое моделирование и потребность в капитале",
    extraIds: ["T5-CFX-O3", "T5-EXT-02"],
  },
  "T5-02": {
    title: "Стоимость капитала, рыночные веса и бета аналога",
    extraIds: ["T5-EXT-01"],
  },
  "T5-03": {
    title: "Модильяни–Миллер, налоговый щит, APV и FCFE",
    extraIds: ["T5-ED-N4", "T5-CFX-O2", "T5-EXT-03"],
  },
  "T6-01": {
    title: "Стоимость бизнеса, DCF и мультипликаторы",
    extraIds: ["T6-CFX-O2"],
  },
  "T6-02": { title: "Банки, дивиденды и выкуп акций" },
  "T6-03": {
    title: "Финансовые и реальные опционы",
    extraIds: ["T6-Q-CALL", "T6-CFX-O3"],
  },
};
