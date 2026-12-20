import { addContinuousPractice } from "../exam/continuous-cases";
import { readyActiveProblems } from "../exam/ready-active";
import { lessons, problems } from "../content/finals/t5";
import { createCandidatePack } from "./finals-candidate";

export default addContinuousPractice(createCandidatePack("T5", "Моделирование и структура капитала", lessons, [...problems, ...readyActiveProblems.filter(problem => problem.topicId.startsWith("T5-"))]));
