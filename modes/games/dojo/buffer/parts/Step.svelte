<script>
  const { value = 0, min = 0, max = 99, step = 1, label, zero = null, unit = "", onchange } = $props();

  const set = (next) => onchange?.(Math.min(max, Math.max(min, next)));
</script>

<div class="step" role="group" aria-label={label}>
  <button type="button" class="dj-b key" aria-label="less {label}" disabled={value <= min} onclick={() => set(value - step)}>−</button>
  <span class="value" class:idle={zero && !value}>{zero && !value ? zero : `${value}${unit}`}</span>
  <button type="button" class="dj-b key" aria-label="more {label}" disabled={value >= max} onclick={() => set(value + step)}>+</button>
</div>

<style>
  .step {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
  }
  .key {
    width: 32px;
    height: 32px;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-lift);
    box-shadow: var(--shape-lift);
    color: var(--text-strong);
    font-size: var(--size-type-md);
    text-align: center;
  }
  .value {
    min-width: 56px;
    text-align: center;
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--text-strong);
  }
  .idle {
    color: var(--text-light);
  }
</style>
