import { object } from "@vivalence/typology";
import { vocabulary } from "../set/index.js";
import { streakOf } from "../session/pio.js";
import * as terms from "./terms.js";

const DAY = 86_400_000;

const bounded = (where) => Boolean(where && Object.keys(where).length);

const traceOf = (note) => ({
  literal: note.literal.id,
  status: note.trait?.TRACED?.snapshot?.status,
  at: new Date(note.createdAt).toISOString(),
});

const retained = async (ctx, scope) =>
  (
    await ctx.entities.note.find(
      { traits: "RETAINED", ...scope },
      { fields: ["literal", "traits", "trait"] },
    )
  ).map((note) => ({
    literal: note.literal.id,
    ...object.pluck(ctx.entities.note.claim(note, "RETAINED"), ["status", "lastAt"]),
  }));

const traced = async (ctx, scope, from) =>
  (
    await ctx.entities.note.find(
      { traits: "TRACED", ...scope, createdAt: { $gte: new Date(from) } },
      { fields: ["literal", "trait", "createdAt"], orderBy: { createdAt: "asc" } },
    )
  ).map(traceOf);

const prior = async (ctx, ids, from) => {
  if (!ids.length) return [];
  const notes = await ctx.entities.note.find(
    { traits: "TRACED", literal: { $in: ids }, createdAt: { $lt: new Date(from) } },
    { fields: ["literal", "trait", "createdAt"], orderBy: { createdAt: "desc" } },
  );
  const latest = new Map();
  for (const note of notes) if (!latest.has(note.literal.id)) latest.set(note.literal.id, traceOf(note));
  return [...latest.values()];
};

const streak = async (ctx, now) => {
  const assessment = await ctx.entities.note.findOne({ slug: "assessment" });
  return assessment?.traits?.includes("STREAK") ? streakOf(ctx.entities.note.claim(assessment, "STREAK"), now) : null;
};

const ledgerFor = async (ctx, where, members, { day, now, standing }) => {
  const wants = (measure) => members.some((term) => term.measure === measure);
  const ids = bounded(where) ? await vocabulary(ctx, where) : null;
  const scope = ids ? { literal: { $in: ids } } : {};
  const from = terms.earliest(members, day);
  const [held, history] = await Promise.all([wants("updated") ? retained(ctx, scope) : [], wants("moved") ? traced(ctx, scope, from) : []]);
  const before = wants("moved") ? await prior(ctx, [...new Set(history.map((trace) => trace.literal))], from) : [];
  return terms.ledgerOf({ total: ids?.length ?? null, retained: held, traced: history, prior: before, streak: standing, since: day, now });
};

export const measure = async (ctx, contract, { since, now = Date.now() } = {}) => {
  const list = contract.terms ?? [];
  const day = since ?? new Date(now - DAY).toISOString();
  const standing = list.some((term) => !terms.scoped(term)) ? await streak(ctx, now) : null;
  const groups = new Map();
  for (const term of list.filter(terms.scoped)) groups.set(terms.keyOf(term.where), [...(groups.get(terms.keyOf(term.where)) ?? []), term]);
  const ledgers = new Map(
    await Promise.all([...groups].map(async ([key, members]) => [key, await ledgerFor(ctx, members[0].where, members, { day, now, standing })])),
  );
  const base = terms.ledgerOf({ streak: standing, since: day, now });
  return terms.summary(list.map((term) => terms.read(term, terms.scoped(term) ? ledgers.get(terms.keyOf(term.where)) : base)));
};
