import { assertEquals } from "@std/assert";
import { format, need, next, owed, tally } from "../laws/stretch.js";

const LESSON = { hold: 5 };

const held = (status, rights) => ({
  slug: "hola.interjection",
  status,
  rights,
});

const CLUSTER = {
  organs: ["hand"],
  members: ["druid"],
};

Deno.test("a literal owes its hold, less what its status credits, less the rights since", () => {
  assertEquals(
    ["UNTOUCHED", "UNKNOWN", "LEARNING", "KNOWN", "GRADUATED"].map((status) =>
      owed(LESSON, null, held(status, 0)),
    ),
    [5, 5, 3, 1, 0],
  );
  assertEquals(owed(LESSON, null, held("LEARNING", 2)), 1);
  assertEquals(owed(LESSON, null, held("KNOWN", 3)), 0);
});

Deno.test("after a lost gate only the missed literals owe, two rights each", () => {
  assertEquals(owed(LESSON, ["hola.interjection"], held("UNTOUCHED", 0)), 2);
  assertEquals(owed(LESSON, ["hola.interjection"], held("UNTOUCHED", 1)), 1);
  assertEquals(owed(LESSON, ["yo.pronoun"], held("UNTOUCHED", 0)), 0);
});

Deno.test("a tally is the owed count by slug, and the need its sum", () => {
  const counts = tally(LESSON, null, [
    held("LEARNING", 1),
    {
      slug: "yo.pronoun",
      status: "UNTOUCHED",
      rights: 0,
    },
  ]);
  assertEquals(counts, {
    "hola.interjection": 2,
    "yo.pronoun": 5,
  });
  assertEquals(need(counts, ["hola.interjection", "yo.pronoun"]), 7);
});

Deno.test("the next literal is drawn among the first four still owed, by what each owes", () => {
  const counts = {
    a: 0,
    b: 1,
    c: 3,
    d: 0,
    e: 2,
    f: 2,
    g: 5,
  };
  const slugs = Object.keys(counts);
  assertEquals(next(counts, slugs, 0), "b");
  assertEquals(next(counts, slugs, 0.2), "c");
  assertEquals(next(counts, slugs, 0.6), "e");
  assertEquals(next(counts, slugs, 0.99), "f");
  assertEquals(next({ a: 0 }, ["a"], 0.5), null);
});

Deno.test("a format climbs with the rung, as far as the cluster's organs and members reach", () => {
  assertEquals(format("puerta.noun", 0, CLUSTER), "meet");
  assertEquals(format("puerta.noun", 2, CLUSTER), "pick");
  assertEquals(format("puerta.noun", 3, CLUSTER), "name");
  assertEquals(format("puerta.noun", 5, CLUSTER), "name");
  assertEquals(format("puerta.noun", 5, { ...CLUSTER, organs: ["hand", "quill"] }), "write");
  assertEquals(format("ser.verb.indicative.present.first.singular", 4, CLUSTER), "pick");
  assertEquals(
    format("ser.verb.indicative.present.first.singular", 4, {
      ...CLUSTER,
      members: ["druid", "enchanter"],
    }),
    "bend",
  );
});
