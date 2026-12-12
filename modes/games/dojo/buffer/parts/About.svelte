<script>
  const { name = "", note = "", readonly = false, placeholder = "name it", onname, onnote } = $props();
</script>

<section>
  <span class="dj-lb">about</span>
  <div class="dj-card about">
    {#if readonly}
      <span class="dj-h1">{name}</span>
      {#if note}<span class="description">{note}</span>{/if}
    {:else}
      <input class="dj-h1 dj-name" aria-label="name" {placeholder} value={name} oninput={(event) => onname?.(event.target.value)} />
      <textarea class="description" aria-label="description" rows="2" placeholder="what it is for, when to reach for it" value={note} oninput={(event) => onnote?.(event.target.value)}></textarea>
    {/if}
  </div>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .about {
    gap: var(--size-space-xs);
  }
  .description {
    width: 100%;
    box-sizing: border-box;
    resize: none;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: var(--size-type-sm);
    line-height: 1.45;
    color: var(--text-ink);
  }
  .description:focus {
    outline: none;
  }
</style>
