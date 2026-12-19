import { readyT123StageLinks } from "./ready-t123-links";
import { readyT456StageLinks } from "./ready-t456-links";
const t1 = "learn/T1-01/";
const t2 = "learn/T2-01/";
const ddm = "learn/T2-02/T2-F-DDM";
const capm = "learn/T2-03/T2-F-CAPM";
const wacc = "learn/T5-02/T5-F-WACC";
const hamada = "learn/T5-02/T5-F-HAMADA";
const dcf = "learn/T6-01/T6-F-DCF";
const option = "learn/T6-03/T6-F-ABANDON";
const fcfe = "learn/T3-04/fcfe";

export const linkedTheory: Record<string, Record<string, string>> = {
  ...readyT456StageLinks,
  ...readyT123StageLinks,
  "FINAL-READY-A2-V2": {
    "max-default": "learn/T2-01/exam-debt-expected",
    ytm: "learn/T2-01/T2-F-BOND",
  },
  "T2-READY-RESALE": {
    "post-coupon-price": "learn/T2-01/exam-bond-sale",
    "minimum-sale-price": "learn/T2-01/exam-bond-sale",
  },
  "T2-READY-SCENARIO-BETA": {
    "weighted-beta": "learn/T2-03/exam-scenario-beta",
    "fund-weight": "learn/T2-03/exam-scenario-beta",
  },
  "T4-A05": { "breakeven-saving": "learn/T4-05/exam-break-even" },
  "T6-Q-PB": { answer: "learn/T3-09/c3-forward-book-multiple" },
  "FINAL-Q01": { price: t2 + "T2-F-SPOT" },
  "FINAL-Q02": { re: capm, price: ddm, beta: capm },
  "FINAL-Q03": { ebit: "learn/T3-01/income", ni: "learn/T3-01/income", nwc: "learn/T3-03/delta-nwc", fcff: "learn/T3-01/fcff", fcfe },
  "FINAL-Q04": { tv: "learn/T4-02/T4-F-GROWING", npv: "learn/T4-02/T4-F-NPV", pi: "learn/T4-02/T4-F-PI" },
  "FINAL-Q05": { bu: hamada, bl: hamada, re: capm, wacc },
  "FINAL-Q06": { ev: dcf, e: "learn/T6-01/T6-F-EQUITY" },
  "FINAL-Q07": { npv0: option, npv1: option, option, price: option },
  "FINAL-A08": { selection: "learn/T5-03/s1" },
  "FINAL-B01": { fv: t1 + "T1-F-PV", pv: t1 + "T1-F-PV" },
  "FINAL-B02": { ytm: t2 + "T2-F-BOND", expected: t2 + "T2-F-DEBT-RETURN" },
  "FINAL-B03": { roa: "learn/T3-05/roa-framings", roe: "learn/T3-01/dupont" },
  "FINAL-B04": { irr: "learn/T4-03/T4-F-IRR", npv: "learn/T4-02/T4-F-NPV" },
  "FINAL-B05": { wd: wacc, wacc },
  "FINAL-B06": { nii: "learn/T6-02/T6-F-BANK-NIM", nim: "learn/T6-02/T6-F-BANK-NIM" },
  "FINAL-B07": { selection: "learn/T6-02/s0" },
  "FINAL-D01": { selection: t1 + "T1-F-PERPETUITY" },
  "FINAL-D02": { selection: ddm },
  "FINAL-D03": { selection: "learn/T3-04/c3-direct-cfo" },
  "FINAL-D04": { selection: "learn/T4-05/exam-break-even" },
  "FINAL-D05": { selection: "learn/T5-03/T5-F-APV" },
  "FINAL-D06": { selection: dcf },
};

export const relatedFormulas: Record<string, { id: string; label: string }[]> = {
  "T2-02/s0": [{ id: "c3-shareholder-return", label: "Полная доходность акционера (TSR)" }],
  "T2-02/s1": [{ id: "gordon-next-dividend", label: "Однофазный Гордон: следующий дивиденд из прибыли и payout" }],
  "T5-01/s0": [{ id: "operating-nwc", label: "Состав операционного оборотного капитала" }],
  "T5-03/s1": [{ id: "fcfe", label: "Перейти от FCFF к FCFE" }],
  "T2-01/exam-debt-expected": [{ id: "T2-F-DEBT-RETURN", label: "Карточка ожидаемой доходности долга" }],
  "T2-01/exam-bond-sale": [{ id: "T2-F-BOND", label: "Карточка оценки остающихся платежей" }, { id: "c3-shareholder-return", label: "Доходность за период с учётом выплаты" }],
  "T6-03/s2": [{ id: "T6-F-ABANDON", label: "Карточка опциона отказа" }],
  "T4-05/project-risk-rate": [{ id: "T5-F-WACC", label: "Карточка WACC и рыночные веса" }],
  "T4-05/decision-after-information": [{ id: "T6-F-ABANDON", label: "Опцион отказа и правило выбора в узле" }],
  "T6-02/s0": [{ id: "c3-forward-book-multiple", label: "Оправданный P/B по прибыли на начальный капитал" }],
};

export const skillFormula: Record<string, string> = {
  rates: "T1-F-EAR", dates: "T1-F-PERPETUITY",
  bonds: "T2-F-BOND", credit: "T2-F-DEBT-RETURN", ddm: "T2-F-DDM", pvgo: "T2-F-PVGO",
  capm: "T2-F-CAPM", portfolio: "T2-F-PORTFOLIO",
  statements: "income", nwc: "operating-nwc", fcf: "fcfe", roa: "roa-framings",
  ratio: "current-liquidity", variance: "c3-revenue-variance",
  flows: "T4-F-CF", npv: "T4-F-NPV", irr: "T4-F-IRR", eaa: "T4-F-EAA",
  flexibility: "T6-F-ABANDON", "break-even": "T4-F-NPV",
  model: "T5-F-AFN", wacc: "T5-F-WACC", beta: "T5-F-HAMADA", apv: "T5-F-APV", mm: "T5-F-MM",
  tv: "T6-F-DCF", bridge: "T6-F-EQUITY", banks: "T6-F-BANK-NIM", payout: "T6-F-BUYBACK",
  options: "T6-F-BINOMIAL", abandon: "T6-F-ABANDON",
};

export const chapterQuestion: Record<string, string> = {
  "T1-01/s0": "Чьё финансовое решение мы оцениваем?",
  "T2-01/s0": "Сколько стоят обещанные платежи облигации?",
  "T2-02/s0": "Какие будущие выплаты отражены в цене акции?",
  "T2-03/s0": "Когда разброс доходностей важен для портфеля?",
  "T5-01/s0": "Почему рост выручки может потребовать новых денег?",
  "T5-02/s0": "Как согласовать ставку с риском и источниками капитала?",
  "T5-03/s0": "Почему долг меняет требуемую доходность акций?",
  "T6-01/s0": "Как перейти от стоимости операций к цене акции?",
  "T6-02/s0": "Чем отличаются капитал и ликвидность банка?",
  "T6-03/s0": "Что именно покупает держатель опциона?",
};
