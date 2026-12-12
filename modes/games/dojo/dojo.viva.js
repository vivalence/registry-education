import { mime, v } from "@vivalence/typology";
import * as types from "./types.js";

export { emitter } from "./emitter/index.js";
export { aperture } from "./aperture/index.js";
export { dataset } from "./dataset/index.js";
export { tools } from "./tools/index.js";
export { harness } from "./harness.js";
export * as traits from "./traits/index.js";

export const manifest = {
  type: "game",
  slug: "dojo",
  name: "Dojo",
  description:
    "One rep machine over words, sentences and conjugation forms. Templates are exercise suites, runs are sequences of templates, contracts are conditional sets over the learner's notes; pio eats what gets played.",
  version: "0.2.0",
  traits: ["SURFACED", "EMITTER", "INTENTED", "EXPOSED", "TOOLING", "HARNESS"],
};

export const buffer = v
    .buffer({
      data: {
        recall: types.recall,
        gameplay: types.gameplay.default(types.DEFAULTS.gameplay),
        prompt: types.prompt.default(types.DEFAULTS.prompt),
        preview: types.preview,
        streak: types.streak,
        continuous: types.continuous,
        limit: types.limit,
        forgiving: types.forgiving.default(types.DEFAULTS.forgiving),
        target: types.target,
        knowables: types.knowables,
        set: types.set.optional(),
        session: types.session.optional(),
        ...types.SCREEN,
      },

      literals: v
        .array(v.rel(v.literal()))
        .desc(
          "The materialized set — data.set resolved into this buffer by an emitter or by /commission. Reviews land per literal, a conjugation row included; data.knowables carries authored pairs and /generate output beside it.",
        ),

      symbols: v
        .array(v.rel(v.symbol()))
        .desc("Projection: every symbol the declared set mentions. Discoverability only — the clauses are the truth."),
    })
    .desc(
      `Dojo: one rep machine over knowables (words, sentences, conjugation forms), all axes free to combine.
The buffer IS the dojo: data.set declares the material (clauses: pick + repository query + cap, unioned in order), the axes say how it is played, literals + data.knowables are the materialization. Knowable carriers UNION: literals (corpus, conjugation rows built into tables by the view) + data.knowables (authored/generated). data.round holds the round in progress by reference.
Nothing plays until the declared set is materialized — by an emitter, an agent tool, /commission or /stage — and the learner presses start.
data.session is the outer loop: legs staged from a template (quick) or a run (a sequence of templates). Each leg is one round over the leg's set and axes; /advance records the leg and stages the next; the last one writes a RAN note.
Contracts stage nothing: they are conditions over the learner's notes (recall notes updated, literals moved up a status, the assessment note's reviews and streak), read by /measure.
Templates, runs and contracts come built in (the presets, RUNS, CONTRACTS) or as notes between this mode and the learner, kept by the learner or an agent: DOJO_TEMPLATE, DOJO_RUN, DOJO_CONTRACT.
Judging is automatic, never configured: FLIP -> self-grade, PICK -> identity, TYPE -> forgiving match unless the knowable is stamped judge LLM (then the /judge aperture grades it: MASTERY...FAILURE with NEUTRAL for acceptable alternatives).
Every attempt sends its review signal; streak accounting is session-local.
gameplay and recall accept a pool (array) — one value drawn per knowable.
Presets (meet, recognize, write, shadow, listen, drill, mixed, ultra) are emitter-side axis bundles — nothing in this buffer knows about them.
The buffer carries its own continuous machinery: data.continuous re-resolves data.set on completion, blacklisting what was played. Thread AIMED+QUEUEING re-pull on release is an alternative outer loop.`,
    );

export const surfaces = [
  { slug: "dojo", mount: "buffer/Dojo.svelte", mime: mime.dom.svelte },
  { slug: "dojo", mount: "buffer/dojo.jsx", mime: mime.tty.solid },
];
