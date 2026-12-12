<script>
  const { runs = [], onrun } = $props();
</script>

<div class="list">
  {#each runs as run (run.slug)}
    <button type="button" class="dj-b run" onclick={() => onrun?.(run.slug)} disabled={!run.legs.some((leg) => !leg.missing)}>
      <span class="top"><span class="name">{run.name}</span></span>
      <span class="route" style:--legs={run.legs.length}>
        <span class="line"></span>
        {#each run.legs as leg, index (index)}
          <span class="leg" class:missing={leg.missing}>
            <span class="disc" class:first={index === 0}>{index + 1}</span>
            <span class="leg-name">{leg.name}</span>
          </span>
        {/each}
      </span>
    </button>
  {:else}
    <span class="dj-sub">no runs yet · control › runs</span>
  {/each}
</div>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-sm);
  }
  .run {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-sm);
    padding: var(--size-space-sm) var(--size-space-md);
    border-radius: var(--shape-radius-card);
    background: var(--plane-lift);
    border: 2px solid var(--signal-primary);
    box-shadow: var(--shape-lift);
  }
  .run:disabled {
    border: 1px dashed var(--boundary-strong);
    box-shadow: none;
    cursor: default;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .name {
    font-family: var(--font-family-sans-heading);
    font-weight: 600;
    font-size: var(--size-type-lg);
    color: var(--text-strong);
  }
  .route {
    position: relative;
    display: flex;
    gap: var(--size-space-xs);
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .line {
    position: absolute;
    left: calc(100% / (2 * var(--legs)));
    right: calc(100% / (2 * var(--legs)));
    top: 13px;
    border-top: 2px dashed var(--signal-primary);
  }
  .leg {
    position: relative;
    min-width: 64px;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
  }
  .disc {
    width: 28px;
    height: 28px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape-radius-disc);
    border: 2px solid var(--signal-primary);
    background: var(--plane);
    color: var(--signal-primary-ink);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  .disc.first {
    background: var(--signal-primary);
    color: var(--signal-primary-on);
  }
  .leg-name {
    font-size: var(--size-type-xs);
    color: var(--text-ink);
  }
  .missing .disc {
    border-style: dashed;
    border-color: var(--boundary-strong);
    color: var(--text-light);
    background: var(--plane);
  }
  .missing .leg-name {
    color: var(--text-light);
    text-decoration: line-through;
  }
</style>
