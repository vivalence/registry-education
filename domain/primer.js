import { Vector } from "@vivalence/typology";
import { assessed } from "./embedding.js";

export const primer = new Vector().open(
  {
    nature: "/note/assessment",
    valence: "what the learner knows: level, counts by status, reviews, the teacher's assessment",
  },
  async (ctx) => {
    const assessment = await ctx.entities.note.findOne({ slug: "assessment" });
    if (!assessment) return null;
    return assessed(
      ctx.entities.note.claim(assessment, "MEASURED"),
      ctx.entities.note.claim(assessment, "ASSESSED"),
      ctx.entities.note.claim(assessment, "STREAK"),
    );
  },
);
