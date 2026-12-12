<script>
  import * as types from "../../types.js";
  import * as t from "../template.js";
  import Step from "./Step.svelte";

  const { clause = null, rows = [], call, traits = [], backName = "template", ondone, onremove = null, onback } = $props();

  const DEBOUNCE = 220;
  const FACES = 12;
  const CANDIDATES = 60;
  const FAMILY = { STRUCTURAL: "structural", ONTOLOGICAL: "ontological", TOPOGRAPHICAL: "topographical" };
  const KINDS = [
    { id: null, label: "any" },
    { id: "ONTOLOGICAL", label: "ontological" },
    { id: "STRUCTURAL", label: "structural" },
    { id: "TOPOGRAPHICAL", label: "topographical" },
    { id: "trait", label: "traits" },
  ];

  let draft = $state(t.draftOf(clause ?? { pick: "feed" }));
  let aimed = $state("all");
  let kind = $state(null);
  let query = $state("");
  let found = $state.raw([]);
  let read = $state.raw(null);
  let matched = $state(null);
  let binned = $state.raw({});
  let reading = $state(false);
  let held = $state.raw(Object.fromEntries(rows.map((row) => [row.literal, row])));

  const snapshot = () => $state.snapshot(draft);
  const where = $derived(t.whereOf(draft));
  const byHand = $derived(draft.pick === "literals");
  const written = $derived(draft.pick === "authored");
  const placed = $derived(new Set(Object.values(draft.bins).flat().map((entry) => entry.key)));
  const tail = (slug) => String(slug).split(".").pop();

  const wall = $derived([
    ...found.filter((row) => row.literals > 0 && !placed.has(row.slug)).map((row) => ({ kind: "symbol", key: row.slug, label: tail(row.slug), title: row.name ?? row.slug, count: row.literals, family: FAMILY[row.traits?.find((trait) => FAMILY[trait])] ?? "bare" })),
    ...(kind && kind !== "trait" ? [] : traits)
      .filter((trait) => !placed.has(trait.name) && (!query.trim() || trait.name.toLowerCase().includes(query.trim().toLowerCase())))
      .map((trait) => ({ kind: "trait", key: trait.name, label: t.lower(trait.name), title: `trait · ${t.lower(trait.name)}`, count: trait.literals, family: "trait" })),
  ]);

  const candidates = $derived(read?.clauses?.[0]?.literals ?? []);
  const picked = $derived(draft.literals.map((id) => held[id]).filter(Boolean));
  const listed = $derived([...picked, ...candidates.filter((row) => !draft.literals.includes(row.literal))]);
  const taken = $derived(byHand ? draft.literals.length : (read?.clauses?.[0]?.count ?? 0));
  const faces = $derived(byHand ? [] : [...(read?.clauses?.[0]?.literals ?? []), ...(read?.clauses?.[0]?.knowables ?? [])]);
  const ready = $derived(byHand ? draft.literals.length > 0 : written ? draft.knowables.length > 0 : true);

  const take = (pick) => (draft = { ...snapshot(), pick });
  const put = (entry) => {
    draft = t.place(snapshot(), entry, aimed);
    query = "";
  };
  const lift = (entry) => (draft = t.place(snapshot(), entry, null));
  const toggle = (field, all, entry) => {
    const current = draft[field];
    const next = current.includes(entry) ? current.filter((other) => other !== entry) : all.filter((other) => current.includes(other) || other === entry);
    draft = { ...snapshot(), [field]: next };
  };
  const pin = (row) => {
    held = { ...held, [row.literal]: row };
    draft = { ...snapshot(), literals: draft.literals.includes(row.literal) ? draft.literals.filter((id) => id !== row.literal) : [...draft.literals, row.literal] };
  };
  const rank = (key, raw) => {
    const number = Math.round(Number(raw));
    draft = { ...snapshot(), rank: { ...draft.rank, [key]: Number.isFinite(number) && number > 0 ? number : null } };
  };

  $effect(() => {
    const search = query.trim();
    const wanted = kind && kind !== "trait" ? [kind] : undefined;
    if (kind === "trait") {
      found = [];
      return;
    }
    const timer = setTimeout(async () => {
      try {
        found = (await call("/symbols", { search: search || undefined, traits: wanted, limit: types.SYMBOL_PAGE })) ?? [];
      } catch (error) {
        console.warn("[dojo] /symbols failed", error);
      }
    }, DEBOUNCE);
    return () => clearTimeout(timer);
  });

  let ticket = 0;
  $effect(() => {
    const current = snapshot();
    if (current.pick === "authored") return;
    const asked = current.pick === "literals" ? { pick: "all", ...(Object.keys(where).length ? { where } : {}), limit: CANDIDATES } : t.clauseOf(current);
    const bins = t.BINS.filter((bin) => current.bins[bin.id].length);
    const mine = ++ticket;
    reading = true;
    const timer = setTimeout(async () => {
      try {
        const [resolved, counted] = await Promise.all([call("/resolve", { set: [asked] }), call("/count", { wheres: [t.whereOf(current), ...bins.map((bin) => t.without(current, bin.id))] })]);
        if (mine !== ticket) return;
        read = resolved;
        matched = counted?.counts?.[0] ?? null;
        binned = Object.fromEntries(bins.map((bin, index) => [bin.id, { with: counted?.counts?.[0], without: counted?.counts?.[index + 1] }]));
      } catch (error) {
        console.warn("[dojo] clause read failed", error);
      } finally {
        if (mine === ticket) reading = false;
      }
    }, DEBOUNCE);
    return () => clearTimeout(timer);
  });
</script>

<div class="head"><button type="button" class="dj-b dj-back" onclick={onback}>‹ {backName}</button><span class="dj-lb">clause</span></div>

<div class="dj-card readout">
  <div class="count">
    <span class="dj-big">{reading && !read && !written ? "…" : written ? draft.knowables.length : taken}</span>
    <span class="dj-lb">{written ? "pairs" : byHand ? "picked" : "taken"}</span>
    <span class="spring"></span>
    {#if !written && matched != null}<span class="dj-mono dim">{matched} match</span>{/if}
  </div>
  <span class="dj-sub">{t.PICK[draft.pick]?.note}</span>
  {#if faces.length}
    <div class="faces">
      {#each faces.slice(0, FACES) as face, index (index)}<span class="face">{face.learning}</span>{/each}
      {#if faces.length > FACES}<span class="face more">+{faces.length - FACES}</span>{/if}
    </div>
  {/if}
</div>

{#if written}
  <section>
    <span class="dj-lb">pairs</span>
    {#each draft.knowables as pair, index (index)}
      <div class="dj-term"><span>{pair.learning}</span><span class="dim">{pair.known}</span></div>
    {/each}
  </section>
{:else}
  <div class="dj-group dj-lead">
    <section>
      <span class="dj-lb">take</span>
      <div class="dj-pills">
        {#each t.TAKES as pick (pick)}
          <button type="button" class="dj-b dj-pill" class:on={draft.pick === pick} onclick={() => take(pick)}>{t.PICK[pick].name}</button>
        {/each}
      </div>
      {#if draft.pick === "byLastSignal"}
        <div class="dj-pills">
          {#each types.SIGNALS as signal (signal)}
            <button type="button" class="dj-b dj-pill soft" class:on={draft.signals.includes(signal)} onclick={() => toggle("signals", types.SIGNALS, signal)}>{t.lower(signal)}</button>
          {/each}
        </div>
      {:else if draft.pick === "sample"}
        <div class="dj-pills">
          {#each types.STATUSES.slice(1) as status (status)}
            <button type="button" class="dj-b dj-pill soft" class:on={draft.status.includes(status)} onclick={() => toggle("status", types.STATUSES, status)}>{t.lower(status)}</button>
          {/each}
        </div>
      {/if}
      {#if !byHand}
        <div class="pair"><span class="dj-sub">up to</span><Step label="amount" value={draft.limit} min={1} max={types.CAP} step={draft.limit >= 20 ? 10 : 1} onchange={(value) => (draft = { ...snapshot(), limit: value })} /></div>
      {/if}
      <div class="narrow">
        <label class="sift">
          <span class="dj-sub">text contains</span>
          <input class="dj-field grow" placeholder="in the word or its translation" value={draft.search} oninput={(event) => (draft = { ...snapshot(), search: event.target.value })} />
        </label>
        <div class="sift">
          <span class="dj-sub">course position</span>
          <div class="range">
            <input class="dj-field rank" type="number" min="1" placeholder="from" value={draft.rank.$gte ?? ""} onchange={(event) => rank("$gte", event.target.value)} />
            <input class="dj-field rank" type="number" min="1" placeholder="to" value={draft.rank.$lte ?? ""} onchange={(event) => rank("$lte", event.target.value)} />
          </div>
        </div>
      </div>
    </section>

    {#if byHand}
      <section>
        <span class="dj-lb">pick · {draft.literals.length}</span>
        <div class="picks">
          {#each listed as row (row.literal)}
            <button type="button" class="dj-b pickable" class:on={draft.literals.includes(row.literal)} onclick={() => pin(row)}>
              <span class="learning">{row.learning}</span><span class="dim">{row.known}</span>
            </button>
          {:else}
            <span class="dj-sub">{reading ? "reading…" : "nothing matches the rule"}</span>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <section class="dj-rest">
    <span class="dj-lb">{byHand ? "narrow the list" : "rule"}</span>
    <div class="bins">
      {#each t.BINS as bin (bin.id)}
        <div class="bin" class:aimed={aimed === bin.id} class:never={bin.id === "none"}>
          <button type="button" class="dj-b aim" aria-pressed={aimed === bin.id} onclick={() => (aimed = bin.id)}>
            <span class="glyph">{bin.glyph}</span><span>{bin.name}</span>
          </button>
          <div class="held">
            {#each draft.bins[bin.id] as entry (entry.key)}
              <button type="button" class="dj-b chip" title="take out {entry.key}" onclick={() => lift(entry)}>{entry.kind === "trait" ? t.lower(entry.key) : tail(entry.key)} ×</button>
            {/each}
          </div>
          {#if binned[bin.id]}<span class="dj-mono dim tally">{binned[bin.id].with} of {binned[bin.id].without}</span>{/if}
        </div>
      {/each}
    </div>
    <input class="dj-field" placeholder="find a symbol or trait — food, verb, a1…" value={query} oninput={(event) => (query = event.target.value)} onkeydown={(event) => event.key === "Enter" && wall[0] && put(wall[0])} />
    <div class="dj-pills kinds">
      {#each KINDS as entry (entry.label)}
        <button type="button" class="dj-b dj-pill" class:on={kind === entry.id} onclick={() => (kind = entry.id)}>{entry.label}</button>
      {/each}
    </div>
    <div class="wall">
      {#each wall as entry (entry.kind + entry.key)}
        <button type="button" class="dj-b sym" title={entry.title} onclick={() => put(entry)}><span class="dot {entry.family}"></span>{entry.label}<span class="dim">{entry.count}</span></button>
      {/each}
    </div>
  </section>
{/if}

<div class="foot dj-dock">
  {#if onremove}<button type="button" class="dj-b dj-ghost remove" onclick={onremove}>remove</button>{/if}
  <button type="button" class="dj-b dj-cta done" disabled={!ready} onclick={() => ondone?.(t.clauseOf(snapshot()))}>{clause ? "done" : "add"}</button>
</div>

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .readout {
    gap: var(--size-space-xs);
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: var(--size-space-xs);
  }
  .spring {
    flex: 1;
  }
  .dim {
    color: var(--text-light);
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
    gap: var(--size-space-sm);
    padding: var(--size-space-md);
    border: 1px solid var(--boundary);
    border-radius: var(--shape-radius-card);
    background: var(--plane-lift);
  }
  .soft {
    height: 30px;
  }
  .pair {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .picks {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 240px;
    overflow-y: auto;
  }
  .pickable {
    display: flex;
    justify-content: space-between;
    gap: var(--size-space-sm);
    padding: 10px var(--size-space-sm);
    border-radius: var(--shape-radius-card);
    background: var(--plane-sunk);
    font-size: var(--size-type-sm);
  }
  .pickable.on {
    background: var(--signal-primary-tint);
    box-shadow: inset 0 0 0 2px var(--signal-primary);
  }
  .learning {
    font-weight: 600;
    color: var(--text-strong);
  }
  .bins {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .bin {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 88px;
    padding: var(--size-space-xs);
    box-sizing: border-box;
    border-radius: var(--shape-radius-card);
    background: var(--plane-sunk);
  }
  .bin.aimed {
    background: var(--signal-primary-tint);
    box-shadow: inset 0 0 0 2px var(--signal-primary);
  }
  .bin.never.aimed {
    background: var(--signal-negative-tint);
    box-shadow: inset 0 0 0 2px var(--signal-negative);
  }
  .aim {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--text-light);
  }
  .glyph {
    font-size: var(--size-type-md);
    color: var(--signal-primary-ink);
  }
  .never .glyph {
    color: var(--signal-negative-ink);
  }
  .held {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 4px;
  }
  .chip {
    padding: 3px 8px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-lift);
    font-family: var(--font-family-code);
    font-size: var(--size-type-2xs);
    color: var(--text-strong);
  }
  .tally {
    font-size: var(--size-type-2xs);
  }
  .wall {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 6px;
    height: 60cqh;
    overflow-y: auto;
  }
  .sym {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 10px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--text-ink);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: var(--shape-radius-disc);
    background: var(--boundary-strong);
  }
  .structural {
    background: var(--signal-primary);
  }
  .ontological {
    background: var(--signal-positive);
  }
  .topographical {
    background: var(--signal-caution);
  }
  .trait {
    background: var(--text-light);
  }
  .kinds .dj-pill {
    flex: 1;
  }
  .narrow {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-sm);
    margin-top: var(--size-space-xs);
    padding-top: var(--size-space-md);
    border-top: 1px solid var(--divider);
  }
  .sift {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .range {
    display: flex;
    gap: var(--size-space-sm);
  }
  .rank {
    flex: 1;
    min-width: 0;
  }
  .foot {
    display: flex;
    gap: var(--size-space-xs);
    margin-top: auto;
    position: sticky;
    bottom: 0;
    padding-top: var(--size-space-md);
    background: linear-gradient(to bottom, transparent, var(--plane) 30%);
  }
  .remove {
    width: 104px;
    flex: none;
  }
  .done {
    flex: 1;
  }
  @container (min-width: 900px) {
    .foot {
      justify-content: flex-end;
    }
    .done {
      flex: none;
      min-width: 240px;
    }
  }
</style>
