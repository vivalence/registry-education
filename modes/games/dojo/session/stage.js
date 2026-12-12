import { object } from "@vivalence/typology";
import * as types from "../types.js";
import * as library from "./library.js";
import { resolve, empty, projection } from "../set/index.js";

export const staked = (axes = {}, stakes = []) =>
  stakes.reduce((held, key) => ({ ...held, ...(types.STAKES[key]?.axes ?? {}) }), { ...axes });

export const legOf = (template, { stakes = [] } = {}) => ({
  ...(template.slug ? { template: template.slug } : {}),
  name: template.name,
  set: template.set,
  axes: staked(object.pluck(template.axes ?? {}, types.SETUP), stakes),
});

const templates = async (ctx, slugs) => (await Promise.all(slugs.map((slug) => library.template(ctx, slug)))).filter(Boolean);

export const plan = async (ctx, { kind, ref, template, stakes = [] }) => {
  if (kind === "quick") {
    const held = template ?? (await library.template(ctx, ref));
    if (!held) return null;
    return { kind, ...((held.slug ?? ref) ? { ref: held.slug ?? ref } : {}), name: held.name, stakes, legs: [legOf(held, { stakes })] };
  }
  if (kind === "run") {
    const run = await library.one(ctx, "run", ref);
    if (!run) return null;
    const legs = (await templates(ctx, run.legs)).map((held) => legOf(held, { stakes }));
    return { kind, ref, name: run.name, stakes, legs };
  }
  return null;
};

export const implicit = (data = {}) => ({
  kind: "quick",
  name: "set",
  legs: [{ name: "set", set: data.set ?? [], axes: object.pluck(data, types.SETUP) }],
  at: 0,
  results: [],
  phase: "playing",
});

const draw = (ctx, leg) => resolve(ctx, { set: leg.set }, { prompt: leg.axes?.prompt });

const skipped = (leg) => ({ name: leg.name, attempts: 0, reps: 0, reviews: 0, satisfied: 0, clean: false, outcome: "complete", skipped: true });

export const forward = async (ctx, session) => {
  const results = [...session.results];
  for (let at = session.at; at < session.legs.length; at += 1) {
    const leg = session.legs[at];
    const resolved = await draw(ctx, leg);
    if (!empty(resolved)) return { session: { ...session, at, results }, leg, resolved };
    results.push(skipped(leg));
  }
  return { session: { ...session, at: session.legs.length, results }, leg: null, resolved: null };
};

export const loaded = (session, leg, resolved) => ({
  data: { ...object.pluck(leg.axes ?? {}, types.SETUP), set: leg.set, knowables: resolved.knowables, session },
  literals: resolved.literals,
  symbols: projection(leg.set),
});

const record = async (ctx, session) => {
  const parent = await library.note(ctx, session.kind === "quick" ? "template" : "run", session.ref);
  const played = session.results.filter((result) => !result.skipped);
  if (!played.length) return;
  ctx.entities.note.create({
    ...library.owner(ctx),
    mode: library.modeOf(ctx),
    slug: `ran.${crypto.randomUUID()}`,
    ...(parent ? { parent } : {}),
    traits: ["RAN"],
    trait: {
      RAN: {
        kind: session.kind,
        ...(session.ref ? { ref: session.ref } : {}),
        name: session.name,
        legs: played.length,
        clean: played.filter((result) => result.clean).length,
      },
    },
  });
};

export const finish = async (ctx, session) => {
  const done = { ...session, phase: "done" };
  await record(ctx, done);
  return done;
};

export const settle = async (ctx, session) => {
  const moved = await forward(ctx, session);
  if (moved.leg) return loaded(moved.session, moved.leg, moved.resolved);
  return { data: null, session: await finish(ctx, moved.session) };
};
