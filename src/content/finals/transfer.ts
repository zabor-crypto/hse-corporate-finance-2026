import type { Problem } from "../types";

function transferCase(
  id: string, lessonId: string, familyId: string, title: string, prompt: string,
  label: string, expected: number, unit: string, solution: string, check: string,
): Problem {
  return {
    id, lessonId, topicId: lessonId, title, version: "1.0.0",
    prompt: prompt + " Округлите до двух знаков.",
    difficulty: "L2", type: "numeric", objective: title, inputs: [], assumptions: [],
    stages: [{ id: "answer", label, expected, unit, tolerance: 0.0051, weight: 1,
      hint: check, solution, errorCode: "REVIEW_METHOD" }],
    solution: [solution], commonErrors: [{ code: "REVIEW_METHOD", message: check }],
    formulaIds: [], theorySectionId: "s0", reviewStatus: "CONTENT_REVIEWED",
    oracleId: "EXAM-DEC28:" + id, alternativeMethods: [],
    sourceRefs: [{ kind: "original", label: "Авторская задача CFLOS", sourceVersionId: "FINALS-2026-AUTHOR" }],
    transfer: { familyId, benchmark: false },
  };
}

export const savings = transferCase(
  "T1-Q-EAR-SAVINGS", "T1-01", "T1-Q-EAR", "Сравнить условия двух вкладов",
  "Первый вклад обещает 12% номинальных годовых с ежеквартальной капитализацией. У второго эффективная годовая ставка 12,4%. Сколько процентных пунктов выигрывает первый вклад за год? Введите знак разности «первый минус второй». Налогов и комиссий нет.",
  "Разность эффективных ставок, п.п.", 0.150881, "п.п.",
  "Первый вклад: (1+0,12/4)⁴−1 = 12,550881%. Разность с 12,40% равна +0,150881 п.п.",
  "Сначала приведите обе ставки к эффективным годовым. Разность двух процентов измеряется в процентных пунктах.",
);

export const delayedValue = transferCase(
  "T6-Q-TV-DEFERRED", "T6-01", "T6-Q-TV", "Вернуть стоимость хвоста на сегодня",
  "Хвостовой FCFF в конце года 3 равен 63 млн ₽, после этого растёт на 5% в год бессрочно. WACC 10% годовых. Какова стоимость только этого хвоста на дату сегодня? Потоки до года 3 не включайте.",
  "Стоимость хвоста сегодня", 1041.32231405, "млн ₽",
  "TV₂ = 63/(0,10−0,05) = 1260 млн ₽. Сегодня PV = 1260/1,10² = 1041,32 млн ₽.",
  "Хвост оценивается за год до первого FCFF. Затем перенесите TV₂ на сегодня.",
);
