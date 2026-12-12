import { assert, assertEquals } from "@std/assert";
import { hash } from "@vivalence/typology";
import {
  always,
  apart,
  mulberry,
  prove,
  replay,
  respond,
  route,
  rules,
  worn,
} from "../engine/index.js";
import { Hall, joined, reach } from "../areas/hall.js";
import { RIGHT, tally } from "../laws/stretch.js";
import { HALL, LESSONS, STRETCHES, TRAIL } from "./rig.js";

const game = rules(Hall);

const WAYS = {
  "1,0": "east",
  "-1,0": "west",
  "0,1": "south",
  "0,-1": "north",
};

const MEMBERS = TRAIL.members;

const SIGHTS = TRAIL.sights;

const lessonOf = (slug) => STRETCHES.find((step) => LESSONS[step.slug].includes(slug)).lesson;

const keeper = (state, held) => {
  const rights = state.fresh
    .filter((event) => event.nature === "/review" && RIGHT.includes(event.signal))
    .reduce(
      (counted, event) => ({
        ...counted,
        [event.literal]: (counted[event.literal] ?? 0) + 1,
      }),
      held.rights,
    );
  const asked = state.fresh.some((event) => ["/review", "/tally"].includes(event.nature));
  const ahead = reach(state.level, state.world.step);
  const owed = Object.assign(
    {},
    ...ahead.slugs.map((slug) =>
      tally(lessonOf(slug), null, [
        {
          slug,
          status: "UNTOUCHED",
          rights: rights[slug] ?? 0,
        },
      ]),
    ),
  );
  return {
    rights,
    owed: asked ? owed : null,
  };
};

const learner = (state, held) =>
  state.world.poses.reduce(
    (played, asked) => {
      const [value, random] = mulberry(played.random);
      return {
        random,
        answers: [
          ...played.answers,
          {
            pose: asked.id,
            signal: value < 0.8 ? "SUCCESS" : "MISTAKE",
          },
        ],
      };
    },
    {
      random: held.random,
      answers: [],
    },
  );

const played = (state, held, given) => {
  const kept = keeper(state, held);
  const answered = learner(state, held);
  const rites = state.fresh.filter((event) => event.nature === "/rite").map(() => ({ took: true }));
  return {
    input: {
      ...given,
      answers: answered.answers,
      owed: kept.owed,
      rites,
    },
    held: {
      random: answered.random,
      rights: kept.rights,
    },
  };
};

const after = (walked, givens) =>
  givens.reduce((carried, given) => {
    const next = played(carried.state, carried.held, given);
    return {
      state: game.tick(carried.state, next.input),
      held: next.held,
      log: [...carried.log, next.input],
    };
  }, walked);

const steps = (state, target) => {
  const lead = state.entities[state.world.lead];
  const path = route(state, lead.trait.POS, target.trait.POS, lead.id);
  return path.slice(0, -1).map(([x, y], index, all) => {
    const from = index === 0 ? [lead.trait.POS.x, lead.trait.POS.y] : all[index - 1];
    return { move: WAYS[`${x - from[0]},${y - from[1]}`] };
  });
};

const visit = (walked, id) => {
  const reached = after(walked, steps(walked.state, walked.state.entities[id]));
  const used = (carried, tries) =>
    tries === 0 ||
    carried.state.entities[id] === undefined ||
    !carried.state.entities[id].traits.includes("INTERACT") ||
    carried.state.world.freed > 0
      ? carried
      : used(after(carried, [{ use: true }, {}]), tries - 1);
  return used(reached, 400);
};

const begin = (level, seed) => ({
  state: game.create(level, seed),
  held: {
    random: seed,
    rights: {},
  },
  log: [],
});

const walk = (level, seed) => {
  const begun = begin(level, seed);
  const targets = [
    ...worn(begun.state, "MEMBER"),
    ...worn(begun.state, "BLOCK"),
    ...worn(begun.state, "INTERACT").filter((entity) => entity.trait.INTERACT.nature === "/rite"),
  ].map((entity) => entity.id);
  return {
    begun: begun.state,
    ...targets.reduce(visit, begun),
  };
};

const natures = (state) => state.journal.map((event) => event.nature);

Deno.test("the hall is walked from the dark to the mouth, every join paid by the tally", () => {
  const walked = walk(HALL, 3);
  const arrived = walked.state.journal
    .filter((event) => event.nature === "/arrive")
    .map((event) => event.slug);
  assertEquals(arrived, ["voice", "bound", "stair", "well", "warden", "stele", "mouth"]);
  assertEquals(joined(walked.state).length, Object.keys(MEMBERS).length);
  assertEquals(walked.state.world.freed, 1);
  assertEquals(walked.state.entities[walked.state.world.lead].trait.SIGHT.r, SIGHTS.lamp);
  assertEquals(walked.state.world.organs, ["hand", "lamp", "quill"]);
  assert(natures(walked.state).includes("/unlocked"));
});

Deno.test("a run replays from its log to the same state", () => {
  const walked = walk(HALL, 3);
  assertEquals(
    hash.object(replay(game, walked.begun, walked.log)),
    hash.object(walked.state),
  );
});

Deno.test("a member further along the trail stays silent, and joins nobody", () => {
  const begun = begin(HALL, 5);
  const teller = worn(begun.state, "MEMBER").find(
    (entity) => entity.trait.MEMBER.slug === "teller",
  );
  const visited = visit(begun, teller.id);
  assert(natures(visited.state).includes("/silent"));
  assertEquals(joined(visited.state).length, 0);
});

Deno.test("a run entered at a later waypoint finds the members before it joined", () => {
  const well = TRAIL.steps.findIndex((step) => step.slug === "well");
  const state = game.create({ ...HALL, waypoint: well }, 9);
  assertEquals(joined(state).length, 4);
  assertEquals(state.entities[state.world.lead].trait.INVENTORY.key, 1);
  assertEquals(state.fresh, []);
  assertEquals(
    joined(state).map((member) => member.trait.FOLLOW.leader),
    [state.world.lead, ...joined(state).map((member) => member.id)].slice(0, 4),
  );
});

Deno.test("random runs hold the hall's rules, and each replays from its log", () => {
  const SLUGS = Object.values(LESSONS).flat();
  const WAY = ["east", "west", "south", "north", null];
  const bot = (state, held) => {
    const facing = state.entities[state.world.lead].trait.SEEKER.focus !== null;
    const [value, random] = mulberry(held.random);
    const given = facing ? { use: true } : { move: WAY[Math.floor(value * WAY.length)] };
    return played(state, { rights: {}, ...held, random }, given);
  };
  const lead = (state) => state.entities[state.world.lead];
  const properties = {
    reviewsOnlyLessons: always((state) =>
      state.fresh.every((event) => event.nature !== "/review" || SLUGS.includes(event.literal)),
    ),
    joinsOnlyPaid: always((state) =>
      joined(state).every((member) => member.trait.MEMBER.waypoint <= state.world.step),
    ),
    lampOnceLit: always(
      (state) =>
        !state.world.organs.includes("lamp") || lead(state).trait.SIGHT.r === SIGHTS.lamp,
    ),
    clusterKeepsUp: respond(
      (state) =>
        joined(state).some((member) => apart(member.trait.POS, lead(state).trait.POS) > 8),
      (state) =>
        joined(state).every(
          (member) => apart(member.trait.POS, lead(state).trait.POS) <= joined(state).length + 1,
        ),
      60,
    ),
    freedOnce: always((state) => state.world.freed <= 1),
    keyOnlyWhenAllJoined: always(
      (state) =>
        lead(state).trait.INVENTORY.key === undefined ||
        joined(state).length === Object.keys(MEMBERS).length,
    ),
    onePoseAtATime: always((state) => state.world.poses.length <= 1),
  };
  const runs = prove({
    game,
    level: HALL,
    seed: 3,
    runs: 6,
    ticks: 2400,
    bot,
    properties,
  });
  for (const each of runs) {
    assert(each.deterministic);
    for (const name of Object.keys(properties))
      assertEquals(each.verdicts[name].failed, undefined, name);
  }
  assert(runs.some((each) => joined(each.state).length > 0));
});
