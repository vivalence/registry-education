import { ValidationError, Vector, object, v } from "@vivalence/typology";
import * as hal from "../hal/index.js";
import * as types from "../types.js";
import * as fold from "../fold.js";
import { resolve, projection, count } from "../set/index.js";
import * as library from "../session/library.js";
import * as stage from "../session/stage.js";
import * as pio from "../session/pio.js";
import { measure } from "../contract/measure.js";

const DAY = 86_400_000;

const since = v.string().desc("ISO start of the learner's day: contract windows are read from it.").optional();

const KEEP_INPUT = v.object({
  kind: v.enum(Object.keys(library.TRAIT)).desc("template · run · contract."),
  slug: v.string({ minLength: 1 }).desc("The note to overwrite. Omit = a new one.").optional(),
  body: v.any().desc("The template, run or contract, checked against its schema."),
});

export const DROP_INPUT = v.object({ slug: v.string().desc("A template, run or contract note.") });

const ACTIVATE_INPUT = v.object({
  kind: v.enum(Object.keys(library.TRAIT)).desc("template · run · contract."),
  slug: v.string().desc("Built in or kept."),
  active: v.boolean().desc("false switches it off: it stays in the library, marked active: false, and drops out of home, the run shelf and the sensei's shelf."),
});

const MEASURE_INPUT = v.object({
  contract: types.contract.desc("A contract in the making — measured as it stands.").optional(),
  slugs: v.array(v.string()).desc("Kept contracts to measure. Omit = every one.").optional(),
  since,
});

const STAGE_INPUT = v.object({
  buffer: v.string().desc("The dojo buffer the session is staged on."),
  kind: v.enum(types.KINDS),
  ref: v.string().desc("A template or run slug.").optional(),
  template: types.template.desc("quick: a template in the making, played as it stands.").optional(),
  stakes: v.array(v.enum(Object.keys(types.STAKES))).desc("Axis overrides laid over every leg.").optional(),
});

const ADVANCE_INPUT = v.object({
  buffer: v.string().desc("The dojo buffer whose leg just ended."),
  at: v.integer({ minimum: 0 }).desc("The leg the result is for — a stale advance is ignored.").optional(),
  result: types.result,
});

const PIO_INPUT = v.object({});

const JUDGE_INPUT = v.object({
  typed: v.string().desc("What the learner wrote."),
  knowable: types.knowable.desc("The knowable being judged — carries both faces, its tokens and its literal."),
  recall: v.enum(["KNOWN", "LEARNING"]).desc("Which face the learner had to produce."),
});

const RESOLVE_INPUT = v.object({
  set: types.set,
  prompt: types.prompt.optional(),
  blacklist: v.array(v.rel(v.literal())).desc("Ids already played — continuous refill passes them.").optional(),
});

const COUNT_INPUT = v.object({
  wheres: v.array(types.query).desc("Queries to count under the ontology guard — one count per entry, pick-independent."),
});

export const catalog = async (daemon, { search, traits, limit }) => {
  const like = search ? `%${search}%` : null;
  const where = {
    ...(like
      ? { $or: [{ slug: { $like: like } }, { trait: { LABELED: { name: { $like: like } } } }] }
      : {}),
    ...(traits?.length ? { traits: { $overlap: traits } } : {}),
  };
  const [symbols, tallies] = await Promise.all([
    daemon.entities.symbol.find(where),
    daemon.entities.em
      .getConnection()
      .execute(
        "SELECT symbol_entity_id AS symbol, count(*) AS literals FROM symbol_literals GROUP BY symbol_entity_id",
      ),
  ]);
  const counted = new Map(tallies.map((tally) => [tally.symbol, Number(tally.literals)]));
  return symbols
    .map((symbol) => ({
      slug: symbol.slug,
      traits: symbol.traits ?? [],
      literals: counted.get(symbol.id) ?? 0,
      ...(symbol.trait?.LABELED?.name ? { name: symbol.trait.LABELED.name } : {}),
    }))
    .sort((left, right) => right.literals - left.literals || left.slug.localeCompare(right.slug))
    .slice(0, limit ?? Infinity);
};

const SYMBOLS_INPUT = v.object({
  search: v.string().desc("Matched against the symbol slug and its LABELED name.").optional(),
  traits: v
    .array(v.enum(types.SYMBOL_TRAITS))
    .desc("Symbol kinds that qualify — the symbol repository's traits.$overlap.")
    .optional(),
  limit: v.integer({ minimum: 1 }).desc("Rows returned, by literal count. Omit = every symbol that matches.").optional(),
});

const SETUP_INPUT = v.object({
  buffer: v.string().desc("The dojo buffer being set up."),
  set: types.set.optional(),
  ...types.AXES,
});

const ROUND_INPUT = v.object({
  buffer: v.string().desc("The dojo buffer whose round is being kept."),
  round: types.round
    .desc("The round as it stands. Omit = the round is over and its key is cleared.")
    .optional(),
});

const COMMISSION_INPUT = v.object({
  buffer: v.string().desc("The dojo buffer — its own declared set drives the draw."),
});

const keepQuietly = async (entities, buffer, data) => {
  const em = entities.em;
  const meta = em.getMetadata().get(entities.buffer.getEntityName());
  const table = meta.tableName;
  const column = (property) => meta.properties[property].fieldNames[0];
  await em.getConnection().execute(`update ${table} set ${column("data")} = ? where ${column("id")} = ?`, [JSON.stringify(data), buffer.id]);
  await em.refresh(buffer);
};

const held = (ctx) =>
  ctx.entities.buffer.findOneOrFail(
    { id: ctx.input.buffer },
    {
      populate: [
        "literals",
        "literals.uses",
        "literals.uses.symbols",
        "literals.uses.notes",
        "literals.symbols",
        "literals.notes",
        "symbols",
      ],
    },
  );

const review = async (ctx, identifier, grade) => {
  if (!identifier || !grade) return;
  const literal = await ctx.entities.literal.findOne(identifier);
  if (!literal) return;
  return ctx.entities.literal.review(literal, grade);
};

const row = (cards) => (literal) => ({
  ...(cards.get(literal.id) ?? fold.fromLiteral(literal)),
  slug: literal.slug,
  rank: literal.rank,
  status: literal.assess()?.status ?? "UNTOUCHED",
});

const rows = (resolved) => ({
  clauses: resolved.clauses.map((entry) => ({
    count: entry.count,
    literals: entry.literals.map(row(resolved.cards)),
    knowables: entry.knowables,
  })),
  total: resolved.literals.length + resolved.knowables.length,
});

const mount = async (ctx, buffer, settled) => {
  if (settled.data) {
    buffer.literals.set(settled.literals);
    buffer.symbols.set(await ctx.entities.symbol.findByIdentifiers(settled.symbols));
    buffer.data = { ...settled.data, ...object.pluck(buffer.data, Object.keys(types.SCREEN)) };
  } else {
    const { round, ...rest } = buffer.data ?? {};
    buffer.data = { ...rest, session: settled.session };
  }
  await ctx.entities.em.flush();
  return buffer;
};

export const aperture = new Vector()
  .open({ nature: "/library" }, (ctx) => library.library(ctx))

  .open({ nature: "/keep", input: KEEP_INPUT }, (ctx) => library.keep(ctx, ctx.input))

  .open({ nature: "/drop", input: DROP_INPUT }, (ctx) => library.drop(ctx, ctx.input))

  .open({ nature: "/activate", input: ACTIVATE_INPUT }, (ctx) => library.activate(ctx, ctx.input))

  .open({ nature: "/measure", input: MEASURE_INPUT }, async (ctx) => {
    const { contract, slugs, since: day } = ctx.input;
    if (contract) return [await measure(ctx, contract, { since: day })];
    const kept = (await library.library(ctx)).contracts.filter((entry) => !slugs?.length || slugs.includes(entry.slug));
    const readings = [];
    for (const entry of kept) readings.push({ slug: entry.slug, name: entry.name, ...(await measure(ctx, entry, { since: day })) });
    return readings;
  })

  .open({ nature: "/pio", input: PIO_INPUT }, async (ctx) => {
    const [assessment, notes] = await Promise.all([
      ctx.entities.note.findOne({ slug: "assessment" }),
      ctx.entities.note.find({ traits: "RAN", mode: library.modeOf(ctx) }, { orderBy: { createdAt: "asc" } }),
    ]);
    const held = (name) => (assessment?.traits?.includes(name) ? ctx.entities.note.claim(assessment, name) : null);
    const ran = notes.map((note) => ({ ...note.trait.RAN, at: new Date(note.createdAt).toISOString() }));
    return pio.rollup({ measured: held("MEASURED"), streak: held("STREAK"), ran });
  })

  .open({ nature: "/stage", input: STAGE_INPUT }, async (ctx) => {
    const buffer = await held(ctx);
    const planned = await stage.plan(ctx, ctx.input);
    if (!planned)
      throw new ValidationError([{ message: `nothing to stage for ${ctx.input.kind} ${ctx.input.ref ?? ""}`.trim() }], "/stage");
    return mount(ctx, buffer, await stage.settle(ctx, { ...planned, at: 0, results: [], phase: "playing" }));
  })

  .open({ nature: "/advance", input: ADVANCE_INPUT }, async (ctx) => {
    const buffer = await held(ctx);
    const current = buffer.data?.session ?? stage.implicit(buffer.data ?? {});
    if (current.phase === "done" || (ctx.input.at != null && ctx.input.at !== current.at)) return buffer;
    const session = { ...current, results: [...current.results, ctx.input.result], at: current.at + 1 };
    return mount(ctx, buffer, await stage.settle(ctx, session));
  })

  .open({ nature: "/resolve", input: RESOLVE_INPUT }, async (ctx) => {
    const resolved = await resolve(
      ctx,
      { set: ctx.input.set },
      { prompt: ctx.input.prompt, blacklist: ctx.input.blacklist ?? [] },
    );
    return rows(resolved);
  })

  .open({ nature: "/count", input: COUNT_INPUT }, async (ctx) => ({
    counts: await Promise.all(ctx.input.wheres.map((where) => count(ctx, where))),
  }))

  .open({ nature: "/setup", input: SETUP_INPUT }, async (ctx) => {
    const buffer = await held(ctx);
    const set = ctx.input.set ?? buffer.data?.set ?? [];
    buffer.data = {
      ...object.pluck(buffer.data ?? {}, ["knowables", "target", "round", "session"]),
      ...object.pluck(buffer.data, Object.keys(types.SCREEN)),
      ...object.pluck(ctx.input, types.SETUP),
      set,
    };
    buffer.symbols.set(await ctx.entities.symbol.findByIdentifiers(projection(set)));
    await ctx.entities.em.flush();
    return buffer;
  })

  .open({ nature: "/round", input: ROUND_INPUT }, async (ctx) => {
    const faults = ctx.input.round ? types.round.faults(ctx.input.round) : [];
    if (faults.length)
      throw new ValidationError(
        faults.map((fault) => ({ message: `${fault.at} ${fault.reason}` })),
        "/round",
      );
    const buffer = await ctx.entities.buffer.findOneOrFail({ id: ctx.input.buffer });
    const { round: previous, ...rest } = buffer.data ?? {};
    const next = ctx.input.round ? { ...rest, round: ctx.input.round } : rest;
    await keepQuietly(ctx.entities, buffer, next);
    return { round: Boolean(ctx.input.round) };
  })

  .open({ nature: "/commission", input: COMMISSION_INPUT }, async (ctx) => {
    const buffer = await held(ctx);
    const resolved = await resolve(ctx, { set: buffer.data?.set ?? [] }, { prompt: buffer.data?.prompt });
    buffer.literals.set(resolved.literals);
    buffer.data = { ...buffer.data, knowables: resolved.knowables };
    await ctx.entities.em.flush();
    return buffer;
  })

  .open({ nature: "/symbols", input: SYMBOLS_INPUT }, (ctx) => catalog(ctx, ctx.input))

  .open({ nature: "/traits" }, async (ctx) => {
    const counts = await Promise.all(types.TRAITS.map((name) => count(ctx, { traits: [name] })));
    return types.TRAITS.map((name, index) => ({ name, literals: counts[index] }));
  })

  /* @beef benched — the ✦ assistant, future music. Revive as /provision {text, state:{set, axes}}
     → {reply, clause?, axes?}: ONE rule proposal the drawer loads INTO THE BUILDER, axes applied
     directly; never adds, never starts.

  .open({ nature: "/provision", input: PROVISION_INPUT }, async (ctx) => {
    const language = ctx.statics.language;
    const symbols = await ctx.entities.symbol.find({});
    const activity = await ctx.entities.activity.control({ user: ctx.user?.id ?? null, mode: ctx.mode.id, thread: ctx.thread?.id ?? null });
    const render = await ctx.cortex.hallucinate.object.render({
      controller: activity.controller,
      policy: { tier: "balanced" },
      system: { identity: hal.provision.identity(language) },
      turns: [{ role: "user", parts: [{ type: "text", text: hal.provision.request(vocabulary(symbols), ctx.input.state ?? {}, ctx.input.text) }] }],
      output: { schema: hal.provision.output },
    });
    const out = render.product.object ?? {};
    if (!out.clause) return out;
    const { set, unknown } = await validated(ctx, [out.clause]);
    return { ...out, clause: set[0], ...(unknown.length ? { reply: `${out.reply ?? ""} Unknown symbols dropped: ${unknown.join(", ")}.`.trim() } : {}) };
  })

  const PROVISION_INPUT = v.object({
    text: v.string().desc("Freeform request — a rule to build, axes to set."),
    state: v.object({ set: types.set.optional(), axes: v.object({}).optional() }).desc("The buffer's current declared state.").optional(),
  });
  const GROUP_LIMIT = 40;
  const vocabulary = (symbols) => {
    const groups = new Map();
    for (const symbol of symbols) {
      const parts = symbol.slug.split(".");
      const prefix = parts.length > 1 ? parts.slice(0, -1).join(".") : "";
      if (!groups.has(prefix)) groups.set(prefix, []);
      groups.get(prefix).push(symbol);
    }
    return [...groups.entries()].map(([prefix, members]) =>
      members.length > GROUP_LIMIT
        ? `${prefix}.* — ${members.length} symbols shaped ${prefix}.<value>, e.g. ${members.slice(0, 5).map((symbol) => symbol.slug).join(", ")}`
        : members.map((symbol) => symbol.slug).join(", "),
    );
  };
  const validated = async (ctx, set = []) => {
    const wanted = projection(set);
    if (!wanted.length) return { set, unknown: [] };
    const known = new Set((await ctx.entities.symbol.find({ slug: { $in: wanted } })).map((symbol) => symbol.slug));
    const unknown = wanted.filter((slug) => !known.has(slug));
    if (!unknown.length) return { set, unknown };
    const keep = (slugs) => slugs?.filter((slug) => known.has(slug));
    const cleaned = set.map((clause) => {
      const symbols = clause.where?.symbols;
      if (!symbols) return clause;
      const next = Array.isArray(symbols) ? keep(symbols) : { $all: keep(symbols.$all), $in: keep(symbols.$in), $none: keep(symbols.$none) };
      return { ...clause, where: { ...clause.where, symbols: next } };
    });
    return { set: cleaned, unknown };
  };
  */

  .open({ nature: "/judge", input: JUDGE_INPUT }, async (ctx) => {
    const language = ctx.statics.language;
    const knowable = ctx.input.knowable;
    const tokens = knowable.tokens ?? [];

    const activity = await ctx.entities.activity.control({ user: ctx.user?.id ?? null, mode: ctx.mode.id, thread: ctx.thread?.id ?? null });
    const render = await ctx.cortex.hallucinate.object.render({
      controller: activity.controller,
      policy: { tier: "balanced" },
      system: {
        rubric: hal.judge.rubric(language, {
          typed: ctx.input.typed,
          known: knowable.known,
          learning: knowable.learning,
          recall: ctx.input.recall,
          tokens,
        }),
      },
      turns: [],
      output: { schema: hal.judge.output },
    });

    const evaluation = render.product.object;
    const graded = tokens.map((token, index) => ({
      ...token,
      ...(evaluation?.tokens?.find((entry) => entry.index === index) ?? {
        grade: evaluation?.overall?.grade,
      }),
    }));

    await Promise.all([
      review(ctx, knowable.literal, evaluation?.overall?.grade),
      ...graded.map((token) => review(ctx, token.literal, token.grade)),
    ]);

    await ctx.entities.em.flush();

    return { overall: evaluation?.overall, tokens: graded };
  });
