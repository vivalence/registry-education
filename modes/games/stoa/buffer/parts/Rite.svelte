<script>
  const { stele, judging, unread, onread, onleave } = $props();

  let translated = $state("");

  const read = (event) => {
    event.preventDefault();
    if (translated.trim() !== "" && !judging) onread(translated.trim());
  };
</script>

<form class="rite" onsubmit={read}>
  <header>
    <span class="what">the stele</span>
    <button type="button" class="leave" onclick={onleave}>Step back</button>
  </header>
  <p class="sentence">{stele.learning}</p>
  <textarea
    bind:value={translated}
    rows="2"
    onkeydown={(event) => {
      if (event.key === "Enter" && !event.shiftKey) read(event);
    }}
    enterkeyhint="send"
    autocomplete="off"
    disabled={judging}
    placeholder="What does it say? Write it in your own language."></textarea>
  {#if unread && !judging}
    <p class="unread">The stele stays dark. Something is missing or wrong — read it again.</p>
  {/if}
  <button type="submit" class="go" disabled={judging || translated.trim() === ""}>
    {judging ? "The stele listens…" : "Read it aloud"}
  </button>
</form>

<style>
  .rite {
    display: flex;
    flex-direction: column;
    gap: 0.8em;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.8em;
    color: var(--text-muted);
  }
  .leave {
    min-height: 2.6em;
    padding: 0 0.8em;
    border: 0;
    background: none;
    color: var(--text-muted);
    font: inherit;
  }
  .sentence {
    margin: 0;
    color: var(--text-strong);
    font-family: var(--font-family-serif-heading);
    font-size: 1.6em;
    line-height: 1.3;
    text-align: center;
    text-wrap: balance;
  }
  textarea,
  .go {
    min-height: 3.4em;
    padding: 0.7em 0.9em;
    border: 1px solid var(--boundary);
    border-radius: var(--shape-radius-card);
    background: var(--plane);
    color: var(--text-strong);
    font: inherit;
    font-size: max(1em, 16px);
    line-height: 1.3;
  }
  textarea {
    width: 100%;
    user-select: text;
    -webkit-user-select: text;
    box-sizing: border-box;
    resize: none;
  }
  .go {
    border-color: var(--signal-primary);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font-weight: 600;
  }
  .go:disabled {
    opacity: 0.6;
  }
  .unread {
    margin: 0;
    color: var(--signal-caution-ink);
    text-align: center;
  }
</style>
