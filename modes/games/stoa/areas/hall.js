import { v } from "@vivalence/typology";
import { emit, roll, shed, spawn, wear, worn } from "../engine/tick.js";
import { Interaction, Seeing, Walking, parse } from "../engine/world.js";
import { SIGNALS, format, need, next } from "../laws/stretch.js";

export const MEMBER = v.object({
  slug: v.string().desc("Which of the five it is.").example("scholar"),
  waypoint: v.integer({ minimum: 0 }).desc("The step of the trail it joins at.").example(3),
  joined: v.boolean().default(false).desc("It walks with the cluster."),
});

export const level = (trail, lessons, waypoint) => ({
  ...parse(trail.map),
  slug: trail.slug,
  lead: trail.lead,
  sights: trail.sights,
  members: trail.members,
  steps: trail.steps,
  waypoint,
  lessons,
});

export const reach = (held, step) => {
  const waypoint = held.steps.findIndex(
    (each, index) => index > step && each.type === "waypoint",
  );
  const stretches = waypoint === -1 ? [] : held.steps.slice(step + 1, waypoint);
  return {
    waypoint,
    slugs: stretches.flatMap((each) => held.lessons[each.slug]),
    holds: Object.fromEntries(
      stretches.flatMap((each) => held.lessons[each.slug].map((slug) => [slug, each.lesson.hold])),
    ),
  };
};

export const joined = (state) =>
  worn(state, "MEMBER").filter((member) => member.trait.MEMBER.joined);

export const cluster = (state) => ({
  organs: state.world.organs,
  members: [state.level.lead, ...joined(state).map((member) => member.trait.MEMBER.slug)],
});

const settle = (state, waypoint) => {
  const grants = state.level.steps[waypoint].grants;
  const arrived = {
    ...state,
    world: {
      ...state.world,
      step: waypoint,
      organs: [
        ...state.world.organs,
        ...grants.filter((grant) => grant.startsWith("organ.")).map((grant) => grant.slice(6)),
      ],
    },
  };
  const walking = worn(arrived, "MEMBER")
    .filter((member) => member.trait.MEMBER.waypoint === waypoint)
    .reduce((carried, member) => {
      const last = joined(carried).at(-1);
      return shed(
        wear(
          wear(carried, member.id, "MEMBER", { ...member.trait.MEMBER, joined: true }),
          member.id,
          "FOLLOW",
          {
            leader: last === undefined ? carried.world.lead : last.id,
            dist: 1,
            lost: 0,
          },
        ),
        member.id,
        "INTERACT",
      );
    }, arrived);
  const lit = grants.includes("organ.lamp")
    ? wear(walking, walking.world.lead, "SIGHT", { r: state.level.sights.lamp })
    : walking;
  return joined(lit).length === Object.keys(state.level.members).length
    ? wear(lit, lit.world.lead, "INVENTORY", { key: 1 })
    : lit;
};

const arrive = (state, waypoint) =>
  emit(settle(state, waypoint), "/arrive", {
    waypoint,
    slug: state.level.steps[waypoint].slug,
    grants: state.level.steps[waypoint].grants,
  });

const pose = (state, asker, ahead) => {
  const [value, rolled] = roll(state);
  const literal = next(rolled.world.owed, ahead.slugs, value);
  const asked = {
    id: rolled.world.posed + 1,
    by: asker.id,
    literal,
    format: format(literal, ahead.holds[literal] - rolled.world.owed[literal], cluster(rolled)),
  };
  return emit(
    {
      ...rolled,
      world: {
        ...rolled.world,
        posed: asked.id,
        poses: [...rolled.world.poses, asked],
      },
    },
    "/pose",
    asked,
  );
};

const paid = (state, asker, ahead, then) => {
  if (ahead.slugs.some((slug) => state.world.owed[slug] === undefined))
    return emit(state, "/tally", { waypoint: ahead.waypoint });
  if (state.world.poses.length > 0) return state;
  return need(state.world.owed, ahead.slugs) > 0 ? pose(state, asker, ahead) : then(state);
};

const ask = (state, actor, target) => {
  const ahead = reach(state.level, state.world.step);
  if (ahead.waypoint !== target.trait.MEMBER.waypoint)
    return emit(state, "/silent", { id: target.id });
  return paid(state, target, ahead, (held) => arrive(held, ahead.waypoint));
};

const rite = (state, actor, target) => {
  const ahead = reach(state.level, state.world.step);
  if (ahead.waypoint === -1) return emit(state, "/silent", { id: target.id });
  const stele = state.level.steps.find((step) => step.beat === "rite");
  if (state.level.steps[ahead.waypoint].beat === "rite")
    return emit(state, "/rite", { sentence: stele.sentence });
  if (state.level.steps[ahead.waypoint].beat !== "warden")
    return emit(state, "/silent", { id: target.id });
  return paid(state, target, ahead, (held) =>
    emit(arrive(held, ahead.waypoint), "/rite", { sentence: stele.sentence }),
  );
};

const tallySystem = (state, input) =>
  input.owed === null
    ? state
    : {
        ...state,
        world: {
          ...state.world,
          owed: { ...state.world.owed, ...input.owed },
        },
      };

const answerSystem = (state, input) =>
  input.answers.reduce((carried, answer) => {
    const asked = carried.world.poses.find((each) => each.id === answer.pose);
    if (asked === undefined) return carried;
    return emit(
      {
        ...carried,
        world: {
          ...carried.world,
          poses: carried.world.poses.filter((each) => each !== asked),
        },
      },
      "/review",
      {
        literal: asked.literal,
        signal: answer.signal,
      },
    );
  }, state);

const riteSystem = (state, input) =>
  input.rites.reduce((carried, given) => {
    const ahead = reach(carried.level, carried.world.step);
    if (ahead.waypoint === -1 || carried.level.steps[ahead.waypoint].beat !== "rite")
      return carried;
    const sentence = carried.level.steps[ahead.waypoint].sentence;
    if (!given.took) return emit(carried, "/unread", { sentence });
    const read = arrive(carried, ahead.waypoint);
    const out = arrive(read, reach(read.level, read.world.step).waypoint);
    return emit(
      {
        ...out,
        world: {
          ...out.world,
          freed: out.world.freed + 1,
        },
      },
      "/freed",
      { sentence },
    );
  }, state);

const setup = (state, game) => {
  const marks = state.level.marks;
  const lead = spawn(state, game.vocabulary, {
    POS: marks.S,
    SIGHT: { r: state.level.sights.dark },
    SEEKER: {},
    INVENTORY: {},
  });
  const members = Object.entries(state.level.members).reduce(
    (carried, [slug, member]) =>
      spawn(carried, game.vocabulary, {
        POS: marks[member.mark],
        INTERACT: { nature: "/ask" },
        MEMBER: {
          slug,
          waypoint: state.level.steps.findIndex((step) => step.slug === member.waypoint),
        },
      }),
    lead,
  );
  const gated = spawn(members, game.vocabulary, {
    POS: marks.G,
    BLOCK: {},
    INTERACT: {
      nature: "/unlock",
      needs: "key",
    },
  });
  const stood = spawn(gated, game.vocabulary, {
    POS: marks.E,
    INTERACT: { nature: "/rite" },
  });
  return state.level.steps
    .map((step, index) => index)
    .filter((index) => index <= state.level.waypoint)
    .filter((index) => state.level.steps[index].type === "waypoint")
    .reduce(settle, {
      ...stood,
      world: {
        ...stood.world,
        lead: state.next,
        step: 0,
        organs: ["hand"],
        owed: {},
        poses: [],
        posed: 0,
        freed: 0,
      },
    });
};

export const Hall = {
  name: "hall",
  needs: [Walking, Interaction, Seeing],
  phases: { input: [tallySystem, answerSystem, riteSystem] },
  traits: { MEMBER },
  input: {
    answers: v
      .array(
        v.object({
          pose: v.integer().desc("The pose it answers.").example(4),
          signal: v.enum(SIGNALS).desc("What the answer earned.").example("SUCCESS"),
        }),
      )
      .default([])
      .desc("The learner's answers since the last tick."),
    owed: v
      .union([v.record(v.string(), v.integer({ minimum: 0 })), v.null()])
      .default(null)
      .desc("The stretch's tally, by literal slug, as the memory port read it.")
      .example({ "hola.interjection": 3 }),
    rites: v
      .array(v.object({ took: v.boolean().desc("The judge held the translation.") }))
      .default([])
      .desc("The verdicts on the stele's translation since the last tick."),
  },
  interactions: {
    "/ask": ask,
    "/rite": rite,
  },
  setup: [setup],
};
