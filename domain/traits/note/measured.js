import { traits, Twitch, v } from "@vivalence/typology";
import { LEVEL, STATUS } from "../../schematics.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const counted = (names, values) =>
  Object.fromEntries(names.map((name) => [name, values.filter((value) => value === name).length]));

const within = (stamps, span, now) => stamps.filter((stamp) => now - stamp < span).length;

export const twitch = new Twitch();

for (const op of ["create", "update"])
  twitch.open(`/after/${op}`, async (ctx) => {
    if (!ctx.input.entity.traits.includes("RETAINED")) return;
    await ctx.entities.note.measure();
  });

export const MEASURED = traits.define("MEASURED", {
  twitch,
  schematic: v.object({
    measured: v.string().optional().desc("when these numbers were taken"),
    level: v
      .enum(LEVEL.map(([name]) => name))
      .default("A1")
      .desc("estimated from the vocabulary held"),
    vocabulary: v.number().default(0).desc("literals held: known and graduated, half the learning"),
    literals: v.number().default(0).desc("literals of this daemon"),
    status: v.record(v.string(), v.number()).default({}).desc("literals by retention status"),
    due: v.number().default(0).desc("retained literals due now"),
    reviewed: v
      .object({
        day: v.number().default(0),
        week: v.number().default(0),
        month: v.number().default(0),
        quarter: v.number().default(0),
        last: v.string().optional(),
      })
      .default({})
      .desc("retained literals by when they were last reviewed"),
    occurrence: v
      .object({
        threads: v.number().default(0),
        turns: v.number().default(0),
        buffers: v.number().default(0),
        literals: v.number().default(0),
      })
      .default({})
      .desc("where literals occur: the threads, turns and buffers holding any, and how many"),
  }),
  repository: {
    async assessment() {
      const ambient = this.getEntityManager().getContext();
      return (
        (await this.findOne({ slug: "assessment" })) ??
        this.create({
          slug: "assessment",
          ...ambient.getFilterParams("user"),
          ...ambient.getFilterParams("daemon"),
          traits: ["MEASURED", "ASSESSED", "STREAK"],
          trait: { MEASURED: {}, ASSESSED: { body: "", notes: [] }, STREAK: {} },
        })
      );
    },

    async measure() {
      const now = Date.now();
      const assessment = await this.assessment();
      const held = this.claim(assessment, "MEASURED");
      if (held.measured && now - Date.parse(held.measured) < HOUR) return assessment;

      const holding = (each) => each.literals.length > 0;
      const [notes, buffers, turns, literals] = await Promise.all([
        this.find({ traits: "RETAINED" }),
        this.em.getRepository("BufferEntity").find({}, { populate: ["literals"] }),
        this.em.getRepository("TurnEntity").find({}, { populate: ["literals"] }),
        this.entities.literal.count({}),
      ]);
      const retained = notes.map((each) => each.trait.RETAINED);
      const stamps = retained.map((each) => each.lastAt).filter(Boolean);
      const occupied = [...turns, ...buffers].filter(holding);
      const occurring = occupied.flatMap((each) => each.literals.getItems());
      const status = counted(STATUS, retained.map((each) => each.status));
      const vocabulary = status.KNOWN + status.GRADUATED + status.LEARNING / 2;

      assessment.trait = {
        ...assessment.trait,
        MEASURED: {
          measured: new Date(now).toISOString(),
          level: LEVEL.find(([, size]) => vocabulary >= size)[0],
          vocabulary,
          literals,
          status: { ...status, UNTOUCHED: literals - retained.length },
          due: retained.filter((each) => each.due && Date.parse(each.due) <= now).length,
          reviewed: {
            day: within(stamps, DAY, now),
            week: within(stamps, 7 * DAY, now),
            month: within(stamps, 30 * DAY, now),
            quarter: within(stamps, 90 * DAY, now),
            ...(stamps.length && { last: new Date(Math.max(...stamps)).toISOString() }),
          },
          occurrence: {
            threads: new Set(occupied.map((each) => each.thread.id)).size,
            turns: turns.filter(holding).length,
            buffers: buffers.filter(holding).length,
            literals: new Set(occurring.map((each) => each.id)).size,
          },
        },
      };
      await this.em.flush();
      return assessment;
    },
  },
});
