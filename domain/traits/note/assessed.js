import { traits, v } from "@vivalence/typology";

export const ASSESSED = traits.define("ASSESSED", {
  schematic: v.object({
    body: v.string().default("").desc("the standing assessment of this learner, rewritten whole"),
    notes: v.array(v.string()).default([]).desc("single observations, appended one by one"),
  }),
});
