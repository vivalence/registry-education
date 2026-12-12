import { Vector, monad } from "@vivalence/typology";
import * as types from "./types.js";
import * as hal from "./hal/index.js";
import { TRAILS, ahead, carved, moved, owed, refuse, seated, taught } from "./deal.js";

export const aperture = new Vector()
  .open({ nature: "/begin", input: types.BEGIN_INPUT }, async (ctx) => {
    const buffer = await seated(ctx);
    const trail = TRAILS[buffer.data.run.trail];
    const stretches = trail.steps.filter((step) => step.type === "stretch");
    const literals = await monad.traverse(stretches, (stretch) => taught(ctx, stretch));
    const sentence = await carved(ctx, trail.slug);
    return {
      run: buffer.data.run,
      trail,
      stele: {
        slug: sentence.slug,
        learning: sentence.trait.TRANSLATED.learning,
      },
      lessons: Object.fromEntries(
        stretches.map((stretch, index) => [
          stretch.slug,
          literals[index].map((literal) => ({
            id: literal.id,
            slug: literal.slug,
            learning: literal.trait.TRANSLATED.learning,
            known: literal.trait.TRANSLATED.known,
            audio: literal.traits.includes("VOCALIZED") ? literal.trait.VOCALIZED.asset.path : null,
          })),
        ]),
      ),
    };
  })

  .open({ nature: "/owed", input: types.OWED_INPUT }, async (ctx) => {
    const buffer = await seated(ctx);
    return { owed: await owed(ctx, buffer.data.run) };
  })

  .open({ nature: "/arrive", input: types.ARRIVE_INPUT }, async (ctx) => {
    const buffer = await seated(ctx);
    const run = buffer.data.run;
    const steps = TRAILS[run.trail].steps;
    if (ctx.input.waypoint <= run.waypoint)
      return {
        run,
        grants: [],
      };
    if (ctx.input.waypoint !== ahead(run).waypoint)
      refuse("/arrive", `step ${ctx.input.waypoint} is not the waypoint ahead of ${run.waypoint}`);
    if (steps[ctx.input.waypoint].beat === "rite")
      refuse("/arrive", "a stele is arrived at through its rite");
    const unpaid = Object.entries(await owed(ctx, run))
      .filter(([, count]) => count > 0)
      .map(([slug, count]) => `${slug} ${count}`);
    if (unpaid.length > 0) refuse("/arrive", `still owed: ${unpaid.join(" · ")}`);
    return moved(ctx, buffer, ctx.input.waypoint);
  })

  .open({ nature: "/rite", input: types.RITE_INPUT }, async (ctx) => {
    const buffer = await seated(ctx);
    const stele = ahead(buffer.data.run).waypoint;
    if (stele === -1 || TRAILS[buffer.data.run.trail].steps[stele].beat !== "rite")
      refuse("/rite", "no stele stands ahead of this run");
    const sentence = await carved(ctx, buffer.data.run.trail);
    const activity = await ctx.entities.activity.control({
      user: ctx.user.id,
      mode: ctx.mode.id,
      thread: buffer.thread.id,
    });
    const verdict = await ctx.cortex.hallucinate.choice.render({
      controller: activity.controller,
      ...hal.rite.round({
        expected: sentence.trait.TRANSLATED.known,
        answer: ctx.input.translated,
      }),
    });
    const took = hal.rite.took(verdict);
    await ctx.entities.literal.review(sentence, took ? "SUCCESS" : "MISTAKE");
    if (!took)
      return {
        took,
        verdict,
      };
    return {
      took,
      verdict,
      ...(await moved(ctx, buffer, stele)),
    };
  });
