<script>
  const { kicker, title, note = null, facts = [], call = null, stats = [], label, onact, secondary = null } = $props();
</script>

<div class="standby" class:centered={!stats.length}>
  <span class="kicker">{kicker}</span>
  <h2 class="title">{title}</h2>

  {#if note}<p class="note">{note}</p>{/if}

  {#if facts.length}
    <div class="facts">
      {#each facts as fact (fact)}<span class="fact">{fact}</span>{/each}
    </div>
  {/if}

  {#if call}<pre class="call">{call}</pre>{/if}

  {#if stats.length}
    <div class="stats">
      {#each stats as stat (stat.key)}
        <div class="stat">
          <span class="stat-key">{stat.key}</span>
          <span class="stat-value">{stat.value}</span>
        </div>
      {/each}
    </div>
  {/if}

  <div class="acts">
    <button class="act" onclick={onact}>{label}</button>
    {#if secondary}<button class="act ghost" onclick={secondary.onact}>{secondary.label}</button>{/if}
  </div>
</div>

<style>
  .standby {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid var(--boundary);
    border-radius: 0.625rem;
    background: var(--plane-lift);
    padding: 2.375rem;
    margin: auto;
  }
  .centered {
    text-align: center;
  }
  .kicker {
    font-family: var(--font-family-code);
    font-size: var(--size-type-2xs);
    letter-spacing: var(--shape-label-track);
    text-transform: var(--shape-label-case);
    color: var(--text-light);
  }
  .title {
    font-family: var(--font-family-serif-heading);
    font-size: var(--size-type-2xl);
    font-weight: 500;
    color: var(--text-strong);
    margin: 0.875rem 0 0 0;
  }
  .note {
    font-family: var(--font-family-sans-text);
    font-size: var(--size-type-sm);
    line-height: 1.6;
    color: var(--text-ink);
    margin: 0.625rem auto 0 auto;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
    margin-top: 0.875rem;
  }
  .fact {
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--text-light);
    white-space: nowrap;
  }
  .call {
    background: var(--plane-sunk);
    border: 1px solid var(--boundary);
    border-radius: 0.375rem;
    padding: 0.875rem;
    margin: 1.25rem 0 0 0;
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--text-light);
    text-align: left;
    white-space: pre-wrap;
    overflow-x: auto;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 1px;
    background: var(--divider);
    border: 1px solid var(--boundary);
    border-radius: 0.375rem;
    margin-top: 1.375rem;
    overflow: hidden;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    background: var(--plane-sunk);
    padding: 0.875rem 1rem;
  }
  .stat-key {
    font-family: var(--font-family-code);
    font-size: var(--size-type-2xs);
    letter-spacing: var(--shape-label-track);
    text-transform: var(--shape-label-case);
    color: var(--text-light);
  }
  .stat-value {
    font-family: var(--font-family-serif-heading);
    font-size: var(--size-type-xl);
    color: var(--text-strong);
  }
  .acts {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 1.375rem;
  }
  .act {
    min-height: 48px;
    padding: 0.75rem 1.375rem;
    border-radius: 0.5rem;
    border: none;
    background: var(--signal-primary-tint);
    color: var(--signal-primary-ink);
    font-family: var(--font-family-sans-text);
    font-size: var(--size-type-md);
    font-weight: 600;
    cursor: pointer;
  }
  .act.ghost {
    background: transparent;
    border: 1px solid var(--boundary-soft);
    color: var(--text-light);
  }

  @container (width < 700px) {
    .standby {
      padding: 1.5rem;
    }
  }
</style>
