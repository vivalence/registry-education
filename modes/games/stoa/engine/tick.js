import { object, query, traits, v } from "@vivalence/typology";

export const PHASES = ["input", "think", "move", "act", "resolve", "present"];

export const Plugin = v.object({
  name: v.string().desc("Its name among the plugins of a game.").example("walking"),
  needs: v.array(v.any()).default([]).desc("The plugins whose systems run before its own."),
  phases: v
    .object({
      input: v.array(v.any()).default([]),
      think: v.array(v.any()).default([]),
      move: v.array(v.any()).default([]),
      act: v.array(v.any()).default([]),
      resolve: v.array(v.any()).default([]),
      present: v.array(v.any()).default([]),
    })
    .default({})
    .desc("Its systems by phase: (state, input, game) → state."),
  traits: v.record(v.string(), v.any()).default({}).desc("The trait schematics it brings."),
  input: v.record(v.string(), v.any()).default({}).desc("The input keys its systems read."),
  interactions: v
    .record(v.string(), v.any())
    .default({})
    .desc("By nature: (state, actor, target) → state."),
  setup: v.array(v.any()).default([]).desc("(state, game) → state, each once at creation."),
});

export const mulberry = (seed) => {
  const next = (seed + 0x6d2b79f5) >>> 0;
  const once = Math.imul(next ^ (next >>> 15), next | 1);
  const twice = once ^ (once + Math.imul(once ^ (once >>> 7), once | 61));
  return [((twice ^ (twice >>> 14)) >>> 0) / 4294967296, next];
};

export const roll = (state) => {
  const [value, rng] = mulberry(state.rng);
  return [value, { ...state, rng }];
};

export const emit = (state, nature, data) => {
  const event = {
    ...data,
    nature,
    tick: state.tick,
    seq: state.seq + 1,
  };
  return {
    ...state,
    seq: event.seq,
    fresh: [...state.fresh, event],
    journal: [...state.journal, event].slice(-1024),
  };
};

export const spawn = (state, vocabulary, trait) => {
  const entity = {
    id: state.next,
    traits: Object.keys(trait),
    trait,
  };
  return {
    ...state,
    next: state.next + 1,
    entities: {
      ...state.entities,
      [entity.id]: { ...entity, trait: traits.cast(entity, vocabulary) },
    },
  };
};

export const wear = (state, id, name, held) => {
  const entity = state.entities[id];
  return {
    ...state,
    entities: {
      ...state.entities,
      [id]: {
        ...entity,
        traits: [...new Set([...entity.traits, name])],
        trait: { ...entity.trait, [name]: held },
      },
    },
  };
};

export const shed = (state, id, name) => {
  const entity = state.entities[id];
  return {
    ...state,
    entities: {
      ...state.entities,
      [id]: {
        ...entity,
        traits: entity.traits.filter((worn) => worn !== name),
        trait: object.omit(entity.trait, [name]),
      },
    },
  };
};

export const remove = (state, id) => ({
  ...state,
  entities: object.omit(state.entities, [String(id)]),
});

export const worn = (state, ...names) =>
  Object.values(state.entities).filter(query.where({ traits: names }));

const ordered = (plugins) =>
  plugins
    .map((given) => Plugin.fill(given))
    .flatMap((plugin) => [...ordered(plugin.needs), plugin])
    .filter((plugin, index, all) => all.findIndex((other) => other.name === plugin.name) === index);

export const rules = (...plugins) => {
  const list = ordered(plugins);
  const systems = PHASES.flatMap((phase) => list.flatMap((plugin) => plugin.phases[phase]));
  const input = v.object(Object.assign({}, ...list.map((plugin) => plugin.input)));
  const game = {
    plugins: list.map((plugin) => plugin.name),
    vocabulary: v.object(Object.assign({}, ...list.map((plugin) => plugin.traits))),
    interactions: Object.assign({}, ...list.map((plugin) => plugin.interactions)),
  };
  return {
    ...game,
    create: (level, seed) =>
      list
        .flatMap((plugin) => plugin.setup)
        .reduce((state, setup) => setup(state, game), {
          level,
          seed,
          rng: seed >>> 0,
          tick: 0,
          seq: 0,
          next: 1,
          entities: {},
          fresh: [],
          journal: [],
          world: {},
        }),
    tick: (state, given) => {
      const filled = input.fill(given);
      return systems.reduce((carried, system) => system(carried, filled, game), {
        ...state,
        tick: state.tick + 1,
        fresh: [],
      });
    },
  };
};

export const replay = (game, state, log) =>
  log.reduce((carried, given) => game.tick(carried, given), state);
