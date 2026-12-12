import { object, v } from "@vivalence/typology";

export const ONTOLOGY = ["word", "sentence", "conjugation"];

export const OVERFETCH = 3;

export const AXIS_KEYS = [
  "recall",
  "gameplay",
  "prompt",
  "greedy",
  "tabled",
  "immersed",
  "random",
  "paradigm",
  "preview",
  "streak",
  "anhieb",
  "continuous",
  "limit",
  "forgiving",
  "target",
  "knowables",
];

export const axes = (input) => object.pluck(input, AXIS_KEYS);

export const SETUP = AXIS_KEYS.filter((key) => key !== "knowables" && key !== "target");

export const DEFAULTS = { gameplay: "TYPE", prompt: "TEXT", forgiving: true, random: "GAMEPLAY" };

export const LIVE = ["gameplay", "recall", "greedy", "tabled", "immersed", "random", "paradigm", "preview", "continuous", "limit", "forgiving"];

export const GAMEPLAYS = ["TYPE", "PICK", "FLIP", "CONJUGATE"];

export const RANDOMS = ["ORDER", "GAMEPLAY"];

const randomOptions = v.enum(RANDOMS);

export const random = v
  .union([randomOptions, v.array(randomOptions)])
  .desc(
    "Where chance enters, one entry per level. ORDER: the queue is shuffled. GAMEPLAY: recall side, game and prompt are drawn per knowable from their pools — a miss keeps that draw for the retry, a landing that comes back (streak) draws a setup not yet worn, repeating only once every combination has been. Both entries = both levels; the empty array = neither, so the queue keeps course order and every pool cycles in its own order. Omit = GAMEPLAY.",
  )
  .optional();

export const randomness = (value) => (value === undefined ? [DEFAULTS.random] : [].concat(value ?? []));

export const drawing = (value) => randomness(value).includes("GAMEPLAY");

export const shuffling = (value) => randomness(value).includes("ORDER");

export const PARADIGMS = ["SORTED", "MIXED"];

export const paradigm = v
  .enum(PARADIGMS)
  .desc(
    "How a conjugation table is asked. SORTED: one recall side for the whole table, " +
      "cells in order. MIXED: each cell draws its side from the recall pool, " +
      "the cells come shuffled. Omit = SORTED.",
  )
  .optional();

export const RECALLS = ["KNOWN", "LEARNING"];

export const PRESETS = {
  meet: {
    note: "first contact — see the meaning, flip to the word, grade yourself",
    count: 8,
    axes: { gameplay: "FLIP", prompt: "TEXT", recall: "LEARNING" },
  },
  drill: {
    note: "consolidate — both directions, twice each before it leaves the queue",
    axes: { gameplay: "TYPE", prompt: "TEXT", recall: ["KNOWN", "LEARNING"], streak: 2 },
  },
};

const recallOptions = v.enum(RECALLS);

export const recall = v
  .union([recallOptions, v.array(recallOptions)])
  .desc(
    "KNOWN: prompt learning side, produce known. LEARNING: inverse. Array = pool, one drawn per knowable. Omit = both.",
  )
  .optional();

const gameplayOptions = v.enum(GAMEPLAYS);

export const gameplay = v
  .union([gameplayOptions, v.array(gameplayOptions)])
  .desc(
    "TYPE: free text. PICK: choose the target among the knowables (>=2 knowables). FLIP: reveal + self-grade 1/2/3. CONJUGATE: a conjugation row as the whole table, cell by cell — rows only; a row drawn TYPE/PICK/FLIP plays its forms one by one. Array = pool, one drawn per knowable among what it can resolve; a table aboard stays a table under a live change.",
  );

export const PROMPTS = ["TEXT", "AUDIO"];

const promptOptions = v.enum(PROMPTS);

export const prompt = v
  .union([promptOptions, v.array(promptOptions)])
  .desc(
    "TEXT: prompt text, audio button beside it when VOCALIZED resolves. AUDIO: audio only — every knowable must resolve an asset. Array = pool, one drawn per knowable among what it can resolve.",
  );

export const greedy = v
  .boolean()
  .desc(
    "With AUDIO in the prompt pool: every knowable that resolves an asset plays AUDIO — recall still draws (LEARNING = transcribe, KNOWN = translate). Conjugation tables ignore it. Omit = drawn per knowable.",
  )
  .optional();

export const tabled = v
  .boolean()
  .desc(
    "With CONJUGATE in the gameplay pool: every conjugation row plays as its table, never as single forms. Words and sentences still draw from the rest of the pool. Omit = drawn per row.",
  )
  .optional();

export const immersed = v
  .boolean()
  .desc(
    "A conjugation table always produces the learning language, whatever the recall pool holds. Words and sentences still draw their side. Omit = the table draws from recall.",
  )
  .optional();

export const listening = (prompt) => {
  const pool = [].concat(prompt ?? "TEXT");
  return pool.length > 0 && pool.every((entry) => entry === "AUDIO");
};

export const STATUSES = ["UNTOUCHED", "UNKNOWN", "LEARNING", "KNOWN", "GRADUATED"];

export const PREVIEW_WHENS = ["ONCE", "ALWAYS", "MISSED", "STATUS"];

export const preview = v
  .object({
    speed: v
      .object({})
      .desc("{rate: FAST|NORMAL|SLOW} or {base, multiplier}. Display time = base + answer.length x multiplier ms.")
      .optional(),
    when: v
      .enum(PREVIEW_WHENS)
      .desc(
        "ONCE (default): the first rep of each knowable. ALWAYS: every rep, requeues included. MISSED: only while the knowable's last signal is a miss — its history before the session, then its own reps inside it. STATUS: while the literal's retention status is one of `status`.",
      )
      .optional(),
    status: v
      .array(v.enum(STATUSES))
      .desc("STATUS when — the retention statuses that earn a preview. Omit = UNTOUCHED + UNKNOWN.")
      .optional(),
  })
  .desc("Timed memorize phase before recall. TYPE + CONJUGATE only. `when` says which reps show it.")
  .optional();

export const streak = v
  .integer({ minimum: 1 })
  .desc(
    "Consecutive successes required per knowable; failure resets + requeues. 1 = each correct at least once. Omit = single pass. A conjugation table runs the streak per CELL inside the table and passes once itself.",
  )
  .optional();

export const anhieb = v
  .integer({ minimum: 1 })
  .desc(
    "Bonus runs credited when a subject lands on its FIRST rep — streak 3 with anhieb 1 leaves a first-try answer at 2/3. Ignored without a streak.",
  )
  .optional();

export const continuous = v
  .boolean()
  .desc(
    "The buffer refetches a fresh set itself when the current one completes — requeries the symbols scope when present, else repeats its feed. Session ends only via limit or the player leaving.",
  )
  .optional();

export const limit = v
  .object({
    reps: v.integer({ minimum: 1 }).desc("Max total attempts.").optional(),
    seconds: v.integer({ minimum: 1 }).desc("Max session duration.").optional(),
  })
  .desc("Hard cutoff — releases even mid-streak. Omit = run to completion.")
  .optional();

export const forgiving = v
  .boolean()
  .desc("MATCH + retype-correction normalize diacritics/case/punctuation (string.fold).");

export const target = v.string().desc("PICK: id of the correct knowable; the rest are distractors.").optional();

export const knowable = v.object({
  ontology: v
    .enum(ONTOLOGY)
    .desc(
      "Governs layout + token feedback. conjugation = a paradigm TABLE: known/learning are the infinitive, tokens are the forms, typed cell by cell; the row literal takes the aggregate review. A single form is a word carrying its context.",
    ),
  known: v.string(),
  learning: v.string(),
  example: v
    .object({})
    .desc("{known, learning} usage example, shown beside a word prompt and revealed with the answer.")
    .optional(),
  context: v
    .object({})
    .desc(
      "Grammatical context shown over the prompt — a table carries {tense, mood, suffix, regularity} (LABELED names), a form word carries {infinitive, tense, mood, person, number} (its own symbol facets).",
    )
    .optional(),
  tokens: v
    .array(v.object({}))
    .desc(
      "{form, gloss, literal?} for per-token feedback + review. A table's tokens are its forms in slot order, each with {slot, person, number, asset?}.",
    )
    .optional(),
  asset: v
    .object({})
    .desc('VOCALIZED asset descriptor — the view finds the File row on its path. Example: { path: "sentences/sei-sicuro.mp3" }')
    .optional(),
  literal: v.string().desc("Persisted literal id — reviews land here. Absent = retention untouched.").optional(),
  judge: v.enum(["MATCH", "LLM"]).desc("Emitter-stamped, never caller-set. /generate stamps LLM.").optional(),
});

export const knowables = v
  .array(knowable)
  .desc("Direct knowables — caller-authored sets or /generate output. Conjugation rows stay literals.")
  .optional();

export const AXES = {
  recall,
  gameplay: gameplay.optional(),
  prompt: prompt.optional(),
  greedy,
  tabled,
  immersed,
  random,
  paradigm,
  preview,
  streak,
  anhieb,
  continuous,
  limit,
  forgiving: forgiving.optional(),
  target,
  knowables,
};

export const count = v.integer({ minimum: 1, maximum: 60 }).desc("How many to draw.").optional();

export const where = v.object({}).desc("Literal query, merged under the ontology guard.").optional();

export const scope = v.array(v.rel(v.symbol())).desc("Symbol slugs the set is drawn from — AND per symbol.");

export const CAP = 200;
export const SYMBOL_PAGE = 40;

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

export const STREAMS = ["feed", "due", "novel", "byStrength", "byLastSignal", "sample"];

export const TRAITS = ["TRANSLATED", "EXEMPLIFIED", "RANKED", "ANNOTATED", "VOCALIZED", "CONJUGATED"];

export const SYMBOL_TRAITS = ["ONTOLOGICAL", "STRUCTURAL", "TOPOGRAPHICAL"];


export const SIGNALS = ["MASTERY", "SUCCESS", "NEUTRAL", "MISTAKE", "FAILURE"];

export const MISSED = ["MISTAKE", "FAILURE"];

const slugs = v.array(v.rel(v.symbol()));

export const symbols = v
  .union([
    slugs,
    v.object({
      $all: slugs.desc("Every one of these — AND.").optional(),
      $in: slugs.desc("At least one of these — OR.").optional(),
      $none: slugs.desc("None of these — exclusion.").optional(),
    }),
  ])
  .desc(
    "Symbol constraint, the literal repository's own grammar. Array = every slug required (AND). Object = $all AND any-of-$in AND none-of-$none. Slugs are dotted, e.g. word.tense.present, word.lemma.essere, domain.food, proficiency.cefr.a1.",
  );

const traitNames = v.array(v.enum(TRAITS));

export const traits = v
  .union([
    traitNames,
    v.object({
      $contains: traitNames.desc("Every one of these — AND.").optional(),
      $overlap: traitNames.desc("At least one of these — OR.").optional(),
      $none: traitNames.desc("None of these — exclusion.").optional(),
    }),
  ])
  .desc(
    "Literal trait constraint, the data repository's own grammar. Array = every trait required. Object = $contains AND any-of-$overlap AND none-of-$none. VOCALIZED for anything that must play audio.",
  );

export const query = v
  .object({
    symbols: symbols.optional(),
    traits: traits.optional(),
    search: v.string().desc("Text matched against slug and both translations.").optional(),
    ontology: v
      .union([v.enum(ONTOLOGY), v.array(v.enum(ONTOLOGY))])
      .desc("word | sentence | conjugation, one or several. Omit = all three.")
      .optional(),
    rank: v
      .object({
        $lte: v.integer({ minimum: 1 }).optional(),
        $gte: v.integer({ minimum: 1 }).optional(),
      })
      .desc("Course-order window over the literal rank.")
      .optional(),
  })
  .desc("Literal repository query — nothing implicit: what is written is what is asked.");

export const clause = v
  .object({
    pick: v
      .enum(PICKS)
      .desc(
        "all: every match in course order. feed: due topped up with novel. due: scheduled for review now. novel: never studied, course order. byStrength: weakest retention first. byLastSignal: last review signal among `signals` (default MISTAKE + FAILURE). sample: random order, optionally only retention `status`. literals: exactly the given ids. authored: exactly the given pairs, retention untouched.",
      ),
    where: query.optional(),
    limit: v
      .integer({ minimum: 1, maximum: CAP })
      .desc(`Cap for this clause — ${CAP} when omitted.`)
      .optional(),
    signals: v
      .array(v.enum(SIGNALS))
      .desc("byLastSignal pick — the last signals that qualify. Omit = MISTAKE + FAILURE.")
      .optional(),
    status: v
      .array(v.enum(STATUSES))
      .desc("sample pick — the retention statuses that qualify. Omit = every literal.")
      .optional(),
    literals: v.array(v.rel(v.literal())).desc("literals pick — literal ids or slugs.").optional(),
    knowables: knowables.desc("authored pick — the pairs."),
  })
  .desc("One source of the set: a pick, its query, its cap.");

export const set = v
  .array(clause)
  .desc(
    "The declared set — clauses union in order, each drawing past what earlier clauses already took. Materialized into the buffer's literals + data.knowables on commission.",
  );

export const PHASES = ["playing", "drawing", "done"];

export const OUTCOMES = ["complete", "limit"];

const tallied = (description, example) =>
  v.integer({ minimum: 0 }).desc(description).example(example);

export const entry = v
  .object({
    literal: v
      .rel(v.literal())
      .desc("The literal this card is built from, fresh on every mount. Absent = authored or generated.")
      .example("01a1b1c0-dd81-730d-bca1-0e610c32bca5")
      .optional(),
    knowable: v
      .integer({ minimum: 0 })
      .desc("Position in data.knowables, for a card without a literal: an authored pair, /generate output.")
      .example(0)
      .optional(),
    recall: v.enum(RECALLS).desc("The side the player produces this rep.").example("KNOWN"),
    gameplay: v.enum(GAMEPLAYS).desc("How this rep is played.").example("TYPE"),
    prompt: v.enum(PROMPTS).desc("How this rep is shown.").example("TEXT"),
    streak: tallied(
      "Right answers in a row toward the buffer's streak. A miss resets it; a first-try landing earns 1 + anhieb.",
      1,
    ),
    reps: tallied("Times this card was played in the round.", 2),
    missed: v.boolean().desc("The last answer on this card was wrong.").example(false),
  })
  .desc("One card of the round: what it is, how it is dressed, how far it got.");

export const round = v
  .object({
    phase: v
      .enum(PHASES)
      .desc("playing: a rep is up. drawing: a continuous refill is in flight. done: the round ended.")
      .example("playing"),
    tally: v
      .object({
        attempts: tallied("Answers given, settled cards included.", 5),
        reps: tallied("Reps played, against limit.reps.", 5),
        rounds: v
          .integer({ minimum: 1 })
          .desc("Rounds chained by a continuous buffer, this one included.")
          .example(1),
        reviews: tallied("Reviews sent to the literals.", 4),
        elapsed: tallied("Seconds played, against limit.seconds.", 41),
        satisfied: tallied("Cards done: the last N of the queue.", 2),
      })
      .desc("The round's counters."),
    outcome: v
      .enum(OUTCOMES)
      .desc("Why the round ended; only when phase is done.")
      .example("complete")
      .optional(),
    played: v
      .array(v.rel(v.literal()))
      .desc("Literal ids played across chained rounds: the refill's blacklist.")
      .example(["01a1b1c0-dd81-730d-bca1-0e610c32bca5"]),
    queue: v
      .array(entry)
      .desc("Every card of the round: the pending ones in play order, then the satisfied ones."),
  })
  .desc(
    "The round in progress, at buffer.data.round. Cards are referenced, never copied: the view rebuilds each from its literal.",
  );

export const KINDS = ["quick", "run"];

export const MEASURES = ["updated", "moved", "reviews", "streak"];

export const SCOPED = ["updated", "moved"];

export const WINDOWS = ["day", "week", "month", "quarter"];

export const OPS = ["gte", "lte"];

export const POSITIVE = ["MASTERY", "SUCCESS", "NEUTRAL"];

export const PRESET_FEED = 8;

export const STAKES = {
  ear: { name: "ear only", note: "heard, never read", axes: { prompt: "AUDIO" } },
  twice: { name: "twice", note: "two right in a row before it leaves", axes: { streak: 2 } },
  clock: { name: "clock", note: "ninety seconds a leg", axes: { limit: { seconds: 90 } } },
};

export const term = v
  .object({
    measure: v
      .enum(MEASURES)
      .desc(
        "updated: recall notes (RETAINED) of the vocabulary updated in the window. moved: literals of the vocabulary whose status rose in the window — at least one step, or across `to` when given — read off their TRACED notes. reviews: today's reviews on the assessment note's STREAK. streak: the days in a row on the assessment note's STREAK.",
      ),
    to: v.enum(STATUSES.slice(1)).desc("moved: the status crossed into. Omit = any step up.").optional(),
    window: v
      .enum(WINDOWS)
      .desc("updated, moved: day is since the learner's midnight, week, month and quarter reach back 7, 30 and 90 days from it. Omit = day.")
      .optional(),
    op: v.enum(OPS).desc("gte: at least the value. lte: at most. Omit = gte.").optional(),
    value: v.integer({ minimum: 0 }).desc("The bound."),
    where: query.desc("updated, moved: the vocabulary this term counts over. Omit = every literal.").optional(),
  })
  .desc("One condition over the learner's notes: the assessment note, the recall notes, their traces.");

export const contract = v
  .object({
    name: v.string({ minLength: 1 }),
    note: v.string().optional(),
    terms: v.array(term).desc("Every term must hold for the contract to be kept; each carries its own vocabulary."),
  })
  .desc("A condition on activity: it becomes true as the learner's notes move, whatever was played to move them.");

export const CONTRACTS = {
  streak: { name: "streak", note: "do anything", terms: [{ measure: "reviews", value: 1 }] },
  meaningful: { name: "meaningful", note: "bring 10 literals a recall status up", terms: [{ measure: "moved", window: "day", value: 10 }] },
};

export const SETUP_AXES = object.pluck(AXES, SETUP);

export const template = v
  .object({
    name: v.string({ minLength: 1 }),
    note: v.string().optional(),
    set,
    axes: v.object(SETUP_AXES).optional(),
  })
  .desc("A named set and the axes it is played with: one exercise suite.");

export const run = v
  .object({
    name: v.string({ minLength: 1 }),
    note: v.string().optional(),
    legs: v.array(v.string()).desc("Template slugs, in play order."),
  })
  .desc("A sequence of templates, played leg after leg.");

export const RUNS = {
  basics: { name: "basics", note: "new words: first sight, then both ways twice", legs: ["meet", "drill"] },
};

export const leg = v
  .object({
    template: v.string().desc("The template slug the leg was built from.").optional(),
    name: v.string(),
    set,
    axes: v.object(SETUP_AXES).optional(),
  })
  .desc("One leg of a session: a template frozen at staging, the stakes over its axes.");

export const result = v
  .object({
    name: v.string(),
    attempts: v.integer({ minimum: 0 }),
    reps: v.integer({ minimum: 0 }),
    reviews: v.integer({ minimum: 0 }),
    satisfied: v.integer({ minimum: 0 }),
    clean: v.boolean().desc("Every card left in the fewest reps it could, without a miss."),
    outcome: v.enum(OUTCOMES),
    skipped: v.boolean().desc("The leg drew nothing and was passed over.").optional(),
  })
  .desc("How one leg went.");

export const SESSION_PHASES = ["playing", "done"];

export const session = v
  .object({
    kind: v.enum(KINDS),
    ref: v.string().desc("The template or run slug it was staged from.").optional(),
    name: v.string(),
    stakes: v.array(v.enum(Object.keys(STAKES))).optional(),
    legs: v.array(leg),
    at: v.integer({ minimum: 0 }).desc("The leg on the buffer now."),
    results: v.array(result),
    phase: v.enum(SESSION_PHASES),
  })
  .desc("The session on the buffer: legs staged from a template or a run, played one round each.");

export const TABS = ["home", "run", "control"];

export const SCREEN = {
  screen: v
    .enum(["home", "control", "template", "run", "contract", "pre", "play", "done"])
    .desc("The screen the learner is on. Absent = the session's phase, else home.")
    .optional(),
  tab: v.enum(TABS).desc("The tab lit, where a screen goes back to. Absent = home.").optional(),
  seg: v
    .enum(["templates", "runs", "contracts"])
    .desc("The shelf control lists. Absent = templates.")
    .optional(),
  bench: v
    .enum(["template", "manual"])
    .desc("What the template screen holds: a template, or the manual round. Absent = template.")
    .optional(),
  selected: template
    .desc("The template on the bench, with the slug and builtin /library lists it with.")
    .optional(),
  draft: v
    .union([run, contract])
    .desc("screen run: the run open; screen contract: the contract. No slug = not kept yet.")
    .optional(),
  plan: v
    .object({
      kind: v.enum(KINDS),
      ref: v.string().desc("The template or run slug it stages.").optional(),
      implicit: v.boolean().desc("The buffer's own set, played without staging.").optional(),
      name: v.string(),
      sub: v.string(),
      legs: v.array(v.object({ name: v.string(), kind: v.string() })),
    })
    .desc("The session the pregame offers, before it is staged.")
    .optional(),
  stakes: v.array(v.enum(Object.keys(STAKES))).desc("The stakes picked on the pregame.").optional(),
};

export const paused = v
  .object({
    templates: v.array(v.string()).desc("Templates switched off: kept, but no longer offered to runs.").optional(),
    runs: v.array(v.string()).desc("Runs switched off: kept, but gone from home and the sensei's shelf.").optional(),
    contracts: v.array(v.string()).desc("Contracts switched off: kept, but gone from home and the sensei's shelf.").optional(),
  })
  .desc("The learner's switches over the library: what is listed here is off.");

export const ran = v
  .object({
    kind: v.enum(KINDS),
    ref: v.string().optional(),
    name: v.string(),
    legs: v.integer({ minimum: 0 }),
    clean: v.integer({ minimum: 0 }),
  })
  .desc("A finished session, as pio eats it.");
