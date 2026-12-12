<script>
  import { onMount, untrack } from "svelte";
  import { array, object } from "@vivalence/typology";
  import { Keyboard } from "@vivalence/drapes/svelte";
  import * as types from "../../types.js";
  import * as knowables from "../knowables.js";
  import * as fold from "../../fold.js";
  import * as streak from "../streak.js";
  import { chime } from "../chime.js";
  import Rep from "./Rep.svelte";
  import Standby from "./Standby.svelte";

  const { buffer, data, literals = [], files = [], labels, language, sound, onsound, onquit, compact = false, onend, onkeep, onprogress } = $props();

  const PICK_OPTIONS = 3;
  const TICK = 1000;
  const KEEP_DEBOUNCE = 1500;
  const LIVE_PHASES = ["playing", "drawing", "done"];
  const POPULATE = ["uses", "uses.symbols", "uses.notes", "symbols", "notes"];

  const axes = { ...types.DEFAULTS, ...object.pluck(data ?? {}, types.AXIS_KEYS) };
  const set = data?.set ?? [];
  const kept = data?.round ?? null;
  const drawn = () => types.drawing(axes.random);

  const dresser = (list) => (index, worn) => knowables.dressFor(files, axes, list[index], { index, random: drawn(), worn });

  const prepare = (list) =>
    knowables.order(
      list.flatMap((knowable, index) => knowables.surface(knowable, knowables.gameplayFor(axes.gameplay, knowable, axes.tabled, index, drawn()))),
      axes.random,
    );

  const deal = (list) => streak.begin(list, axes.streak, dresser(list));

  const misfits = (round) => types.round.faults(round).map((fault) => `${fault.at} ${fault.reason}`);

  let faults = $state.raw(kept ? misfits(kept) : []);
  let hydrated = $state(false);
  let loaded = $state.raw([]);
  let carriers = $state.raw([]);
  let queue = $state.raw([]);
  let board = $state.raw(deal([]));
  let phase = $state("idle");
  let played = $state.raw([]);
  let outcome = $state(null);
  let reps = $state(0);
  let rounds = $state(1);
  let reviews = $state(0);
  let elapsed = $state(0);
  let ended = false;
  let drawing = null;
  let inflight = new Set();
  let holder = $state(null);

  const entry = $derived(streak.current(board));
  const aboard = $derived(entry ? queue[entry.index] : null);
  const knowable = $derived(aboard ? { ...aboard, ...streak.wearing(entry) } : null);
  let held = $state.raw(null);
  $effect(() => {
    if (knowable) held = knowable;
  });
  const staged = $derived(knowable ?? (phase === "drawing" ? held : null));
  const position = $derived(queue.length - board.pending.length + 1);
  const satisfied = $derived(queue.length - board.pending.length);
  const options = $derived.by(() => {
    if (!entry || !knowable || knowable.gameplay !== "PICK") return [];
    const seen = new Set([knowable.known, knowable.learning]);
    const distractors = queue
      .filter((candidate) => {
        if (candidate === knowable || seen.has(candidate.known) || seen.has(candidate.learning)) return false;
        seen.add(candidate.known);
        seen.add(candidate.learning);
        return true;
      })
      .slice(0, PICK_OPTIONS);
    return array.shuffle([knowable, ...distractors]);
  });

  const status = $derived({
    streak: entry?.streak ?? 0,
    set: rounds,
    reps,
    seconds: axes.limit?.seconds ? Math.max(0, axes.limit.seconds - elapsed) : null,
  });

  $effect(() => {
    const share = queue.length ? satisfied / queue.length : 0;
    untrack(() => onprogress?.(share));
  });

  function readmit() {
    queue = prepare(knowables.admit(files, carriers, axes));
    board = deal(queue);
  }

  const cardsOf = (rows) => {
    const built = rows.map(fold.card);
    const surfaced = built.filter(fold.table).flatMap(knowables.forms);
    return new Map([...surfaced, ...built].map((card) => [card.literal, card]));
  };

  const entryOf = (at) => {
    const card = queue[at.index];
    return {
      ...(card.position != null ? { knowable: card.position } : { literal: card.literal }),
      ...object.pluck(streak.wearing(at) ?? {}, knowables.DRESS),
      streak: at.streak,
      reps: at.reps,
      missed: at.missed,
    };
  };

  const record = () =>
    LIVE_PHASES.includes(phase)
      ? {
          phase,
          tally: { attempts: board.attempts, reps, rounds, reviews, elapsed, satisfied: board.done.length },
          ...(outcome && { outcome }),
          played,
          queue: [...board.pending, ...board.done].map(entryOf),
        }
      : null;

  const restore = (round, cards) => {
    const deck = round.queue.map((at) => (at.literal ? cards.get(at.literal) : data.knowables?.[at.knowable]));
    const lost = round.queue.filter((at, index) => !deck[index]);
    if (lost.length) return [`${lost.length} of its cards no longer in the daemon`];
    const entries = round.queue.map((at, index) => ({
      index,
      streak: at.streak,
      reps: at.reps,
      missed: at.missed,
      worn: [object.pluck(at, knowables.DRESS)],
    }));
    const waiting = entries.length - round.tally.satisfied;
    queue = deck.map((card, index) => (round.queue[index].knowable != null ? { ...card, position: round.queue[index].knowable } : card));
    board = { streak: axes.streak ?? 0, attempts: round.tally.attempts, pending: entries.slice(0, waiting), done: entries.slice(waiting) };
    phase = round.phase === "done" ? "playing" : round.phase;
    played = round.played;
    reps = round.tally.reps;
    rounds = round.tally.rounds;
    reviews = round.tally.reviews;
    elapsed = round.tally.elapsed;
    return [];
  };

  let keeping = null;
  let latest = null;
  let sending = Promise.resolve();
  const send = () => {
    keeping = null;
    sending = buffer.mode.connection
      .call("/round", { buffer: buffer.id, ...(latest ? { round: latest } : {}) })
      .catch((error) => console.warn("[dojo] /round failed", error));
  };
  function keep(snapshot) {
    latest = snapshot;
    untrack(() => onkeep?.(snapshot));
    if (keeping) return;
    keeping = setTimeout(send, KEEP_DEBOUNCE);
  }

  function ring(name) {
    if (sound) chime(name);
  }

  function begin() {
    readmit();
    if (!queue.length) return finish("complete");
    reps = 0;
    elapsed = 0;
    rounds = 1;
    outcome = null;
    played = carriers.map((card) => card.literal).filter(Boolean);
    phase = "playing";
    ring("start");
    holder?.focus?.();
  }

  async function hydrate() {
    const listed = literals.map((literal) => literal.id ?? literal);
    const referenced = kept && !faults.length ? kept.queue.map((at) => at.literal).filter(Boolean) : [];
    const ids = array.unique([...listed, ...referenced]);
    loaded = ids.length ? await buffer.mode.daemon.entities.literal.find({ id: { $in: ids } }, { populate: POPULATE }) : [];
    carriers = knowables.carriers({ literals: loaded, data: data ?? {} });
    const resuming = kept && !faults.length && LIVE_PHASES.includes(kept.phase);
    if (resuming) faults = restore(kept, cardsOf(loaded));
    hydrated = true;
    if (!resuming || faults.length) {
      faults = [];
      return begin();
    }
    if (streak.complete(board)) return finish(kept.outcome ?? "complete");
    if (phase === "drawing") refill();
  }

  function refresh() {
    const cards = cardsOf(loaded);
    const fresh = (card) => (card.literal && cards.has(card.literal) ? cards.get(card.literal) : card);
    carriers = carriers.map(fresh);
    queue = queue.map(fresh);
  }

  async function refill() {
    if (drawing) return drawing;
    phase = "drawing";
    drawing = knowables.refetch(buffer, { set, prompt: axes.prompt, blacklist: played }).catch((error) => {
      console.warn("[dojo] refill failed", error);
      return [];
    });
    const fresh = await drawing;
    drawing = null;
    const admitted = knowables.admit(files, fresh, axes);
    if (!admitted.length) return finish("complete");
    carriers = fresh;
    played = [...played, ...fresh.map((card) => card.literal).filter(Boolean)];
    queue = prepare(admitted);
    board = deal(queue);
    phase = "playing";
  }

  async function finish(kind) {
    if (ended) return;
    ended = true;
    outcome = kind;
    phase = "done";
    clearTimeout(keeping);
    keeping = null;
    await Promise.allSettled([sending, ...inflight]);
    onend?.({
      attempts: board.attempts,
      reps,
      reviews,
      satisfied: board.done.length,
      clean: kind === "complete" && board.done.length > 0 && streak.clean(board, axes.anhieb ?? 0),
      outcome: kind,
    });
  }

  function review(signal, literal) {
    if (!literal || !signal) return;
    reviews += 1;
    const sent = buffer.mode.daemon.connection
      .call("/review/literal", { signal, scope: { literal } })
      .catch((error) => console.warn("[dojo] /review/literal failed", error))
      .finally(() => inflight.delete(sent));
    inflight.add(sent);
  }

  const soften = (signal, peeked) => {
    if (!peeked) return signal;
    if (signal?.ratio)
      return types.POSITIVE.includes(signal.enum)
        ? { enum: "NEUTRAL", ratio: { success: signal.ratio.success * 0.5, total: signal.ratio.total } }
        : signal;
    return types.POSITIVE.includes(signal) ? "NEUTRAL" : signal;
  };

  function land(result) {
    const landed = types.POSITIVE.includes(result.signal);
    if (!result.literal && !landed) ring("mistake");
    if (!result.literal && landed && !result.peeked) ring("rep");
    review(soften(result.review ?? result.signal, result.peeked), result.literal ?? knowable.literal);
    for (const token of result.tokens ?? []) review(soften(token.signal, result.peeked), token.literal);
    if (result.picked && result.signal !== "SUCCESS") review("MISTAKE", result.picked.literal);
  }

  function judge(typed) {
    return buffer.mode.connection.call("/judge", { typed, knowable, recall: knowable.recall });
  }

  function advance(success) {
    if (phase !== "playing") return;
    const recorded = streak.record(board, success, axes.anhieb ?? 0);
    const requeued = recorded.pending.length === board.pending.length;
    const dressed = requeued && success && drawn() ? streak.wear(recorded, dresser(queue)) : recorded;
    board = types.shuffling(axes.random) ? streak.scramble(dressed) : dressed;
    reps += 1;
    if (axes.limit?.reps && reps >= axes.limit.reps) return finish("limit");
    if (!streak.complete(board)) return;
    if (axes.continuous && set.length) {
      ring(streak.clean(board, axes.anhieb ?? 0) ? "clean" : "set");
      rounds += 1;
      return refill();
    }
    ring(streak.clean(board, axes.anhieb ?? 0) ? "clean" : "set");
    finish("complete");
  }

  $effect(() => {
    if (phase !== "playing" || !axes.limit?.seconds) return;
    const timer = setInterval(() => {
      elapsed += 1;
      if (elapsed >= axes.limit.seconds) finish("limit");
    }, TICK);
    return () => clearInterval(timer);
  });

  onMount(() => {
    hydrate().catch((error) => console.warn("[dojo] literal load failed", error));
  });

  $effect(() => {
    if (!hydrated) return;
    const ids = array.unique(loaded.flatMap((literal) => [literal.id, ...fold.items(literal.uses).map((form) => form.id)]));
    if (!ids.length) return;
    return buffer.mode.daemon.entities.literal.subscribe({ id: { $in: ids } }, refresh);
  });

  $effect(() => {
    const snapshot = record();
    if (!hydrated || ended || phase === "done") return;
    keep(snapshot);
  });

  $effect(() => () => {
    if (!keeping) return;
    clearTimeout(keeping);
    send();
  });
</script>

<Keyboard bind:this={holder} retain={LIVE_PHASES.includes(phase) && !staged} data-rep-input data-holder />

{#if faults.length}
  <div class="stage">
    <Standby kicker="saved round" title="This round was saved in a shape the dojo no longer reads." note={faults.join(" · ")} label="start over" onact={begin} secondary={{ label: "quit", onact: onquit }} />
  </div>
{:else if (phase === "playing" || phase === "drawing") && staged}
  <div class="play" class:drawing={phase === "drawing"}>
    {#if phase === "drawing"}<div class="veil"><span class="beat"></span></div>{/if}
    <Rep
      retain={phase === "playing" || phase === "drawing"}
      knowable={staged}
      {axes}
      recall={staged.recall}
      gameplay={staged.gameplay}
      {options}
      {labels}
      {language}
      {status}
      file={knowables.fileOf(files, staged.asset)}
      fileOf={(reference) => knowables.fileOf(files, reference)}
      {position}
      total={queue.length}
      first={streak.first(board)}
      missed={streak.current(board)?.missed ?? false}
      {compact}
      prompt={staged.prompt}
      rep={entry}
      onresult={land}
      onadvance={advance}
      onjudge={judge}
      {sound}
      {onsound}
      {onquit} />
  </div>
{:else}
  <div class="waiting">
    <button type="button" class="dj-b dj-back" onclick={onquit}>‹ quit</button>
    <div class="stage"><span class="beat"></span></div>
  </div>
{/if}

<style>
  .play {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .veil {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--plane) 70%, transparent);
  }
  .stage {
    display: flex;
    flex: 1;
    min-height: 0;
    align-items: center;
    justify-content: center;
  }
  .waiting {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    align-items: flex-start;
  }
  .waiting .stage {
    align-self: stretch;
  }
  .beat {
    width: 6px;
    height: 6px;
    border-radius: var(--shape-radius-disc);
    background: var(--divider);
    animation: pulse 1s ease-in-out infinite;
  }
  @keyframes pulse {
    0%,
    100% {
      opacity: 0.3;
    }
    50% {
      opacity: 1;
    }
  }
</style>
