import { specimen, shape, steer, ToolCall, Vector, shard, contexts } from "@vivalence/typology";
import { mountMode } from "@vivalence/runtime/scenarios";
import { viewable } from "./viewable.js";

import * as dojo from "../dojo.viva.js";
import * as domain from "../../../../domain/domain.viva.js";
import * as knowables from "../buffer/knowables.js";

specimen.describe("dojo tools", () => {
  let scenario;
  let tools;

  specimen.beforeAll(async () => {
    scenario = await mountMode(dojo, { domain });
    viewable(scenario, dojo);
    tools = shape.object(scenario.mode.tools);
  });

  specimen.afterAll(async () => {
    await scenario?.orm?.close();
  });

  specimen.it("provision with axes draws from the feed and reports the session", async () => {
    await scenario.scoped(async () => {
      const result = await tools.provision({ count: 3, streak: 2 });
      const [buffer] = result.buffer;
      specimen.expect(buffer.data.streak).toBe(2);
      specimen.expect(buffer.data.gameplay).toBe("TYPE");
      specimen.expect(result.message).toContain("streak 2");
    });
  });

  specimen.it("provision with authored pairs stamps ontology and skips the retention", async () => {
    await scenario.scoped(async () => {
      const result = await tools.provision({
        knowables: [
          { known: "the train leaves at eight", learning: "o trem parte às oito" },
          { known: "a word", learning: "uma palavra" },
        ],
      });
      const [buffer] = result.buffer;
      const [sentence, word] = buffer.data.knowables;
      specimen.expect(sentence.ontology).toBe("sentence");
      specimen.expect(word.ontology).toBe("word");
      specimen.expect(sentence.literal).toBeUndefined();
    });
  });

  specimen.it("provision with a declared set pins literals by slug and carries the axes", async () => {
    await scenario.scoped(async () => {
      const [pinned] = await scenario.daemon.entities.literal.find({ ontology: "word" }, { limit: 1 });
      const result = await tools.provision({
        set: [{ pick: "literals", literals: [pinned.slug] }],
        streak: 2,
        random: "OFF",
      });
      const [buffer] = result.buffer;
      const drawn = buffer.literals.getItems();
      specimen.expect(drawn.map((literal) => literal.slug)).toEqual([pinned.slug]);
      specimen.expect(buffer.data.set).toEqual([{ pick: "literals", literals: [pinned.slug] }]);
      specimen.expect(buffer.data.streak).toBe(2);
      specimen.expect(buffer.data.random).toBe("OFF");
    });
  });

  specimen.it("every tool buffer survives the wire and admits playable knowables — the client's own fold", async () => {
    await scenario.scoped(async () => {
      const files = [];
      const emissions = [
        await tools.provision({ count: 3 }),
        await tools.provision({ symbols: ["greeting"], count: 3 }),
        await tools.provision({ knowables: [{ known: "a word", learning: "uma palavra" }] }),
        await tools.preset({ preset: "drill", count: 3 }),
      ];
      for (const emission of emissions) {
        const [minted] = emission.buffer;
        const wired = JSON.parse(JSON.stringify(minted.toJSON?.() ?? minted));
        const admitted = knowables.carried(files, wired);
        specimen.expect(admitted.length).toBeGreaterThanOrEqual(1);
        for (const knowable of admitted) {
          specimen.expect(typeof knowable.known).toBe("string");
          specimen.expect(typeof knowable.learning).toBe("string");
        }
      }
    });
  });

  specimen.it("generate composes runnable LLM-judged sentences — cortex stubbed", async () => {
    await scenario.scoped(async () => {
      const stubbed = {
        hallucinate: {
          object: {
            render: async () => ({
              product: {
                object: {
                  sentences: [
                    { known: "Good morning, how are you?", learning: "Bom dia, como vai?" },
                    { known: "Thank you very much", learning: "Muito obrigado" },
                  ],
                },
              },
            }),
          },
        },
      };
      const original = Object.getOwnPropertyDescriptor(scenario.daemon, "cortex");
      Object.defineProperty(scenario.daemon, "cortex", { value: stubbed, configurable: true });
      try {
        const result = await tools.generate({ count: 2 });
        const [minted] = result.buffer;
        const wired = JSON.parse(JSON.stringify(minted.toJSON?.() ?? minted));
        const admitted = knowables.carried([], wired);
        specimen.expect(admitted.length).toBe(2);
        for (const knowable of admitted) {
          specimen.expect(knowable.judge).toBe("LLM");
          specimen.expect(knowable.ontology).toBe("sentence");
        }
      } finally {
        if (original) Object.defineProperty(scenario.daemon, "cortex", original);
        else delete scenario.daemon.cortex;
      }
    });
  });

  specimen.it("generate anchors force drilled literals into the composition — cortex stubbed", async () => {
    await scenario.scoped(async () => {
      const [anchor] = await scenario.daemon.entities.literal.find(
        { ontology: "word" },
        { limit: 1 },
      );
      let request;
      const stubbed = {
        hallucinate: {
          object: {
            render: async (input) => {
              request = input;
              return {
                product: {
                  object: {
                    sentences: [
                      {
                        known: `about ${anchor.trait.TRANSLATED.known}`,
                        learning: `sobre ${anchor.trait.TRANSLATED.learning}`,
                      },
                    ],
                  },
                },
              };
            },
          },
        },
      };
      const original = Object.getOwnPropertyDescriptor(scenario.daemon, "cortex");
      Object.defineProperty(scenario.daemon, "cortex", { value: stubbed, configurable: true });
      try {
        const result = await tools.generate({ count: 1, anchors: [anchor.slug] });
        specimen.expect(request.system.anchors).toContain(anchor.trait.TRANSLATED.learning);
        const [minted] = result.buffer;
        const [knowable] = minted.data.knowables;
        const token = knowable.tokens.find((entry) => entry.literal === anchor.id);
        specimen.expect(token).toBeDefined();
        specimen.expect(token.gloss).toBe(anchor.trait.TRANSLATED.known);
      } finally {
        if (original) Object.defineProperty(scenario.daemon, "cortex", original);
        else delete scenario.daemon.cortex;
      }
    });
  });

  specimen.it("symbols searches the catalog with literal counts", async () => {
    await scenario.scoped(async () => {
      const result = await tools.symbols({ search: "greeting" });
      specimen.expect(result.message).toContain("greeting");
      specimen.expect(result.message).toMatch(/\d+ literals?/);
      const empty = await tools.symbols({ search: "no-such-symbol-anywhere" });
      specimen.expect(empty.message).toContain("no symbols match");
    });
  });

  specimen.it("provision with symbols scopes the draw", async () => {
    await scenario.scoped(async () => {
      const result = await tools.provision({ symbols: ["greeting"], count: 5 });
      const [buffer] = result.buffer;
      const drawn = buffer.literals.getItems();
      specimen.expect(drawn.length).toBeGreaterThanOrEqual(1);
      for (const literal of drawn) {
        specimen.expect(literal.symbol.greeting).toBe(true);
      }
    });
  });

  specimen.it("keep and drop, called as the harness calls a tool: notes between the dojo, the learner and the daemon, on the [Library] shelf; a held or empty slug refuses and strands no write", async () => {
    await scenario.scoped(async (em) => {
      em.setFilterParams("daemon", { daemon: scenario.daemon.slug });
      const invoke = (name, input) =>
        steer.dispatch.invoke(scenario.mode.tools, new ToolCall(name).signal, steer.strategy.guarded)(input);
      const refused = (input) => invoke("keep", input).catch((error) => error);
      const between = (slug) =>
        scenario.daemon.entities.note.count(
          { slug, daemon: scenario.daemon.slug, mode: scenario.mode.id, user: scenario.fixtures.user.id },
          { filters: false },
        );
      const kept = async () => {
        const listed = await scenario.mode.call.library();
        return [...listed.templates, ...listed.runs].filter((entry) => !entry.builtin);
      };
      const harness = new Vector().graft(dojo.harness);
      harness.branch("/dialogue").open("/probe", async (ctx) => ({ system: await shape.primer.load(ctx.hallucination.primer, ctx) }));
      const shelf = async () =>
        (
          await steer.dispatch.invoke(harness, "/dialogue/probe", steer.strategy.direct)({
            ...shard.context.lift(contexts.daemonDie, scenario.daemon),
            mode: scenario.mode,
            thread: null,
            hallucination: { policy: {}, primer: new Vector() },
            input: {},
          })
        ).system.screen;
      const set = { name: "greetings", set: [{ pick: "all", where: { symbols: ["greeting"] } }] };
      const body = { name: "warm", legs: ["meet", "drill"] };

      await invoke("keep", { kind: "template", body: set });
      const [template] = await kept();
      specimen.expect(template).toMatchObject(set);
      specimen.expect((await refused({ kind: "run", slug: template.slug, body })).message).toContain(template.slug);
      specimen.expect((await refused({ kind: "run", slug: "", body })) instanceof Error).toBe(true);

      const spoken = await invoke("keep", { kind: "run", body });
      const [, run] = await kept();
      specimen.expect(run).toMatchObject(body);
      specimen.expect(spoken.message).toContain(run.slug);
      for (const entry of [template, run]) specimen.expect(await between(entry.slug)).toBe(1);
      for (const entry of [template, run]) specimen.expect(await shelf()).toContain(entry.slug);

      specimen.expect((await invoke("drop", { slug: "basics" })).condition).toBe("ERROR");
      for (const entry of [template, run]) specimen.expect((await invoke("drop", { slug: entry.slug })).message).toContain(entry.slug);
      for (const entry of [template, run]) specimen.expect(await between(entry.slug)).toBe(0);
      specimen.expect(await kept()).toEqual([]);
    });
  });

  specimen.it("the language section names the daemon's languages from its statics", async () => {
    await scenario.scoped(async () => {
      const language = scenario.daemon.statics.language;
      const harness = new Vector().graft(dojo.harness);
      harness
        .branch("/dialogue")
        .open("/probe", async (ctx) => ({
          system: await shape.primer.load(ctx.hallucination.primer, ctx),
        }));
      const system = (
        await steer.dispatch.invoke(harness, "/dialogue/probe", steer.strategy.direct)({
          ...shard.context.lift(contexts.daemonDie, scenario.daemon),
          mode: scenario.mode,
          thread: null,
          hallucination: { policy: {}, primer: new Vector() },
          input: {},
        })
      ).system;

      specimen.expect(system.language).toContain(language.learning.name);
      specimen.expect(system.language).toContain(language.known.name);
    });
  });
});
