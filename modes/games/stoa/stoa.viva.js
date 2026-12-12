import { Dataset, mime, v } from "@vivalence/typology";
import * as types from "./types.js";

export { emitter } from "./emitter.js";
export { aperture } from "./aperture.js";

export const manifest = {
  type: "game",
  slug: "stoa",
  name: "100 Stoic Sentences",
  description:
    "A cluster of up to five walks a magic Roman-age Europe and frees its areas, one Stoic " +
    "sentence each. The Buried Hall is the first dungeon: met in the dark, walked stretch by " +
    "stretch, every answer a review, until its stele is read.",
  version: "0.1.0",
  traits: ["DATASET", "FILESET", "SURFACED", "EMITTER", "INTENTED", "EXPOSED"],
};

export const buffer = v
  .buffer({
    data: {
      run: types.run.optional(),
    },
  })
  .desc(
    "One buffer is one walk of one dungeon, and it keeps only data.run: the trail, the seed, " +
      "the waypoint reached, when its stretch began, what a lost gate missed. " +
      "It is written at a waypoint, never at a step or an answer. " +
      "The dungeon itself is a file of the mode, freight/trails/<trail>.json: its map, its " +
      "members, its steps. A stretch teaches the literals that wear its symbol " +
      "(trail.<trail>.<stretch>), and the stele's sentence is the literal that wears " +
      "trail.<trail>.stele: a topography brings both for its language. " +
      "What the learner knows lives in the domain: every graded answer is a review on its " +
      "literal, and a stretch's tally is read off the traces since data.run.since. " +
      "The last waypoint sets the buffer DONE.",
  );

export const surfaces = [
  {
    slug: "stoa",
    mount: "buffer/Stoa.svelte",
    mime: mime.dom.svelte,
  },
];

export const fileset = { path: "freight" };

export const dataset = new Dataset({
  symbol: "dataset/symbols.js",
  intent: [
    {
      slug: "descend",
      name: "The Buried Hall",
      traits: ["AIMED", "QUEUEING"],
      trait: {
        AIMED: { mount: "/emit/enter" },
        QUEUEING: { depth: 1 },
      },
    },
  ],
});
