import { string } from "@vivalence/typology";
import { mulberry } from "../engine/tick.js";

export const OPTIONS = 4;

export const SLOP = 14;

export const SHOWS = {
  meet: {
    asks: "learning",
    answers: "known",
    typed: false,
  },
  pick: {
    asks: "learning",
    answers: "known",
    typed: false,
  },
  name: {
    asks: "known",
    answers: "learning",
    typed: false,
  },
  bend: {
    asks: "known",
    answers: "learning",
    typed: false,
  },
  write: {
    asks: "known",
    answers: "learning",
    typed: true,
  },
};

export const words = (begun) =>
  Object.fromEntries(
    Object.values(begun.lessons)
      .flat()
      .map((literal) => [literal.slug, literal]),
  );

export const shuffled = (list, seed) =>
  list.reduce(
    (carried, item) => {
      const [value, rng] = mulberry(carried.rng);
      const at = Math.floor(value * (carried.list.length + 1));
      return {
        rng,
        list: [...carried.list.slice(0, at), item, ...carried.list.slice(at)],
      };
    },
    {
      rng: seed >>> 0,
      list: [],
    },
  ).list;

export const card = (asked, known, seed) => {
  const shown = SHOWS[asked.format];
  const literal = known[asked.literal];
  const answer = literal[shown.answers];
  const kin = Object.values(known).filter(
    (other) => other.slug.includes(".verb.") === literal.slug.includes(".verb."),
  );
  const decoys = [
    ...new Set(
      [...shuffled(kin, seed + asked.id), ...shuffled(Object.values(known), seed + asked.id)]
        .map((other) => other[shown.answers])
        .filter((text) => text !== answer),
    ),
  ].slice(0, OPTIONS - 1);
  return {
    pose: asked.id,
    by: asked.by,
    format: asked.format,
    literal,
    prompt: literal[shown.asks],
    answer,
    options: shown.typed ? [] : shuffled([answer, ...decoys], seed ^ asked.id),
  };
};

export const graded = (shown, given) => {
  const right = SHOWS[shown.format].typed
    ? string.matches(given, shown.answer)
    : given === shown.answer;
  return right ? "SUCCESS" : "MISTAKE";
};

export const dragged = (dx, dy) => {
  if (Math.hypot(dx, dy) < SLOP) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "east" : "west";
  return dy > 0 ? "south" : "north";
};

export const WAYS = {
  "1,0": "east",
  "-1,0": "west",
  "0,1": "south",
  "0,-1": "north",
};

export const strides = (from, path) =>
  path.map(([x, y], index) => {
    const before = index === 0 ? [from.x, from.y] : path[index - 1];
    return WAYS[`${x - before[0]},${y - before[1]}`];
  });

export const idle = (given) =>
  given.move === null &&
  !given.use &&
  given.answers.length === 0 &&
  given.owed === null &&
  given.rites.length === 0;

export const AROUND = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

export const glimpsed = (explored, x, y) =>
  AROUND.some(([dx, dy]) => explored.has(`${x + dx},${y + dy}`));
