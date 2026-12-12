<script>
  import { object } from "@vivalence/typology";
  import * as types from "../../types.js";
  import * as t from "../template.js";
  import Clause from "./Clause.svelte";
  import Step from "./Step.svelte";
  import Switch from "./Switch.svelte";
  import About from "./About.svelte";

  const { template, manual = false, readonly = false, active = null, onactive, call, traits = [], labels = {}, backName = "control", onkeep, ontry, onback } = $props();

  const DEBOUNCE = 280;
  const FACES = 10;
  const RATES = ["FAST", "NORMAL", "SLOW"];
  const GAME = { TYPE: "type", PICK: "pick", FLIP: "flip", CONJUGATE: "conjugation" };

  const clone = (value) => JSON.parse(JSON.stringify($state.snapshot(value) ?? null));

  let name = $state(manual ? "" : template.name);
  let note = $state(template.note ?? "");
  let slug = $state(template.builtin ? null : (template.slug ?? null));
  let set = $state(clone(template.set ?? []));
  let axes = $state({ ...types.DEFAULTS, ...object.pluck(template.axes ?? {}, types.SETUP) });
  let preview = $state.raw(null);
  let resolving = $state(false);
  let editing = $state(null);
  let keeping = $state(false);

  const body = () => ({ name: name.trim() || template.name, ...(note.trim() ? { note: note.trim() } : {}), set: clone(set), axes: object.pluck(clone(axes), types.SETUP) });

  let kept = $state(JSON.stringify(body()));

  const rows = $derived(set.map((clause, index) => ({ clause, index, read: preview?.clauses?.[index] ?? null })));
  const faces = $derived(rows.flatMap((row) => [...(row.read?.literals ?? []), ...(row.read?.knowables ?? [])]));
  const material = $derived([...new Set(faces.map((face) => face.ontology))]);
  const total = $derived(preview?.total ?? 0);
  const lit = $derived(t.presetsOn(axes, material));
  const dirty = $derived(JSON.stringify(body()) !== kept);

  const side = (recall) => (recall === "KNOWN" ? (labels.known ?? "known") : (labels.learning ?? "learning"));
  const rate = $derived(axes.preview?.speed?.rate ?? (axes.preview ? "NORMAL" : null));
  const when = $derived(axes.preview?.when ?? "ONCE");
  const reps = $derived(axes.limit?.reps ?? 0);
  const minutes = $derived(Math.round((axes.limit?.seconds ?? 0) / 60));


  const LABEL = { forgiving: "validation" };
  const games = $derived(t.pool(axes.gameplay, types.GAMEPLAYS));
  const typing = $derived(games.includes("TYPE") || games.includes("CONJUGATE"));
  const cards = $derived(games.some((game) => game !== "CONJUGATE"));
  const AXES = $derived(["game", "produce", cards && "prompt", "streak", typing && "preview", "chance", games.includes("CONJUGATE") && "conjugation", "end", typing && "forgiving"].filter(Boolean));

  const tune = (patch) => (axes = t.patched(axes, patch));
  const limitOf = (nextReps, nextMinutes) => ({ limit: nextReps || nextMinutes ? { ...(nextReps ? { reps: nextReps } : {}), ...(nextMinutes ? { seconds: nextMinutes * 60 } : {}) } : undefined });
  const previewOf = (patch) => ({ preview: { ...(axes.preview ?? {}), ...patch } });
  const chance = (entry) => tune({ random: types.RANDOMS.filter((value) => (value === entry ? !types.randomness(axes.random).includes(value) : types.randomness(axes.random).includes(value))) });

  function apply(presetName) {
    const next = t.preset(presetName, axes, clone(set));
    axes = next.axes;
    set = next.set;
  }

  function done(clause) {
    set = editing.index == null ? [...clone(set), clause] : clone(set).map((held, at) => (at === editing.index ? clause : held));
    editing = null;
  }

  function drop() {
    set = clone(set).filter((held, at) => at !== editing.index);
    editing = null;
  }

  async function save() {
    if (keeping || !name.trim()) return;
    keeping = true;
    try {
      const out = await onkeep?.(body(), slug ?? undefined);
      if (out?.slug) slug = out.slug;
      kept = JSON.stringify(body());
    } finally {
      keeping = false;
    }
  }

  async function leave() {
    if (!readonly && slug && dirty && name.trim()) await save();
    onback?.();
  }

  const attempt = () => total && ontry?.(body());

  let ticket = 0;
  $effect(() => {
    const wanted = clone(set);
    const prompt = axes.prompt;
    if (!wanted.length) {
      preview = null;
      resolving = false;
      return;
    }
    const mine = ++ticket;
    resolving = true;
    const timer = setTimeout(async () => {
      try {
        const out = await call("/resolve", { set: wanted, prompt });
        if (mine === ticket) preview = out;
      } catch (error) {
        console.warn("[dojo] /resolve failed", error);
      } finally {
        if (mine === ticket) resolving = false;
      }
    }, DEBOUNCE);
    return () => clearTimeout(timer);
  });
</script>

{#if editing}
  <Clause clause={editing.clause} rows={editing.rows} {call} {traits} backName={name.trim() || "template"} ondone={done} onremove={editing.index == null ? null : drop} onback={() => (editing = null)} />
{:else}
  <div class="head"><button type="button" class="dj-b dj-back" onclick={leave}>‹ {backName}</button><span class="side"><span class="dj-lb">{manual ? "manual" : readonly ? "built in" : "template"}</span>{#if active !== null}<Switch on={active} label="switch {name} {active ? 'off' : 'on'}" onchange={onactive} />{/if}</span></div>

  <div class="dj-group dj-lead">
    <About {name} {note} {readonly} placeholder={manual ? "session" : "name it"} onname={(value) => (name = value)} onnote={(value) => (note = value)} />

    <div class="dj-card readout">
      <div class="count"><span class="dj-big">{resolving && !preview ? "…" : total}</span><span class="dj-lb">subjects</span></div>
      <span class="dj-sub">{t.dress(axes)}</span>
      {#if faces.length}
        <div class="faces">
          {#each faces.slice(0, FACES) as face, index (index)}<span class="face">{face.learning}</span>{/each}
          {#if faces.length > FACES}<span class="face more">+{faces.length - FACES}</span>{/if}
        </div>
      {/if}
    </div>

    <section>
      <span class="dj-lb">set</span>
      {#each rows as row (row.index)}
        <button type="button" class="dj-b dj-row clause" disabled={readonly} onclick={() => (editing = { index: row.index, clause: clone(row.clause), rows: row.read?.literals ?? [] })}>
          <span class="no">{row.index + 1}</span>
          <span class="text"><span class="title">{t.PICK[row.clause.pick]?.name ?? row.clause.pick}</span><span class="dj-sub">{t.line(row.clause) || "everything"}</span></span>
          <span class="dj-mono strong">{row.read?.count ?? "·"}</span>
        </button>
      {/each}
      {#if !readonly}<button type="button" class="dj-b dj-dash" onclick={() => (editing = { index: null, clause: null, rows: [] })}>+ clause</button>{/if}
    </section>

  </div>
  <section class="dj-rest">
    <span class="dj-lb">play</span>
    {#if !readonly}
      <span class="dj-sub">presets</span>
      <div class="presets">
        {#each Object.keys(types.PRESETS) as presetName (presetName)}
          <button type="button" class="dj-b dj-pill" class:on={lit.includes(presetName)} title={types.PRESETS[presetName].note} onclick={() => apply(presetName)}>{presetName}</button>
        {/each}
      </div>
    {/if}
    <div class="knobs" inert={readonly}>
      {#each AXES as key (key)}
        <div class="dj-card knob">
          <span class="dj-lb">{LABEL[key] ?? key}</span>
              {#if key === "game"}
                <div class="dj-pills">
                  {#each types.GAMEPLAYS as entry (entry)}
                    <button type="button" class="dj-b dj-pill" class:on={t.pool(axes.gameplay, types.GAMEPLAYS).includes(entry)} onclick={() => tune({ gameplay: t.toggled(axes.gameplay, types.GAMEPLAYS, entry) })}>{GAME[entry]}</button>
                  {/each}
                </div>
              {:else if key === "produce"}
                <div class="dj-pills">
                  {#each types.RECALLS as entry (entry)}
                    <button type="button" class="dj-b dj-pill" class:on={t.pool(axes.recall, types.RECALLS).includes(entry)} onclick={() => tune({ recall: t.toggled(axes.recall, types.RECALLS, entry) })}>{side(entry)}</button>
                  {/each}
                </div>
              {:else if key === "prompt"}
                <div class="dj-pills">
                  {#each types.PROMPTS as entry (entry)}
                    <button type="button" class="dj-b dj-pill" class:on={t.pool(axes.prompt, types.PROMPTS).includes(entry)} onclick={() => tune({ prompt: t.toggled(axes.prompt, types.PROMPTS, entry) })}>{t.lower(entry)}</button>
                  {/each}
                  {#if t.pool(axes.prompt, types.PROMPTS).includes("AUDIO")}
                    <button type="button" class="dj-b dj-pill" class:on={axes.greedy} onclick={() => tune({ greedy: axes.greedy ? undefined : true })}>audio first</button>
                  {/if}
                </div>
              {:else if key === "streak"}
                <div class="pair"><span class="dj-sub">in a row</span><Step label="streak" value={axes.streak ?? 1} min={1} max={5} zero={null} onchange={(value) => tune({ streak: value > 1 ? value : undefined, anhieb: value > 1 ? axes.anhieb : undefined })} /></div>
                {#if axes.streak > 1}
                  <div class="pair"><span class="dj-sub">first try counts extra</span><Step label="first try" value={axes.anhieb ?? 0} min={0} max={3} zero="off" unit="" onchange={(value) => tune({ anhieb: value || undefined })} /></div>
                {/if}
              {:else if key === "preview"}
                <div class="dj-pills">
                  <button type="button" class="dj-b dj-pill" class:on={!rate} onclick={() => tune({ preview: undefined })}>off</button>
                  {#each RATES as entry (entry)}
                    <button type="button" class="dj-b dj-pill" class:on={rate === entry} onclick={() => tune(previewOf({ speed: { ...(axes.preview?.speed ?? {}), rate: entry } }))}>{t.lower(entry)}</button>
                  {/each}
                </div>
                {#if rate}
                  <div class="dj-pills">
                    {#each types.PREVIEW_WHENS as entry (entry)}
                      <button type="button" class="dj-b dj-pill" class:on={when === entry} onclick={() => tune(previewOf({ when: entry }))}>{t.lower(entry)}</button>
                    {/each}
                  </div>
                  {#if when === "STATUS"}
                    <div class="dj-pills">
                      {#each types.STATUSES as entry (entry)}
                        {@const held = axes.preview?.status ?? ["UNTOUCHED", "UNKNOWN"]}
                        <button type="button" class="dj-b dj-pill" class:on={held.includes(entry)} onclick={() => tune(previewOf({ status: t.pool(t.toggled(held, types.STATUSES, entry), types.STATUSES) }))}>{t.lower(entry)}</button>
                      {/each}
                    </div>
                  {/if}
                {/if}
              {:else if key === "chance"}
                <div class="dj-pills">
                  <button type="button" class="dj-b dj-pill" class:on={types.shuffling(axes.random)} onclick={() => chance("ORDER")}>shuffle</button>
                  <button type="button" class="dj-b dj-pill" class:on={types.drawing(axes.random)} onclick={() => chance("GAMEPLAY")}>draw per card</button>
                </div>
              {:else if key === "conjugation"}
                <div class="dj-pills">
                  <button type="button" class="dj-b dj-pill" class:on={axes.paradigm !== "MIXED"} onclick={() => tune({ paradigm: undefined })}>sorted</button>
                  <button type="button" class="dj-b dj-pill" class:on={axes.paradigm === "MIXED"} onclick={() => tune({ paradigm: "MIXED" })}>mixed</button>
                </div>
                <div class="dj-pills">
                  <button type="button" class="dj-b dj-pill" class:on={axes.tabled} onclick={() => tune({ tabled: axes.tabled ? undefined : true })}>table greedy</button>
                  <button type="button" class="dj-b dj-pill" class:on={axes.immersed} onclick={() => tune({ immersed: axes.immersed ? undefined : true })}>learning only</button>
                </div>
                <span class="dj-sub">{axes.paradigm === "MIXED" ? "languages and order shuffled, cell by cell" : "one language per table, persons in order"}</span>
              {:else if key === "end"}
                <div class="pair"><span class="dj-sub">reps</span><Step label="reps" value={reps} min={0} max={200} step={5} zero="—" onchange={(value) => tune(limitOf(value, minutes))} /></div>
                <div class="pair"><span class="dj-sub">minutes</span><Step label="minutes" value={minutes} min={0} max={60} zero="—" onchange={(value) => tune(limitOf(reps, value))} /></div>
                <div class="dj-pills"><button type="button" class="dj-b dj-pill" class:on={axes.continuous} onclick={() => tune({ continuous: axes.continuous ? undefined : true })}>keep going</button></div>
              {:else if key === "forgiving"}
                <div class="dj-pills">
                  <button type="button" class="dj-b dj-pill" class:on={axes.forgiving !== false} onclick={() => tune({ forgiving: true })}>forgiving</button>
                  <button type="button" class="dj-b dj-pill" class:on={axes.forgiving === false} onclick={() => tune({ forgiving: false })}>exact</button>
                </div>
              {/if}
        </div>
      {/each}
    </div>
  </section>

  {#if !readonly}
  <div class="foot dj-dock">
    {#if manual}
      <button type="button" class="dj-b dj-ghost save" disabled={keeping || !name.trim()} onclick={save}>save</button>
      <button type="button" class="dj-b dj-cta go" disabled={!total || resolving} onclick={attempt}>go · {total}</button>
    {:else}
      <button type="button" class="dj-b dj-cta go" disabled={keeping || !name.trim() || (slug && !dirty)} onclick={save}>{slug && !dirty ? "saved" : "save"}</button>
    {/if}
  </div>
  {/if}
{/if}

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .side {
    display: flex;
    align-items: center;
    gap: var(--size-space-sm);
  }
  .readout {
    gap: var(--size-space-xs);
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: var(--size-space-xs);
  }
  .faces {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: var(--size-space-xs);
  }
  .face {
    padding: 3px 10px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-lift);
    font-size: var(--size-type-xs);
    color: var(--text-strong);
  }
  .face.more {
    background: none;
    color: var(--text-light);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .clause:disabled {
    opacity: 1;
    cursor: default;
  }
  .clause {
    background: var(--plane-lift);
    border: 2px solid var(--signal-primary);
    box-shadow: var(--shape-lift);
  }
  .no {
    width: 26px;
    height: 26px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape-radius-disc);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-weight: 600;
    color: var(--text-strong);
  }
  .text .dj-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .strong {
    color: var(--text-strong);
  }
  .presets {
    display: flex;
    gap: 6px;
    margin-bottom: var(--size-space-md);
    overflow-x: auto;
    padding-bottom: 2px;
    scrollbar-width: none;
  }
  .knobs {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .knob {
    gap: var(--size-space-xs);
    padding: var(--size-space-sm);
  }
  .knob :global(.dj-pill:not(.on)),
  .knob :global(.step) {
    background: var(--plane-lift);
  }
  .knob :global(.step .key) {
    background: var(--plane-sunk);
    box-shadow: none;
  }
  .pair {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--size-space-sm);
  }
  .foot {
    display: flex;
    gap: var(--size-space-xs);
    margin-top: auto;
    position: sticky;
    bottom: 0;
    padding-top: var(--size-space-xs);
    background: linear-gradient(to bottom, transparent, var(--plane) 30%);
  }
  .save {
    width: 104px;
    flex: none;
  }
  .go {
    flex: 1;
  }
  @container (min-width: 900px) {
    .presets {
      flex-wrap: wrap;
      overflow-x: visible;
    }
    .knobs {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      align-items: start;
    }
    .foot {
      justify-content: flex-end;
    }
    .go {
      flex: none;
      min-width: 240px;
    }
  }
</style>
