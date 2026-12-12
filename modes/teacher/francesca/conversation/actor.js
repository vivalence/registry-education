import paladin from "@vivalence/paladin";
import { Path, shape, Vector } from "@vivalence/typology";

export const primer = await paladin.find.primer(new Path(import.meta.resolve("./actor")));

export const actor = new Vector()
  .use(async (ctx, next) => {
    ctx.hallucination.system = {
      ...(await shape.primer.load(primer, ctx)),
      ...(await shape.primer.load(ctx.domain.primer, ctx)),
      ...ctx.hallucination.system,
    };
    await next();
  })
  .use(async (ctx, next) => {
    ctx.hallucination.system = {
      ...ctx.hallucination.system,
      language: `The learner knows ${ctx.statics.language.known.name} and is learning ${ctx.statics.language.learning.name}.`,
    };
    await next();
  })
  .use(async (ctx, next) => {
    const from = ctx.hallucination.turns.findIndex(
      (turn, index) =>
        index >= ctx.hallucination.turns.length - ctx.conversational.actor.window &&
        turn.role === "user",
    );
    if (from > 0) {
      const rendered = await ctx.cortex.hallucinate.dialogue.render({
        controller: ctx.controller.branch("memory"),
        system: {
          memory:
            "Below is the early stretch of a spoken lesson. Compress it into what the teacher " +
            "must still remember: the cards covered, each miss, what she promised. Five lines.",
        },
        turns: [
          {
            role: "user",
            parts: [
              {
                type: "text",
                text: ctx.hallucination.turns
                  .slice(0, from)
                  .map((turn) => `${turn.role}: ${turn.parts.map((part) => part.text).join(" ")}`)
                  .join("\n"),
              },
            ],
          },
        ],
        settings: { effort: "none" },
        policy: { ...ctx.hallucination.policy, rounds: 1 },
      });
      ctx.hallucination.system = { ...ctx.hallucination.system, memory: rendered.product.message };
      ctx.hallucination.turns = ctx.hallucination.turns.slice(from);
    }
    await next();
  });
