export interface ExamSkill {
  id: string;
  title: string;
  reference: string;
  practice?: string;
  transfer?: string;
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

export const examTopics: ExamTopic[] = [
  {
    id: "T1", title: "Стоимость денег во времени",
    points: [
      "Сначала поставьте каждый платёж на его дату. При сравнении все суммы должны относиться к одной дате.",
      "Согласуйте период ставки с периодом платежа. При номинальной годовой ставке j и m начислениях rэфф = (1+j/m)ᵐ−1.",
      "Фактор ренты даёт стоимость за период до первой выплаты: PV = C·[1−(1+r)⁻ⁿ]/r. Для бессрочной ренты PV=C/r при r>0 и неизменном платеже.",
    ],
    example: { title: "Платёж через два года", calculation: "121 000 ₽ через два года при 10% годовых: PV = 121 000/1,10².", result: "Сегодня эти деньги стоят 100 000 ₽." },
    skills: [
      { id: "rates", title: "Периодическая и эффективная ставка", reference: "T1-01", practice: "T1-Q-EAR", transfer: "T1-Q-EAR-SAVINGS", reserve: [], sheet: 1 },
      { id: "dates", title: "Ось времени, конечная и отсроченная рента", reference: "T1-01", practice: "T1-Q-TAIL", reserve: ["FINAL-Q01","FINAL-B01","FINAL-D01","FINAL-READY-A1","FINAL-READY-B1"], sheet: 1 },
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
      { id: "bonds", title: "Купон, спот-цена и YTM", reference: "T2-01", practice: "T2-Q-PRICE", transfer: "T2-READY-RESALE", reserve: ["FINAL-Q01","FINAL-READY-B2"], sheet: 1 },
      { id: "credit", title: "YTM и ожидаемая доходность долга", reference: "T2-01/exam-debt-expected", practice: "T2-Q-READY-CREDIT", reserve: ["FINAL-B02","FINAL-READY-A2","FINAL-READY-A2-V2"], sheet: 1 },
      { id: "ddm", title: "D₀, D₁ и терминальная стоимость в DDM", reference: "T2-02", practice: "T2-Q-GORDON", reserve: ["FINAL-Q02","FINAL-D02","FINAL-READY-A3"], sheet: 1 },
      { id: "pvgo", title: "EPS и стоимость роста", reference: "T2-02", practice: "T2-Q-PVGO", reserve: [], sheet: 1 },
      { id: "capm", title: "Бета, премия рынка и CAPM", reference: "T2-03", practice: "T2-Q-CAPM", reserve: ["FINAL-Q02","FINAL-Q05","FINAL-READY-A5","FINAL-READY-B3"], sheet: 1 },
      { id: "portfolio", title: "Волатильность и корреляция портфеля", reference: "T2-03", practice: "T2-Q-VOL", transfer: "T2-READY-SCENARIO-BETA", reserve: ["FINAL-READY-B3"], sheet: 1 },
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
      { id: "statements", title: "Отчётность, COGS, EBIT и NI", reference: "T3-01", practice: "T3-Q05", reserve: ["FINAL-Q03","FINAL-D03"], sheet: 2 },
      { id: "nwc", title: "NWC, CCC и движение денег", reference: "T3-03", practice: "T3-Q06", reserve: ["FINAL-Q03","FINAL-READY-B4"], sheet: 2 },
      { id: "fcf", title: "Выбор FCFF или FCFE и связь с долгом", reference: "T3-04/firm-cash", practice: "T3-Q07", transfer: "T3-Q08", reserve: ["FINAL-Q03","FINAL-A08","FINAL-READY-A4","FINAL-READY-B5"], sheet: 2 },
      { id: "roa", title: "NI, EBIT и NOPAT в ROA, ROE и DuPont", reference: "T3-05", practice: "C3-RF01", reserve: ["FINAL-B03"], sheet: 2 },
      { id: "ratio", title: "Ликвидность, покрытие, рычаг и рост", reference: "T3-07", practice: "C3-RF02", reserve: [], sheet: 2 },
      { id: "variance", title: "План-факт, объём, микс и цены", reference: "T3-10", practice: "C3-Q10", reserve: [], sheet: 2 },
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
      { id: "flows", title: "Приростные потоки, даты и возврат NWC", reference: "T4-01", practice: "T4-L2-01", reserve: ["FINAL-Q04","FINAL-READY-A6"], sheet: 2 },
      { id: "npv", title: "NPV, валовой PI и терминальный приток", reference: "T4-02", practice: "T4-L2-02", reserve: ["FINAL-Q04","FINAL-READY-B6"], sheet: 2 },
      { id: "irr", title: "IRR, несколько корней, MIRR и окупаемость", reference: "T4-03", practice: "T4-A01", reserve: ["FINAL-B04","FINAL-READY-A9"], sheet: 2 },
      { id: "eaa", title: "EAA, EAC и сравнение сроков", reference: "T4-04/repeat-eaa", practice: "T4-A09", transfer: "T4-A12", reserve: [], sheet: 2 },
      { id: "starts", title: "Разные календарные старты", reference: "T4-04/exam-calendar-start", practice: "T4-READY-START", reserve: [], sheet: 2 },
      { id: "break-even", title: "Бухгалтерский и инвестиционный порог", reference: "T4-05/exam-break-even", practice: "T4-A05", reserve: ["FINAL-D04"], sheet: 2 },
      { id: "flexibility", title: "Решение после раскрытия информации", reference: "T4-05/decision-after-information", practice: "T4-READY-CHOICE", reserve: [], sheet: 2 },
      { id: "risk", title: "Сценарии, чувствительность и риск", reference: "T4-05/exam-scenario-risk", practice: "T4-READY-RISK", reserve: ["FINAL-Q07"], sheet: 2 },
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
      { id: "model", title: "Прогноз, AFN и движение PPE", reference: "T5-01", practice: "T5-Q-AFN", reserve: [], sheet: 3 },
      { id: "wacc", title: "Рыночные веса и WACC", reference: "T5-02", practice: "T5-Q-WACC", reserve: ["FINAL-Q05","FINAL-B05","FINAL-READY-A7","FINAL-READY-B7"], sheet: 3 },
      { id: "beta", title: "Бета аналога и рычаг цели", reference: "T5-02", practice: "T5-Q-BETA", reserve: ["FINAL-Q05","FINAL-READY-A7"], sheet: 3 },
      { id: "apv", title: "APV, ММ и конечный налоговый щит", reference: "T5-03", practice: "T5-Q-SHIELD", transfer: "T5-READY-APV", reserve: ["FINAL-D05","FINAL-READY-B7"], sheet: 3 },
      { id: "mm", title: "Рычаг и требуемая доходность акций", reference: "T5-03", practice: "T5-Q-RE", reserve: ["FINAL-READY-B7"], sheet: 3 },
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
      { id: "tv", title: "Первый поток хвоста, дата TV и DCF", reference: "T6-01", practice: "T6-Q-TV", transfer: "T6-READY-DCF", reserve: ["FINAL-Q06","FINAL-D06","FINAL-READY-A8","FINAL-READY-B8"], sheet: 3 },
      { id: "bridge", title: "EV, Equity и сопоставимость мультипликаторов", reference: "T6-01", practice: "T6-Q-BRIDGE", reserve: ["FINAL-Q06","FINAL-READY-A8","FINAL-READY-B8","FINAL-READY-B9"], sheet: 3 },
      { id: "banks", title: "Банк: NIM, ROE, обоснованный P/B", reference: "T6-02", practice: "T6-Q-PB", reserve: ["FINAL-B06","FINAL-B07"], sheet: 3 },
      { id: "payout", title: "Выплаты, выкуп и стоимость акции", reference: "T6-02", practice: "T6-Q-BUYBACK", reserve: [], sheet: 3 },
      { id: "options", title: "Выплаты и цена финансового опциона", reference: "T6-03", practice: "T6-Q-CALL", reserve: [], sheet: 3 },
      { id: "abandon", title: "Реальный опцион отказа", reference: "T6-03", practice: "T6-Q-ABANDON", reserve: ["FINAL-Q07"], sheet: 3 },
    ],
  },
];

export const examSkills = examTopics.flatMap(topic => topic.skills.map(skill => ({ ...skill, topicId: topic.id })));
export const coverageFor = (id: string) => examSkills.filter(skill =>
  skill.practice === id || skill.transfer === id || skill.reserve.includes(id),
);
export const isExamReserve = (id: string) => /^FINAL-READY-[AB]\d+$/.test(id) || (id.startsWith("FINAL-") &&
  examSkills.some(skill => skill.reserve.includes(id)));
