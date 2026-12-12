import { v, Vector } from "@vivalence/typology";

export const assess = new Vector()
  .open(
    {
      nature: "/assessment/note",
      valence:
        "Append one observation about this learner to their assessment: how they learn, what " +
        "trips them, what works. One sentence, a fact you saw this session. It stays for every " +
        "later session in this daemon. Returns { message, note: [the assessment] }.",
      input: v
        .object({
          note: v
            .string()
            .desc("one observation, one sentence")
            .example("Freezes on verbs; give the infinitive first."),
        })
        .example({ note: "Freezes on verbs; give the infinitive first." }),
    },
    async (ctx) => {
      const held = await ctx.entities.note.assessment();
      const assessed = ctx.entities.note.claim(held, "ASSESSED");
      held.trait = {
        ...held.trait,
        ASSESSED: { ...assessed, notes: [...assessed.notes, ctx.input.note] },
      };
      await ctx.entities.em.flush();
      return { message: `noted (${assessed.notes.length + 1} notes)`, note: [held] };
    },
  )
  .open(
    {
      nature: "/assessment/write",
      valence:
        "Rewrite the standing assessment of this learner, whole: their level in your words, " +
        "their strengths, their gaps, how to teach them. It replaces the body; the single notes " +
        "stay. Read the assessment first. Returns { message, note: [the assessment] }.",
      input: v
        .object({
          body: v
            .string()
            .desc("the assessment as it stands from now on")
            .example("Solid A1. Food words hold; verb endings do not. Explain in English."),
        })
        .example({ body: "Solid A1. Food words hold; verb endings do not. Explain in English." }),
    },
    async (ctx) => {
      const held = await ctx.entities.note.assessment();
      const assessed = ctx.entities.note.claim(held, "ASSESSED");
      held.trait = { ...held.trait, ASSESSED: { ...assessed, body: ctx.input.body } };
      await ctx.entities.em.flush();
      return { message: "the assessment is rewritten", note: [held] };
    },
  );
