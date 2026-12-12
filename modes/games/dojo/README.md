# @education/game/dojo

One rep machine over words, sentences and conjugation forms. A dojo buffer declares *what* is practised (a set) and *how* (the axes); the learner presses start, and every answer lands a review on the literal it was about.

This is the mode-level companion to the [package README](../../../README.md). That one explains the domain: `Literal`, `Retention`, `Trace`, signals, symbols. This one explains the dojo only.

```js
// dojo.viva.js:11
export const manifest = {
  type: "game",
  slug: "dojo",
  name: "Dojo",
  description:
    "One rep machine over words, sentences and conjugation forms. Templates are exercise suites, runs are sequences of templates, contracts are conditional sets over the learner's notes; pio eats what gets played.",
  version: "0.2.0",
  traits: ["SURFACED", "EMITTER", "INTENTED", "EXPOSED", "TOOLING", "HARNESS"],
};
```

| Trait | What the dojo exports for it |
|---|---|
| `SURFACED` | two surfaces under one slug: `buffer/Dojo.svelte` (dom) and `buffer/dojo.jsx` (tty) |
| `EMITTER` | `emitter/`, the routes that mint a dojo buffer |
| `INTENTED` | `dataset/`, five launchable intents |
| `EXPOSED` | `aperture/`, the routes the surfaces call |
| `TOOLING` | `tools/`, eight agent tools |
| `HARNESS` | `harness.js`, the sensei |

## Mount it

A daemon lists the dojo in its kernel, after the domain and the datasets it draws from. All three shipped instances (`italian`, `spanish`, `brazilian`) do:

```json
// instances/italian/instance.viva.json:113
        "@education/domain/language-learning",
        "@education/topology/word",
        "@education/topology/sentence",
        "@education/topology/conjugation",
        "@education/topography/english-to-italian",
        "@commons/dashboard/dataspace",
        "@education/tactic/harvest",
        "@education/teacher/francesca",
        "@education/game/dojo"
```

The dojo owns no literals. Everything it plays comes from the domain's literal repository or is authored by the caller.

## The buffer is the dojo

```js
// dojo.viva.js:21
export const buffer = v
    .buffer({
      data: {
        recall: types.recall,
        gameplay: types.gameplay.default(types.DEFAULTS.gameplay),
        prompt: types.prompt.default(types.DEFAULTS.prompt),
        preview: types.preview,
        streak: types.streak,
        continuous: types.continuous,
        limit: types.limit,
        forgiving: types.forgiving.default(types.DEFAULTS.forgiving),
        target: types.target,
        knowables: types.knowables,
        set: types.set.optional(),
        session: types.session.optional(),
      },
```

Five things live on one buffer:

| Where | What | Written by |
|---|---|---|
| `data.set` | the declared set: an ordered list of clauses | an emitter, an agent tool, `/stage` and `/advance` (the leg's set) |
| `data.<axis>` | how the set is played | the same |
| `literals` + `data.knowables` | the materialization: corpus literals, and authored or generated pairs | an emitter, `/stage` and `/advance`, or `/commission` |
| `data.round` | the round in progress, by reference | the surface through `/round` |
| `data.session` | the session: its legs, the leg on the buffer, each leg's result | `/stage`, `/advance`, `/emit/session` |

`symbols` on the buffer is a projection of every symbol the set mentions. It exists so a buffer can be found by symbol; the clauses are the truth.

Nothing plays until the set is materialized and the learner presses start.

## The set

A set is a list of clauses. Each clause is one source: a pick, a query, a cap.

```js
// types.js:224
export const PICKS = [
  "all",
  "feed",
  "due",
  "novel",
  "byStrength",
  "byLastSignal",
  "sample",
  "literals",
  "authored",
];
```

| Pick | Draws |
|---|---|
| `all` | every match, in course order (`RANKED.rank` ascending) |
| `feed` | due first, topped up with never-studied literals |
| `due` | scheduled for review now |
| `novel` | never studied, in course order |
| `byStrength` | weakest retention first |
| `byLastSignal` | last review signal among `signals`; `MISTAKE` + `FAILURE` when omitted |
| `sample` | random order, optionally only the retention `status` listed |
| `literals` | exactly the ids or slugs in `literals` |
| `authored` | exactly the pairs in `knowables`; retention untouched |

`where` is the literal repository's own query, with nothing implicit:

```js
{
  pick: "due",
  limit: 10,
  where: {
    symbols: { $all: ["proficiency.cefr.a1"], $in: ["domain.food", "domain.color"], $none: ["word.regularity.irregular"] },
    traits: ["VOCALIZED"],
    ontology: ["word", "sentence"],
    search: "ess",
    rank: { $gte: 10, $lte: 99 },
  },
}
```

- `symbols` as an array requires every slug. As an object it is `$all` and any of `$in` and none of `$none`.
- `traits` as an array requires every trait. As an object it is `$contains`, `$overlap`, `$none`.
- `ontology` omitted means all three: `word`, `sentence`, `conjugation`.
- `limit` omitted means 200 (`types.CAP`).

How a set resolves (`set/resolve.js`):

1. Clauses run in order. A clause draws past everything earlier clauses already took.
2. A `conjugation` literal becomes one card, a table: the infinitive on top, its forms as tokens. The forms it covers are not dealt again as separate cards.
3. When the prompt pool is `AUDIO` only, a clause overfetches three times its cap and keeps what has an audio file. A table is kept only when every form has one.
4. An unknown pick resolves to nothing.

`set/describe.js` reads a clause back as one line. These four are asserted by the suite:

```js
// tests/machine.test.js:583
set.describe({ pick: "due", limit: 10, where: { symbols: ["domain.food"], traits: ["VOCALIZED"] } })
// "due 10 · food · vocalized"
set.describe({ pick: "byLastSignal", where: { traits: { $none: ["CONJUGATED"] } } })
// "last signal mistake|failure · − conjugated"
set.describe({ pick: "sample", status: ["KNOWN"], limit: 6, where: { rank: { $gte: 10, $lte: 99 } } })
// "sample known 6 · rank ≥ 10 · rank ≤ 99"
set.describe({ pick: "literals", literals: ["x", "y"] })
// "picked · 2"
```

## The axes

| Axis | Values | Omitted means |
|---|---|---|
| `gameplay` | `TYPE` · `PICK` · `FLIP` · `CONJUGATE`, one or a pool | `TYPE` |
| `prompt` | `TEXT` · `AUDIO`, one or a pool | `TEXT` |
| `recall` | `KNOWN` · `LEARNING`, one or a pool | both |
| `greedy` | boolean | prompt drawn per knowable |
| `random` | `ORDER` · `GAMEPLAY`, one or both, or `[]` | `GAMEPLAY` |
| `paradigm` | `SORTED` · `MIXED` | `SORTED`: one recall side a table, cells in order |
| `preview` | `{ speed, when, status }` | no preview |
| `streak` | integer ≥ 1 | single pass |
| `anhieb` | integer ≥ 1 | no first-try bonus |
| `continuous` | boolean | the round ends when the set is done |
| `limit` | `{ reps, seconds }` | run to completion |
| `forgiving` | boolean | `true` |

**recall** names the side the learner *produces*. `LEARNING`: the known side is shown, the learning side is typed. `KNOWN` is the inverse.

**A pool** is an array. One value is drawn per knowable, among what that knowable can resolve: `CONJUGATE` only for a conjugation table, `AUDIO` only where a file exists.

**random** says where chance enters. `GAMEPLAY`: recall, gameplay and prompt are drawn per knowable; a miss keeps its draw for the retry, and a card that comes back after a success wears a combination it has not worn yet. `ORDER`: the queue is shuffled. `[]`: course order, and every pool cycles in its own order.

**greedy**, with `AUDIO` in the prompt pool: every knowable that has a file plays as audio. Tables ignore it.

**preview** is a timed memorize phase before recall, for `TYPE` and `CONJUGATE`. Display time is `base + answer.length × multiplier` ms, where `rate` `FAST` · `NORMAL` · `SLOW` gives a base of 1200 · 2400 · 3600 and the multiplier defaults to 40. `when` picks the reps that show it:

| `when` | Shows on |
|---|---|
| `ONCE` (default) | the first rep of each knowable |
| `ALWAYS` | every rep |
| `MISSED` | while the knowable's last signal is a miss |
| `STATUS` | while its retention status is in `status`; `UNTOUCHED` + `UNKNOWN` when omitted |

A rep that showed a preview is softened: a positive signal is sent as `NEUTRAL`.

**streak** and **anhieb**. With `streak: N` a card needs N right answers in a row; a miss resets it and requeues the card. `anhieb: K` credits a first-try landing with `1 + K`, so `streak: 3, anhieb: 1` leaves a first-try answer at 2 of 3.

While a round is playing only these change live; the rest wait for the next start:

```js
// types.js:29
export const LIVE = ["gameplay", "recall", "greedy", "random", "preview", "continuous", "limit", "forgiving"];
```

### Presets

A preset is a bundle of axes on the emitter side, and a built-in template in the library ([SESSIONS.md](SESSIONS.md)). The buffer knows nothing about presets.

```js
// types.js:52
export const PRESETS = {
  meet: {
    note: "first contact — see the meaning, flip to the word, grade yourself",
    count: 8,
    axes: { gameplay: "FLIP", prompt: "TEXT", recall: "LEARNING" },
  },
```

| Preset | Axes | Default count |
|---|---|---|
| `meet` | `FLIP`, recall `LEARNING` | 8 |
| `drill` | `TYPE`, both recalls, streak 2 | |

Caller input wins over the preset:

```js
// emitter/presets.js:6
export const fold = ({ axes, count, where }) => async (ctx, next) => {
  object.assign(ctx.input, object.merge(axes, types.axes(ctx.input)));
  if (count && ctx.input.count == null) ctx.input.count = count;
  if (where) ctx.input.where = object.merge(where, ctx.input.where ?? {});
  return next();
};
```

## A rep

Judging is never configured. It follows from the knowable and the gameplay:

```js
// buffer/judge.js:72
const METHOD = { PICK: "identity", FLIP: "self" };

export const method = (knowable, gameplay) =>
  knowable.judge === "LLM" ? "LLM" : (METHOD[gameplay] ?? "MATCH");
```

| Gameplay | The learner | Signal |
|---|---|---|
| `TYPE`, a word | types the answer | match `SUCCESS` · wrong `MISTAKE` · empty `FAILURE` |
| `TYPE`, a sentence with tokens | types the sentence | every token landed `SUCCESS` · some `MISTAKE` · none `FAILURE`; each token is reviewed too |
| `TYPE`, judge `LLM` | types the sentence | the `/judge` aperture grades it, `MASTERY` to `FAILURE`, `NEUTRAL` for an acceptable alternative |
| `PICK` | chooses among the target and up to three others from the queue | right `SUCCESS` · wrong `MISTAKE`, and the wrongly picked literal takes a `MISTAKE` as well |
| `FLIP` | reveals, then grades themself | `1` `MISTAKE` · `2` `SUCCESS` · `3` `MASTERY` |
| `CONJUGATE` | fills a paradigm table cell by cell | one review per form, then an aggregate on the row |

`forgiving` folds diacritics, case and punctuation before the match. The language's `contractions` and `elision` statics ride the judged side.

The table's aggregate is graded on first tries and sent as a ratio:

```js
// buffer/parts/Rep.svelte:192
    const label =
      firsts.length && firsts.every((first) => first === "MASTERY")
        ? "MASTERY"
        : ratio === 1
          ? "SUCCESS"
          : ratio >= 2 / 3
            ? "NEUTRAL"
            : landed
              ? "MISTAKE"
              : "FAILURE";
    const review = { enum: label, ratio: { success: landed, total: firsts.length } };
```

Every review is one call on the domain's aperture:

```js
// buffer/parts/Round.svelte:244
    const sent = buffer.mode.daemon.connection
      .call("/review/literal", { signal, scope: { literal } })
```

An authored pair carries no `literal`, so it reps without leaving a trace.

### The queue

The queue is a fold over answers. A card that has landed its streak moves to `done`; any other goes to the back.

```js
// buffer/streak.js:43
export const record = (state, success, anhieb = 0) => {
  const [head, ...rest] = state.pending;
  if (!head) return state;
  const credit = head.reps === 0 && success ? 1 + anhieb : success ? head.streak + 1 : 0;
  const entry = { ...head, reps: head.reps + 1, streak: credit, missed: !success };
  const landed = entry.streak >= state.streak;
  return {
    ...state,
    attempts: state.attempts + 1,
    pending: landed ? rest : [...rest, entry],
    done: landed ? [...state.done, entry] : state.done,
  };
};
```

Without a streak `state.streak` is 0, so every rep drops its card, right or wrong: a single pass.

### Keys, dom surface

| Key | Does |
|---|---|
| `⏎` | submit · next |
| hold `⏎` 600 ms | commit an empty answer |
| `1`–`4` | pick an option |
| `space` or `⏎`, then `1` `2` `3` | reveal a flip, then grade it |
| `⇥` | in a table: defer this cell |
| `h` | toggle the hint |

After a miss on `TYPE` the field stays open to retype the answer. The retype is practice: the signal already sent stands.

## The round

The round in progress is kept on the buffer at `data.round`, so a reload resumes mid-streak. Cards are referenced, never copied: the surface rebuilds each from its literal.

```js
// types.js:358
export const round = v
  .object({
    phase: v
      .enum(PHASES)
      .desc("playing: a rep is up. drawing: a continuous refill is in flight. done: the round ended.")
      .example("playing"),
```

```json
{
  "phase": "playing",
  "tally": { "attempts": 5, "reps": 5, "rounds": 1, "reviews": 4, "elapsed": 41, "satisfied": 2 },
  "played": ["01a1b1c0-dd81-730d-bca1-0e610c32bca5"],
  "queue": [
    { "literal": "01a1b1c0-dd81-730d-bca1-0e610c32bca5", "recall": "KNOWN", "gameplay": "TYPE", "prompt": "TEXT", "streak": 1, "reps": 2, "missed": false },
    { "knowable": 0, "recall": "LEARNING", "gameplay": "FLIP", "prompt": "TEXT", "streak": 0, "reps": 0, "missed": false }
  ]
}
```

The values above are the schema's own `.example(…)` values. `queue` holds the pending cards in play order, then the satisfied ones; `tally.satisfied` says how many of the tail are done. A card is `literal` (an id) or `knowable` (a position in `data.knowables`).

The surface sends the round to `/round` at most once every 1.5 s. A round that does not fit the schema is refused with a `ValidationError`; a saved round the surface can no longer read offers a reset instead of playing.

**continuous**: when the set completes, the surface re-resolves `data.set` through `/resolve` with everything played so far as the blacklist, and deals the next round. An empty refill ends the round as `complete`.

**limit**: `reps` counts answers, `seconds` counts time while playing. Either ends the round as `limit`, mid-streak if need be.

## Emitter

`/emit/*` mints a dojo buffer and binds it to a thread.

| Route | Input beside the axes | The set it declares |
|---|---|---|
| `/emit/feed` | `where`, `count` (5) | `[{ pick: "feed", where, limit: count }]` |
| `/emit/symbols` | `symbols`, `where`, `count` | the feed, with `symbols` merged into `where` |
| `/emit/literals` · `/emit/literal` | `literals` or `literal`, `distractors` | `[{ pick: "literals", literals }]` |
| `/emit/knowables` | `knowables` | `[{ pick: "authored", knowables }]` |
| `/emit/set` | `set` | the set as given |
| `/emit/conjugations` | `where`, `symbols`, `count` (2) | the feed over `ontology: "conjugation"`; `CONJUGATE`, recall `LEARNING` |
| `/emit/generate` | `where`, `count` (4), `anchors`, `instructions` | sentences composed by the cortex, stamped `judge: "LLM"` |
| `/emit/session` | `kind`, `ref`, `stakes`, no axes | the first leg that draws, its session beside it ([SESSIONS.md](SESSIONS.md)) |

Each preset is a branch carrying five of them: `/emit/<preset>/literals`, `/literal`, `/feed`, `/symbols`, `/knowables`.

`thread` is required. The input schemas mark it optional, but the runtime's emitter trait resolves it before any route runs:

```js
// systems/runtime/subjects/mode/traits/emitter.js:27
    ctx.thread = await modeDie.entities.thread.findOneOrFail({ id: ctx.input.thread });
```

A single literal emitted with `PICK` gets its options built for it: up to three distractors, the closest in spelling from a feed of six, and `data.target` names the right one.

`/emit/generate` draws a vocabulary pool of `count × 4` words (the learner's weakest, then a random sample of retained ones, then the feed when history is thin), asks the cortex for `count` sentence pairs at tier `capable`, and maps each word of a sentence back to its literal, so a sentence nobody stored still reviews the words inside it.

An empty draw emits nothing.

From another mode on the same daemon, as the dojo's own tools do it:

```js
// tools/index.js:60
      ? await game.emit.set({ ...input, set: ctx.input.set })
      : ctx.input.knowables?.length
      ? await game.emit.knowables({ ...input, knowables: ctx.input.knowables.map(fold.authored) })
      : ctx.input.symbols?.length
      ? await game.emit.symbols({ ...input, symbols: ctx.input.symbols, count: ctx.input.count })
      : await game.emit.feed({ ...input, count: ctx.input.count });

    const buffers = emission.product.buffer ?? [];
```

`game` is `ctx.modes.game.dojo`. The minted buffers are at `emission.product.buffer`.

### Intents

Five intents ship in `dataset/index.js`. Each is `MASKED` (the preset input), `AIMED` (the emit route) and `QUEUEING`.

| Intent | Aims at | Masked input |
|---|---|---|
| `meet` | `/emit/meet/feed` | `count: 8` |
| `drill` | `/emit/drill/feed` | `count: 4` |
| `conjugate` | `/emit/conjugations` | `count: 2`, `CONJUGATE`, recall `LEARNING` |
| `translate` | `/emit/generate` | `count: 4`, `TYPE`, recall `KNOWN` |
| `ultra` | `/emit/feed` | `count: 8`, streak 3, continuous, limit 600 s |

## Aperture

What the surfaces call on the mode's own connection.

| Route | Input | Does |
|---|---|---|
| `/resolve` | `set`, `prompt`, `blacklist` | resolves a set without a buffer: per clause its cards, its knowables and a count |
| `/count` | `wheres` | one count per query, whatever the pick |
| `/setup` | `buffer`, `set`, the axes | writes the declared state onto the buffer; keeps `knowables`, `target`, `round`, `session` and the screen keys (`types.SCREEN`) |
| `/commission` | `buffer` | resolves the buffer's own set into its `literals` and `data.knowables` |
| `/round` | `buffer`, `round` | keeps the round on the buffer; omitting `round` clears it |
| `/symbols` | `search`, `traits`, `limit` | the symbol catalog: slug, name, literal count, most used first |
| `/traits` | | literal count per literal trait |
| `/judge` | `typed`, `knowable`, `recall` | an LLM verdict over the attempt and each token, at tier `balanced`; reviews what it graded |

The dom's template, clause and contract screens preview with `/resolve` and `/count` and browse with `/symbols` and `/traits`; the tty stages a built-in with `/stage`, plays a declared set with `/commission` and ends each leg with `/advance`. The session routes, `/library`, `/keep`, `/drop`, `/activate`, `/measure`, `/pio`, `/stage` and `/advance`, are in [SESSIONS.md](SESSIONS.md).

## Agent tools

Eight tools, for any mode that loads the dojo's tools. Five put a session on the learner's screen by calling the emitter, and answer with a one-line `message` beside the emission.

| Tool | Does |
|---|---|
| `/provision` | one buffer from, in order: a declared `set`, authored `knowables`, a `symbols` scope, or the plain feed. Takes every axis. |
| `/preset` | a named preset; the caller supplies the material: `knowables`, `symbols`, or the feed |
| `/conjugations` | paradigm tables, scoped by `uses` (the infinitives whose forms are failing) or `symbols` |
| `/generate` | fresh sentences from the learner's own vocabulary, optionally built around `anchors` |
| `/symbols` | searches the symbol catalog; the slugs scope any set |
| `/session` | a template or run from the learner's library, by slug, staged through `/emit/session` |
| `/keep` · `/drop` | keeps or drops a template, run or contract note through the routes of the same name |

The tool descriptions carry the rules: pin corpus material rather than author it, because pinned slugs rep against the learner's real retention and authored pairs leave no history; keep the count small.

```js
{ preset: "listen", symbols: ["food"], count: 3 }
{ uses: ["leggere"], count: 2 }
{ count: 3, anchors: ["dalla.contraction"], instructions: "present tense" }
{ search: "preposition" }
```

Those four inputs are the examples the tools give in their own descriptions.

## Harness

The dojo has a sensei. `harness.js` opens three primer sections: `role` on every route, `format` and `screen` on `/dialogue`.

`screen` is the thread's dojo buffers read back as text, then the `[Library]` shelf of the learner's active templates, runs and contracts, so the agent knows what the learner is looking at and what it can stage:

```js
// harness.js:41
export const screen = (rows) =>
  rows.length === 0
    ? "No session is on this thread — call provision or preset."
```

With no session on the thread the sensei stages a run from the shelf with `session`, or builds one with `provision` or `preset`. With one running it coaches, and never gives away the answer on screen. It keeps and drops templates, runs and contracts with `keep` and `drop`.

## Surfaces

**dom**, `buffer/Dojo.svelte`. Three tabs, home, run and control, over the screens [SESSIONS.md](SESSIONS.md) names: home, control, a template and its clauses, a run, a contract, pregame, play and result. The round machine is `parts/Round.svelte`, one leg per mount. Sound and the last manual setup are client preferences under `dojo`; they are not on the buffer.

**tty**, `buffer/dojo.jsx`. A reduced player: `TEXT` prompt only, no `CONJUGATE`. `p` stages the shown built-in (`meet`, `drill`) and plays it at once, `s` or `⏎` plays the declared set, `esc` stops. A flip grades on four keys here: `1` `FAILURE` · `2` `MISTAKE` · `3` `SUCCESS` · `4` `MASTERY`.

## Files

```
dojo.viva.js      manifest, the buffer schema, the surfaces
types.js          every axis, the clause grammar, the round, the session, templates, runs, contracts, presets, constants
fold.js           literal → card: a word, a sentence, a paradigm table
set/              resolve · picks · where · describe
emitter/          the /emit routes and the preset fold
aperture/         the routes the surfaces call
tools/            the eight agent tools
hal/              prompts and output schemas: generate · judge · provision
harness.js        the sensei's primer
dataset/          the five intents
session/          library · stage · pio
contract/         measure · terms · describe
traits/           the note traits: DOJO_TEMPLATE · DOJO_RUN · DOJO_CONTRACT · RAN · PAUSED
buffer/
  Dojo.svelte     dom surface
  dojo.jsx        tty surface
  streak.js       the queue fold
  judge.js        local judging
  knowables.js    pools, dress, admission, refill
  chime.js        the sounds
  template.js     the draft ⇄ clause mapping, the axis helpers
  parts/          Round · Rep · Table · Prompt · Home · Control · Template · Clause · Run · Terms …
tests/
```

## Tests

The package carries no `deno.json`. The suites run from a vivalence checkout, which supplies the import map:

```sh
deno test -A --no-check --no-lock ~/.viva/registry/education/modes/games/dojo/tests/
```

As run on 2026-12-12: `FAILED | 18 passed (89 steps) | 3 failed (18 steps)`.

| File | Result |
|---|---|
| `machine.test.js` | green: the streak fold, randomness, preview windows, the judge, the buffer schema, the wardrobe, pools, the table streak, the set grammar |
| `aperture.test.js` | green: `/symbols`, `/traits`, `/resolve`, `/count`, `/setup`, `/commission`, `/round` |
| `runs.test.js` | green: `/library`, `/keep`, `/drop`, `/measure`, `/stage`, `/advance`, `/emit/session` |
| `scope.test.js` | green: `/library`, `/keep`, `/activate`, `/measure`, `/pio` under the daemon param a daemon request binds |
| `session.test.js` | green: contract terms, session legs, pio's rollup |
| `template.test.js` | green: the draft ⇄ clause round trip, the axis helpers |
| `tty.test.js` | green: `dojo.jsx` bundles as `tty.solid` |
| `emitter.test.js` | 10 steps red, 3 green. Every red step emits without a thread and dies on `ThreadEntity not found ({ id: null })`. |
| `tools.test.js` | 7 steps red, 3 green (`/symbols`, `keep` and `drop`, the primer's languages), same cause |
| `tty.render.test.js` | 1 step red: `OpenTUI native FFI is not available for this runtime yet` |

So the set grammar, the queue, the judge, the aperture, the sessions, the contracts and pio are verified. What the emitter and the tools mint is written but unverified today.
