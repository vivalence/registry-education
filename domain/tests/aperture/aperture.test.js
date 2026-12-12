import { specimen } from "@vivalence/typology";
import { RequestContext } from "@mikro-orm/core";
import { UserEntity } from "@vivalence/runtime";
import { mount } from "../scenarios/domain.js";

let scenario;
const call = (path, body) => scenario.authedConn.call(path, body);

specimen.beforeAll(async () => {
  scenario = await mount();
});

specimen.afterAll(async () => await scenario?.orm?.close());

specimen.describe("domain aperture — /pick/literal/*", () => {
  specimen.it("refuses an unauthenticated caller", async () => {
    let status = null;
    try {
      await scenario.anonymous.call("/pick/literal/feed", { limit: 3 });
    } catch (error) {
      status = error.status ?? error.message;
    }
    specimen.expect(String(status)).toMatch(/401|MISSING_TOKEN|unauthor/i);
  });

  specimen.it("feed defaults the limit to 10, honours a smaller one, and returns full literals", async () => {
    const all = await call("/pick/literal/feed", {});
    specimen.expect(all.length).toBeLessThanOrEqual(10);
    specimen.expect(all.length).toBeGreaterThan(0);
    specimen.expect(all[0].slug).toBeTruthy();
    specimen.expect(all[0].trait.TRANSLATED).toBeTruthy();
    const two = await call("/pick/literal/feed", { limit: 2 });
    specimen.expect(two.length).toBe(2);
  });

  specimen.it("feed leads with the due literal, then novel by rank; novel excludes retained; due is only past-due", async () => {
    const feed = await call("/pick/literal/feed", { limit: 5 });
    specimen.expect(feed[0].slug).toBe("goodbye");
    const novel = await call("/pick/literal/novel", { limit: 50 });
    specimen.expect(novel.map((row) => row.slug)).not.toContain("hello");
    specimen.expect(novel.map((row) => row.slug)).not.toContain("goodbye");
    const due = await call("/pick/literal/due", { limit: 50 });
    specimen.expect(due.map((row) => row.slug)).toEqual(["goodbye"]);
  });

  specimen.it("blacklist and symbol where narrow every pick", async () => {
    const feed = await call("/pick/literal/feed", { limit: 5 });
    const rest = await call("/pick/literal/feed", { limit: 5, blacklist: { literals: [feed[0].id] } });
    specimen.expect(rest.map((row) => row.id)).not.toContain(feed[0].id);
    const polite = await call("/pick/literal/feed", { where: { symbols: ["greeting", "polite"] }, limit: 10 });
    specimen.expect(polite.map((row) => row.slug).sort()).toEqual(["please", "thanks"]);
    const novel = await call("/pick/literal/novel", { where: { symbols: ["greeting"] }, limit: 10 });
    specimen.expect(novel.map((row) => row.slug).sort()).toEqual(["please", "thanks"]);
  });

  specimen.it("byStatus returns only literals whose retention carries the status; byStrength only retained ones", async () => {
    const known = await call("/pick/literal/byStatus", { status: "KNOWN" });
    specimen.expect(known.map((row) => row.slug)).toEqual(["hello"]);
    const learning = await call("/pick/literal/byStatus", { status: "LEARNING" });
    specimen.expect(learning.map((row) => row.slug)).toEqual(["goodbye"]);
    const strong = await call("/pick/literal/byStrength", { limit: 10 });
    specimen.expect(strong.map((row) => row.slug).sort()).toEqual(["goodbye", "hello"]);
  });
});

specimen.describe("domain aperture — /review/literal", () => {
  specimen.it("bounces without a literal and on an unknown one", async () => {
    specimen.expect(await call("/review/literal", { signal: "SUCCESS" })).toEqual({ status: "bounce", message: "literal required" });
    const unknown = await call("/review/literal", { signal: "SUCCESS", scope: { literal: "no.such.slug" } });
    specimen.expect(unknown).toEqual({ status: "bounce", message: "literal not found" });
  });

  specimen.it("accepts the literal by slug, by id, or as a query, under scope or top-level", async () => {
    const bySlug = await call("/review/literal", { signal: "SUCCESS", scope: { literal: "please" } });
    specimen.expect(bySlug.id).toBeTruthy();
    specimen.expect(bySlug.status).not.toBe("UNTOUCHED");
    const byId = await call("/review/literal", { signal: "SUCCESS", literal: scenario.fixtures.please.id });
    specimen.expect(byId.id).toBe(bySlug.id);
    const byQuery = await call("/review/literal", { signal: "MISTAKE", scope: { literal: { slug: "please" } } });
    specimen.expect(byQuery.id).toBe(bySlug.id);
  });

  specimen.it("reschedules: a reviewed literal leaves novel, its trace count grows per review, lastSignal follows the newest", async () => {
    const novel = await call("/pick/literal/novel", { limit: 50 });
    specimen.expect(novel.map((row) => row.slug)).not.toContain("please");
    const traces = await scenario.userspace.call("/userspace/entities/note/find", { where: { literal: scenario.fixtures.please.id, traits: "TRACED" } });
    specimen.expect(traces.length).toBe(3);
    const feed = await call("/pick/literal/feed", { limit: 50 });
    specimen.expect(feed.map((row) => row.slug)).not.toContain("please");
    const retainedOnes = await call("/pick/literal/byStrength", { limit: 50 });
    specimen.expect(retainedOnes.map((row) => row.slug)).toContain("please");
    const [retained] = await scenario.userspace.call("/userspace/entities/note/find", { where: { literal: scenario.fixtures.please.id, traits: "RETAINED" } });
    specimen.expect(retained.trait.RETAINED.lastSignal).toBe("MISTAKE");
  });

  specimen.it("daemon.call proxies the same route in-process (the tools' path)", async () => {
    const retention = await scenario.scoped(() =>
      scenario.daemon.call["/review/literal"]({ user: scenario.fixtures.user, mode: null, thread: null, input: { literal: "thanks", signal: "SUCCESS" } }),
    );
    specimen.expect(retention.id).toBeTruthy();
    specimen.expect(retention.literal?.id ?? retention.literal).toBe(scenario.fixtures.thanks.id);
  });
});

specimen.describe("domain aperture — userspace entities are user-scoped", () => {
  specimen.it("RETAINED and TRACED notes ride the runtime's note route and answer only this user's rows", async () => {
    const retentions = await scenario.userspace.call("/userspace/entities/note/find", { where: { traits: "RETAINED" } });
    specimen.expect(retentions.length).toBeGreaterThan(0);
    for (const row of retentions) specimen.expect(row.user?.id ?? row.user).toBe(scenario.fixtures.user.id);
    const traces = await scenario.userspace.call("/userspace/entities/note/find", { where: { traits: "TRACED" } });
    specimen.expect(traces.length).toBeGreaterThan(0);
    for (const row of traces) specimen.expect(row.user?.id ?? row.user).toBe(scenario.fixtures.user.id);
  });

  specimen.it("populate: ['notes'] on a literal answers only the caller's notes", async () => {
    const beef = scenario.fixtures.user;
    const literal = scenario.daemon.entities.literal;
    const note = scenario.daemon.entities.note;
    const as = (user, task) =>
      RequestContext.create(scenario.orm.em, async () => {
        RequestContext.getEntityManager().setFilterParams("user", { user: user.id });
        return task(RequestContext.getEntityManager());
      });

    const bob = await as(beef, async (em) => {
      const created = em.create(UserEntity, { slug: "bob" });
      await em.flush();
      return created;
    });
    await as(bob, async (em) => {
      for (const slug of ["hello", "thanks"]) {
        const held = await literal.findOneOrFail({ slug });
        note.create({
          user: bob.id,
          literal: held.id,
          slug: `retention.${slug}`,
          traits: ["RETAINED"],
          trait: { RETAINED: { status: "GRADUATED" } },
        });
      }
      await em.flush();
    });

    const owners = (user) =>
      as(user, async () => {
        const found = await literal.find(
          { slug: { $in: ["hello", "thanks"] } },
          { populate: ["notes"] },
        );
        return found.flatMap((held) => held.notes.getItems().map((entry) => entry.user.id));
      });

    const forBeef = await owners(beef);
    specimen.expect(forBeef.length).toBeGreaterThan(0);
    for (const owner of forBeef) specimen.expect(owner).toBe(beef.id);

    const forBob = await owners(bob);
    specimen.expect(forBob).toEqual([bob.id, bob.id]);
  });
});

specimen.describe("domain aperture — /language", () => {
  specimen.it("folds the mask's pair with every module that provides statics.language, keyed by slug", async () => {
    const daemon = scenario.daemon;
    const before = { statics: daemon.statics, modes: daemon.modes };
    daemon.statics = { language: { known: { slug: "english", name: "English" }, learning: { slug: "italian", name: "Italiano" } } };
    daemon.modes = {
      ...daemon.modes,
      topography: {
        pair: { statics: { language: { english: { contractions: { "'m": ["am"] } }, italian: { elision: true, contractions: { "po'": ["poco"] } } } } },
        other: { statics: { language: { english: { contractions: { "won't": ["will not"] } } } } },
        mute: {},
      },
    };
    try {
      const language = await call("/language", {});
      specimen.expect(language.known.slug).toBe("english");
      specimen.expect(language.known.name).toBe("English");
      specimen.expect(language.known.contractions).toEqual({ "'m": ["am"], "won't": ["will not"] });
      specimen.expect(language.known.elision).toBe(false);
      specimen.expect(language.learning).toEqual({ slug: "italian", name: "Italiano", elision: true, contractions: { "po'": ["poco"] } });
    } finally {
      daemon.statics = before.statics;
      daemon.modes = before.modes;
    }
  });

  specimen.it("a daemon without a declared pair answers with empty sides", async () => {
    const daemon = scenario.daemon;
    const before = daemon.statics;
    daemon.statics = {};
    try {
      specimen.expect(await call("/language", {})).toEqual({ known: null, learning: null });
    } finally {
      daemon.statics = before;
    }
  });
});

specimen.describe("domain aperture — /annotate/text", () => {
  const form = (literal) => literal.trait.TRANSLATED.learning;

  specimen.it("a token holds the literal of its form whatever its case, an unknown word is bare, a one-word sentence carries its slug", async () => {
    const { hello, thanks, goodbye } = scenario.fixtures;
    const loud = form(hello).toUpperCase();
    const annotated = await call("/annotate/text", { text: `${loud}, ${form(thanks)} amigo! ${form(goodbye)}.` });
    specimen.expect(annotated).toEqual([
      {
        form: `${loud} ${form(thanks)} amigo`,
        tokens: [
          { index: 0, form: loud, literal: hello.slug },
          { index: 1, form: form(thanks), literal: thanks.slug },
          { index: 2, form: "amigo" },
        ],
      },
      { form: form(goodbye), literal: goodbye.slug, tokens: [{ index: 0, form: form(goodbye), literal: goodbye.slug }] },
    ]);
  });

  specimen.it("a sentence that is a literal carries its slug, and its tokens answer as its own ANNOTATED.tokens do", async () => {
    const { sentence, please } = scenario.fixtures;
    const annotated = await call("/annotate/text", { text: `¡${form(sentence)}! ${form(please)}.` });
    specimen.expect(annotated).toEqual([
      {
        form: form(sentence),
        literal: sentence.slug,
        tokens: sentence.trait.ANNOTATED.tokens.map((token, index) => ({ index, form: token.form, ...("literal" in token && { literal: token.literal }) })),
      },
      { form: form(please), literal: please.slug, tokens: form(please).split(" ").map((word, index) => ({ index, form: word })) },
    ]);
  });

  specimen.it("a form several literals hold answers candidates; the daemon's nlp narrows it by kind", async () => {
    const { chamo, mode, daemon } = scenario.fixtures;
    const twin = `${chamo.slug.split(".")[0]}.noun`;
    await scenario.scoped(async (em) => {
      scenario.daemon.entities.literal.create({ slug: twin, mode, daemon, ontology: "word", traits: ["TRANSLATED"], trait: { TRANSLATED: { known: "call", learning: form(chamo) } }, symbol: {} });
      await em.flush();
    });
    const [unparsed] = await call("/annotate/text", { text: form(chamo) });
    specimen.expect(unparsed.tokens.map((token) => token.candidates.toSorted())).toEqual([[twin, chamo.slug].toSorted()]);

    const before = scenario.daemon.providers;
    scenario.daemon.providers = { nlp: async ({ text }) => [[{ token: text, lemma: "chamar", upos: "VERB" }]] };
    try {
      const [parsed] = await call("/annotate/text", { text: form(chamo) });
      specimen.expect(parsed.tokens).toEqual([{ index: 0, form: form(chamo), literal: chamo.slug }]);
    } finally {
      scenario.daemon.providers = before;
    }
  });

  specimen.it("a tag no literal's kind answers to narrows nothing", async () => {
    const { hello, mode, daemon } = scenario.fixtures;
    const twin = `${hello.slug}.interjection`;
    await scenario.scoped(async (em) => {
      scenario.daemon.entities.literal.create({ slug: twin, mode, daemon, ontology: "word", traits: ["TRANSLATED"], trait: { TRANSLATED: { known: "hello", learning: form(hello) } }, symbol: {} });
      await em.flush();
    });
    const before = scenario.daemon.providers;
    scenario.daemon.providers = { nlp: async ({ text }) => [[{ token: text, lemma: "olá", upos: "PROPN" }]] };
    try {
      const [parsed] = await call("/annotate/text", { text: form(hello) });
      specimen.expect(parsed.tokens.map((token) => token.candidates.toSorted())).toEqual([[hello.slug, twin].toSorted()]);
    } finally {
      scenario.daemon.providers = before;
    }
  });
});
