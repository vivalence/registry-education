import { LEVEL } from "../../../../domain/schematics.js";
import { dayOf, MILESTONES, standing } from "../../../../domain/traits/note/streak.js";

const DAY = 86_400_000;

const LADDER = [...LEVEL].reverse();

export const GOAL = 10;

export const levelOf = (measured) => {
  if (!measured?.measured) return null;
  const at = Math.max(0, LADDER.findIndex(([name]) => name === measured.level));
  const [band, floor] = LADDER[at];
  const [next, ceiling] = LADDER[at + 1] ?? [null, null];
  return {
    band,
    next,
    vocabulary: measured.vocabulary,
    ratio: ceiling
      ? Math.max(0, Math.min(1, (measured.vocabulary - floor) / (ceiling - floor)))
      : 1,
  };
};

const MARK = [
  [(day, held) => held.days?.includes(day), "reviewed"],
  [(day, held) => held.bridged?.includes(day), "bridged"],
  [(day, held, today) => day === today, "today"],
  [() => true, "missed"],
];

export const week = (held, today) =>
  Array.from({ length: 7 }, (each, index) => dayOf(Date.parse(today) - (6 - index) * DAY)).map((day) => ({
    day,
    mark: MARK.find(([marks]) => marks(day, held, today))[1],
  }));

export const streakOf = (held, now = Date.now()) => {
  if (!held) return null;
  const today = dayOf(now);
  const stood = standing(held, today);
  return {
    current: stood.current ?? 0,
    longest: stood.longest ?? 0,
    bridges: stood.bridges ?? 0,
    lost: stood.current ? 0 : (stood.lost ?? 0),
    goal: stood.goal,
    reviews: stood.days?.includes(today) ? (stood.reviews ?? 0) : 0,
    next: MILESTONES.find((milestone) => milestone > (stood.current ?? 0)) ?? null,
    week: week(stood, today),
  };
};

export const MOODS = ["hungry", "peckish", "nearly full", "full"];

export const moodOf = (reviews, goal) => (reviews >= goal ? 3 : Math.min(2, Math.floor((reviews / goal) * 3)));

const cleanRun = (ran) => {
  let count = 0;
  for (let index = ran.length - 1; index >= 0; index -= 1) {
    const session = ran[index];
    if (!session.legs || session.clean !== session.legs) break;
    count += 1;
  }
  return count;
};

export const rollup = ({ measured = null, streak = null, ran = [], now = Date.now() }) => {
  const held = streakOf(streak, now);
  const today = dayOf(now);
  const reviews = held?.reviews ?? 0;
  const goal = held?.goal ?? GOAL;
  return {
    level: levelOf(measured),
    streak: held,
    reviews,
    goal,
    mood: moodOf(reviews, goal),
    due: measured?.due ?? 0,
    status: measured?.status ?? {},
    sessions: ran.filter((session) => dayOf(Date.parse(session.at)) === today).length,
    clean: cleanRun(ran),
  };
};
