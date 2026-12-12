import * as types from "../types.js";
import { describe } from "../set/describe.js";

export const LIMIT = 10;

export const PICK = {
  feed: { name: "feed", note: "due, topped up with new" },
  due: { name: "due", note: "scheduled for review now" },
  novel: { name: "new", note: "never studied, in course order" },
  byStrength: { name: "weakest", note: "weakest memory first" },
  byLastSignal: { name: "missed", note: "the last answer was one of these" },
  sample: { name: "random", note: "a random draw, by status if you like" },
  all: { name: "all", note: "every match, in course order" },
  literals: { name: "by hand", note: "exactly the ones you pick" },
  authored: { name: "written", note: "pairs written out, no memory kept" },
};

export const TAKES = ["feed", "due", "novel", "byStrength", "byLastSignal", "sample", "all", "literals"];

export const BINS = [
  { id: "all", glyph: "∧", name: "all of", symbols: "$all", traits: "$contains" },
  { id: "any", glyph: "∨", name: "any of", symbols: "$in", traits: "$overlap" },
  { id: "none", glyph: "∅", name: "never", symbols: "$none", traits: "$none" },
];

const list = (value) => [].concat(value ?? []);

export const tidy = (record) =>
  Object.fromEntries(
    Object.entries(record).filter(
      ([, value]) => value != null && value !== "" && !(Array.isArray(value) && !value.length) && !(typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length),
    ),
  );

const specOf = (value, key) => (Array.isArray(value) ? { [key]: value } : (value ?? {}));

export const draftOf = (clause = {}) => {
  const where = clause.where ?? {};
  const symbols = specOf(where.symbols, "$all");
  const traits = specOf(where.traits, "$contains");
  return {
    pick: clause.pick ?? "feed",
    limit: clause.limit ?? LIMIT,
    signals: list(clause.signals ?? types.MISSED),
    status: list(clause.status),
    literals: list(clause.literals),
    knowables: list(clause.knowables),
    bins: Object.fromEntries(
      BINS.map((bin) => [
        bin.id,
        [...list(symbols[bin.symbols]).map((key) => ({ kind: "symbol", key })), ...list(traits[bin.traits]).map((key) => ({ kind: "trait", key }))],
      ]),
    ),
    ontology: list(where.ontology),
    search: where.search ?? "",
    rank: { $gte: where.rank?.$gte ?? null, $lte: where.rank?.$lte ?? null },
  };
};

const keys = (draft, bin, kind) => draft.bins[bin].filter((entry) => entry.kind === kind).map((entry) => entry.key);

export const whereOf = (draft) =>
  tidy({
    symbols: tidy(Object.fromEntries(BINS.map((bin) => [bin.symbols, keys(draft, bin.id, "symbol")]))),
    traits: tidy(Object.fromEntries(BINS.map((bin) => [bin.traits, keys(draft, bin.id, "trait")]))),
    ontology: draft.ontology.length && draft.ontology.length < types.ONTOLOGY.length ? (draft.ontology.length === 1 ? draft.ontology[0] : [...draft.ontology]) : null,
    search: draft.search.trim(),
    rank: tidy({ $gte: draft.rank.$gte || null, $lte: draft.rank.$lte || null }),
  });

export const clauseOf = (draft) => {
  if (draft.pick === "literals") return { pick: "literals", literals: [...draft.literals] };
  if (draft.pick === "authored") return { pick: "authored", knowables: JSON.parse(JSON.stringify(draft.knowables)) };
  return tidy({
    pick: draft.pick,
    where: whereOf(draft),
    limit: draft.limit,
    signals: draft.pick === "byLastSignal" ? [...draft.signals] : null,
    status: draft.pick === "sample" ? [...draft.status] : null,
  });
};

export const without = (draft, bin) => whereOf({ ...draft, bins: { ...draft.bins, [bin]: [] } });

export const place = (draft, entry, bin) => ({
  ...draft,
  bins: Object.fromEntries(
    BINS.map(({ id }) => [id, [...draft.bins[id].filter((held) => held.key !== entry.key), ...(id === bin ? [{ kind: entry.kind, key: entry.key }] : [])]]),
  ),
});

export const pool = (value, all) => (Array.isArray(value) ? value : value ? [value] : all);

export const toggled = (value, all, entry) => {
  const current = pool(value, all);
  const next = all.filter((item) => (item === entry ? !current.includes(item) : current.includes(item)));
  if (!next.length) return value;
  if (next.length === all.length) return [...all];
  return next.length === 1 ? next[0] : next;
};

export const RESET = Object.fromEntries(types.SETUP.map((key) => [key, undefined]));

export const patched = (axes, patch) => Object.fromEntries(Object.entries({ ...axes, ...patch }).filter(([, value]) => value !== undefined));

const same = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

const constraints = (name) => [...Object.keys(types.PRESETS[name].axes), ...(types.PRESETS[name].where ? ["where"] : [])];

export const presetsOn = (axes, material = []) => {
  const scoped = (where) => !where?.ontology || (material.length > 0 && material.every((ontology) => list(where.ontology).includes(ontology)));
  const held = Object.keys(types.PRESETS).filter(
    (name) => Object.entries(types.PRESETS[name].axes).every(([key, value]) => same(axes[key], value)) && scoped(types.PRESETS[name].where),
  );
  return held.filter((name) => !held.some((other) => other !== name && constraints(other).length > constraints(name).length && constraints(name).every((key) => constraints(other).includes(key))));
};

export const preset = (name, axes, set) => {
  const entry = types.PRESETS[name];
  return {
    axes: patched({}, { ...types.DEFAULTS, ...entry.axes }),
    set: set.length ? set : [tidy({ pick: "feed", where: entry.where ? JSON.parse(JSON.stringify(entry.where)) : null, limit: entry.count ?? types.PRESET_FEED })],
  };
};

export const lower = (value) => String(value).toLowerCase();

export const dress = (axes) =>
  [
    pool(axes.gameplay, types.GAMEPLAYS).map(lower).join(" / "),
    pool(axes.prompt, types.PROMPTS).includes("AUDIO") ? (axes.greedy ? "audio first" : pool(axes.prompt, types.PROMPTS).map(lower).join(" / ")) : null,
    axes.tabled ? "table greedy" : null,
    axes.immersed ? "learning only" : null,
    axes.streak > 1 ? `×${axes.streak}` : null,
    axes.limit?.reps ? `${axes.limit.reps} reps` : null,
    axes.limit?.seconds ? `${Math.round(axes.limit.seconds / 60)} min` : null,
    axes.continuous ? "keeps going" : null,
  ]
    .filter(Boolean)
    .join(" · ");

export const line = (clause) => {
  if (clause.pick === "literals") return `${clause.literals?.length ?? 0} picked`;
  if (clause.pick === "authored") return `${clause.knowables?.length ?? 0} pairs`;
  const qualifier =
    clause.pick === "byLastSignal" ? list(clause.signals ?? types.MISSED).map(lower).join(" | ") : clause.pick === "sample" && clause.status?.length ? clause.status.map(lower).join(" | ") : null;
  return [qualifier, ...describe(clause).split(" · ").slice(1), clause.limit ? `up to ${clause.limit}` : null].filter(Boolean).join(" · ");
};
