<script>
  import { SHOWS, graded } from "../play.js";

  const { shown, asker, left, total, onanswer, onhear } = $props();

  const LABELS = {
    meet: "a new word",
    pick: "what does it mean?",
    name: "how do you say it?",
    bend: "which form?",
    write: "write it",
  };
  const RIGHT = 650;

  let met = $state(false);
  let given = $state(null);
  let typed = $state("");
  let field = $state(null);

  const signal = $derived(given === null ? null : graded(shown, given));
  const meeting = $derived(shown.format === "meet" && !met);

  const answer = (text) => {
    if (given !== null) return;
    given = text;
    const earned = graded(shown, text);
    if (navigator.vibrate) navigator.vibrate(earned === "SUCCESS" ? 12 : [30, 40, 30]);
    if (earned === "SUCCESS") setTimeout(() => onanswer(earned), RIGHT);
  };

  const write = (event) => {
    event.preventDefault();
    if (typed.trim() !== "") answer(typed);
  };

  $effect(() => {
    if (field !== null) field.focus({ preventScroll: true });
  });
</script>

<section class="pose" aria-live="polite">
  <header>
    <span class="who">{asker}</span>
    <span class="what">{LABELS[shown.format]}</span>
    <span class="meter" aria-label="{left} answers left of {total}">
      <span style="width: {total === 0 ? 100 : ((total - left) / total) * 100}%"></span>
    </span>
  </header>

  <button type="button" class="prompt" onclick={onhear} aria-label="hear it">
    {shown.prompt}
  </button>

  {#if meeting}
    <p class="meaning">{shown.answer}</p>
    <button type="button" class="go" onclick={() => (met = true)}>Got it</button>
  {:else if SHOWS[shown.format].typed}
    <form onsubmit={write}>
      <input
        bind:this={field}
        bind:value={typed}
        type="text"
        inputmode="text"
        enterkeyhint="send"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        disabled={given !== null}
        class:right={signal === "SUCCESS"}
        class:wrong={signal === "MISTAKE"}
        placeholder="…" />
      {#if given === null}
        <button type="submit" class="go">Answer</button>
      {/if}
    </form>
  {:else}
    <div class="options">
      {#each shown.options as option (option)}
        <button
          type="button"
          class="option"
          class:right={given !== null && option === shown.answer}
          class:wrong={given === option && option !== shown.answer}
          disabled={given !== null}
          onclick={() => answer(option)}>
          {option}
        </button>
      {/each}
    </div>
  {/if}

  {#if signal === "MISTAKE"}
    <p class="fix">{shown.prompt} — <strong>{shown.answer}</strong></p>
    <button type="button" class="go" onclick={() => onanswer(signal)}>Continue</button>
  {/if}
</section>

<style>
  .pose {
    display: flex;
    flex-direction: column;
    gap: 0.8em;
    min-height: 13.6em;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.6em;
    font-size: 0.8em;
    color: var(--text-muted);
  }
  .who {
    color: var(--text-strong);
    font-weight: 600;
  }
  .meter {
    flex: 1;
    height: 0.4em;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
    overflow: hidden;
  }
  .meter span {
    display: block;
    height: 100%;
    border-radius: var(--shape-radius-pill);
    background: var(--signal-positive-ink);
    transition: width 300ms ease-out;
  }
  .prompt {
    padding: 0.3em 0;
    border: 0;
    background: none;
    color: var(--text-strong);
    font-family: var(--font-family-serif-heading);
    font-size: 1.9em;
    line-height: 1.2;
    text-align: center;
    text-wrap: balance;
  }
  .meaning {
    margin: 0;
    color: var(--text-ink);
    font-size: 1.2em;
    text-align: center;
  }
  .options {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9em, 1fr));
    gap: 0.6em;
  }
  .option,
  .go,
  input {
    min-height: 3.4em;
    padding: 0.6em 0.9em;
    border: 1px solid var(--boundary);
    border-radius: var(--shape-radius-card);
    background: var(--plane);
    color: var(--text-strong);
    font: inherit;
    font-size: max(1em, 16px);
    line-height: 1.25;
  }
  .option:active,
  .go:active {
    transform: scale(0.98);
  }
  .go {
    border-color: var(--signal-primary);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font-weight: 600;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.6em;
  }
  input {
    width: 100%;
    user-select: text;
    -webkit-user-select: text;
    box-sizing: border-box;
    text-align: center;
  }
  .right {
    border-color: var(--signal-positive-ink);
    background: var(--signal-positive-tint);
    color: var(--signal-positive-ink);
    opacity: 1;
  }
  .wrong {
    border-color: var(--signal-negative-ink);
    background: var(--signal-negative-tint);
    color: var(--signal-negative-ink);
    opacity: 1;
  }
  .fix {
    margin: 0;
    color: var(--text-ink);
    text-align: center;
  }
</style>
