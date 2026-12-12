import { v, Vector } from "@vivalence/typology";
import * as types from "../types.js";

export const session = new Vector().open(
  {
    nature: "/session",
    valence:
      "Put one of the learner's templates or runs on the screen by its slug — [Library] lists the runs. " +
      "A run plays its templates leg after leg. Built-in template slugs: " +
      Object.keys(types.PRESETS).join(" · ") +
      ". Stakes lay axes over every leg: " +
      Object.entries(types.STAKES)
        .map(([key, stake]) => `${key} = ${stake.note}`)
        .join("; ") +
      '. Example: { kind: "run", ref: "run.1f3a9c2e" }.',
    input: v.object({
      kind: v.enum(types.KINDS),
      ref: v.string().desc("The template, run or contract slug."),
      stakes: v.array(v.enum(Object.keys(types.STAKES))).optional(),
    }),
  },
  async (ctx) => {
    const game = ctx.modes.game?.["dojo"];
    if (!game) return { condition: "ERROR", message: "dojo is not mounted" };
    const emission = await game.emit.session({
      kind: ctx.input.kind,
      ref: ctx.input.ref,
      ...(ctx.input.stakes?.length ? { stakes: ctx.input.stakes } : {}),
      ...(ctx.thread ? { thread: ctx.thread } : {}),
    });
    const [buffer] = emission.product.buffer ?? [];
    const staged = buffer?.data?.session;
    return {
      message: staged
        ? `${staged.kind} "${staged.name}" on screen — leg ${staged.at + 1} of ${staged.legs.length}, ${staged.legs[staged.at]?.name}.`
        : `nothing to stage for ${ctx.input.kind} ${ctx.input.ref} — no such slug, or every leg drew nothing.`,
      ...emission.product,
    };
  },
);
