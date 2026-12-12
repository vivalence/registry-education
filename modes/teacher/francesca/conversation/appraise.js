import paladin from "@vivalence/paladin";
import { belt, Path, shape, steer, v, Vector } from "@vivalence/typology";

export const primer = await paladin.find.primer(new Path(import.meta.resolve("./appraise")));

export const appraise = new Vector().use(async (ctx, next) => {
  ctx.hallucination.tools = {
    ...ctx.hallucination.tools,
    appraise: {
      valence:
        "Review what the learner said since your last appraisal. A reviewer reads the call, " +
        "finds the literals in the learner's speech and reviews each by how it went. Call it " +
        "after three to five learner turns, or at once when something significant happened: " +
        "about 10 to 25 literals a call. Returns one line per review.",
      input: v.object({}),
      execute: async (tool) => {
        const heard = ctx.said.filter(belt.conversation.spoken);
        const marks = ctx.directed
          .flatMap((turn) => turn.parts)
          .filter((part) => part.type === "tool_result" && "appraised" in part.product)
          .map((part) => part.product.appraised);
        const from = heard.findLastIndex((turn) => marks.includes(turn.id)) + 1;
        if (from === heard.length) return { message: "Nothing was said since the last appraisal." };
        tool.controller.stdout.log({ heard: heard.length - from });

        const call = (signal, input) =>
          steer.dispatch.invoke(ctx.domain.aperture, signal, steer.strategy.bare)(input);
        const rendered = await ctx.cortex.hallucinate.dialogue.render({
          controller: tool.controller.branch("dialogue"),
          policy: { tier: "fast" },
          system: {
            ...(await shape.primer.load(primer, ctx)),
            language:
              `The learner knows ${ctx.statics.language.known.name} ` +
              `and is learning ${ctx.statics.language.learning.name}.`,
          },
          turns: [
            {
              role: "user",
              parts: [
                ...belt.conversation.telling(heard.slice(0, from), []),
                { type: "text", text: "Appraise what follows." },
                ...belt.conversation.telling(heard.slice(from), []),
              ],
            },
          ],
          tools: new Vector()
            .open(
              {
                nature: "/annotate",
                valence: "Find the literals in a text the learner said.",
                input: v
                  .object({ text: v.string().desc("One learner entry, as it stands.") })
                  .example({ text: "Me gusta música." }),
              },
              async (inline) => {
                const annotated = await call("annotate/text", inline.input);
                inline.controller.stdout.log({ annotated });
                return annotated;
              },
            )
            .open(
              {
                nature: "/review",
                valence: "Record the signal each literal earned. One call, every literal once.",
                input: v.object({
                  reviews: v.array(
                    v.object({
                      literal: v.string().desc("A slug, exactly as annotate reported it."),
                      signal: v
                        .enum(ctx.domain.schematics.SIGNAL)
                        .desc(
                          "MASTERY — instant and effortless, no hesitation or hints · " +
                            "SUCCESS — correct, even if slow or self-corrected · " +
                            "NEUTRAL — shown or told without being tested, or skipped · " +
                            "MISTAKE — wrong but close (right family, wrong ending) · " +
                            "FAILURE — blank, wrong, or needed the answer.",
                        ),
                    }),
                    { minItems: 1 },
                  ),
                }),
              },
              async (inline) => {
                const reviewed = [];
                for (const review of inline.input.reviews) {
                  const note = await call("review/literal", review);
                  reviewed.push(
                    note.status === "bounce"
                      ? `${review.literal} — ${note.message}`
                      : `${review.literal} ${review.signal} → ${note.trait.RETAINED.status}, ` +
                          `next ${note.trait.RETAINED.due?.slice(0, 10) ?? "—"}`,
                  );
                }
                inline.controller.stdout.log({ reviewed });
                return { product: { reviewed } };
              },
            ),
        });

        return {
          message: [...(rendered.product.reviewed ?? []), rendered.product.message].join("\n"),
          appraised: heard.at(-1).id,
        };
      },
    },
  };
  await next();
});
