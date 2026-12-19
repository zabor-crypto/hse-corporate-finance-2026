import type { Lesson, LessonExample, LessonSection } from "../types";
import { cardsForTopic } from "./cards";

type Move = {
  at: string;
  field: "paragraphs" | "deepDive";
  index: number;
  title: string;
  firstStep: string;
  nextStep: string;
  interpretation: string;
};

// Offsets are defined by text boundaries so none of the source explanation is lost.
export const exampleMoves: Move[] = [
  { at:"T1-01/s3", field:"paragraphs", index:0, title:"Сравнение двух графиков", firstStep:"Приведённая стоимость второго", nextStep:"При выплатах в начале", interpretation:"Выбор меняется" },
  { at:"T2-01/s2", field:"paragraphs", index:0, title:"Цена и вес долга", firstStep:"К погашению", nextStep:"Для веса долга", interpretation:"При доступном щите" },
  { at:"T2-02/s2", field:"paragraphs", index:0, title:"Цена роста и следующий дивиденд", firstStep:"Рост 6%.", nextStep:"Без реинвестиций", interpretation:"Если в другом условии" },
  { at:"T2-03/s2", field:"paragraphs", index:0, title:"Корреляция и стоимость капитала", firstStep:"E[R_P]", nextStep:"Если β_A", interpretation:"Прогноз 10%" },
  { at:"T5-01/s1", field:"paragraphs", index:0, title:"Прогноз после роста", firstStep:"ΔA=", nextStep:"AFN=", interpretation:"Видно, что" },
  { at:"T5-02/s1", field:"paragraphs", index:0, title:"Три источника капитала", firstStep:"Доли 60%", nextStep:"WACC =", interpretation:"Множитель 0,75" },
  { at:"T5-02/s2", field:"deepDive", index:0, title:"Перенос беты аналога", firstStep:"Снимаем рычаг", nextStep:"При D/E цели", interpretation:"При значимой бете" },
  { at:"T5-03/s2", field:"paragraphs", index:0, title:"Стоимость фирмы и доходность её акций", firstStep:"При постоянном бессрочном", nextStep:"При rU=", interpretation:"" },
  { at:"T6-01/s2", field:"paragraphs", index:0, title:"От FCFF к стоимости одной акции", firstStep:"TV₂=", nextStep:"Equity=", interpretation:"При изменении WACC" },
  { at:"T6-02/s1", field:"paragraphs", index:0, title:"Оценка банка через устойчивый дивиденд", firstStep:"Устойчивая прибыль", nextStep:"DDM:", interpretation:"Если регуляторные ограничения" },
  { at:"T6-02/s2", field:"deepDive", index:0, title:"Выкуп по цене выше внутренней стоимости", firstStep:"Выкуп на 140", nextStep:"Оставшийся капитал", interpretation:"Считаем, что" },
  { at:"T6-03/s1", field:"paragraphs", index:0, title:"Репликация однопериодного call", firstStep:"Выплаты 20 и 0.", nextStep:"Проверка:", interpretation:"q получена" },
  { at:"T6-03/s2", field:"deepDive", index:0, title:"Право отказаться от продолжения", firstStep:"При ставке 10%", nextStep:"Без права отказаться", interpretation:"Гибкость добавляет" },
];

function splitExample(text: string, move: Move): LessonExample {
  const first = text.indexOf(move.firstStep);
  const second = text.indexOf(move.nextStep, first + 1);
  const end = move.interpretation ? text.indexOf(move.interpretation, second + 1) : text.length;
  if (first <= 0 || second <= first || end <= second) throw Error(`Не найден фрагмент разбора ${move.at}`);
  return {
    title: move.title,
    inputs: text.slice(0, first).trim(),
    steps: [text.slice(first, second).trim(), text.slice(second, end).trim()],
    interpretation: text.slice(end).trim() || "Сначала свяжите требования инвесторов с балансом стоимости. Затем оцените доходность той части капитала, денежный поток которой рассматриваете.",
  };
}

export function addTextbook(id: string, originalLessons: Lesson[]) {
  const cards = cardsForTopic(id);
  const formulas = cards.map(card => card.formula);
  if (!formulas.length) return { lessons: originalLessons, formulas };
  const lessons = originalLessons.map(lesson => ({
    ...lesson, version: "1.1.0",
    sections: lesson.sections.map((section): LessonSection => {
      const sectionCards = cards.filter(card => card.formula.lessonId === lesson.id && card.sectionId === section.id);
      const moves = exampleMoves.filter(move => move.at === `${lesson.id}/${section.id}`);
      if (!sectionCards.length && !moves.length) return section;

      const next = { ...section, paragraphs: [...section.paragraphs], deepDive: [...(section.deepDive ?? [])] };
      if (sectionCards.length) next.formulaIds = [...new Set([...(section.formulaIds ?? []), ...sectionCards.map(card => card.formula.id)])];
      for (const move of moves) {
        const [text] = next[move.field].splice(move.index, 1);
        if (!text) throw Error(`Потерян исходный разбор ${move.at}`);
        next.examples = [...(next.examples ?? []), splitExample(text, move)];
      }
      return next;
    }),
  }));
  return { lessons, formulas };
}

export const practiceFormula: Record<string, string> = {
  "T1-Q-EAR": "T1-F-EAR", "T1-Q-EAR-SAVINGS": "T1-F-EAR", "T1-Q-TAIL": "T1-F-PERPETUITY",
  "T2-Q-PRICE": "T2-F-BOND", "T2-Q-YTM": "T2-F-BOND", "T2-Q-GORDON": "T2-F-DDM",
  "T2-Q-PVGO": "T2-F-PVGO", "T2-Q-VOL": "T2-F-PORTFOLIO", "T2-Q-CAPM": "T2-F-CAPM",
  "T5-Q-AFN": "T5-F-AFN", "T5-Q-PPE": "T5-F-PPE", "T5-Q-WACC": "T5-F-WACC",
  "T5-Q-BETA": "T5-F-HAMADA", "T5-Q-SHIELD": "T5-F-SHIELD", "T5-Q-RE": "T5-F-MM",
  "T6-Q-TV": "T6-F-DCF", "T6-Q-TV-DEFERRED": "T6-F-DCF", "T6-Q-BRIDGE": "T6-F-EQUITY",
  "T6-Q-BUYBACK": "T6-F-BUYBACK", "T6-Q-CALL": "T6-F-BINOMIAL",
  "T6-Q-ABANDON": "T6-F-ABANDON",
};
