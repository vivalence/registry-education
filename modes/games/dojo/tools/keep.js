import { v, Vector } from "@vivalence/typology";
import * as types from "../types.js";
import * as library from "../session/library.js";

export const keep = new Vector().open(
  {
    nature: "/keep",
    valence:
      "Keep a template, run or contract for the learner — a note between the dojo and them, " +
      "listed in their library beside the built-ins under its own slug. A template is a named " +
      "set and the axes it is played with, a run a sequence of template slugs played leg after " +
      "leg, a contract terms over the learner's notes. Pass the slug of a kept one of that kind " +
      "to overwrite it; a built-in slug, or one another note holds, refuses. " +
      'Example: { kind: "run", body: { name: "warm up", legs: ["meet", "drill"] } }.',
    input: v.object({
      kind: v.enum(Object.keys(library.TRAIT)).desc("template · run · contract."),
      slug: v.string({ minLength: 1 }).desc("The note to overwrite. Omit = a new one.").optional(),
      body: v
        .union([types.template, types.run, types.contract])
        .desc("The template, run or contract, checked against its schema."),
    }),
  },
  async (ctx) => {
    const kept = await ctx.mode.call.keep(ctx.input);
    return { message: `${ctx.input.kind} "${kept.name}" kept as ${kept.slug}.` };
  },
);
