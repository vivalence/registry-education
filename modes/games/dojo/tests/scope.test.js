import { specimen } from "@vivalence/typology";
import { mountMode } from "@vivalence/runtime/scenarios";
import { viewable } from "./viewable.js";

import * as dojo from "../dojo.viva.js";
import * as domain from "../../../../domain/domain.viva.js";

const SINCE = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

const result = (name, clean = true) => ({
  name,
  attempts: 2,
  reps: 2,
  reviews: 2,
  satisfied: 2,
  clean,
  outcome: "complete",
});

specimen.describe("dojo notes under the daemon param a daemon request binds", () => {
  let scenario;
  const call = (route, input = {}) => scenario.authedConn.call(`/mode/game/dojo${route}`, input);
  const review = (literal) =>
    scenario.authedConn.call("/review/literal", { signal: "SUCCESS", scope: { literal } });
  const held = (slug) => scenario.daemon.entities.note.count({ slug }, { filters: false });
  const between = (slug) =>
    scenario.daemon.entities.note.count(
      {
        slug,
        daemon: scenario.daemon.slug,
        mode: scenario.mode.id,
        user: scenario.fixtures.user.id,
      },
      { filters: false },
    );

  specimen.beforeAll(async () => {
    scenario = await mountMode(dojo, { domain });
    viewable(scenario, dojo);
    scenario.daemon.aperture
      .use(scenario.daemon.datamap.shard.bind("daemon", () => ({ daemon: scenario.daemon.slug })))
      .graft(domain.aperture);
  });

  specimen.afterAll(async () => {
    await scenario?.orm?.close();
  });

  specimen.it("/library lists a kept template, run and contract", async () => {
    await scenario.scoped(async () => {
      const template = await call("/keep", {
        kind: "template",
        body: { name: "greetings", set: [{ pick: "all", where: { symbols: ["greeting"] } }] },
      });
      const run = await call("/keep", {
        kind: "run",
        body: { name: "warm", legs: ["meet", template.slug] },
      });
      const contract = await call("/keep", {
        kind: "contract",
        body: { name: "once", terms: [{ measure: "reviews", value: 1 }] },
      });
      for (const slug of [template.slug, run.slug, contract.slug]) {
        specimen.expect(await between(slug)).toBe(1);
      }

      const listed = await call("/library");
      specimen
        .expect(listed.templates.filter((entry) => !entry.builtin).map((entry) => entry.slug))
        .toEqual([template.slug]);
      specimen
        .expect(listed.runs.filter((entry) => !entry.builtin).map((entry) => entry.slug))
        .toEqual([run.slug]);
      specimen
        .expect(listed.contracts.filter((entry) => !entry.builtin).map((entry) => entry.slug))
        .toEqual([contract.slug]);

      for (const slug of [template.slug, run.slug, contract.slug]) {
        specimen.expect(await call("/drop", { slug })).toEqual({ dropped: true });
      }
      specimen.expect((await call("/library")).runs.filter((entry) => !entry.builtin)).toEqual([]);
    });
  });

  specimen.it("/keep twice on one slug leaves one note, updated", async () => {
    await scenario.scoped(async () => {
      const run = await call("/keep", { kind: "run", body: { name: "warm", legs: ["meet"] } });
      const renamed = await call("/keep", {
        kind: "run",
        slug: run.slug,
        body: { name: "hot", legs: ["meet", "drill"] },
      });
      specimen.expect(renamed).toEqual({ slug: run.slug, name: "hot", legs: ["meet", "drill"] });
      specimen.expect(await held(run.slug)).toBe(1);
      specimen.expect(await between(run.slug)).toBe(1);
      specimen
        .expect((await call("/library")).runs.find((entry) => entry.slug === run.slug))
        .toMatchObject({ name: "hot" });
      specimen.expect(await call("/drop", { slug: run.slug })).toEqual({ dropped: true });
    });
  });

  specimen.it("/activate twice switches a contract off and on again", async () => {
    await scenario.scoped(async () => {
      const meaningful = async () =>
        (await call("/library")).contracts.find((entry) => entry.slug === "meaningful");
      specimen
        .expect(await call("/activate", { kind: "contract", slug: "meaningful", active: false }))
        .toEqual({ kind: "contract", slug: "meaningful", active: false });
      specimen.expect(await meaningful()).toMatchObject({ active: false });
      specimen
        .expect(await call("/activate", { kind: "contract", slug: "meaningful", active: true }))
        .toEqual({ kind: "contract", slug: "meaningful", active: true });
      specimen.expect(await meaningful()).toMatchObject({ active: true });
      specimen.expect(await held("paused")).toBe(1);
      specimen.expect(await between("paused")).toBe(1);
    });
  });

  specimen.it("/measure counts the TRACED of a review made inside the request", async () => {
    await scenario.scoped(async () => {
      const probe = {
        name: "probe",
        terms: [{ measure: "updated", value: 1 }, { measure: "moved", value: 1 }],
      };
      const [cold] = await call("/measure", { since: SINCE, contract: probe });
      await review("thanks");
      const [warm] = await call("/measure", { since: SINCE, contract: probe });
      specimen
        .expect(warm.terms.map((term) => term.reading))
        .toEqual(cold.terms.map((term) => term.reading + 1));
    });
  });

  specimen.it("/pio reads a finished session's RAN and the assessment note", async () => {
    await scenario.scoped(async () => {
      const cold = await call("/pio");
      await review("please");
      const buffer = await scenario.mode.buffer({ thread: scenario.fixtures.thread.id });
      await scenario.daemon.entities.em.flush();
      await call("/stage", {
        buffer: buffer.id,
        kind: "quick",
        template: { name: "draft", set: [{ pick: "all", limit: 2 }], axes: { gameplay: "FLIP" } },
      });
      const done = await call("/advance", { buffer: buffer.id, result: result("draft") });
      specimen.expect(done.data.session.phase).toBe("done");

      const fed = await call("/pio");
      specimen.expect(fed.sessions).toBe(cold.sessions + 1);
      specimen.expect(fed.clean).toBe(cold.clean + 1);
      specimen.expect(fed.reviews).toBe(cold.reviews + 1);
      const [assessment] = await scenario.daemon.entities.note.find(
        { slug: "assessment", daemon: scenario.daemon.slug },
        { filters: false },
      );
      specimen.expect(fed.level).toMatchObject({
        band: scenario.daemon.entities.note.claim(assessment, "MEASURED").level,
      });
    });
  });
});
