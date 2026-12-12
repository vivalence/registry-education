import { array, v } from "@vivalence/typology";
import { emit, remove, wear, worn } from "./tick.js";

export const POS = v.object({
  x: v.integer().default(0).desc("Its cell, counted from the west.").example(4),
  y: v.integer().default(0).desc("Its cell, counted from the north.").example(3),
});

export const BLOCK = v.object({});

export const SIGHT = v.object({
  r: v.integer({ minimum: 0 }).default(2).desc("How many cells it sees.").example(2),
});

export const FOLLOW = v.object({
  leader: v.integer().desc("The entity id it follows.").example(1),
  dist: v.integer({ minimum: 1 }).default(1).desc("How near it keeps.").example(1),
  lost: v.integer({ minimum: 0 }).default(0).desc("Ticks without a way to its leader."),
});

export const INTERACT = v.object({
  nature: v.string().desc("The interaction it answers a use with.").example("/ask"),
  radius: v.integer({ minimum: 1 }).default(1).desc("How near a seeker must stand."),
  needs: v
    .union([v.string(), v.null()])
    .default(null)
    .desc("The item its user must hold.")
    .example("key"),
});

export const SEEKER = v.object({
  focus: v
    .union([v.integer(), v.null()])
    .default(null)
    .desc("The entity id a use would reach.")
    .example(2),
});

export const INVENTORY = v.record(v.string(), v.integer({ minimum: 0 }));

export const Input = {
  move: v
    .union([v.enum(["north", "south", "east", "west"]), v.null()])
    .default(null)
    .desc("The way the lead steps this tick.")
    .example("east"),
  use: v.boolean().default(false).desc("The lead uses what it faces.").example(true),
};

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const WAYS = {
  east: [1, 0],
  west: [-1, 0],
  south: [0, 1],
  north: [0, -1],
};

export const parse = (drawn) => ({
  w: drawn[0].length,
  h: drawn.length,
  cells: drawn.join(""),
  marks: Object.fromEntries(
    drawn.flatMap((stripe, y) =>
      [...stripe].flatMap((cell, x) => (/[A-Za-z]/.test(cell) ? [[cell, { x, y }]] : [])),
    ),
  ),
});

export const apart = (one, other) => Math.abs(one.x - other.x) + Math.abs(one.y - other.y);

const wall = (level, x, y) =>
  x < 0 || y < 0 || x >= level.w || y >= level.h || level.cells[y * level.w + x] === "#";

export const blocked = (state, x, y, mover) =>
  wall(state.level, x, y) ||
  worn(state, "BLOCK", "POS").some(
    (entity) => entity.id !== mover && entity.trait.POS.x === x && entity.trait.POS.y === y,
  );

const trace = (came, cell) =>
  came.get(cell) === null ? [] : [...trace(came, came.get(cell)), cell.split(",").map(Number)];

export const route = (state, from, to, mover) => {
  const stones = new Set(
    worn(state, "BLOCK", "POS")
      .filter((entity) => entity.id !== mover)
      .map((entity) => `${entity.trait.POS.x},${entity.trait.POS.y}`),
  );
  const open = (x, y) =>
    (x === to.x && y === to.y) || (!wall(state.level, x, y) && !stones.has(`${x},${y}`));
  const came = new Map([[`${from.x},${from.y}`, null]]);
  const queue = [[from.x, from.y]];
  for (let index = 0; index < queue.length; index += 1) {
    const [x, y] = queue[index];
    if (x === to.x && y === to.y) return trace(came, `${x},${y}`);
    for (const [nx, ny] of STEPS.map(([dx, dy]) => [x + dx, y + dy]))
      if (!came.has(`${nx},${ny}`) && open(nx, ny)) {
        came.set(`${nx},${ny}`, `${x},${y}`);
        queue.push([nx, ny]);
      }
  }
  return null;
};

const moveSystem = (state, input) => {
  if (input.move === null) return state;
  const lead = state.entities[state.world.lead];
  const x = lead.trait.POS.x + WAYS[input.move][0];
  const y = lead.trait.POS.y + WAYS[input.move][1];
  return blocked(state, x, y, lead.id) ? state : wear(state, lead.id, "POS", { x, y });
};

const followSystem = (state) =>
  worn(state, "FOLLOW", "POS").reduce((carried, { id }) => {
    const { POS: at, FOLLOW: follow } = carried.entities[id].trait;
    const lead = carried.entities[follow.leader].trait.POS;
    const found = { ...follow, lost: 0 };
    if (apart(at, lead) <= follow.dist) return wear(carried, id, "FOLLOW", found);
    const path = route(carried, at, lead, id);
    if (path !== null && path.length > follow.dist)
      return wear(wear(carried, id, "POS", { x: path[0][0], y: path[0][1] }), id, "FOLLOW", found);
    if (follow.lost < 20) return wear(carried, id, "FOLLOW", { ...follow, lost: follow.lost + 1 });
    const beside = STEPS.map(([dx, dy]) => ({ x: lead.x + dx, y: lead.y + dy })).find(
      (cell) => !blocked(carried, cell.x, cell.y, id),
    );
    if (beside === undefined) return carried;
    return emit(wear(wear(carried, id, "POS", beside), id, "FOLLOW", found), "/regroup", { id });
  }, state);

const focusSystem = (state) =>
  worn(state, "SEEKER", "POS").reduce((carried, seeker) => {
    const at = seeker.trait.POS;
    const near = array.nearest(
      worn(carried, "INTERACT", "POS").filter(
        (other) =>
          other.id !== seeker.id && apart(at, other.trait.POS) <= other.trait.INTERACT.radius,
      ),
      [at.x, at.y],
      (other) => [other.trait.POS.x, other.trait.POS.y],
    );
    return wear(carried, seeker.id, "SEEKER", { focus: near === null ? null : near.id });
  }, state);

const useSystem = (state, input, game) => {
  const lead = state.entities[state.world.lead];
  if (!input.use || lead.trait.SEEKER.focus === null) return state;
  const target = state.entities[lead.trait.SEEKER.focus];
  return game.interactions[target.trait.INTERACT.nature](state, lead, target);
};

const sightSystem = (state) => {
  const lead = state.entities[state.world.lead];
  const at = lead.trait.POS;
  const r = lead.trait.SIGHT.r;
  const seen = Array.from({ length: 2 * r + 1 }, (_, dy) =>
    Array.from({ length: 2 * r + 1 }, (_, dx) => [at.x + dx - r, at.y + dy - r]),
  )
    .flat()
    .filter(
      ([x, y]) => (x - at.x) ** 2 + (y - at.y) ** 2 <= r * r && !wall(state.level, x, y),
    )
    .map(([x, y]) => `${x},${y}`);
  return {
    ...state,
    world: {
      ...state.world,
      explored: [...new Set([...state.world.explored, ...seen])],
    },
  };
};

export const unlock = (state, actor, target) => {
  const held = actor.trait.INVENTORY[target.trait.INTERACT.needs];
  if (held === undefined || held < 1) return emit(state, "/sealed", { id: target.id });
  return emit(remove(state, target.id), "/unlocked", {
    id: target.id,
    by: actor.id,
  });
};

export const Walking = {
  name: "walking",
  phases: {
    think: [followSystem],
    move: [moveSystem],
  },
  traits: {
    POS,
    BLOCK,
    FOLLOW,
  },
  input: { move: Input.move },
  setup: [
    (state) => ({
      ...state,
      world: {
        ...state.world,
        explored: [],
      },
    }),
  ],
};

export const Interaction = {
  name: "interaction",
  phases: { act: [focusSystem, useSystem] },
  traits: {
    INTERACT,
    SEEKER,
    INVENTORY,
  },
  input: { use: Input.use },
  interactions: { "/unlock": unlock },
};

export const Seeing = {
  name: "seeing",
  needs: [Walking],
  phases: { present: [sightSystem] },
  traits: { SIGHT },
};
