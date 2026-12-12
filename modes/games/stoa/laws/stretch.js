export const SIGNALS = ["MASTERY", "SUCCESS", "NEUTRAL", "MISTAKE", "FAILURE"];

export const RIGHT = ["MASTERY", "SUCCESS"];

export const CREDIT = {
  UNTOUCHED: 0,
  UNKNOWN: 0,
  LEARNING: 2,
  KNOWN: 4,
  GRADUATED: 5,
};

export const REDO = 2;

export const WINDOW = 4;

export const FORMATS = {
  meet: {
    organ: "hand",
    member: "druid",
  },
  pick: {
    organ: "hand",
    member: "druid",
  },
  name: {
    organ: "hand",
    member: "druid",
  },
  bend: {
    organ: "hand",
    member: "enchanter",
  },
  write: {
    organ: "quill",
    member: "druid",
  },
};

export const LADDERS = [
  [(slug) => slug.includes(".verb."), ["pick", "pick", "bend", "bend", "write"]],
  [() => true, ["pick", "pick", "name", "name", "write"]],
];

export const owed = (lesson, missed, held) => {
  if (missed !== null) return missed.includes(held.slug) ? Math.max(0, REDO - held.rights) : 0;
  return Math.max(0, lesson.hold - CREDIT[held.status] - held.rights);
};

export const tally = (lesson, missed, all) =>
  Object.fromEntries(all.map((held) => [held.slug, owed(lesson, missed, held)]));

export const need = (counts, slugs) => slugs.reduce((sum, slug) => sum + counts[slug], 0);

export const next = (counts, slugs, value) => {
  const open = slugs.filter((slug) => counts[slug] > 0).slice(0, WINDOW);
  const marks = open.map((_, index) => need(counts, open.slice(0, index + 1)));
  return open.length === 0 ? null : open[marks.findIndex((mark) => value * marks.at(-1) < mark)];
};

export const format = (slug, rung, cluster) => {
  if (rung === 0) return "meet";
  return LADDERS.find(([matches]) => matches(slug))[1]
    .slice(0, rung)
    .findLast(
      (each) =>
        cluster.organs.includes(FORMATS[each].organ) &&
        cluster.members.includes(FORMATS[each].member),
    );
};
