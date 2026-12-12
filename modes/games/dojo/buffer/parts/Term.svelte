<script>
  import * as types from "../../types.js";
  import * as template from "../template.js";
  import { bound, describe, vocabulary } from "../../contract/describe.js";
  import { describe as clause } from "../../set/describe.js";

  const { term, read = null, index = 0, measuring = false, readonly = false, symbols, onchange, ondrop } = $props();

  const FAMILY = { STRUCTURAL: "structural", ONTOLOGICAL: "ontological", TOPOGRAPHICAL: "topographical" };
  const DEFAULT = {
    updated: { window: "day", value: 20 },
    moved: { window: "day", value: 10 },
    reviews: { value: 10 },
    streak: { value: 7 },
  };
  const DEBOUNCE = 220;
  const NATURES = [
    { id: null, label: "any" },
    { id: "ONTOLOGICAL", label: "ontological" },
    { id: "STRUCTURAL", label: "structural" },
    { id: "TOPOGRAPHICAL", label: "topographical" },
  ];

  let aimed = $state("all");
  let unfolded = $state(false);
  let query = $state("");
  let nature = $state(null);
  let found = $state.raw([]);

  const scoped = $derived(types.SCOPED.includes(term.measure));
  const draft = $derived(template.draftOf({ where: term.where }));
  const placed = $derived(new Set(Object.values(draft.bins).flat().map((entry) => entry.key)));
  const tail = (slug) => String(slug).split(".").pop();
  const now = $derived(read ? bound(read, read.reading) : measuring ? "…" : "");

  const set = (patch) => onchange?.(template.tidy({ ...term, ...patch }));
  const scope = (next) => set({ where: template.whereOf(next) });
  const remeasure = (measure) =>
    onchange?.(
      template.tidy({
        measure,
        ...DEFAULT[measure],
        ...(types.SCOPED.includes(measure) && term.where ? { where: term.where } : {}),
      }),
    );

  const place = (slug) => {
    scope(template.place(draft, { kind: "symbol", key: slug }, aimed));
    query = "";
  };
  const lift = (entry) => scope(template.place(draft, entry, null));
  const typed = (raw) => {
    const number = Math.round(Number(raw));
    return Number.isFinite(number) && number >= 0 ? number : term.value;
  };

  $effect(() => {
    const search = query.trim();
    const traits = nature ? [nature] : undefined;
    if (readonly || !scoped || !unfolded) return;
    let alive = true;
    const timer = setTimeout(() => {
      symbols?.({ ...(search ? { search } : {}), traits, limit: 24 })
        .then((rows) => alive && (found = rows ?? []))
        .catch((error) => console.warn("[dojo] /symbols failed", error));
    }, DEBOUNCE);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  });
</script>

<div class="dj-card term" class:met={read?.met}>
  {#if readonly}
    <span class="said">{describe(term)}</span>
  {:else}
    <div class="top">
      <span class="no">{index + 1}</span>
      <span class="dj-lb grow">term</span>
      <button type="button" class="dj-b drop" aria-label="drop term" onclick={ondrop}>×</button>
    </div>
    <div class="dj-pills measures">
      {#each types.MEASURES as measure (measure)}
        <button type="button" class="dj-b dj-pill" class:on={term.measure === measure} onclick={() => term.measure !== measure && remeasure(measure)}>{measure}</button>
      {/each}
    </div>

    {#if scoped}
      <div class="row">
        <span class="dj-lb key">window</span>
        <div class="dj-pills">
          {#each types.WINDOWS as window (window)}
            <button type="button" class="dj-b dj-pill" class:on={(term.window ?? "day") === window} onclick={() => set({ window })}>{window}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if term.measure === "moved"}
      <div class="row">
        <span class="dj-lb key">into</span>
        <div class="dj-pills">
          <button type="button" class="dj-b dj-pill" class:on={!term.to} onclick={() => set({ to: undefined })}>a step up</button>
          {#each types.STATUSES.slice(2) as status (status)}
            <button
              type="button"
              class="dj-b dj-pill"
              class:on={term.to === status}
              onclick={() => set({ to: status })}
            >
              {template.lower(status)}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {/if}

  <div class="gauge">
    {#if !readonly}
      <button type="button" class="dj-b op" aria-label="flip the bound" onclick={() => set({ op: (term.op ?? "gte") === "gte" ? "lte" : undefined })}>{(term.op ?? "gte") === "gte" ? "≥" : "≤"}</button>
      <input class="dj-field value" type="number" min="0" step="1" aria-label="bound" value={term.value} onchange={(event) => set({ value: typed(event.target.value) })} />
    {/if}
    <span class="track"><span class="fill" style:width="{Math.round((read?.progress ?? 0) * 100)}%"></span></span>
    <span class="dj-mono now">{now}</span>
  </div>

  {#if scoped && !readonly}
    <div class="vocab">
      <button type="button" class="dj-b fold" aria-expanded={unfolded} onclick={() => (unfolded = !unfolded)}>
        <span class="dj-lb">vocabulary</span>
        <span class="summary">{vocabulary(term, clause)}</span>
        <span class="dj-mono dim">{read?.total ?? ""}</span>
        <span class="caret" aria-hidden="true">{unfolded ? "▴" : "▾"}</span>
      </button>
      {#if unfolded}
      <div class="bins">
        {#each template.BINS as bin (bin.id)}
          <div class="bin" class:aimed={aimed === bin.id} class:never={bin.id === "none"}>
            <button
              type="button"
              class="dj-b aim"
              aria-pressed={aimed === bin.id}
              onclick={() => (aimed = bin.id)}
            >
              <span class="glyph">{bin.glyph}</span>{bin.name}
            </button>
            <div class="held">
              {#each draft.bins[bin.id] as entry (entry.key)}
                <button
                  type="button"
                  class="dj-b chip"
                  title="take out {entry.key}"
                  onclick={() => lift(entry)}
                >
                  {entry.kind === "trait" ? template.lower(entry.key) : tail(entry.key)} ×
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      <input class="dj-field" placeholder="find a symbol — food, verb, a1…" value={query} oninput={(event) => (query = event.target.value)} onkeydown={(event) => event.key === "Enter" && found[0] && place(found[0].slug)} />
      <div class="dj-pills kinds">
        {#each NATURES as entry (entry.label)}
          <button type="button" class="dj-b dj-pill" class:on={nature === entry.id} onclick={() => (nature = entry.id)}>{entry.label}</button>
        {/each}
      </div>
      {#if found.length}
        <div class="wall">
          {#each found.filter((row) => !placed.has(row.slug) && row.literals > 0) as row (row.slug)}
            <button type="button" class="dj-b sym" title={row.name ?? row.slug} onclick={() => place(row.slug)}>
              <span class="dot {FAMILY[row.traits?.find((trait) => FAMILY[trait])] ?? 'bare'}"></span>{tail(row.slug)}<span class="dim">{row.literals}</span>
            </button>
          {/each}
        </div>
      {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .term {
    gap: var(--size-space-sm);
    padding: var(--size-space-sm);
  }
  .term.met {
    box-shadow: inset 0 0 0 2px var(--signal-positive);
  }
  .term :global(.dj-pill:not(.on)) {
    background: var(--plane-lift);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--size-space-xs);
  }
  .measures {
    flex-wrap: nowrap;
  }
  .measures .dj-pill {
    flex: 1;
    min-width: 0;
    padding: 0 6px;
  }
  .grow {
    flex: 1;
    min-width: 0;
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
  .drop {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-lift);
    color: var(--text-light);
    text-align: center;
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .key {
    font-size: var(--size-type-2xs);
  }
  .gauge {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .op {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-lift);
    text-align: center;
    font-family: var(--font-family-code);
    color: var(--text-strong);
  }
  .value {
    width: 72px;
    flex: none;
  }
  .track {
    flex: 1;
    min-width: 40px;
    margin-left: var(--size-space-xs);
    display: block;
    height: 6px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-lift);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--signal-primary);
    transition: width 300ms;
  }
  .met .fill {
    background: var(--signal-positive);
  }
  .now {
    min-width: 40px;
    text-align: right;
    color: var(--text-strong);
  }
  .said {
    font-size: var(--size-type-sm);
    font-weight: 600;
    color: var(--text-strong);
  }
  .vocab {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: var(--size-space-xs);
  }
  .fold {
    display: flex;
    align-items: center;
    gap: var(--size-space-xs);
    min-height: 36px;
    text-align: left;
  }
  .summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--size-type-sm);
    color: var(--text-strong);
  }
  .caret {
    width: 20px;
    text-align: center;
    color: var(--text-light);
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
    min-height: 64px;
    padding: var(--size-space-xs);
    box-sizing: border-box;
    border-radius: var(--shape-radius-card);
    background: var(--plane-lift);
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
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip {
    padding: 3px 8px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
    font-family: var(--font-family-code);
    font-size: var(--size-type-2xs);
    color: var(--text-strong);
  }
  .kinds .dj-pill {
    flex: 1;
  }
  .wall {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-height: 50cqh;
    overflow-y: auto;
  }
  .sym {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 10px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-lift);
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
  .dim {
    color: var(--text-light);
  }
</style>
