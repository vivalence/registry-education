import { specimen } from "@vivalence/typology";
import { mountMode } from "@vivalence/runtime/scenarios";
import { viewable } from "./viewable.js";

import * as dojo from "../dojo.viva.js";
import * as types from "../types.js";
import * as domain from "../../../../domain/domain.viva.js";

const SINCE = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

const minted = (emission) => emission?.product?.buffer ?? emission?.output?.buffer ?? [];

const result = (name, clean = true) => ({ name, attempts: 2, reps: 2, reviews: 2, satisfied: 2, clean, outcome: "complete" });

specimen.describe("dojo templates, runs, contracts", () => {
  let scenario;
  const call = (route, input = {}) => scenario.authedConn.call(`/mode/game/dojo${route}`, input);
  const bare = async () => {
    const buffer = await scenario.mode.buffer({ thread: scenario.fixtures.thread.id });
    await scenario.daemon.entities.em.flush();
    return buffer;
  };

  specimen.beforeAll(async () => {
    scenario = await mountMode(dojo, { domain });
    viewable(scenario, dojo);
  });

  specimen.afterAll(async () => {
    await scenario?.orm?.close();
  });

  specimen.it("/library lists the presets as built-in templates; /keep and /drop write the learner's notes", async () => {
    await scenario.scoped(async () => {
      const empty = await call("/library");
      specimen.expect(empty.templates.filter((entry) => entry.builtin).map((entry) => entry.slug)).toEqual(Object.keys(types.PRESETS));
      specimen.expect(empty.runs.map((entry) => [entry.slug, entry.builtin])).toEqual(Object.keys(types.RUNS).map((slug) => [slug, true]));
      for (const run of Object.values(types.RUNS)) {
        specimen.expect(types.run.faults(run)).toEqual([]);
        for (const leg of run.legs) specimen.expect(Object.keys(types.PRESETS)).toContain(leg);
      }

      const template = await call("/keep", { kind: "template", body: { name: "greetings drill", set: [{ pick: "all", where: { symbols: ["greeting"] } }], axes: { gameplay: "FLIP" } } });
      specimen.expect(template.slug.startsWith("template.")).toBe(true);
      const renamed = await call("/keep", { kind: "template", slug: template.slug, body: { ...template, slug: undefined, name: "greetings" } });
      specimen.expect(renamed).toMatchObject({ slug: template.slug, name: "greetings" });

      const run = await call("/keep", { kind: "run", body: { name: "warm", legs: ["drill", template.slug] } });
      const listed = await call("/library");
      specimen.expect(listed.templates.find((entry) => entry.slug === template.slug).name).toBe("greetings");
      specimen.expect(listed.runs.filter((entry) => !entry.builtin)).toEqual([{ slug: run.slug, name: "warm", legs: ["drill", template.slug], active: true }]);

      const refused = await call("/keep", { kind: "template", slug: "drill", body: { name: "drill", set: [] } }).catch((error) => error);
      specimen.expect(refused instanceof Error).toBe(true);
      const misfit = await call("/keep", { kind: "run", body: { name: "", legs: "drill" } }).catch((error) => error);
      specimen.expect(misfit instanceof Error).toBe(true);

      specimen.expect(await call("/drop", { slug: run.slug })).toEqual({ dropped: true });
      specimen.expect(await call("/drop", { slug: "drill" })).toEqual({ dropped: false });
      specimen.expect((await call("/library")).runs.filter((entry) => !entry.builtin)).toEqual([]);
      const builtRun = await call("/keep", { kind: "run", slug: "basics", body: { name: "basics", legs: [] } }).catch((error) => error);
      specimen.expect(builtRun instanceof Error).toBe(true);
    });
  });

  specimen.it("/measure reads contracts off the notes: the built-ins and the learner's own", async () => {
    await scenario.scoped(async () => {
      const built = await call("/measure", { since: SINCE });
      const [assessment] = await scenario.daemon.entities.note.find({ slug: "assessment" });
      const streak = scenario.daemon.entities.note.claim(assessment, "STREAK");
      specimen.expect(built.map((entry) => entry.slug)).toEqual(Object.keys(types.CONTRACTS));
      specimen.expect(built.find((entry) => entry.slug === "streak")).toMatchObject({
        met: true,
        terms: [{ reading: streak.reviews }],
      });
      specimen.expect(built.find((entry) => entry.slug === "streak").terms[0].total).toBe(null);

      const probe = { name: "probe", terms: [{ measure: "updated", value: 1 }, { measure: "moved", value: 1 }] };
      const [cold] = await call("/measure", { since: SINCE, contract: probe });
      const literals = scenario.daemon.entities.literal;
      await literals.review(await literals.findOne({ slug: "thanks" }), "SUCCESS");
      const [warm] = await call("/measure", { since: SINCE, contract: probe });
      specimen.expect(warm.terms.map((term) => term.total)).toEqual([null, null]);
      specimen.expect(warm.terms.map((term) => term.reading)).toEqual(cold.terms.map((term) => term.reading + 1));
      specimen.expect(warm.met).toBe(true);

      const scoped = { ...probe, terms: [{ ...probe.terms[0], where: { symbols: ["greeting"] } }, probe.terms[1]] };
      const [inside] = await call("/measure", { since: SINCE, contract: scoped });
      const { counts } = await call("/count", { wheres: [{ symbols: ["greeting"] }] });
      specimen.expect(inside.terms.map((term) => term.total)).toEqual([counts[0], null]);
      specimen.expect(inside.terms[0].reading).toBeLessThanOrEqual(warm.terms[0].reading);
      specimen.expect(inside.terms[1].reading).toBe(warm.terms[1].reading);

      const all = (shelf) => Object.values(shelf).every((entries) => entries.every((entry) => entry.active));
      specimen.expect(all(await call("/library"))).toBe(true);
      specimen.expect(await call("/activate", { kind: "contract", slug: "meaningful", active: false })).toEqual({ kind: "contract", slug: "meaningful", active: false });
      await call("/activate", { kind: "run", slug: "basics", active: false });
      await call("/activate", { kind: "template", slug: "meet", active: false });
      const switched = await call("/library");
      specimen.expect(["templates", "runs", "contracts"].map((key) => switched[key].filter((entry) => !entry.active).map((entry) => entry.slug))).toEqual([["meet"], ["basics"], ["meaningful"]]);
      await call("/activate", { kind: "contract", slug: "meaningful", active: true });
      await call("/activate", { kind: "run", slug: "basics", active: true });
      await call("/activate", { kind: "template", slug: "meet", active: true });
      specimen.expect(all(await call("/library"))).toBe(true);

      const kept = await call("/keep", { kind: "contract", body: scoped });
      specimen.expect((await call("/library")).contracts.map((entry) => entry.slug)).toEqual([...Object.keys(types.CONTRACTS), kept.slug]);
      const refused = await call("/keep", { kind: "contract", slug: "streak", body: scoped }).catch((error) => error);
      specimen.expect(refused instanceof Error).toBe(true);
      await call("/drop", { slug: kept.slug });
    });
  });

  specimen.it("/stage lays a run's first leg on the buffer; /advance walks the legs and writes what pio eats", async () => {
    await scenario.scoped(async () => {
      const run = await call("/keep", { kind: "run", body: { name: "pair", legs: ["meet", "missing", "drill"] } });
      const buffer = await bare();
      const staged = await call("/stage", { buffer: buffer.id, kind: "run", ref: run.slug, stakes: ["twice"], since: SINCE });
      specimen.expect(staged.data.session).toMatchObject({ kind: "run", ref: run.slug, name: "pair", at: 0, phase: "playing" });
      specimen.expect(staged.data.session.legs.map((leg) => leg.template)).toEqual(["meet", "drill"]);
      specimen.expect(staged.data).toMatchObject({ gameplay: "FLIP", streak: 2 });
      specimen.expect(staged.literals.length).toBeGreaterThanOrEqual(1);

      const stale = await call("/advance", { buffer: buffer.id, at: 1, result: result("meet") });
      specimen.expect(stale.data.session.at).toBe(0);

      const second = await call("/advance", { buffer: buffer.id, at: 0, result: result("meet") });
      specimen.expect(second.data.session.at).toBe(1);
      specimen.expect(second.data.recall).toEqual(["KNOWN", "LEARNING"]);
      specimen.expect(second.data.round).toBe(undefined);

      const done = await call("/advance", { buffer: buffer.id, at: 1, result: result("drill", false) });
      specimen.expect(done.data.session.phase).toBe("done");
      specimen.expect(done.data.session.results.map((entry) => entry.clean)).toEqual([true, false]);

      const again = await call("/advance", { buffer: buffer.id, at: 2, result: result("drill") });
      specimen.expect(again.data.session.results.length).toBe(2);

      const fed = await call("/pio");
      const [assessment] = await scenario.daemon.entities.note.find({ slug: "assessment" });
      const streak = scenario.daemon.entities.note.claim(assessment, "STREAK");
      const measured = scenario.daemon.entities.note.claim(assessment, "MEASURED");
      specimen.expect(fed).toMatchObject({
        sessions: 1,
        clean: 0,
        streak: { current: streak.current, reviews: streak.reviews },
        level: { band: measured.level, vocabulary: measured.vocabulary },
        goal: streak.goal,
      });
      await call("/drop", { slug: run.slug });
    });
  });

  specimen.it("the screen rides /setup, /stage, /advance; an unkept add is no note", async () => {
    await scenario.scoped(async () => {
      const [ref] = Object.keys(types.RUNS);
      const [first, last] = types.RUNS[ref].legs;
      const shown = {
        screen: "run",
        tab: "control",
        seg: "runs",
        draft: { name: "new run", legs: types.RUNS[ref].legs },
      };
      const buffer = await bare();
      const before = await call("/library");
      const write = (data) =>
        scenario.daemon.entities.buffer.updateOne({ id: buffer.id }, { data });
      await write({ ...buffer.data, ...shown });

      const setup = await call("/setup", { buffer: buffer.id });
      const staged = await call("/stage", { buffer: buffer.id, kind: "run", ref });
      const second = await call("/advance", { buffer: buffer.id, at: 0, result: result(first) });
      const done = await call("/advance", { buffer: buffer.id, at: 1, result: result(last) });
      specimen.expect(second.data.session.at).toBe(staged.data.session.at + 1);
      specimen.expect(done.data.session.results.length).toBe(done.data.session.legs.length);
      for (const answer of [setup, staged, second, done]) {
        specimen.expect(answer.data).toMatchObject(shown);
      }

      await write({ ...done.data, draft: undefined, screen: shown.tab });
      specimen.expect((await call("/library")).runs).toEqual(before.runs);
      const kept = await call("/keep", { kind: "run", body: shown.draft });
      specimen
        .expect((await call("/library")).runs)
        .toEqual([...before.runs, { slug: kept.slug, ...shown.draft, active: true }]);
      await call("/drop", { slug: kept.slug });
    });
  });

  specimen.it("/stage quick plays one template, kept or in the making; an emitted buffer advances as one implicit leg", async () => {
    await scenario.scoped(async () => {
      const before = (await call("/pio")).sessions;
      const buffer = await bare();
      const quick = await call("/stage", { buffer: buffer.id, kind: "quick", template: { name: "draft", set: [{ pick: "all", limit: 2 }], axes: { gameplay: "FLIP" } } });
      specimen.expect(quick.data.session.legs).toEqual([{ name: "draft", set: [{ pick: "all", limit: 2 }], axes: { gameplay: "FLIP" } }]);
      specimen.expect(quick.literals.length).toBe(2);
      const done = await call("/advance", { buffer: buffer.id, result: result("draft") });
      specimen.expect(done.data.session.phase).toBe("done");

      const emitted = await bare();
      await call("/setup", { buffer: emitted.id, set: [{ pick: "all", limit: 1 }], gameplay: "TYPE" });
      await call("/commission", { buffer: emitted.id });
      const implicit = await call("/advance", { buffer: emitted.id, result: result("set") });
      specimen.expect(implicit.data.session).toMatchObject({ kind: "quick", name: "set", phase: "done" });
      specimen.expect((await call("/pio")).sessions).toBe(before + 2);
    });
  });

  specimen.it("emit.session mints a buffer with the session staged on its first leg", async () => {
    await scenario.scoped(async () => {
      const run = await call("/keep", { kind: "run", body: { name: "minted", legs: ["drill", "meet"] } });
      const result = await scenario.mode.emit.session({ kind: "run", ref: run.slug, thread: scenario.fixtures.thread.id });
      const [buffer] = minted(result);
      specimen.expect(buffer.data.session).toMatchObject({ kind: "run", name: "minted", at: 0, phase: "playing" });
      specimen.expect(buffer.data.gameplay).toBe("TYPE");
      const none = await scenario.mode.emit.session({ kind: "run", ref: "run.nope", thread: scenario.fixtures.thread.id });
      specimen.expect(minted(none)).toEqual([]);
      await call("/drop", { slug: run.slug });
    });
  });

  specimen.it("/stage refuses what it cannot find", async () => {
    await scenario.scoped(async () => {
      const buffer = await bare();
      const refused = await call("/stage", { buffer: buffer.id, kind: "run", ref: "run.nope" }).catch((error) => error);
      specimen.expect(refused instanceof Error).toBe(true);
    });
  });
});
