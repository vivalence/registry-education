import { hash } from "@vivalence/typology";
import { replay } from "./tick.js";

export const always = (holds) => ({
  kind: "always",
  holds,
});

export const respond = (trigger, goal, ticks) => ({
  kind: "respond",
  trigger,
  goal,
  ticks,
});

const CHECKS = {
  always: (property, state, open) => (property.holds(state) ? { open } : { failed: state.tick }),
  respond: (property, state, open) => {
    if (open !== null && property.goal(state)) return { open: null };
    if (open !== null && state.tick > open) return { failed: state.tick };
    if (open === null && property.trigger(state) && !property.goal(state))
      return { open: state.tick + property.ticks };
    return { open };
  },
};

export const run = ({ game, level, seed, ticks, bot, properties }) => {
  const begun = game.create(level, seed);
  const walked = Array.from({ length: ticks }).reduce(
    (carried) => {
      const played = bot(carried.state, carried.held);
      const state = game.tick(carried.state, played.input);
      return {
        state,
        held: played.held,
        log: [...carried.log, played.input],
        verdicts: Object.fromEntries(
          Object.entries(properties).map(([name, property]) => [
            name,
            carried.verdicts[name].failed === undefined
              ? CHECKS[property.kind](property, state, carried.verdicts[name].open)
              : carried.verdicts[name],
          ]),
        ),
        seen: [...new Set([...carried.seen, ...state.fresh.map((event) => event.nature)])],
      };
    },
    {
      state: begun,
      held: { random: (seed ^ 0x5bd1e995) >>> 0 },
      log: [],
      verdicts: Object.fromEntries(Object.keys(properties).map((name) => [name, { open: null }])),
      seen: [],
    },
  );
  return {
    ...walked,
    deterministic: hash.object(replay(game, begun, walked.log)) === hash.object(walked.state),
  };
};

export const prove = ({ runs, seed, ...rest }) =>
  Array.from({ length: runs }, (_, index) => run({ ...rest, seed: seed + index }));
