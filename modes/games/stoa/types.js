import { v } from "@vivalence/typology";

const buffer = v
  .string()
  .desc("The buffer whose data.run the route reads.")
  .example("01a1b1c0-dd81-730d-bca1-0e610c32bca5");

export const run = v
  .object(
    {
      trail: v.string().desc("The trail this run walks.").example("buried-hall"),
      seed: v.integer({ minimum: 0 }).desc("Rolls its dice.").example(2933376779),
      waypoint: v.integer({ minimum: 0 }).desc("The step of the trail reached.").example(3),
      since: v
        .string()
        .desc("When the stretch it stands in began, ISO 8601.")
        .example("2026-11-29T15:20:00.000Z"),
      missed: v
        .union([v.array(v.string()), v.null()])
        .default(null)
        .desc("After a lost gate: the literals it missed, each owed again.")
        .example(null),
    },
    { additionalProperties: false },
  )
  .desc("One walk of one dungeon.");

export const ENTER_INPUT = v.object({
  thread: v.string().desc("The thread the run is bound to."),
  trail: v.string().default("buried-hall").desc("The trail to walk.").example("buried-hall"),
});

export const BEGIN_INPUT = v.object({ buffer });

export const OWED_INPUT = v.object({ buffer });

export const ARRIVE_INPUT = v.object({
  buffer,
  waypoint: v.integer({ minimum: 0 }).desc("The step of the trail arrived at.").example(3),
});

export const RITE_INPUT = v.object({
  buffer,
  translated: v
    .string()
    .desc("The stele's sentence in the learner's own language, as they wrote it.")
    .example("Some things depend on us, others do not."),
});
