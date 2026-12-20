import { addContinuousPractice } from "../exam/continuous-cases";
import { lessons, problems } from "../content/finals/t1";
import { createCandidatePack } from "./finals-candidate";

import { savings } from "../content/finals/transfer";

export default addContinuousPractice(createCandidatePack("T1", "Финансовые решения и стоимость денег", lessons, [...problems, savings]));
