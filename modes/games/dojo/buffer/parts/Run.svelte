<script>
  import Switch from "./Switch.svelte";
  import About from "./About.svelte";

  const { run, templates = [], readonly = false, active = true, onactive, onchange, onback, onsave } = $props();

  const bySlug = $derived(new Map(templates.map((template) => [template.slug, template])));
  const legs = $derived(run.legs.map((slug, index) => ({ slug, index, template: bySlug.get(slug) ?? null })));

  const send = (patch) => {
    if (readonly) return;
    const next = { name: run.name, note: run.note, legs: run.legs, ...patch };
    onchange?.({ name: next.name, ...(next.note ? { note: next.note } : {}), legs: next.legs });
  };
  const swap = (at, to) => send({ legs: run.legs.map((slug, index) => (index === at ? run.legs[to] : index === to ? run.legs[at] : slug)) });
  const drop = (at) => send({ legs: run.legs.filter((slug, index) => index !== at) });
  const add = (slug) => send({ legs: [...run.legs, slug] });
  const counted = (slug) => run.legs.filter((other) => other === slug).length;
</script>

<div class="head"><button type="button" class="dj-b dj-back" onclick={onback}>‹ control</button><span class="side"><span class="dj-lb">{readonly ? "built in" : "run"}</span><Switch on={active} label="switch {run.name} {active ? 'off' : 'on'}" onchange={onactive} /></span></div>

<div class="dj-group dj-lead">
  <About name={run.name} note={run.note ?? ""} {readonly} onname={(value) => value.trim() && send({ name: value })} onnote={(value) => send({ note: value.trim() ? value : undefined })} />

  <section>
    <span class="dj-lb">sequence · {legs.length}</span>
    {#each legs as leg (leg.index)}
      <div class="dj-row leg" class:gone={!leg.template}>
        <span class="no">{leg.index + 1}</span>
        <span class="text"><span class="title">{leg.template?.name ?? leg.slug}</span><span class="dj-sub">{leg.template?.kind ?? "no longer a template"}</span></span>
        {#if !readonly}
          <button type="button" class="dj-b key" aria-label="earlier" disabled={leg.index === 0} onclick={() => swap(leg.index, leg.index - 1)}>↑</button>
          <button type="button" class="dj-b key" aria-label="later" disabled={leg.index === legs.length - 1} onclick={() => swap(leg.index, leg.index + 1)}>↓</button>
          <button type="button" class="dj-b key" aria-label="take out" onclick={() => drop(leg.index)}>×</button>
        {/if}
      </div>
    {:else}
      <span class="dj-sub empty">empty · add templates below</span>
    {/each}
  </section>

</div>
{#if !readonly}
<section class="dj-rest">
  <span class="dj-lb">templates</span>
  <div class="dj-card shelf">
    {#each templates.filter((template) => template.active !== false) as template (template.slug)}
      <button type="button" class="dj-b pick" onclick={() => add(template.slug)}>
        <span class="text"><span class="title">{template.name}</span><span class="dj-sub">{template.kind}</span></span>
        {#if counted(template.slug)}<span class="dj-mono times">×{counted(template.slug)}</span>{/if}
        <span class="plus" aria-hidden="true">+</span>
      </button>
    {/each}
  </div>
</section>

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
  section {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-xs);
  }
  .leg {
    padding: 10px var(--size-space-sm);
    background: var(--plane-lift);
    border: 2px solid var(--signal-primary);
    box-shadow: var(--shape-lift);
  }
  .leg.gone {
    border-color: var(--boundary-strong);
    box-shadow: none;
  }
  .no {
    width: 26px;
    height: 26px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape-radius-disc);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  .gone .no {
    background: var(--plane-sunk);
    color: var(--text-light);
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
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gone .title {
    color: var(--text-light);
    text-decoration: line-through;
  }
  .key {
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-sunk);
    color: var(--text-strong);
    text-align: center;
  }
  .empty {
    padding: var(--size-space-sm) 0;
  }
  .shelf {
    gap: 4px;
    padding: 4px;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: var(--size-space-sm);
    padding: 10px var(--size-space-sm);
    border-radius: calc(var(--shape-radius-card) - 4px);
  }
  .pick:hover {
    background: var(--plane-lift);
  }
  .times {
    color: var(--signal-primary-ink);
  }
  .plus {
    width: 28px;
    height: 28px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape-radius-disc);
    background: var(--plane-lift);
    color: var(--signal-primary-ink);
    font-size: var(--size-type-md);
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
