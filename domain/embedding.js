import { belt, Vector } from "@vivalence/typology";
import { dayOf, MILESTONES, standing } from "./traits/note/streak.js";

const pairs = (data) =>
  Object.entries(data)
    .map(([key, value]) => `${key.toLowerCase()} ${value}`)
    .join(" · ");

const MARK = [
  [(day, streak) => streak.days.includes(day), "x"],
  [(day, streak) => streak.bridged.includes(day), "b"],
  [(day, streak, today) => day === today, "."],
  [() => true, "-"],
];

const week = (streak, today) =>
  Array.from({ length: 7 }, (each, index) => dayOf(Date.parse(today) - (6 - index) * 86400000))
    .map((day) => MARK.find(([marks]) => marks(day, streak, today))[1])
    .join(" ");

const TODAY = [
  [
    (streak, today) => streak.days.includes(today),
    (streak) => `today: ${streak.reviews} of ${streak.goal} reviews`,
  ],
  [(streak) => streak.current === 0, () => "today: no review yet"],
  [
    () => true,
    (streak) => `today: no review yet · ${streak.bridges} bridge days would cover a miss`,
  ],
];

const HEAD = [
  [(streak) => streak.current > 0, (streak) => ` · since ${streak.started}`],
  [(streak) => streak.lost > 0, (streak) => ` · a ${streak.lost} day streak just broke`],
  [() => true, () => ""],
];

const streaked = (held, today) => {
  const streak = standing(held, today);
  const next = MILESTONES.find((milestone) => milestone > streak.current);
  return [
    `streak: ${streak.current} days · longest ${streak.longest}` +
      HEAD.find(([holds]) => holds(streak))[1](streak),
    TODAY.find(([holds]) => holds(streak, today))[1](streak),
    `bridge days: ${streak.bridges} held · one earned every 7 days`,
    `last 7 days: ${week(streak, today)}`,
    `next milestone: ${next} days, ${next - streak.current} to go`,
  ];
};

export const assessed = (measured, assessed, streak) =>
  [
    ...streaked(streak, dayOf(Date.now())),
    `level ${measured.level} · ${measured.literals} literals · ${measured.due} due`,
    `status: ${pairs(measured.status)}`,
    `reviewed: ${pairs(measured.reviewed)}`,
    `literals occur in: ${pairs(measured.occurrence)}`,
    `measured ${measured.measured ?? "never"}`,
    "",
    assessed.body,
    ...assessed.notes.map((note) => `- ${note}`),
  ].join("\n");

export const embedding = new Vector().open("note", (ctx) => ({
  type: "text",
  text: belt.envelope.enclosed(
    "note",
    { id: ctx.part.note.id, slug: ctx.part.note.slug },
    ctx.part.note.traits.includes("MEASURED")
      ? assessed(
          ctx.entities.note.claim(ctx.part.note, "MEASURED"),
          ctx.entities.note.claim(ctx.part.note, "ASSESSED"),
          ctx.entities.note.claim(ctx.part.note, "STREAK"),
        )
      : ctx.part.note.trait,
  ),
}));
