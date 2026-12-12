<script>
  const SEGS = ["templates", "runs", "contracts"];

  const { seg = "templates", items = [], onseg, onopen, onremove, onadd } = $props();

  const one = $derived(seg.slice(0, -1));
  const sorted = $derived([...items].sort((left, right) => Number(left.active === false) - Number(right.active === false)));
</script>

<h1 class="dj-h1">control</h1>
<div class="dj-tabs keyed">
  {#each SEGS as id (id)}
    <button type="button" class="dj-b dj-tab key" class:on={id === seg} onclick={() => onseg?.(id)}>{id}</button>
  {/each}
</div>

<div class="list">
  {#each sorted as item (item.slug)}
    <div class="dj-row item" class:off={item.active === false}>
      <button type="button" class="dj-b open" onclick={() => onopen?.(item.slug)}>
        <span class="text"><span class="title">{item.name}</span><span class="dj-sub">{item.sub}</span></span>
        <span class="dj-mono dim">{item.meta}</span>
        <span class="dim" aria-hidden="true">›</span>
      </button>
      {#if item.removable}
        <button type="button" class="dj-b drop" aria-label="remove {item.name}" onclick={() => onremove?.(item.slug)}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3 L11 11 M11 3 L3 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path></svg>
        </button>
      {/if}
    </div>
  {/each}
  <button type="button" class="dj-b dj-dash" onclick={onadd}>+ new {one}</button>
</div>

<style>
  .dim {
    color: var(--text-light);
  }
  .keyed {
    border-radius: var(--shape-radius-key);
  }
  .key {
    height: 40px;
    border-radius: var(--shape-radius-key);
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .item {
    padding: 0 4px 0 0;
    gap: 0;
    border: 1px solid var(--boundary);
  }
  .open {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--size-space-sm);
    padding: 14px 8px 14px 16px;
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
  .off {
    background: var(--plane-sunk);
    border-color: transparent;
  }
  .off .open,
  .off .drop {
    opacity: 0.45;
  }
  .drop {
    width: 44px;
    height: 44px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape-radius-key);
    color: var(--text-light);
  }
  @container (min-width: 900px) {
    .keyed {
      grid-column: 1 / span 5;
    }
    .list {
      flex: none;
      overflow: visible;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      grid-auto-rows: 1fr;
      gap: var(--size-space-sm);
    }
    .open {
      align-self: stretch;
    }
  }
</style>
