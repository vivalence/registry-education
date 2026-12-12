import { traits } from "@vivalence/typology";
import * as types from "../types.js";

export const DOJO_TEMPLATE = traits.define("DOJO_TEMPLATE", { schematic: types.template });
export const DOJO_RUN = traits.define("DOJO_RUN", { schematic: types.run });
export const DOJO_CONTRACT = traits.define("DOJO_CONTRACT", { schematic: types.contract });
export const RAN = traits.define("RAN", { schematic: types.ran });
export const PAUSED = traits.define("PAUSED", { schematic: types.paused });

export const note = [DOJO_TEMPLATE, DOJO_RUN, DOJO_CONTRACT, RAN, PAUSED];
