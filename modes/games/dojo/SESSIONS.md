# dojo — templates, runs, contracts

The dojo's outer loop. A buffer still plays one round over a set and its axes; `data.session` strings rounds together and says why they are played.

| Thing | Is | Lives |
|---|---|---|
| template | a named set + axes: one exercise suite | the presets (built in), or a `DOJO_TEMPLATE` note |
| run | a sequence of template slugs | built in, or a `DOJO_RUN` note |
| contract | activity terms over the learner's notes, optionally inside a vocabulary | built in, or a `DOJO_CONTRACT` note |
| session | the legs staged on a buffer, played one round each | `buffer.data.session` |
| ran | a finished session, what pio eats | a `RAN` note |

Kept templates, runs and contracts are the learner's notes under the dojo mode (`traits/index.js`, gathered like the domain's). A `RAN` note takes the kept run or template it was staged from as `parent`; a built-in gives none.

## Contracts

A contract starts nothing. It is a JSON object of terms over what has happened: recall notes updated, literals moved to another status, the assessment note's activity. Every term must hold, and each term carries its own vocabulary (`where`).

```js
{ name: "meaningful", note: "bring 10 literals a recall status up", terms: [{ measure: "moved", window: "day", value: 10 }] }
```

| measure | reads | vocabulary |
|---|---|---|
| `updated` | `RETAINED` notes whose `lastAt` falls in the window | yes |
| `moved` | literals whose status rose in the window, by their `TRACED` snapshots; `to` asks for a crossing into that status | yes |
| `reviews` | the assessment note's `STREAK.reviews` today | |
| `streak` | the assessment note's `STREAK.current` | |

`window` is `day` (from the learner's midnight, `since`), `week`, `month` or `quarter`, counted back in days. `op` is `gte` or `lte`. A term's `where` narrows `updated` and `moved` to a vocabulary in the clause grammar; terms sharing a vocabulary share one read of the notes, and each reading reports its vocabulary's size as `total`.

Templates, runs and contracts each come built in or kept by the learner or an agent. Built in and read-only: the presets as templates (meet, drill), `types.RUNS` (basics: meet → drill) and `types.CONTRACTS`: `streak` (do anything: one review today), `meaningful` (10 literals up a recall status today). The rest are `DOJO_TEMPLATE`, `DOJO_RUN` and `DOJO_CONTRACT` notes.

## Session

```js
data.session = {
  kind: "run", ref: "run.1f3a9c2e", name: "the harbor road", stakes: ["twice"],
  legs: [{ template, name, set, axes }],
  at: 1,
  results: [{ name, attempts, reps, reviews, satisfied, clean, outcome, skipped }],
  phase: "playing",
}
```

A session is a quick round (one template) or a run. Legs are frozen at staging, the stakes laid over their axes.

`/stage` plans the legs and lays the first one with material on the buffer: its axes, its set, its literals. `/advance` records the leg's result (a stale `at` is ignored), lays the next, and after the last writes `RAN`. A buffer emitted without a session advances as one implicit leg.

Stakes: `ear` (prompt AUDIO), `twice` (streak 2), `clock` (90 s a leg).

## Routes

| Route | Does |
|---|---|
| `/library` | templates (presets and notes), runs, contracts (built in and notes) |
| `/keep` `{ kind, slug?, body }` | writes a DOJO_TEMPLATE, DOJO_RUN or DOJO_CONTRACT note, checked against its schema; built-in slugs and a slug another note holds refuse |
| `/drop` `{ slug }` | removes one |
| `/activate` `{ kind, slug, active }` | switches a template, run or contract, built in or kept, on or off; off ones stay in the library (`active: false`) and drop out of home, the quick round, the run shelf and the sensei's shelf |
| `/measure` `{ contract or slugs, since }` | readings: `{ met, progress, terms }`, each term with `reading`, `total`, `met`, `progress` |
| `/pio` | `{ level, streak, reviews, goal, mood, due, status, sessions, clean }` |
| `/stage` `{ buffer, kind, ref or template, stakes }` | stages a quick round or a run |
| `/advance` `{ buffer, at, result }` | records a leg, stages the next or finishes |
| emit `/session` | mints a buffer with a staged session |
| tool `/session` | the sensei puts a run or template on screen; its `[Library]` primer lists them |
| tool `/keep` `/drop` | the sensei keeps or drops a template, run or contract through `/keep` and `/drop` |

## Pio

Pio reads the domain's assessment note (`slug: "assessment"`, one per daemon and user): the level is `MEASURED.level`, its bar the vocabulary held (KNOWN + GRADUATED + half of LEARNING) toward the next band; the streak, its bridge days, the last seven days and today's reviews against `goal` come from `STREAK`, stood up to today with the domain's own `standing`. Mood is today's reviews over the goal. `RAN` notes add sessions today and the run of clean sessions. No assessment yet: level and streak are null.

`session/pio.js` imports `LEVEL` from `domain/schematics.js` and `dayOf`, `standing`, `MILESTONES` from `domain/traits/note/streak.js`, so it lands with the assessment quest's domain milestone.

## Surface

`buffer/Dojo.svelte` is the shell: home (pio, streak, the last seven days, runs, contracts, manual), run (whatever is on the buffer now), control (templates · runs · contracts, add and remove), pregame, play and result. The round machine lives in `parts/Round.svelte`, one leg per mount.

A template opens `parts/Template.svelte`: a screen card with the live subject count and dress line, the set as numbered clause rows, and play (presets, then one open card per setting, shown only where the chosen games use it). An about card (`parts/About.svelte`, shared by templates, runs and contracts) holds the name and description (the note). Save keeps a DOJO_TEMPLATE note (the manual session is kept as a new one); leaving an own template keeps its changes. Templates are played through runs and the quick round; only the manual session has a go button. A clause opens `parts/Clause.svelte`: take (the pick and its signals or statuses), amount, and the rule (∧ ∨ ∅ bins of symbols and traits with "n of m" counts, word types, text, course rank); "by hand" turns the clause into picked literals. `buffer/template.js` holds the draft ⇄ clause mapping and the axis helpers; a clause survives the round trip unchanged. Home's manual session opens the same screen over the last manual setup (kept in the dojo's preferences).

A run opens `parts/Run.svelte`: its name, the sequence of templates (↑ ↓ to order, × to take out) and the shelf of active templates, a tap adds one to the end. Runs are played from home. A contract opens `parts/Terms.svelte`: the verdict, then one card per term (`parts/Term.svelte`) holding its measure, window, status, bound with a live gauge, and its vocabulary (∧ ∨ ∅ bins, word types, symbol search); "+ term" closes the stack. Built-ins of every kind open read-only and cannot be removed. Every template, run and contract has an on/off switch in the head of its own screen (off ones sink to the end of control, greyed); the switched-off slugs live on one `PAUSED` note per learner. Home's "quick round" opens a drop-up of the active templates; one tap leads to the start screen and plays it as a quick session.

The dojo reads dapper's tokens (`--plane*`, `--size-type-*`, `--shape-label-*`), `--size-type-*` in place of `--font-size-*`.
