<script>
  const { mood = 0, size = 108, face = null, label = "pio" } = $props();

  const MOUTH = { down: "M88 146 Q 100 138, 112 146", up: "M84 138 Q 100 154, 116 138" };
  const EYES = { happy: "M64 112 Q 74 100, 84 112 M116 112 Q 126 100, 136 112", flat: "M66 108 L 82 108 M118 108 L 134 108" };

  const mouth = $derived(face ? (face === "happy" ? MOUTH.up : MOUTH.down) : mood < 2 ? MOUTH.down : MOUTH.up);
</script>

<svg width={size} height={Math.round(size * 0.95)} viewBox="0 0 200 190" role="img" aria-label={label} class="pio">
  <path d="M100 42 C 96 26, 84 18, 72 20 C 76 32, 86 40, 100 42 Z" fill="var(--signal-positive)"></path>
  <path d="M100 42 C 106 24, 120 16, 132 22 C 126 34, 114 42, 100 42 Z" fill="var(--signal-positive)"></path>
  <path d="M100 42 L 100 52" stroke="var(--signal-positive)" stroke-width="4" stroke-linecap="round"></path>
  <ellipse cx="100" cy="118" rx="76" ry="66" fill="var(--plane)" stroke="var(--signal-primary)" stroke-width="5"></ellipse>
  {#if face}
    <path d={EYES[face]} fill="none" stroke="var(--text-strong)" stroke-width="5" stroke-linecap="round"></path>
  {:else}
    <ellipse cx="74" cy="110" rx="9" ry="12" fill="var(--text-strong)"></ellipse>
    <ellipse cx="126" cy="110" rx="9" ry="12" fill="var(--text-strong)"></ellipse>
    <circle cx="77" cy="105" r="3" fill="var(--plane)"></circle>
    <circle cx="129" cy="105" r="3" fill="var(--plane)"></circle>
  {/if}
  <path d={mouth} fill="none" stroke="var(--text-strong)" stroke-width="6" stroke-linecap="round"></path>
</svg>

<style>
  .pio {
    flex: none;
  }
</style>
