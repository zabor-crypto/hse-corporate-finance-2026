import { addContinuousPractice } from "../exam/continuous-cases";
import { bondResale, weightedScenarioBeta } from "../exam/polish-cases";
import { readyT123Problems } from "../exam/ready-t123";
import { lessons, problems } from "../content/finals/t2";
import { createCandidatePack } from "./finals-candidate";

const practice = readyT123Problems.filter(problem => problem.id.startsWith("T2-")).map(
  ({ theorySectionId, ...problem }): typeof problem => ({ ...problem, reviewStatus: "CONTENT_REVIEWED" }),
);
export default addContinuousPractice(createCandidatePack("T2", "Оценка финансовых активов и риск", lessons, [...problems, ...practice, bondResale, weightedScenarioBeta]));
