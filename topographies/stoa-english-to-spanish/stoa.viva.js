import { Dataset } from "@vivalence/typology";

export const manifest = {
  type: "topography",
  slug: "stoa-english-to-spanish",
  name: "100 Stoic Sentences in Castilian Spanish",
  description:
    "What the trails of 100 Stoic Sentences teach in Spanish: each stretch's literals wear the " +
    "stretch's symbol, the words the corpus lacked are whole, and each stele's sentence is a " +
    "literal of its own.",
  version: "0.1.0",
  traits: ["DATASET"],
};

export const dataset = new Dataset({ literal: "dataset/literals" });
