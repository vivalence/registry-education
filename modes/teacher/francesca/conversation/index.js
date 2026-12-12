import { Vector } from "@vivalence/typology";
import { actor } from "./actor.js";
import { director } from "./director.js";
import { appraise } from "./appraise.js";

export const conversation = new Vector();
conversation.branch("/actor").graft(actor);
conversation.branch("/director").graft(director, appraise);
