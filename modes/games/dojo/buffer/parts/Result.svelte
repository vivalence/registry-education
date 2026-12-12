<script>
  import Pio from "./Pio.svelte";

  const { session, pio = null, backName = "home", onback, onagain } = $props();

  const played = $derived(session.results.filter((result) => !result.skipped));
  const clean = $derived(played.filter((result) => result.clean).length);
  const ok = $derived(played.length > 0 && played.every((result) => result.outcome === "complete"));
  const title = $derived(
    session.kind === "run"
        ? clean === played.length && played.length
          ? "clean run"
          : "run walked"
        : ok
          ? "pio had a snack"
          : "cut short",
  );
  const badge = $derived(`${clean} of ${played.length} clean`);
</script>


<div class="middle">
  <Pio size={140} face={ok ? "happy" : "flat"} label="pio, {ok ? 'pleased' : 'unimpressed'}" />
  <span class="badge" class:open={!ok}>{badge}</span>
  <h1 class="dj-h1">{title}</h1>
  <span class="dj-sub">{session.name}</span>

  <div class="lines">
    {#each session.results as result, index (index)}
      <div class="dj-term"><span>{result.name}</span><span class="dj-mono" class:met={result.clean}>{result.skipped ? "nothing to draw" : result.outcome === "limit" ? "cut by the limit" : `${result.satisfied} in ${result.attempts}${result.clean ? " · clean" : ""}`}</span></div>
    {/each}
  </div>

  {#if pio}<span class="dj-mono dim">pio · {pio.reviews} of {pio.goal} reviews today{pio.streak ? ` · ${pio.streak.current} d streak` : ""}</span>{/if}
</div>

<div class="acts">
  <button type="button" class="dj-b dj-ghost grow" onclick={onback}>back to {backName}</button>
  <button type="button" class="dj-b dj-cta" onclick={onagain}>again</button>
</div>

<style>
  .dim {
    color: var(--text-light);
  }
  .middle {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--size-space-md);
    text-align: center;
  }
  .badge {
    padding: 6px var(--size-space-md);
    border-radius: var(--shape-radius-pill);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    background: var(--signal-primary-tint);
    color: var(--signal-primary-ink);
  }
  .badge.open {
    background: var(--signal-caution-tint);
    color: var(--signal-caution-ink);
  }
  .lines {
    width: 100%;
    max-width: 320px;
    display: flex;
    flex-direction: column;
    text-align: left;
  }
  .met {
    color: var(--signal-positive-ink);
  }
  .acts {
    display: flex;
    gap: 10px;
  }
  .grow {
    flex: 1;
  }
  @container (min-width: 900px) {
    .acts {
      justify-content: center;
    }
    .grow {
      flex: none;
      padding: 0 var(--size-space-xl);
    }
  }
</style>
