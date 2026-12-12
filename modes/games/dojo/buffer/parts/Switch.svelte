<script>
  const { on = true, label = "", onchange } = $props();
</script>

<button type="button" class="dj-b switch" class:on role="switch" aria-checked={on} aria-label={label} onclick={() => onchange?.(!on)}>
  <span class="dj-lb">{on ? "on" : "off"}</span><span class="track"><span class="knob"></span></span>
</button>

<style>
  .switch {
    display: inline-flex;
    align-items: center;
    gap: var(--size-space-xs);
  }
  .track {
    width: 44px;
    height: 26px;
    padding: 3px;
    box-sizing: border-box;
    display: flex;
    border-radius: var(--shape-radius-pill);
    background: var(--boundary-strong);
    transition: background 160ms;
  }
  .knob {
    width: 20px;
    height: 20px;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-lift);
    box-shadow: var(--shape-lift);
    transition: transform 160ms;
  }
  .on .track {
    background: var(--signal-primary);
  }
  .on .knob {
    transform: translateX(18px);
  }
</style>
