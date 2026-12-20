import { addContinuousPractice } from "../exam/continuous-cases";
import { readyActiveProblems } from "../exam/ready-active";
import { lessons, problems } from "../content/finals/t6";
import { createCandidatePack } from "./finals-candidate";

import { delayedValue } from "../content/finals/transfer";

export default addContinuousPractice(createCandidatePack("T6", "Оценка бизнеса и опционы", lessons, [...problems, ...readyActiveProblems.filter(problem => problem.topicId.startsWith("T6-")), delayedValue]));
