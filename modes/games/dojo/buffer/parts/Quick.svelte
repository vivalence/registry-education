<script>
  const { templates = [], onpick, onclose } = $props();
</script>

<div class="veil" role="presentation" onclick={onclose}></div>
<div class="sheet">
  <span class="dj-lb">quick round</span>
  <div class="list">
    {#each templates as template (template.slug)}
      <button type="button" class="dj-b dj-row pick" onclick={() => onpick?.(template.slug)}>
        <span class="text"><span class="title">{template.name}</span><span class="dj-sub">{template.note ?? template.kind}</span></span>
        <span class="dj-mono dim">{template.kind}</span>
      </button>
    {:else}
      <span class="dj-sub">every template is switched off</span>
    {/each}
  </div>
  <button type="button" class="dj-b dj-ghost close" onclick={onclose}>quick round <span aria-hidden="true">▾</span></button>
</div>

<style>
  @keyframes up {
    from {
      transform: translateY(100%);
    }
    to {
      transform: none;
    }
  }
  .veil {
    position: absolute;
    inset: 0;
    z-index: 3;
    background: color-mix(in srgb, var(--inverse) 24%, transparent);
  }
  .sheet {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 4;
    max-height: 78%;
    display: flex;
    flex-direction: column;
    gap: var(--size-space-sm);
    padding: var(--size-space-md);
    box-sizing: border-box;
    border-radius: var(--shape-radius-card) var(--shape-radius-card) 0 0;
    background: var(--plane);
    box-shadow: var(--shape-lift);
    animation: up 0.24s ease-out;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .pick {
    padding: 12px var(--size-space-sm);
    background: var(--plane-sunk);
  }
  .pick:hover {
    box-shadow: inset 0 0 0 2px var(--signal-primary);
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
  .dim {
    color: var(--text-light);
  }
  .close {
    flex: none;
  }
  @container (min-width: 900px) {
    .sheet {
      left: 25%;
      right: 25%;
      bottom: var(--size-space-xl);
      border-radius: var(--shape-radius-card);
    }
  }
</style>
