<script>
  import Term from "./Term.svelte";
  import Switch from "./Switch.svelte";
  import About from "./About.svelte";

  const { contract, reading = null, measuring = false, symbols, readonly = false, active = true, onactive, onchange, onback, onsave, backName = "contracts" } = $props();

  const list = $derived(contract.terms ?? []);
  const held = $derived(reading?.terms?.filter((term) => term.met).length ?? 0);

  const send = (patch) => {
    if (readonly) return;
    const { slug, builtin, where, active, note, ...rest } = contract;
    const next = { ...rest, ...(note ? { note } : {}), ...patch, terms: patch.terms ?? list };
    if (!next.note) delete next.note;
    onchange?.(next);
  };

  const setTerm = (index, next) => send({ terms: list.map((term, at) => (at === index ? next : term)) });
  const dropTerm = (index) => send({ terms: list.filter((term, at) => at !== index) });
  const addTerm = () => send({ terms: [...list, { measure: "updated", window: "day", value: 20 }] });
</script>

<div class="head"><button type="button" class="dj-b dj-back" onclick={onback}>‹ {backName}</button><span class="side"><span class="dj-lb">{readonly ? "built in" : "contract"}</span><Switch on={active} label="switch {contract.name} {active ? 'off' : 'on'}" onchange={onactive} /></span></div>

<div class="dj-group dj-lead">
  <About name={contract.name} note={contract.note ?? ""} {readonly} onname={(value) => value.trim() && send({ name: value })} onnote={(value) => send({ note: value.trim() ? value : undefined })} />

  <div class="dj-card verdict" class:kept={reading?.met}>
    <div class="count"><span class="dj-big">{reading ? `${held}/${list.length}` : "·"}</span><span class="dj-lb">{reading?.met ? "kept" : "terms hold"}</span></div>
    {#if measuring}<span class="dj-mono dim">measuring…</span>{/if}
  </div>

</div>
<section class="dj-rest">
  <span class="dj-lb">terms</span>
  {#each list as term, index (index)}
    <Term {term} {index} read={reading?.terms?.[index] ?? null} {measuring} {readonly} {symbols} onchange={(next) => setTerm(index, next)} ondrop={() => dropTerm(index)} />
  {/each}
  {#if !readonly}<button type="button" class="dj-b dj-dash" onclick={addTerm}>+ term</button>{/if}
</section>

{#if !readonly}
  <div class="foot dj-dock"><button type="button" class="dj-b dj-cta" onclick={onsave}>save</button></div>
{/if}

<style>
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .side {
    display: flex;
    align-items: center;
    gap: var(--size-space-sm);
  }
  .dim {
    color: var(--text-light);
  }
  .verdict {
    flex-direction: row;
    align-items: baseline;
    justify-content: space-between;
  }
  .verdict.kept {
    background: var(--signal-positive-tint);
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: var(--size-space-xs);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .foot {
    display: flex;
    margin-top: auto;
    position: sticky;
    bottom: 0;
    padding-top: var(--size-space-xs);
    background: linear-gradient(to bottom, transparent, var(--plane) 30%);
  }
  .foot .dj-cta {
    flex: 1;
  }
  @container (min-width: 900px) {
    .foot {
      justify-content: flex-end;
    }
    .foot .dj-cta {
      flex: none;
      min-width: 240px;
    }
  }
</style>
