import { Vector } from "@vivalence/typology";
import * as types from "./types.js";
import { fresh } from "./deal.js";

export const emitter = new Vector().open({ nature: "/enter", input: types.ENTER_INPUT }, (ctx) =>
  ctx.mode.buffer({ data: { run: fresh(ctx.input.trail) } }),
);
