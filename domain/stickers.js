import { Vector } from "@vivalence/typology";

export const stickers = new Vector().open(
  {
    nature: "assessment",
    valence:
      "this learner's assessment in this daemon: the measured numbers and the agents' " +
      "notes. Example: @assessment",
  },
  async (ctx) => {
    ctx.turn.notes.add(await ctx.entities.note.assessment());
  },
);
