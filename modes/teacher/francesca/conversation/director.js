import paladin from "@vivalence/paladin";
import { gestalten } from "@vivalence/runtime";
import { Path, shape, steer, v, Vector } from "@vivalence/typology";

export const primer = await paladin.find //
  .primer(new Path(import.meta.resolve("./director")));

export const director = new Vector()
  .use(async (ctx, next) => {
    ctx.hallucination.system = {
      ...ctx.hallucination.system,
      ...(await shape.primer.load(primer, ctx)),
      ...(await shape.primer.load(ctx.domain.primer, ctx)),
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
    ctx.hallucination.tools = {
      ...ctx.hallucination.tools,
      francesca_direction: {
        valence: "Write a direction to the actor.",
        input: v
          .object({ text: v.string().desc("context for the actor.") })
          .example({ text: "Card now: agua. On a miss: first sound." }),
        execute: async (tool) => {
          await ctx.entities.turn.chain({
            role: "system",
            parts: [{ type: "text", text: tool.input.text }],
            thread: ctx.actorThread.id,
            mode: ctx.mode.id,
          });
          return {
            message: "The actor reads it before the learner's next turn.",
          };
        },
      },
      post_to_main_thread: {
        valence:
          "Write a turn into the chat the learner reads beside the call.",
        input: v
          .object({
            text: v.string().desc("The turn as the learner reads it."),
          })
          .example({
            text: "como pan: no article when you eat bread in general.",
          }),
        execute: async (tool) => {
          await ctx.entities.turn.chain({
            role: "assistant",
            parts: [{ type: "text", text: tool.input.text }],
            thread: ctx.thread.id,
            mode: ctx.mode.id,
          });
          return { message: "It stands in the chat." };
        },
      },
      prime: {
        valence: "Load primer sections into the actor's system prompt.",
        input: v
          .object({
            references: v.array(v.string()).desc("One or many references."),
          })
          .example({
            references: ["/domain/language-learning/note/assessment"],
          }),
        execute: (tool) =>
          steer.dispatch.invoke(
            gestalten.tools.primer,
            "/primer/load",
            steer.strategy.direct,
          )({
            ...ctx,
            thread: ctx.actorThread,
            input: tool.input,
            output: undefined,
          }),
      },
      unprime: {
        valence: "Take primer sections out of the actor's system prompt.",
        input: v
          .object({
            references: v.array(v.string()).desc("One or many references."),
          })
          .example({
            references: ["/domain/language-learning/note/assessment"],
          }),
        execute: (tool) =>
          steer.dispatch.invoke(
            gestalten.tools.primer,
            "/primer/unload",
            steer.strategy.direct,
          )({
            ...ctx,
            thread: ctx.actorThread,
            input: tool.input,
            output: undefined,
          }),
      },
    };
    await next();
  })
  .use(async (ctx, next) => {
    if (ctx.directed.length === 0)
      ctx.hallucination.parts = [
        ...ctx.hallucination.parts,
        {
          type: "text",
          text: "The call opens. No intent is settled yet.",
        },
      ];
    await next();
  });
