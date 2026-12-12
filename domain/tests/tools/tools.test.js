import { specimen, shape } from "@vivalence/typology";
import { SIGNAL } from "../../schematics.js";
import { mount } from "../scenarios/domain.js";
import { line } from "../../tools/line.js";

let scenario;

specimen.beforeAll(async () => {
  scenario = await mount();
});

specimen.afterAll(async () => await scenario?.orm?.close());

specimen.describe("tools — the vector and its four routes", () => {
  specimen.it("exposes progress · lookup · queue · review, each with an input schema on the wire", () => {
    const stripped = shape.strip(scenario.domain.tools);
    specimen.expect(Object.keys(stripped.branches).sort()).toEqual(["assessment", "literal", "lookup", "note", "progress", "queue", "review", "scale", "symbol"]);
    for (const name of ["lookup", "progress", "queue", "review"]) {
      specimen.expect(stripped.branches[name].effect?.input?.type).toBe("object");
      specimen.expect(typeof scenario.tools[`/${name}`]).toBe("function");
    }
    const options = (schema) => (schema.enum ?? schema.anyOf?.map((entry) => entry.const) ?? []).slice().sort();
    specimen.expect(options(stripped.branches.queue.effect.input.properties.pick)).toEqual(["due", "feed", "novel", "status", "weakest"]);
    specimen.expect(options(stripped.branches.review.effect.input.properties.reviews.items.properties.signal)).toEqual([...SIGNAL].sort());
  });

  specimen.it("line: slug · learning (known) · ontology · status", () => {
    specimen.expect(line({ slug: "x", ontology: "word", trait: { TRANSLATED: { known: "k", learning: "l" } }, assess: () => undefined })).toBe("x · l (k) · word · UNTOUCHED");
    specimen.expect(line({ slug: "y", ontology: "sentence", trait: {}, assess: () => ({ status: "KNOWN" }) })).toBe("y ·  () · sentence · KNOWN");
  });
});

specimen.describe("tools — the runtime's literal · symbol update, grafted", () => {
  specimen.it("literal/update merges a trait patch deep, the other side of the translation stays", async () => {
    const held = await scenario.scoped(() => scenario.daemon.entities.literal.findOneOrFail({ slug: "thanks" }));
    const before = { ...held.trait.TRANSLATED };
    const out = await scenario.invoke("/literal/update", { slug: "thanks", trait: { TRANSLATED: { learning: "obrigadíssimo" } } });
    specimen.expect(out.message).toBe("updated literal thanks");
    specimen.expect(out.literal[0].trait.TRANSLATED).toEqual({ ...before, learning: "obrigadíssimo" });
    await scenario.invoke("/literal/update", { slug: "thanks", trait: { TRANSLATED: { learning: before.learning } } });
  });

  specimen.it("symbol/update writes a symbol's trait data by slug", async () => {
    const out = await scenario.invoke("/symbol/update", { slug: "greeting", trait: { LABELED: { name: "greeting" } } });
    specimen.expect(out.message).toBe("updated symbol greeting");
    specimen.expect(out.symbol[0].trait.LABELED.name).toBe("greeting");
  });
});

specimen.describe("tools — lookup", () => {
  specimen.it("matches slug and both translations, returns entities + slugs", async () => {
    const out = await scenario.invoke("/lookup", { text: "obrigado", limit: 12 });
    specimen.expect(out.object.slugs).toEqual(["thanks"]);
    specimen.expect(out.entities.literal.length).toBe(1);
    specimen.expect(out.message).toContain("thanks · obrigado (thanks)");
    const bySlug = await scenario.invoke("/lookup", { text: "chama", limit: 12 });
    specimen.expect(bySlug.object.slugs.sort()).toEqual(["chamar.presente.indicativo", "chamar.verb", "chamas.verb"]);
    const byKnown = await scenario.invoke("/lookup", { text: "hello", limit: 12 });
    specimen.expect(byKnown.object.slugs).toContain("hello");
    specimen.expect(byKnown.object.slugs).toContain("ola-tchau");
  });

  specimen.it("says so when nothing matches — never invents a slug", async () => {
    const out = await scenario.invoke("/lookup", { text: "zzzz-nope", limit: 12 });
    specimen.expect(out.message).toContain("not in the corpus");
    specimen.expect(out.entities).toBeUndefined();
  });

  specimen.it("a conjugated form walks to its paradigm and infinitive", async () => {
    const out = await scenario.invoke("/lookup", { text: "chamas", limit: 12 });
    specimen.expect(out.message).toContain("↳ form in chamar.presente.indicativo");
    specimen.expect(out.message).toContain("chamar.verb");
    specimen.expect(out.object.slugs).toContain("chamar.verb");
  });

  specimen.it("an unmatched inflection retries by lemma when the daemon classifies", async () => {
    scenario.daemon.providers = {
      nlp: async ({ text }) => [[{ token: text, lemma: "chamar" }]],
    };
    try {
      const out = await scenario.invoke("/lookup", { text: "chamavam", limit: 12 });
      specimen.expect(out.message).toContain('its lemma chamar');
      specimen.expect(out.object.slugs).toContain("chamar.verb");
    } finally {
      delete scenario.daemon.providers;
    }
  });

  specimen.it("the lemma leg fails silent — no service, or a throwing one, still reports the miss", async () => {
    const bare = await scenario.invoke("/lookup", { text: "chamavam", limit: 12 });
    specimen.expect(bare.message).toContain("not in the corpus");
    scenario.daemon.providers = {
      nlp: async () => {
        throw new Error("nlp is down");
      },
    };
    try {
      const out = await scenario.invoke("/lookup", { text: "chamavam", limit: 12 });
      specimen.expect(out.message).toContain("not in the corpus");
    } finally {
      delete scenario.daemon.providers;
    }
  });
});

specimen.describe("tools — queue", () => {
  specimen.it("due · feed · novel · weakest · status draw through the repository, symbols AND together", async () => {
    const due = await scenario.invoke("/queue", { pick: "due", limit: 12 });
    specimen.expect(due.object.slugs).toEqual(["goodbye"]);
    const feed = await scenario.invoke("/queue", { pick: "feed", limit: 3 });
    specimen.expect(feed.object.slugs[0]).toBe("goodbye");
    specimen.expect(feed.object.slugs.length).toBe(3);
    const novel = await scenario.invoke("/queue", { pick: "novel", symbols: ["greeting", "polite"], limit: 12 });
    specimen.expect(novel.object.slugs.sort()).toEqual(["please", "thanks"]);
    const weakest = await scenario.invoke("/queue", { pick: "weakest", limit: 12 });
    specimen.expect(weakest.object.slugs.sort()).toEqual(["goodbye", "hello"]);
    const status = await scenario.invoke("/queue", { pick: "status", status: ["KNOWN"], limit: 12 });
    specimen.expect(status.object.slugs).toEqual(["hello"]);
    specimen.expect(status.message).toContain("KNOWN");
  });

  specimen.it("an empty draw says so", async () => {
    const out = await scenario.invoke("/queue", { pick: "due", symbols: ["polite"], limit: 12 });
    specimen.expect(out.message).toContain("queue is empty");
    specimen.expect(out.entities).toBeUndefined();
  });
});

specimen.describe("tools — review", () => {
  specimen.it("refuses without a user", async () => {
    const out = await scenario.invoke("/review", { reviews: [{ literal: "please", signal: "SUCCESS" }] }, { user: null });
    specimen.expect(out.condition).toBe("ERROR");
  });

  specimen.it("reviews every listed literal through /review/literal, reports unknown slugs, returns the retentions", async () => {
    const out = await scenario.invoke("/review", {
      reviews: [
        { literal: "please", signal: "SUCCESS" },
        { literal: "thanks", signal: "MISTAKE" },
        { literal: "no.such.slug", signal: "SUCCESS" },
      ],
    });
    specimen.expect(out.entities.note.length).toBe(2);
    specimen.expect(out.message).toContain("please SUCCESS →");
    specimen.expect(out.message).toContain("thanks MISTAKE →");
    specimen.expect(out.message).toContain("no.such.slug — not in the corpus");
    const novel = await scenario.invoke("/queue", { pick: "novel", limit: 50 });
    specimen.expect(novel.object.slugs).not.toContain("please");
    specimen.expect(novel.object.slugs).not.toContain("thanks");
  });
});

specimen.describe("tools — progress", () => {
  specimen.it("counts literals, retentions by status, due, and names the weakest", async () => {
    const out = await scenario.invoke("/progress", {});
    specimen.expect(out.message).toContain("[Learner report]");
    specimen.expect(out.message).toMatch(/Vocabulary: \d+ literals · 4 with retention/);
    specimen.expect(out.message).toMatch(/known 1/);
    specimen.expect(out.message).toMatch(/learning 2/);
    specimen.expect(out.message).toMatch(/1 due for review/);
    specimen.expect(out.message).toContain("Weakest words:");
  });
});

specimen.describe("tools — assessment, before any review", () => {
  const held = () => scenario.scoped(() => scenario.daemon.entities.note.find({ slug: "assessment" }));
  const observation = "Asks for slower speech.";
  const body = "Provisionally A1.";

  specimen.it("note creates the assessment under the ambient user and daemon, and appends", async () => {
    await scenario.scoped(async (em) => {
      em.remove(await scenario.daemon.entities.note.find({ slug: "assessment" }));
      await em.flush();
    });
    const output = await scenario.invoke("/assessment/note", { note: observation });
    const [assessment] = await held();
    specimen.expect(output.note.map((note) => note.id)).toEqual([assessment.id]);
    specimen.expect(assessment.user.id).toBe(scenario.fixtures.user.id);
    specimen.expect(assessment.daemon.slug).toBe(scenario.daemon.slug);
    specimen.expect(assessment.traits).toEqual(["MEASURED", "ASSESSED", "STREAK"]);
    specimen.expect(assessment.trait.ASSESSED).toEqual({ body: "", notes: [observation] });
  });

  specimen.it("write rewrites the body of that same assessment, the notes stay", async () => {
    await scenario.invoke("/assessment/write", { body });
    const all = await held();
    specimen.expect(all.length).toBe(1);
    specimen.expect(all[0].trait.ASSESSED).toEqual({ body, notes: [observation] });
  });
});
