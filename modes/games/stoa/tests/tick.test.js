import { assert, assertEquals, assertThrows } from "@std/assert";
import { v } from "@vivalence/typology";
import { emit, mulberry, replay, roll, rules, shed, spawn, wear, worn } from "../engine/index.js";

const COUNTER = v.object({ count: v.integer().default(0) });

const Counting = {
  name: "counting",
  phases: {
    resolve: [
      (state, input) =>
        worn(state, "COUNTER").reduce(
          (carried, entity) =>
            wear(carried, entity.id, "COUNTER", { count: entity.trait.COUNTER.count + input.by }),
          state,
        ),
    ],
  },
  traits: { COUNTER },
  input: { by: v.integer().default(1) },
  setup: [(state, game) => spawn(state, game.vocabulary, { COUNTER: {} })],
};

const Telling = {
  name: "telling",
  needs: [Counting],
  phases: {
    present: [(state) => emit(state, "/told", { count: state.entities[1].trait.COUNTER.count })],
  },
};

const frozen = (value) => {
  if (typeof value === "object" && value !== null) Object.values(value).forEach(frozen);
  return Object.freeze(value);
};

Deno.test("a game runs each plugin once, the needed ones first, whatever the order given", () => {
  assertEquals(rules(Telling, Counting, Telling).plugins, ["counting", "telling"]);
});

Deno.test("a trait is cast once at spawn: its defaults filled, an undeclared one refused", () => {
  const game = rules(Counting);
  const state = game.create({}, 1);
  assertEquals(state.entities[1], {
    id: 1,
    traits: ["COUNTER"],
    trait: { COUNTER: { count: 0 } },
  });
  assertThrows(() => spawn(state, game.vocabulary, { WINGS: {} }), Error, "no trait WINGS");
});

Deno.test("a tick fills its input's defaults and folds the systems phase by phase", () => {
  const game = rules(Telling);
  const twice = game.tick(game.tick(game.create({}, 1), {}), { by: 4 });
  assertEquals(twice.entities[1].trait.COUNTER.count, 5);
  assertEquals(twice.fresh, [
    {
      count: 5,
      nature: "/told",
      tick: 2,
      seq: 2,
    },
  ]);
  assertEquals(twice.journal.length, 2);
});

Deno.test("a trait is worn whole and shed whole", () => {
  const game = rules(Counting);
  const worn3 = wear(game.create({}, 1), 1, "COUNTER", { count: 3 });
  assertEquals(worn3.entities[1].trait.COUNTER, { count: 3 });
  const bare = shed(worn3, 1, "COUNTER");
  assertEquals(bare.entities[1].traits, []);
  assertEquals(worn(bare, "COUNTER"), []);
});

Deno.test("the dice are the state's: the same seed rolls the same, and a replay is a fold", () => {
  const game = rules(Telling);
  const begun = game.create({}, 7);
  const [value, rolled] = roll(begun);
  assertEquals(value, mulberry(7)[0]);
  assert(rolled.rng !== begun.rng);
  const log = [{}, { by: 2 }, { by: 3 }];
  assertEquals(replay(game, begun, log), log.reduce(game.tick, begun));
});

Deno.test("source is not mutated", () => {
  const game = rules(Telling);
  const begun = frozen(game.create({}, 1));
  const given = frozen({ by: 2 });
  assertEquals(game.tick(begun, given).tick, 1);
  assertEquals(begun.tick, 0);
  assertEquals(given, { by: 2 });
});
