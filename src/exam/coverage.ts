import { courseAliases, editorialIndex } from "./course-program";

export interface ExamSkill {
  id: string;
  title: string;
  reference: string;
  practice?: string;
  transfer?: string;
  additional?: string[];
  preparation?: string[];
  reserve: string[];
  sheet: 1 | 2 | 3;
}

interface ExamTopic {
  id: string;
  title: string;
  points: string[];
  example: { title: string; calculation: string; result: string };
  skills: ExamSkill[];
}

const topics: ExamTopic[] = [
  {
    id: "T1", title: "Стоимость денег во времени",
    points: [
      "Сначала поставьте каждый платёж на его дату. При сравнении все суммы должны относиться к одной дате.",
      "Согласуйте период ставки с периодом платежа. При номинальной годовой ставке j и m начислениях rэфф = (1+j/m)ᵐ−1.",
      "Фактор ренты даёт стоимость за период до первой выплаты: PV = C·[1−(1+r)⁻ⁿ]/r. Для бессрочной ренты PV=C/r при r>0 и неизменном платеже.",
    ],
    example: { title: "Платёж через два года", calculation: "121 000 ₽ через два года при 10% годовых: PV = 121 000/1,10².", result: "Сегодня эти деньги стоят 100 000 ₽." },
    skills: [
      { id: "rates", title: "Периодическая и эффективная ставка", reference: "T1-01", practice: "T1-Q-EAR", transfer: "T1-Q-EAR-SAVINGS", additional: ["T1-CFX-S2", "T1-CP-03"], reserve: [], sheet: 1 },
      { id: "choices", title: "Риск альтернативы, стимулы и информация", reference: "T1-01/s0", practice: "T1-CFX-S1", additional: ["T1-CFX-M1", "T1-CFX-M2", "T1-CFX-O1", "T1-CFX-O2"], reserve: [], sheet: 1 },
      { id: "dates", title: "Ось времени, конечная и отсроченная рента", reference: "T1-01", practice: "T1-Q-TAIL", additional: ["T1-CFX-M3", "T1-CFX-N1", "T1-CFX-O3", "T1-CP-01", "T1-CP-02", "T1-CP-04", "T1-EXT-01"], reserve: ["FINAL-Q01","FINAL-B01","FINAL-D01","FINAL-READY-A1","FINAL-READY-B1"], sheet: 1 },
    ],
  },
  {
    id: "T2", title: "Облигации, акции и риск",
    points: [
      "Цена облигации равна PV купонов и номинала. YTM — ставка обещанного потока. Для ожидаемой доходности учитывайте вероятности выплат.",
      "В модели Гордона P₀=D₁/(rE−g), где D₁=D₀(1+g), g<rE. При явном прогнозе хвост начинается после последнего прогнозного дивиденда.",
      "CAPM: rE=rf+β·MRP. Бета портфеля взвешивается по долям. Волатильность зависит также от корреляций.",
    ],
    example: { title: "Цена сразу после дивиденда", calculation: "Компания выплатила 3,50 ₽. При g=4% и rE=11% следующий дивиденд 3,64 ₽.", result: "P₀ = 3,64/(0,11−0,04) = 52 ₽." },
    skills: [
      { id: "bonds", title: "Купон, спот-цена и YTM", reference: "T2-01", practice: "T2-Q-PRICE", transfer: "T2-READY-RESALE", additional: ["T2-Q-YTM", "T2-CFX-M3", "T2-CP-01", "T2-EXT-01", "T2-EXT-02"], reserve: ["FINAL-Q01","FINAL-READY-B2"], sheet: 1 },
      { id: "tsr", title: "Ценовая и полная доходности акционера", reference: "T2-02/s0", practice: "T2-ED-N3", additional: ["T2-EXT-06"], reserve: [], sheet: 1 },
      { id: "share-classes", title: "Классы акций и рыночная капитализация", reference: "T2-02/s0", practice: "T2-CFX-S1", additional: ["T2-EXT-06"], reserve: [], sheet: 1 },
      { id: "credit", title: "YTM и ожидаемая доходность долга", reference: "T2-01/exam-debt-expected", practice: "T2-Q-READY-CREDIT", transfer: "T2-CP-03", reserve: ["FINAL-B02","FINAL-READY-A2","FINAL-READY-A2-V2"], sheet: 1 },
      { id: "ddm", title: "D₀, D₁ и терминальная стоимость в DDM", reference: "T2-02", practice: "T2-Q-GORDON", transfer: "T2-CFX-N1", additional: ["T2-Q-PVGO", "T2-EXT-07"], reserve: ["FINAL-Q02","FINAL-D02","FINAL-READY-A3"], sheet: 1 },
      { id: "pvgo", title: "EPS и стоимость роста", reference: "T2-02", practice: "T2-Q-PVGO", reserve: [], sheet: 1 },
      { id: "capm", title: "Бета, премия рынка и CAPM", reference: "T2-03", practice: "T2-Q-CAPM", additional: ["T2-CFX-N3", "T2-CFX-O1"], reserve: ["FINAL-Q02","FINAL-Q05","FINAL-READY-A5","FINAL-READY-A5-V2","FINAL-READY-B3"], sheet: 1 },
      { id: "portfolio", title: "Волатильность и корреляция портфеля", reference: "T2-03", practice: "T2-Q-VOL", transfer: "T2-READY-SCENARIO-BETA", additional: ["T2-CFX-M1", "T2-CFX-M2", "T2-CFX-N2", "T2-CFX-N4", "T2-CFX-S2", "T2-CP-02", "T2-EXT-03", "T2-EXT-04", "T2-EXT-05"], reserve: ["FINAL-READY-B3"], sheet: 1 },
    ],
  },
  {
    id: "T3", title: "Отчётность и финансовый анализ",
    points: [
      "Прибыль отражает начисления. Проверяйте переход от EBITDA к EBIT и NI отдельно от движения денежных средств.",
      "NWC = AR + запасы − AP. Рост операционного NWC уменьшает свободный поток. FCFF идёт всем инвесторам, FCFE принадлежит акционерам после учёта долга.",
      "Согласуйте числитель с базой и её датой: ROA может использовать NI, EBIT или NOPAT. В DuPont одинаковая база активов должна сократиться.",
      "Разложите изменение показателя на причины: объём, структура и цена. Интерпретируйте коэффициент в контексте бизнеса.",
    ],
    example: { title: "Рост оборотного капитала", calculation: "AR +8, запасы −2 и AP +3 млн ₽. ΔNWC = 8−2−3.", result: "NWC вырос на 3 млн ₽, при прочих равных FCFF уменьшился на 3 млн ₽." },
    skills: [
      { id: "statements", title: "Отчётность, COGS, EBIT и NI", reference: "T3-01", practice: "T3-Q05", transfer: "C3-Q01", additional: ["T3-Q01", "T3-Q03", "T3-Q08", "C3-Q02", "C3-Q03", "C3-M01", "C3-M02"], reserve: ["FINAL-Q03","FINAL-D03"], sheet: 2 },
      { id: "bank-balance", title: "Кредиты, депозиты и баланс банка", reference: "T3-01/balance-and-cash", practice: "T3-CFX-M1", additional: ["T3-EXT-04"], reserve: [], sheet: 2 },
      { id: "nwc", title: "NWC, CCC и движение денег", reference: "T3-03/derive-signs", practice: "T3-Q06", additional: ["T3-Q04", "T3-CFX-S1", "C3-T08", "C3-T26", "T3-CP-01", "T3-EXT-02"], reserve: ["FINAL-Q03","FINAL-READY-B4"], sheet: 2 },
      { id: "fcf", title: "Выбор FCFF или FCFE и связь с долгом", reference: "T3-04/firm-cash", practice: "T3-Q07", transfer: "C3-Q04", additional: ["C3-Q06", "T3-Q10", "T3-Q28"], preparation: ["T3-Q02", "T3-Q08"], reserve: ["FINAL-Q03","FINAL-A08", "FINAL-A08-V2","FINAL-READY-A4", "FINAL-READY-A4-V2","FINAL-READY-B5"], sheet: 2 },
      { id: "roa", title: "NI, EBIT и NOPAT в ROA, ROE и DuPont", reference: "T3-05", practice: "C3-RF01", transfer: "T3-Q11", additional: ["C3-RF05", "T3-Q12", "T3-Q14", "T3-Q16", "T3-Q18", "T3-Q20", "T3-Q21", "T3-Q26", "T3-Q29", "T3-Q30", "T3-CFX-O1"], reserve: ["FINAL-B03"], sheet: 2 },
      { id: "ratio", title: "База ROC, ликвидность и денежный цикл", reference: "T3-05/capital-who", practice: "C3-RF02", transfer: "C3-RF03", additional: ["C3-RF05", "T3-Q12", "T3-Q29", "T3-EXT-01", "T3-EXT-02", "T3-EXT-03"], reserve: [], sheet: 2 },
      { id: "variance", title: "План-факт, объём, микс и цены", reference: "T3-10", practice: "C3-Q10", transfer: "T3-CFX-N1", additional: ["C3-Q11", "C3-Q12"], reserve: [], sheet: 2 },
    ],
  },
  {
    id: "T4", title: "Инвестиционные решения",
    points: [
      "Поток проекта — разница между сценариями с проектом и без него. Учитывайте даты, NWC, упущенные выгоды и продажу после налога.",
      "NPV оценивает добавленную стоимость. Для валового PI сохраните отдельные ряды вложений и поступлений. IRR решает NPV(r)=0, проверяйте знаки и число корней.",
      "EAA = NPV/A(n,r) при повторяемой сопоставимой услуге. При разных стартах приведите альтернативы к общей календарной дате.",
      "Инвестиционная безубыточность задаётся NPV=0. Бухгалтерская определяется прибылью. В сценарии меняйте связанный набор предпосылок.",
    ],
    example: { title: "NPV и IRR одного притока", calculation: "−80 млн ₽ сегодня и +120 через год, ставка 25%. PV притока = 96.", result: "NPV = 16 млн ₽, PI = 1,20, IRR = 50%. По NPV проект проходит." },
    skills: [
      { id: "flows", title: "Приростные потоки, даты и возврат NWC", reference: "T4-01", practice: "T4-L2-01", additional: ["T4-CFX-M4", "T4-CFX-N2", "T4-CFX-S1", "T4-CFX-O1", "T4-C01", "T4-CP-01", "T4-EXT-02"], reserve: ["FINAL-Q04","FINAL-READY-A6"], sheet: 2 },
      { id: "npv", title: "NPV, валовой PI и терминальный приток", reference: "T4-02", practice: "T4-L2-02", additional: ["T4-A04", "T4-CFX-M1", "T4-CFX-M3", "T4-CFX-N1", "T4-CFX-N3", "T4-CFX-S3", "T4-CP-02", "T4-EXT-02"], reserve: ["FINAL-Q04","FINAL-READY-B6"], sheet: 2 },
      { id: "irr", title: "IRR, несколько корней, MIRR и окупаемость", reference: "T4-03", practice: "T4-A01", additional: ["T4-CFX-M2", "T4-CFX-N4", "T4-C02", "T4-C03"], reserve: ["FINAL-B04","FINAL-READY-A9"], sheet: 2 },
      { id: "eaa", title: "EAA, EAC и сравнение сроков", reference: "T4-04/repeat-eaa", practice: "T4-A09", transfer: "T4-A12", additional: ["T4-EXT-01"], reserve: [], sheet: 2 },
      { id: "starts", title: "Разные календарные старты", reference: "T4-04/exam-calendar-start", practice: "T4-READY-START", additional: ["T4-EXT-03"], reserve: [], sheet: 2 },
      { id: "break-even", title: "Бухгалтерский и инвестиционный порог", reference: "T4-05/exam-break-even", practice: "T4-A05", additional: ["T4-EXT-04"], reserve: ["FINAL-D04"], sheet: 2 },
      { id: "flexibility", title: "Решение после раскрытия информации", reference: "T4-05/decision-after-information", practice: "T4-READY-CHOICE", reserve: [], sheet: 2 },
      { id: "risk", title: "Сценарии, чувствительность и риск", reference: "T4-05/exam-scenario-risk", practice: "T4-READY-RISK", additional: ["T4-CFX-M5"], reserve: ["FINAL-Q07"], sheet: 2 },
      { id: "inflation", title: "Номинальные потоки, инфляция и доходность", reference: "T4-05/inflation-financing", practice: "T4-CFX-S2", transfer: "T4-CFX-N5", additional: ["T4-CFX-O2"], reserve: [], sheet: 2 },
    ],
  },
  {
    id: "T5", title: "Финансовая модель и структура капитала",
    points: [
      "Разведите статьи, которые растут с продажами, и решения о CAPEX, выплатах и долге. Движение PPE и равенство баланса сверяйте отдельно.",
      "WACC взвешивает требуемые доходности по рыночным стоимостям. Налоговый множитель применяется к долгу при доступном щите.",
      "Снимите рычаг с беты аналога и примените рычаг цели. Упрощённая формула Хамады предполагает βD≈0.",
      "APV = стоимость операционного проекта без долга + PV эффектов финансирования. Не прибавляйте щит повторно к оценке по WACC после налога.",
    ],
    example: { title: "Налоговый эффект долга в WACC", calculation: "E=80, D=20, rE=16%, rD=10%, налог 20%.", result: "WACC = 0,8·16% + 0,2·10%·0,8 = 14,4%." },
    skills: [
      { id: "model", title: "Прогноз, AFN и движение PPE", reference: "T5-01", practice: "T5-Q-AFN", additional: ["T5-Q-PPE", "T5-CFX-M3", "T5-CFX-O3"], reserve: [], sheet: 3 },
      { id: "revenue-target", title: "Порог выручки с учётом налога", reference: "T5-01/s1", practice: "T5-CFX-N1", additional: ["T5-EXT-02"], reserve: [], sheet: 3 },
      { id: "lease", title: "Покупка и лизинг на сопоставимой базе", reference: "T5-03/s1", practice: "T5-CFX-O1", additional: ["T5-EXT-03"], reserve: [], sheet: 3 },
      { id: "wacc", title: "Рыночные веса и WACC", reference: "T5-02", practice: "T5-Q-WACC", additional: ["T5-CFX-M2", "T5-CFX-N2", "T5-CFX-N3", "T5-CP-01", "T5-EXT-01"], reserve: ["FINAL-Q05","FINAL-B05","FINAL-READY-A7","FINAL-READY-B7"], sheet: 3 },
      { id: "beta", title: "Бета аналога и рычаг цели", reference: "T5-02", practice: "T5-Q-BETA", additional: ["T5-CFX-S1"], reserve: ["FINAL-Q05","FINAL-READY-A7"], sheet: 3 },
      { id: "apv", title: "APV, ММ и конечный налоговый щит", reference: "T5-03", practice: "T5-Q-SHIELD", transfer: "T5-READY-APV", additional: ["T5-CFX-O2"], reserve: ["FINAL-D05","FINAL-READY-B7"], sheet: 3 },
      { id: "mm", title: "Рычаг и требуемая доходность акций", reference: "T5-03", practice: "T5-Q-RE", additional: ["T5-CFX-M1", "T5-CFX-S2", "T5-EXT-01"], reserve: ["FINAL-READY-B7"], sheet: 3 },
    ],
  },
  {
    id: "T6", title: "Стоимость бизнеса, банки и опционы",
    points: [
      "В DCF TVₕ = FCFFₕ₊₁/(WACC−g), g<WACC. Дисконтируйте TV с даты H, потом переходите от EV к стоимости обыкновенных акций.",
      "Согласуйте мультипликатор и базу: EV/EBITDA относится к бизнесу, P/E и P/B — к собственникам.",
      "У банка NIM измеряется на средних процентных активах, капитал поглощает убытки, ликвидность обеспечивает платежи. Выкуп может поднять EPS без прироста стоимости.",
      "В дереве реального опциона выбирайте лучшее действие на дате решения, затем приводите стоимость назад. Для финансового опциона отделяйте выплату от прибыли с премией.",
    ],
    example: { title: "Мост EV → Equity", calculation: "EV 270 млн ₽, долг 90, избыточные деньги 15, привилегированные акции 5.", result: "Обыкновенный капитал = 270 − 90 + 15 − 5 = 190 млн ₽." },
    skills: [
      { id: "tv", title: "Первый поток хвоста, дата TV и DCF", reference: "T6-01", practice: "T6-Q-TV", transfer: "T6-READY-DCF", additional: ["T6-Q-TV-DEFERRED", "T6-CP-01"], reserve: ["FINAL-Q06","FINAL-D06","FINAL-READY-A8", "FINAL-READY-A8-V2","FINAL-READY-B8"], sheet: 3 },
      { id: "bridge", title: "EV, Equity и сопоставимость мультипликаторов", reference: "T6-01", practice: "T6-Q-BRIDGE", additional: ["T6-CFX-M1", "T6-CFX-N1"], reserve: ["FINAL-Q06","FINAL-READY-A8", "FINAL-READY-A8-V2","FINAL-READY-B8","FINAL-READY-B9"], sheet: 3 },
      { id: "growth-value", title: "Доходность новых инвестиций и стоимость роста", reference: "T6-01/s0", practice: "T6-CFX-S1", additional: ["T6-CFX-O2"], reserve: [], sheet: 3 },
      { id: "banks", title: "Банк: NIM, ROE, обоснованный P/B", reference: "T6-02", practice: "T6-Q-PB", additional: ["T6-CFX-O1"], reserve: ["FINAL-B06","FINAL-B07"], sheet: 3 },
      { id: "payout", title: "Выплаты, выкуп и стоимость акции", reference: "T6-02", practice: "T6-Q-BUYBACK", additional: ["T6-CFX-M2"], reserve: [], sheet: 3 },
      { id: "options", title: "Выплаты и цена финансового опциона", reference: "T6-03", practice: "T6-Q-CALL", additional: ["T6-CFX-S2"], reserve: [], sheet: 3 },
      { id: "abandon", title: "Реальный опцион отказа", reference: "T6-03", practice: "T6-Q-ABANDON", additional: ["T6-CFX-M3", "T6-CFX-N2", "T6-CFX-O3"], reserve: ["FINAL-Q07"], sheet: 3 },
    ],
  },
];

export const examTopics = topics.map(topic => ({
  ...topic, skills: topic.skills.map(skill => ({
    ...skill,
    additional: [...new Set([
      ...(skill.additional ?? []).map(id => courseAliases[id] ?? id),
      ...editorialIndex.filter(item => item.skill === skill.id).map(item => item.id),
    ])].filter(id => id !== skill.practice && id !== skill.transfer && !skill.preparation?.includes(id)),
  })),
}));
export const examSkills = examTopics.flatMap(topic => topic.skills.map(skill => ({ ...skill, topicId: topic.id })));
export function assignmentsFor(skill: ExamSkill) {
  return [
    ...(skill.practice ? [{ id: skill.practice, role: "practice" as const }] : []),
    ...(skill.transfer ? [{ id: skill.transfer, role: "transfer" as const }] : []),
    ...(skill.additional ?? []).map(id => ({ id, role: "transfer" as const })),
    ...(skill.preparation ?? []).map(id => ({ id, role: "preparation" as const })),
    ...skill.reserve.map(id => ({ id, role: "reserve" as const })),
  ];
}
export const coverageFor = (id: string) => examSkills.filter(skill =>
  assignmentsFor(skill).some(assignment => assignment.id === id),
);
export const isExamReserve = (id: string) => /^FINAL-READY-[AB]\d+$/.test(id) || (id.startsWith("FINAL-") &&
  examSkills.some(skill => skill.reserve.includes(id)));
