import { traits, v } from "@vivalence/typology";

const DAY = 24 * 60 * 60 * 1000;
const EARNING = 7;
const HELD = 2;
export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000];

export const dayOf = (stamp) => new Date(stamp).toISOString().slice(0, 10);

const apart = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const span = (from, count) =>
  Array.from({ length: count }, (each, index) => dayOf(Date.parse(from) + (index + 1) * DAY));

export const standing = (held, day) => {
  if (!held.last) return held;
  const missed = apart(held.last, day) - 1;
  if (missed <= 0) return held;
  if (missed > held.bridges) return { ...held, current: 0, lost: held.current || held.lost };
  const bridged = span(held.last, missed);
  return {
    ...held,
    bridges: held.bridges - missed,
    bridged: [...held.bridged, ...bridged].slice(-30),
    last: bridged.at(-1),
  };
};

const counted = (held, at) => {
  const day = dayOf(at);
  const stood = standing(held, day);
  if (stood.last === day) return { ...stood, at, reviews: stood.reviews + 1 };
  const current = stood.current + 1;
  return {
    ...stood,
    at,
    current,
    longest: Math.max(stood.longest, current),
    started: stood.current ? stood.started : day,
    last: day,
    reviews: 1,
    days: [...stood.days, day].slice(-30),
    bridges: current % EARNING ? stood.bridges : Math.min(stood.bridges + 1, HELD),
  };
};

export const STREAK = traits.define("STREAK", {
  schematic: v.object({
    current: v.number().default(0).desc("days in a row with a review, bridged days carried"),
    longest: v.number().default(0).desc("the longest streak ever held"),
    started: v.string().optional().desc("the day the current streak began"),
    last: v.string().optional().desc("the last day counted, reviewed or bridged"),
    at: v.number().default(0).desc("the last review counted, as RETAINED.lastAt"),
    reviews: v.number().default(0).desc("reviews on the last reviewed day"),
    goal: v.number().default(10).desc("reviews that complete a day"),
    bridges: v.number().default(1).desc("bridge days held: each covers one missed day"),
    bridged: v.array(v.string()).default([]).desc("the days a bridge covered, the last 30"),
    days: v.array(v.string()).default([]).desc("the days reviewed, the last 30"),
    lost: v.number().default(0).desc("the length of the streak that last broke"),
  }),
  repository: {
    async streak(note) {
      const reviewed = this.claim(note, "RETAINED").lastAt;
      const assessment = await this.measure();
      const held = this.claim(assessment, "STREAK");
      if (!reviewed || reviewed <= held.at) return assessment;
      assessment.trait = { ...assessment.trait, STREAK: counted(held, reviewed) };
      await this.em.flush();
      return assessment;
    },
  },
});
