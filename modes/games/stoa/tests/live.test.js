import { assertEquals } from "@std/assert";
import * as live from "../buffer/live.js";

const seat = (replies) => {
  const calls = [];
  const connection = {
    call: (path, input, options) => {
      calls.push([path, input, options]);
      return Promise.resolve(replies[path]);
    },
  };
  return {
    calls,
    buffer: {
      id: "buffer-1",
      mode: {
        connection,
        daemon: { connection },
      },
    },
  };
};

Deno.test("a review goes to the daemon by slug, and the tally comes back as input", async () => {
  const { buffer, calls } = seat({ "/owed": { owed: { "hola.interjection": 4 } } });
  const queues = live.seats();
  await live.sent(live.ports(buffer, queues), {
    nature: "/review",
    literal: "hola.interjection",
    signal: "SUCCESS",
  });
  assertEquals(calls, [
    [
      "/review/literal",
      {
        signal: "SUCCESS",
        scope: { literal: "hola.interjection" },
      },
      undefined,
    ],
    ["/owed", { buffer: "buffer-1" }, undefined],
  ]);
  assertEquals(live.drained(queues), {
    answers: [],
    owed: { "hola.interjection": 4 },
    rites: [],
  });
});

Deno.test("an arrival is kept at its waypoint, and an event with no port is dropped", async () => {
  const { buffer, calls } = seat({});
  const ports = live.ports(buffer, live.seats());
  await live.sent(ports, {
    nature: "/arrive",
    waypoint: 3,
    slug: "voice",
    grants: [],
  });
  await live.sent(ports, {
    nature: "/pose",
    id: 1,
  });
  assertEquals(calls, [
    [
      "/arrive",
      {
        buffer: "buffer-1",
        waypoint: 3,
      },
      undefined,
    ],
  ]);
});

Deno.test("the stele's translation is judged under 30 s, its verdict an input", async () => {
  const { buffer, calls } = seat({ "/rite": { took: true } });
  const queues = live.seats();
  await live.read(buffer, queues, "Some things depend on us.");
  assertEquals(calls[0][2], { timeout: 30000 });
  assertEquals(live.drained(queues).rites, [{ took: true }]);
});

Deno.test("draining merges the tallies in order and empties the seats", () => {
  const queues = live.seats();
  assertEquals(live.drained(queues), {
    answers: [],
    owed: null,
    rites: [],
  });
  queues.tallied.enqueue({ a: 3, b: 1 }).enqueue({ a: 2 });
  queues.answered.enqueue({
    pose: 1,
    signal: "MISTAKE",
  });
  assertEquals(live.drained(queues), {
    answers: [
      {
        pose: 1,
        signal: "MISTAKE",
      },
    ],
    owed: { a: 2, b: 1 },
    rites: [],
  });
  assertEquals(queues.answered.depth + queues.tallied.depth + queues.judged.depth, 0);
});
