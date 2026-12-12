<script>
  import Pio from "./Pio.svelte";
  import Runs from "./Runs.svelte";

  const { pio = null, runs = [], contracts = [], manual = "", onrun, oncontract, onmanual } = $props();

  const MOODS = ["hungry", "peckish", "nearly full", "full and happy"];

  const streak = $derived(pio?.streak ?? null);
  const mood = $derived(pio ? `${MOODS[pio.mood]} · ${pio.reviews} of ${pio.goal} reviews today` : "");
  const standing = $derived(
    !streak ? "no streak yet" : streak.lost && !streak.current ? `a ${streak.lost} d streak broke` : `${streak.bridges} bridge${streak.bridges === 1 ? "" : "s"}${streak.next ? ` · next ${streak.next}` : ""}`,
  );
  const shown = $derived([...contracts].sort((left, right) => Number(left.met) - Number(right.met)));
</script>

<div class="dj-group dj-lead">
  <div class="card">
    <Pio mood={pio?.mood ?? 0} />
    <div class="about">
      <div class="name"><h1 class="dj-h1">pio</h1><span class="dj-mono strong">{pio?.level?.band ?? "—"}</span></div>
      <span class="bar" title={pio?.level?.next ? `toward ${pio.level.next}` : ""}><span class="fill" style:width="{Math.round((pio?.level?.ratio ?? 0) * 100)}%"></span></span>
      <span class="mood" class:fed={pio?.mood >= 3}>{mood}</span>
    </div>
  </div>

  <div class="tiles">
    <div class="tile">
      <span class="dj-lb">streak</span>
      <span class="streak"><span class="dj-mono big">{streak?.current ?? 0} d</span><span class="dj-sub" class:broke={streak?.lost && !streak?.current}>{standing}</span></span>
    </div>
    <div class="tile">
      <span class="dj-lb">last 7 days</span>
      <div class="days">
        {#each streak?.week ?? [] as entry (entry.day)}<span class="cell {entry.mark}" title="{entry.day} · {entry.mark}"></span>{/each}
      </div>
    </div>
  </div>

</div>
<div class="dj-group dj-rest">
  <div class="list">
    <span class="dj-lb">runs</span>
    <Runs {runs} {onrun} />
  </div>

  <div class="list">
    <span class="dj-lb">contracts</span>
    {#each shown as contract (contract.slug)}
      <button type="button" class="dj-b dj-row contract" class:kept={contract.met} onclick={() => oncontract?.(contract.slug)}>
        <span class="pips">{#each contract.terms as term, index (index)}<span class="pip" class:on={term.met}></span>{/each}</span>
        <span class="text"><span class="title">{contract.name}</span><span class="dj-sub">{contract.line}</span></span>
        <span class={contract.met ? "dj-mono ok" : "dj-mono open"}>{contract.tag}</span>
      </button>
    {:else}
      <span class="dj-sub empty">no contracts yet · control › contracts</span>
    {/each}
  </div>

  <div class="list">
    <span class="dj-lb">manual</span>
    <button type="button" class="dj-b dj-row manual" onclick={() => onmanual?.()}>
      <span class="text"><span class="title">session</span><span class="dj-sub">{manual || "pick a set and the gameplay"}</span></span>
      <span class="dj-mono open" aria-hidden="true">›</span>
    </button>
  </div>

</div>
<div class="spring"></div>


<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .dim {
    color: var(--text-light);
  }
  .strong {
    color: var(--text-strong);
    font-size: var(--size-type-sm);
  }
  .card {
    display: flex;
    align-items: center;
    gap: var(--size-space-md);
    padding: var(--size-space-md);
    background: var(--plane-sunk);
    border-radius: var(--shape-radius-card);
  }
  .about {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .name {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .bar {
    display: block;
    height: 6px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--signal-primary);
    transition: width 300ms;
  }
  .mood {
    font-size: var(--size-type-xs);
    color: var(--signal-caution-ink);
  }
  .mood.fed {
    color: var(--signal-positive-ink);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--size-space-xs);
  }
  .tile {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: var(--size-space-xs);
    padding: var(--size-space-sm);
    min-height: 76px;
    box-sizing: border-box;
    background: var(--plane-sunk);
    border-radius: var(--shape-radius-card);
  }
  .streak {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .big {
    font-size: var(--size-type-lg);
    color: var(--text-strong);
  }
  .broke {
    color: var(--signal-caution-ink);
  }
  .days {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }
  .cell {
    aspect-ratio: 1;
    max-height: 22px;
    box-sizing: border-box;
    border-radius: var(--shape-radius-xs);
    background: var(--plane);
  }
  .cell.reviewed {
    background: var(--signal-primary);
  }
  .cell.bridged {
    background: var(--signal-primary-tint);
    border: 1px dashed var(--signal-primary);
  }
  .cell.today {
    border: 2px solid var(--signal-primary);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .contract {
    background: var(--plane-lift);
    border: 2px solid var(--signal-primary);
    box-shadow: var(--shape-lift);
  }
  .manual {
    background: var(--plane-sunk);
  }
  .contract.kept {
    background: var(--signal-positive-tint);
    border-color: var(--signal-positive);
  }
  .pips {
    display: flex;
    gap: 3px;
  }
  .pip {
    width: 6px;
    height: 6px;
    box-sizing: border-box;
    border-radius: var(--shape-radius-disc);
    border: 1px solid var(--boundary-strong);
  }
  .pip.on {
    border: 0;
    background: var(--signal-primary);
  }
  .kept .pip.on {
    background: var(--signal-positive);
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
  .ok {
    color: var(--signal-positive-ink);
  }
  .open {
    color: var(--text-strong);
    white-space: nowrap;
  }
  .empty {
    padding: var(--size-space-xs) 0;
  }
  .spring {
    flex: 1;
  }
  @container (min-width: 900px) {
    .spring {
      display: none;
    }
  }
</style>
