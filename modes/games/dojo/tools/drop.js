import { Vector } from "@vivalence/typology";
import { DROP_INPUT } from "../aperture/index.js";

export const drop = new Vector().open(
  {
    nature: "/drop",
    valence:
      "Drop a template, run or contract kept for the learner, by its slug — it leaves their " +
      'library. Built-ins stay. Example: { slug: "run.1f3a9c2e" }.',
    input: DROP_INPUT,
  },
  async (ctx) =>
    (await ctx.mode.call.drop(ctx.input)).dropped
      ? { message: `${ctx.input.slug} dropped from the library.` }
      : {
          condition: "ERROR",
          message: `${ctx.input.slug} is no kept template, run or contract — nothing dropped.`,
        },
);
