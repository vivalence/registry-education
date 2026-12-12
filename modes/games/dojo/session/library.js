import { ValidationError } from "@vivalence/typology";
import * as types from "../types.js";
import { mentioned, projection } from "../set/where.js";

export const TRAIT = { template: "DOJO_TEMPLATE", run: "DOJO_RUN", contract: "DOJO_CONTRACT" };

const SCHEMA = { template: types.template, run: types.run, contract: types.contract };

const PROJECTED = {
  template: (body) => projection(body.set),
  run: () => [],
  contract: (body) => [...new Set((body.terms ?? []).flatMap((term) => mentioned(term.where?.symbols)))],
};

export const owner = (ctx) => {
  const ambient = ctx.entities.em.getContext();
  return { ...ambient.getFilterParams("user"), ...ambient.getFilterParams("daemon") };
};

export const modeOf = (ctx) => ctx.mode.entity.id;

export const contracts = () =>
  Object.entries(types.CONTRACTS).map(([slug, contract]) => ({ slug, builtin: true, ...contract }));

export const runs = () => Object.entries(types.RUNS).map(([slug, run]) => ({ slug, builtin: true, ...run }));

const BUILT = { template: () => builtins(), run: () => runs(), contract: () => contracts() };

const built = (kind, slug) => BUILT[kind]?.().find((entry) => entry.slug === slug) ?? null;

export const builtins = () =>
  Object.entries(types.PRESETS).map(([slug, preset]) => ({
    slug,
    builtin: true,
    name: slug,
    note: preset.note,
    set: [{ pick: "feed", ...(preset.where ? { where: preset.where } : {}), limit: preset.count ?? types.PRESET_FEED }],
    axes: { ...types.DEFAULTS, ...preset.axes },
  }));

const shaped = (kind) => (note) => ({ slug: note.slug, ...note.trait?.[TRAIT[kind]] });

export const listed = async (ctx, kind) =>
  (await ctx.entities.note.find({ traits: TRAIT[kind], mode: modeOf(ctx) }, { orderBy: { createdAt: "asc" } })).map(
    shaped(kind),
  );

const PAUSED = "paused";

const switches = (ctx) => ctx.entities.note.findOne({ slug: PAUSED, traits: "PAUSED", mode: modeOf(ctx) });

const SHELF = { template: "templates", run: "runs", contract: "contracts" };

export const paused = async (ctx) => {
  const held = (await switches(ctx))?.trait?.PAUSED ?? {};
  return Object.fromEntries(Object.values(SHELF).map((key) => [key, new Set(held[key] ?? [])]));
};

export const activate = async (ctx, { kind, slug, active }) => {
  const found = await switches(ctx);
  const held = found ?? ctx.entities.note.create({ ...owner(ctx), mode: modeOf(ctx), slug: PAUSED, traits: ["PAUSED"], trait: {} });
  const current = held.trait?.PAUSED ?? {};
  const off = new Set(current[SHELF[kind]] ?? []);
  if (active) off.delete(slug);
  else off.add(slug);
  held.trait = { ...held.trait, PAUSED: { ...current, [SHELF[kind]]: [...off] } };
  await ctx.entities.em.flush();
  return { kind, slug, active: !off.has(slug) };
};

const marked = (entries, off) => entries.map((entry) => ({ ...entry, active: !off.has(entry.slug) }));

export const library = async (ctx) => {
  const [templates, runs, kept] = await Promise.all(["template", "run", "contract"].map((kind) => listed(ctx, kind)));
  const off = await paused(ctx);
  return {
    templates: marked([...builtins(), ...templates], off.templates),
    runs: marked([...BUILT.run(), ...runs], off.runs),
    contracts: marked([...contracts(), ...kept], off.contracts),
  };
};

export const note = (ctx, kind, slug) =>
  slug ? ctx.entities.note.findOne({ slug, traits: TRAIT[kind], mode: modeOf(ctx) }) : null;

export const one = async (ctx, kind, slug) => {
  const found = built(kind, slug) ?? (await note(ctx, kind, slug));
  return !found ? null : found.builtin ? found : shaped(kind)(found);
};

export const template = (ctx, slug) => one(ctx, "template", slug);

const mint = (kind) => `${kind}.${crypto.randomUUID().slice(0, 8)}`;

const checked = (kind, body) => {
  const schema = SCHEMA[kind];
  if (!schema) throw new ValidationError([{ message: `no kind ${kind}` }], "/keep");
  const faults = schema.faults(body);
  if (faults.length) throw new ValidationError(faults.map((fault) => ({ message: `${fault.at} ${fault.reason}` })), "/keep");
  return body;
};

export const keep = async (ctx, { kind, slug, body }) => {
  checked(kind, body);
  if (slug && built(kind, slug)) throw new ValidationError([{ message: `${slug} is built in — keep it under a new slug` }], "/keep");
  const at = slug ?? mint(kind);
  const found = await ctx.entities.note.findOne({ slug: at, mode: modeOf(ctx) });
  if (found && !found.traits.includes(TRAIT[kind])) throw new ValidationError([{ message: `${at} is held by another note — keep it under a new slug` }], "/keep");
  const held =
    found ??
    ctx.entities.note.create({ ...owner(ctx), mode: modeOf(ctx), slug: at, traits: [TRAIT[kind]], trait: {} });
  held.trait = { ...held.trait, [TRAIT[kind]]: body };
  held.symbols.set(await ctx.entities.symbol.findByIdentifiers(PROJECTED[kind](body)));
  await ctx.entities.em.flush();
  return shaped(kind)(held);
};

export const drop = async (ctx, { slug }) => {
  const found = await ctx.entities.note.findOne({ slug, mode: modeOf(ctx) });
  if (!found || !Object.values(TRAIT).some((name) => found.traits?.includes(name))) return { dropped: false };
  ctx.entities.em.remove(found);
  await ctx.entities.em.flush();
  return { dropped: true };
};
