<script>
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";
  import { ViewportLock } from "@vivalence/drapes/svelte";
  import { apart, route } from "../engine/world.js";
  import { rules } from "../engine/tick.js";
  import { Hall, joined, level, reach } from "../areas/hall.js";
  import { need } from "../laws/stretch.js";
  import * as live from "./live.js";
  import * as play from "./play.js";
  import Stage from "./parts/Stage.svelte";
  import Pose from "./parts/Pose.svelte";
  import Rite from "./parts/Rite.svelte";

  const { buffer } = $props();
  const recorded = buffer.mode.daemon.$files;
  const hear = live.voice();
  const game = rules(Hall);
  const queues = live.seats();
  const ports = live.ports(buffer, queues);

  const TICK = 130;
  const SAY = 2800;
  const KEYS = {
    ArrowUp: "north",
    ArrowDown: "south",
    ArrowLeft: "west",
    ArrowRight: "east",
    w: "north",
    s: "south",
    a: "west",
    d: "east",
  };
  const ORGANS = {
    lamp: "The lamp is lit.",
    quill: "You hold the quill.",
  };

  let begun = $state.raw(null);
  let world = $state.raw(null);
  let shown = $state.raw(null);
  let lingering = $state.raw(null);
  let said = $state.raw(null);
  let fault = $state(null);
  let reading = $state(false);
  let judging = $state(false);
  let unread = $state(false);
  let freed = $state(false);
  let headTall = $state(0);
  let footTall = $state(0);

  let known = {};
  let hold = null;
  let keys = [];
  let path = [];
  let wish = false;
  let pressed = false;
  let talking = null;
  let waiting = 0;
  let told = 0;

  const lead = $derived(world === null ? null : world.entities[world.world.lead]);
  const focus = $derived(
    lead !== null && lead.trait.SEEKER.focus in world.entities ? lead.trait.SEEKER.focus : null,
  );
  const ahead = $derived(world === null ? null : reach(world.level, world.world.step));
  const total = $derived(
    ahead === null ? 0 : Object.values(ahead.holds).reduce((sum, count) => sum + count, 0),
  );
  const left = $derived(
    ahead === null || ahead.slugs.some((slug) => world.world.owed[slug] === undefined)
      ? total
      : need(world.world.owed, ahead.slugs),
  );
  const waypoints = $derived(
    world === null
      ? []
      : world.level.steps
          .map((step, index) => ({
            slug: step.slug,
            type: step.type,
            reached: index <= world.world.step,
          }))
          .filter((step) => step.type === "waypoint"),
  );
  const walkers = $derived(
    world === null ? [] : joined(world).map((member) => member.trait.MEMBER.slug),
  );
  const busy = $derived(shown !== null || reading || freed);
  const card = $derived(shown ?? lingering);

  const named = (id) => {
    const entity = world.entities[id];
    return entity.traits.includes("MEMBER")
      ? begun.trail.members[entity.trait.MEMBER.slug].name
      : "The warden";
  };

  const verb = $derived.by(() => {
    if (focus === null || busy || card !== null) return null;
    const entity = world.entities[focus];
    if (entity.traits.includes("MEMBER")) return `Talk to ${named(focus)}`;
    if (entity.traits.includes("BLOCK")) return "Open the gate";
    return "Read the stele";
  });

  const say = (text) => {
    const id = (told += 1);
    said = {
      id,
      text,
    };
    setTimeout(() => {
      if (said !== null && said.id === id) said = null;
    }, SAY);
  };

  const voiced = (literal) => {
    const file = $recorded.find((held) => held.path === literal.audio);
    if (file !== undefined) hear(file);
  };

  const hush = () => {
    talking = null;
    lingering = null;
  };

  const REACTIONS = {
    "/pose": (event) => {
      talking = event.by;
      lingering = null;
      shown = play.card(event, known, begun.run.seed);
      if (play.SHOWS[event.format].asks === "learning") voiced(shown.literal);
    },
    "/arrive": (event) => {
      hush();
      if (navigator.vibrate) navigator.vibrate([20, 40, 20, 40, 60]);
      const lines = event.grants.flatMap((grant) => {
        const [kind, slug] = grant.split(".");
        if (kind === "member") return [`${begun.trail.members[slug].name} walks with you.`];
        if (kind === "organ") return [ORGANS[slug]];
        return [];
      });
      if (lines.length > 0) say(lines.join(" "));
    },
    "/silent": (event) => {
      hush();
      say(`${named(event.id)} does not answer. Someone else comes first.`);
    },
    "/sealed": () => {
      hush();
      say("The gate is sealed. All four must walk with you.");
    },
    "/unlocked": () => {
      hush();
      say("The gate opens.");
    },
    "/rite": () => {
      hush();
      unread = false;
      reading = true;
    },
    "/unread": () => {
      unread = true;
    },
    "/freed": () => {
      reading = false;
      freed = true;
      if (navigator.vibrate) navigator.vibrate([30, 50, 30, 50, 90]);
    },
  };

  const beat = () => {
    if (world === null) return;
    const stride = busy ? null : (hold ?? (path.length > 0 ? path.shift() : null));
    const calm = !busy && stride === null && waiting === 0;
    const use =
      calm &&
      (pressed || (wish && path.length === 0) || (talking !== null && focus === talking));
    if (use || stride !== null) pressed = false;
    if (use) talking = focus;
    if (use || hold !== null) wish = false;
    if (stride !== null) hush();
    const given = {
      ...live.drained(queues),
      move: stride,
      use,
    };
    const lagging = joined(world).some(
      (member) =>
        apart(member.trait.POS, world.entities[member.trait.FOLLOW.leader].trait.POS) >
        member.trait.FOLLOW.dist,
    );
    if (play.idle(given) && !lagging) return;
    world = game.tick(world, given);
    for (const event of world.fresh) {
      waiting += 1;
      live
        .sent(ports, event)
        .catch((error) => say(error.message))
        .finally(() => (waiting -= 1));
      if (event.nature in REACTIONS) REACTIONS[event.nature](event);
    }
  };

  const answer = (signal) => {
    if (shown === null) return;
    if (play.SHOWS[shown.format].asks === "known") voiced(shown.literal);
    queues.answered.enqueue({
      pose: shown.pose,
      signal,
    });
    lingering = shown;
    shown = null;
  };

  const read = async (translated) => {
    judging = true;
    unread = false;
    try {
      await live.read(buffer, queues, translated);
    } catch (error) {
      say(error.message);
    } finally {
      judging = false;
    }
  };

  const point = (cell) => {
    if (busy || !play.glimpsed(new Set(world.world.explored), cell.x, cell.y)) return;
    const target = Object.values(world.entities).find(
      (entity) =>
        entity.traits.includes("INTERACT") &&
        entity.trait.POS.x === cell.x &&
        entity.trait.POS.y === cell.y,
    );
    const found = route(world, lead.trait.POS, cell, lead.id);
    if (found === null) return;
    const ways = play.strides(lead.trait.POS, found);
    path = target === undefined ? ways : ways.slice(0, -1);
    wish = target !== undefined;
  };

  const steer = (way) => {
    path = [];
    hold = way;
  };

  const release = () => {
    hold = keys.length > 0 ? keys.at(-1) : null;
  };

  const typing = (event) => ["INPUT", "TEXTAREA"].includes(event.target.tagName);

  const press = (event) => {
    if (typing(event) || world === null) return;
    if (event.key in KEYS) {
      event.preventDefault();
      keys = [...keys.filter((way) => way !== KEYS[event.key]), KEYS[event.key]];
      steer(keys.at(-1));
    }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      pressed = true;
    }
  };

  const lift = (event) => {
    if (!(event.key in KEYS)) return;
    keys = keys.filter((way) => way !== KEYS[event.key]);
    release();
  };

  const load = async () => {
    fault = null;
    try {
      const handed = await live.begin(buffer);
      known = play.words(handed);
      begun = handed;
      world = game.tick(
        game.create(
          level(handed.trail, live.lessons(handed), handed.run.waypoint),
          handed.run.seed,
        ),
        {},
      );
      freed = handed.run.waypoint === handed.trail.steps.length - 1;
      if (handed.run.waypoint === 0) say("It is dark. Tap to feel your way.");
    } catch (error) {
      fault = error.message;
    }
  };

  onMount(() => {
    load();
    const clock = setInterval(beat, TICK);
    return () => clearInterval(clock);
  });
</script>

<svelte:window onkeydown={press} onkeyup={lift} />
<ViewportLock />

<div class="stoa">
  <div class="phone">
    {#if fault !== null}
      <div class="lobby">
        <p>The hall could not be entered: {fault}</p>
        <button type="button" class="act" onclick={load}>Try again</button>
      </div>
    {:else if world === null}
      <div class="lobby"><p>Descending…</p></div>
    {:else}
      <Stage
        game={world}
        {focus}
        inset={{
          top: headTall,
          bottom: footTall,
        }}
        onpoint={point}
        onhold={steer}
        onlet={release} />

      <header class="head" bind:clientHeight={headTall}>
        <ol class="trail" aria-label="the trail">
          {#each waypoints as step (step.slug)}
            <li class:reached={step.reached} aria-label={step.slug}></li>
          {/each}
        </ol>
        <ul class="cluster" aria-label="the cluster">
          <li class="with">{begun.trail.lead[0]}</li>
          {#each Object.entries(begun.trail.members) as [slug, member] (slug)}
            <li class:with={walkers.includes(slug)} aria-label={member.name}>{member.name[0]}</li>
          {/each}
        </ul>
      </header>

      {#if said !== null}
        {#key said.id}
          <p class="said" style="top: {headTall}px" transition:fly={{ y: -8, duration: 180 }}>
            {said.text}
          </p>
        {/key}
      {/if}

      <footer class="foot" bind:clientHeight={footTall}>
        {#if freed}
          <section class="sheet freed" transition:fly={{ y: 40, duration: 220 }}>
            <p class="what">the first sentence</p>
            <p class="sentence">{begun.stele.learning}</p>
            <p>The hall is read. Vendsyssel is free.</p>
          </section>
        {:else if reading}
          <section class="sheet" transition:fly={{ y: 40, duration: 220 }}>
            <Rite
              stele={begun.stele}
              {judging}
              {unread}
              onread={read}
              onleave={() => (reading = false)} />
          </section>
        {:else if card !== null}
          <section class="sheet" class:spent={shown === null} in:fly={{ y: 40, duration: 220 }}>
            {#key card.pose}
              <Pose
                shown={card}
                asker={named(card.by)}
                {left}
                {total}
                onanswer={answer}
                onhear={() => voiced(card.literal)} />
            {/key}
          </section>
        {:else if verb !== null}
          <button
            type="button"
            class="act"
            in:fly={{ y: 20, duration: 160 }}
            onclick={() => (pressed = true)}>
            {verb}
          </button>
        {/if}
      </footer>
    {/if}
  </div>
</div>

<style>
  .stoa {
    position: relative;
    flex: 1;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    container-type: size;
    background: var(--plane-sunk);
  }
  .phone {
    position: relative;
    width: 100cqw;
    height: 100cqh;
    overflow: hidden;
    font-family: var(--font-family-sans-text);
    font-size: clamp(15px, 2.1cqmin, 22px);
    color: var(--text-ink);
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .lobby {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1em;
    padding: 2em;
    text-align: center;
  }
  .head {
    position: absolute;
    inset: 0 0 auto 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1em;
    padding: calc(0.6em + env(safe-area-inset-top)) 0.9em 0.6em;
    pointer-events: none;
  }
  .trail,
  .cluster {
    display: flex;
    align-items: center;
    gap: 0.35em;
    margin: 0;
    padding: 0.4em 0.6em;
    list-style: none;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-lift);
    box-shadow: var(--shape-lift);
  }
  .trail li {
    width: 0.55em;
    height: 0.55em;
    border-radius: var(--shape-radius-disc);
    background: var(--boundary);
  }
  .trail li.reached {
    background: var(--signal-positive-ink);
  }
  .cluster li {
    display: grid;
    place-items: center;
    width: 1.7em;
    height: 1.7em;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-sunk);
    color: var(--text-disabled);
    font-size: 0.75em;
    font-weight: 700;
    text-transform: uppercase;
  }
  .cluster li.with {
    background: var(--signal-primary);
    color: var(--signal-primary-on);
  }
  .said {
    position: absolute;
    left: 50%;
    width: min(100% - 1.8em, 32em);
    margin: 0.2em 0 0;
    translate: -50% 0;
    padding: 0.7em 1em;
    border-radius: var(--shape-radius-card);
    background: var(--plane-lift);
    box-shadow: var(--shape-lift);
    color: var(--text-strong);
    text-align: center;
    pointer-events: none;
  }
  .foot {
    position: absolute;
    inset: auto 0 0 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0 0.7em calc(0.7em + env(safe-area-inset-bottom));
    pointer-events: none;
  }
  .foot > :global(*) {
    width: min(100%, 32em);
    pointer-events: auto;
  }
  .sheet {
    max-height: 70cqh;
    padding: 1em;
    overflow-y: auto;
    border: 1px solid var(--boundary);
    border-radius: var(--shape-radius-card);
    background: var(--plane-lift);
    box-shadow: var(--shape-lift);
  }
  .sheet.spent {
    pointer-events: none;
  }
  .act {
    min-height: 3.6em;
    padding: 0.7em 1.2em;
    border: 1px solid var(--signal-primary);
    border-radius: var(--shape-radius-card);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font: inherit;
    font-size: max(1em, 16px);
    font-weight: 600;
    box-shadow: var(--shape-lift);
  }
  .act:active {
    transform: scale(0.98);
  }
  .freed {
    text-align: center;
  }
  .freed p {
    margin: 0.4em 0;
  }
  .what {
    font-size: 0.8em;
    color: var(--text-muted);
  }
  .sentence {
    color: var(--text-strong);
    font-family: var(--font-family-serif-heading);
    font-size: 1.6em;
    line-height: 1.3;
    text-wrap: balance;
  }
</style>
