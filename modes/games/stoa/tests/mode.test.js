import { specimen, v } from "@vivalence/typology";
import { mountMode } from "@vivalence/runtime/scenarios";
import { viewable } from "./viewable.js";
import * as stoa from "../stoa.viva.js";
import * as types from "../types.js";
import * as domain from "../../../../domain/domain.viva.js";
import { taught } from "../deal.js";
import { LESSONS, STRETCHES, TRAIL, at, seed } from "./rig.js";

const emitted = (result) => result.product.buffer;

const stub = async (scenario, verdict, body) => {
  const calls = [];
  const original = Object.getOwnPropertyDescriptor(scenario.daemon, "cortex");
  Object.defineProperty(scenario.daemon, "cortex", {
    value: { hallucinate: { choice: { render: (input) => (calls.push(input), verdict) } } },
    configurable: true,
  });
  try {
    await body(calls);
  } finally {
    if (original) Object.defineProperty(scenario.daemon, "cortex", original);
    else delete scenario.daemon.cortex;
  }
};

specimen.describe("stoa", () => {
  let scenario;
  let words;

  specimen.beforeAll(async () => {
    scenario = await mountMode(stoa, { domain });
    viewable(scenario, stoa);
    words = await scenario.scoped(() => seed(scenario));
  });

  specimen.afterAll(async () => {
    await scenario?.orm?.close();
  });

  const call = (route, input) => scenario.authedConn.call(`/mode/game/stoa/${route}`, input);

  const enter = async () => {
    const [buffer] = emitted(
      await scenario.mode.emit.enter({ thread: scenario.fixtures.thread.id }),
    );
    await scenario.daemon.entities.em.flush();
    return buffer;
  };

  const standing = async (buffer, waypoint) => {
    buffer.data = {
      run: {
        ...buffer.data.run,
        waypoint,
        since: new Date().toISOString(),
      },
    };
    await scenario.daemon.entities.em.flush();
  };

  const review = async (slugs, signals) => {
    for (const slug of slugs)
      for (const signal of signals)
        await scenario.daemon.entities.literal.review(words[slug], signal);
  };

  const refused = (promise) =>
    promise.then(
      () => null,
      (error) => error.message,
    );

  specimen.it("/emit/enter mints one buffer: a fresh run of the Buried Hall and nothing else", () =>
    scenario.scoped(async () => {
      const buffer = await enter();
      specimen.expect(types.run.faults(buffer.data.run)).toEqual([]);
      specimen.expect(buffer.data).toEqual({
        run: {
          trail: TRAIL.slug,
          seed: buffer.data.run.seed,
          waypoint: 0,
          since: buffer.data.run.since,
          missed: null,
        },
      });
      specimen.expect(JSON.stringify(buffer.data).length < 160).toBe(true);
    }),
  );

  specimen.it("/begin hands the run, the trail's file, the stele and each stretch's words", () =>
    scenario.scoped(async () => {
      const buffer = await enter();
      const begun = await call("begin", { buffer: buffer.id });
      specimen.expect(begun.run).toEqual(buffer.data.run);
      specimen.expect(begun.trail).toEqual(TRAIL);
      specimen.expect(begun.stele).toEqual({
        slug: words["stoic.i"].slug,
        learning: words["stoic.i"].trait.TRANSLATED.learning,
      });
      specimen.expect(Object.keys(begun.lessons)).toEqual(STRETCHES.map((step) => step.slug));
      for (const stretch of STRETCHES)
        specimen
          .expect(begun.lessons[stretch.slug].map((literal) => literal.slug))
          .toEqual(LESSONS[stretch.slug]);
      const first = words[LESSONS["names-1"][0]];
      specimen.expect(begun.lessons["names-1"][0]).toEqual({
        id: first.id,
        slug: first.slug,
        learning: first.trait.TRANSLATED.learning,
        known: first.trait.TRANSLATED.known,
        audio: null,
      });
    }),
  );

  specimen.it("/begin seats a fresh run on a blank buffer, once", () =>
    scenario.scoped(async () => {
      const blank = scenario.daemon.entities.em.create(
        scenario.daemon.entities.buffer.getEntityName(),
        {
          mode: scenario.mode.entity.id,
          mime: scenario.mode.buffer.mime,
          index: 9,
          thread: scenario.fixtures.thread.id,
          data: {},
        },
      );
      await scenario.daemon.entities.em.flush();
      const seated = await call("begin", { buffer: blank.id });
      specimen.expect(types.run.faults(seated.run)).toEqual([]);
      specimen.expect(await call("begin", { buffer: blank.id })).toEqual(seated);
      await scenario.daemon.entities.em.refresh(blank);
      specimen.expect(blank.status).toBe("ACTIVE");
    }),
  );

  specimen.it("a stretch whose symbol no literal of the daemon wears is refused, by its name", () =>
    scenario.scoped(async () => {
      const empty = {
        slug: "void",
        lesson: {
          symbol: "trail.nowhere.void",
          hold: 5,
        },
      };
      specimen
        .expect(await refused(taught({ entities: scenario.daemon.entities }, empty)))
        .toContain("the stretch void names no literal");
    }),
  );

  specimen.it("/owed reads the tally off the traces: hold, less status, less rights", () =>
    scenario.scoped(async () => {
      const [first, second, third] = LESSONS["names-1"];
      await review([first], ["SUCCESS", "SUCCESS", "SUCCESS", "SUCCESS", "SUCCESS"]);
      const before = (await scenario.daemon.entities.note.retention(words[first])).trait.RETAINED
        .status;
      const buffer = await enter();
      await review([second], ["SUCCESS", "MISTAKE", "SUCCESS"]);
      const { owed } = await call("owed", { buffer: buffer.id });
      const ahead = STRETCHES.slice(0, 2).flatMap((step) => LESSONS[step.slug]);
      specimen.expect(Object.keys(owed).sort()).toEqual([...ahead].sort());
      specimen.expect(owed[second]).toBe(3);
      specimen.expect(owed[third]).toBe(5);
      specimen.expect(owed[first]).toBe(
        5 - { UNKNOWN: 0, LEARNING: 2, KNOWN: 4, GRADUATED: 5 }[before],
      );
    }),
  );

  specimen.it("/arrive refuses a stretch still owed, moves a paid one on, and twice is once", () =>
    scenario.scoped(async () => {
      const buffer = await enter();
      const voice = at("voice");
      specimen
        .expect(await refused(call("arrive", { buffer: buffer.id, waypoint: voice })))
        .toContain("still owed");
      specimen
        .expect(await refused(call("arrive", { buffer: buffer.id, waypoint: at("bound") })))
        .toContain("not the waypoint ahead");
      await review(
        STRETCHES.slice(0, 2).flatMap((step) => LESSONS[step.slug]),
        ["SUCCESS", "SUCCESS", "SUCCESS", "SUCCESS", "SUCCESS"],
      );
      const arrived = await call("arrive", { buffer: buffer.id, waypoint: voice });
      specimen.expect(arrived.grants).toEqual(TRAIL.steps[voice].grants);
      specimen.expect(arrived.run.waypoint).toBe(voice);
      specimen.expect(arrived.run.since > buffer.data.run.since).toBe(true);
      await scenario.daemon.entities.em.refresh(buffer);
      specimen.expect(buffer.data.run).toEqual(arrived.run);
      specimen.expect(await call("arrive", { buffer: buffer.id, waypoint: voice })).toEqual({
        run: arrived.run,
        grants: [],
      });
      const { owed } = await call("owed", { buffer: buffer.id });
      specimen.expect(Object.keys(owed).sort()).toEqual([...LESSONS.hall].sort());
    }),
  );

  specimen.it("/rite judges the stele's translation by choice, reviews it, and frees it", () =>
    scenario.scoped(async () => {
      const buffer = await enter();
      const sentence = words["stoic.i"];
      const traced = () =>
        scenario.daemon.entities.note.find(
          {
            traits: "TRACED",
            literal: sentence.id,
          },
          { orderBy: { createdAt: "asc" } },
        );
      specimen
        .expect(await refused(call("rite", { buffer: buffer.id, translated: "Some things." })))
        .toContain("no stele stands ahead");
      await standing(buffer, at("warden"));
      specimen
        .expect(await refused(call("arrive", { buffer: buffer.id, waypoint: at("stele") })))
        .toContain("through its rite");
      await stub(scenario, { same: { yes: 0.1, partly: 0.7, no: 0.2 } }, async () => {
        const judged = await call("rite", { buffer: buffer.id, translated: "Some things." });
        specimen.expect(judged).toEqual({
          took: false,
          verdict: { same: { yes: 0.1, partly: 0.7, no: 0.2 } },
        });
      });
      await stub(scenario, { same: { yes: 0.9, partly: 0.05, no: 0.05 } }, async (calls) => {
        const judged = await call("rite", {
          buffer: buffer.id,
          translated: "Some things depend on us, others do not.",
        });
        specimen.expect(judged.took).toBe(true);
        specimen.expect(judged.grants).toEqual(TRAIL.steps[at("stele")].grants);
        specimen.expect(judged.run.waypoint).toBe(at("stele"));
        specimen.expect(calls[0].system).toEqual({
          expected: sentence.trait.TRANSLATED.known,
          answer: "Some things depend on us, others do not.",
        });
        specimen.expect(
          v.primitives.hallucination.Choice.Round.faults({
            system: calls[0].system,
            questions: calls[0].questions,
          }),
        ).toEqual([]);
      });
      specimen
        .expect((await traced()).map((trace) => trace.trait.TRACED.signal))
        .toEqual(["MISTAKE", "SUCCESS"]);
      const out = await call("arrive", { buffer: buffer.id, waypoint: at("mouth") });
      specimen.expect(out.run.waypoint).toBe(TRAIL.steps.length - 1);
      await scenario.daemon.entities.em.refresh(buffer);
      specimen.expect(buffer.status).toBe("DONE");
    }),
  );
});
