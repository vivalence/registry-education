import { ValidationError, monad } from "@vivalence/typology";
import hall from "./freight/trails/buried-hall.json" with { type: "json" };
import { RIGHT, tally } from "./laws/stretch.js";
import * as types from "./types.js";

export const TRAILS = { [hall.slug]: hall };

export const refuse = (route, message) => {
  throw new ValidationError([{ message }], route);
};

export const fresh = (trail) => ({
  trail,
  seed: Math.floor(Math.random() * 2 ** 32),
  waypoint: 0,
  since: new Date().toISOString(),
  missed: null,
});

export const seated = async (ctx) => {
  const buffer = await ctx.entities.buffer.findOneOrFail(
    { id: ctx.input.buffer },
    { populate: ["thread"] },
  );
  if (types.run.faults(buffer.data.run).length === 0) return buffer;
  buffer.data = { ...buffer.data, run: fresh(hall.slug) };
  buffer.status = "ACTIVE";
  await ctx.entities.em.flush();
  return buffer;
};

export const ahead = (run) => {
  const steps = TRAILS[run.trail].steps;
  const waypoint = steps.findIndex(
    (step, index) => index > run.waypoint && step.type === "waypoint",
  );
  return {
    waypoint,
    stretches: waypoint === -1 ? [] : steps.slice(run.waypoint + 1, waypoint),
  };
};

export const taught = (ctx, stretch) =>
  ctx.entities.literal
    .find(
      { symbols: { $in: [stretch.lesson.symbol] } },
      { orderBy: [{ trait: { RANKED: { rank: "asc nulls last" } } }, { slug: "asc" }] },
    )
    .then((literals) => {
      if (literals.length === 0)
        refuse("/lesson", `the stretch ${stretch.slug} names no literal this daemon holds`);
      return literals;
    });

export const carved = async (ctx, trail) => {
  const stele = TRAILS[trail].steps.find((step) => step.beat === "rite");
  const sentence = await ctx.entities.literal.findOne({ symbols: { $in: [stele.sentence] } });
  if (sentence === null)
    refuse("/stele", `the stele of ${trail} carries no sentence this daemon holds`);
  return sentence;
};

export const counted = async (ctx, run, stretch) => {
  const literals = await taught(ctx, stretch);
  const since = new Date(run.since);
  const traces = await ctx.entities.note.find({
    traits: "TRACED",
    literal: { $in: literals.map((literal) => literal.id) },
    createdAt: { $gte: since },
  });
  const held = await monad.traverse(literals, async (literal) => {
    const before = await ctx.entities.note.findOne(
      {
        traits: "TRACED",
        literal: literal.id,
        createdAt: { $lt: since },
      },
      {
        orderBy: {
          createdAt: "desc",
          id: "desc",
        },
      },
    );
    return {
      slug: literal.slug,
      status: before === null ? "UNTOUCHED" : before.trait.TRACED.snapshot.status,
      rights: traces.filter(
        (trace) => trace.literal.id === literal.id && RIGHT.includes(trace.trait.TRACED.signal),
      ).length,
    };
  });
  return tally(stretch.lesson, run.missed, held);
};

export const owed = async (ctx, run) =>
  Object.assign(
    {},
    ...(await monad.traverse(ahead(run).stretches, (stretch) => counted(ctx, run, stretch))),
  );

export const moved = async (ctx, buffer, waypoint) => {
  const steps = TRAILS[buffer.data.run.trail].steps;
  buffer.data = {
    ...buffer.data,
    run: {
      ...buffer.data.run,
      waypoint,
      since: new Date().toISOString(),
      missed: null,
    },
  };
  if (waypoint === steps.length - 1) buffer.status = "DONE";
  await ctx.entities.em.flush();
  return {
    run: buffer.data.run,
    grants: steps[waypoint].grants,
  };
};
