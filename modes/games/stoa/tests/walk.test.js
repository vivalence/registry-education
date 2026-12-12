import { specimen } from "@vivalence/typology";
import { mountMode } from "@vivalence/runtime/scenarios";
import { viewable } from "./viewable.js";
import * as stoa from "../stoa.viva.js";
import * as domain from "../../../../domain/domain.viva.js";
import * as live from "../buffer/live.js";
import { route, rules, worn } from "../engine/index.js";
import { Hall, joined, level } from "../areas/hall.js";
import { at, seed } from "./rig.js";

const WAYS = {
  "1,0": "east",
  "-1,0": "west",
  "0,1": "south",
  "0,-1": "north",
};

specimen.describe("the hall, walked against the mode", () => {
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

  specimen.it("the scholar joins once the mode's own tally is paid, and the run is kept", () =>
    scenario.scoped(async () => {
      const [minted] = (await scenario.mode.emit.enter({ thread: scenario.fixtures.thread.id }))
        .product.buffer;
      await scenario.daemon.entities.em.flush();
      const reviews = [];
      const buffer = {
        id: minted.id,
        mode: {
          connection: {
            call: (path, input) => scenario.authedConn.call(`/mode/game/stoa${path}`, input),
          },
          daemon: {
            connection: {
              call: (path, input) => {
                reviews.push([path, input.scope.literal, input.signal]);
                return scenario.daemon.entities.literal.review(
                  words[input.scope.literal],
                  input.signal,
                );
              },
            },
          },
        },
      };
      const begun = await live.begin(buffer);
      const game = rules(Hall);
      const queues = live.seats();
      const ports = live.ports(buffer, queues);
      const held = level(begun.trail, live.lessons(begun), begun.run.waypoint);
      const beat = async (state, given) => {
        const next = game.tick(state, { ...live.drained(queues), ...given });
        for (const event of next.fresh) await live.sent(ports, event);
        for (const asked of next.world.poses)
          queues.answered.enqueue({
            pose: asked.id,
            signal: "SUCCESS",
          });
        return next;
      };
      const created = game.create(held, begun.run.seed);
      const scholar = worn(created, "MEMBER").find(
        (entity) => entity.trait.MEMBER.slug === "scholar",
      );
      const lead = created.entities[created.world.lead];
      const path = route(created, lead.trait.POS, scholar.trait.POS, lead.id).slice(0, -1);
      let state = created;
      for (const [index, [x, y]] of path.entries()) {
        const from = index === 0 ? [lead.trait.POS.x, lead.trait.POS.y] : path[index - 1];
        state = await beat(state, { move: WAYS[`${x - from[0]},${y - from[1]}`] });
      }
      for (let tries = 0; tries < 400 && joined(state).length === 0; tries += 1)
        state = await beat(state, { use: tries % 2 === 0 });

      specimen.expect(joined(state).map((member) => member.trait.MEMBER.slug)).toEqual([
        "scholar",
      ]);
      specimen.expect(state.world.organs).toEqual(["hand", "lamp"]);
      specimen
        .expect(reviews.length)
        .toBe(5 * (held.lessons["names-1"].length + held.lessons["names-2"].length));
      specimen.expect(reviews.every(([path]) => path === "/review/literal")).toBe(true);
      await scenario.daemon.entities.em.refresh(minted);
      specimen.expect(minted.data.run.waypoint).toBe(at("voice"));
      specimen.expect(await live.tally(buffer)).toEqual(
        Object.fromEntries(held.lessons.hall.map((slug) => [slug, 5])),
      );
    }),
  );
});
