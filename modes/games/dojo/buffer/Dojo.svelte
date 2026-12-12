<script>
  import { onMount } from "svelte";
  import { ViewportLock, preferences } from "@vivalence/drapes/svelte";
  import * as types from "../types.js";
  import * as fold from "../fold.js";
  import { describe } from "../set/describe.js";
  import { terms as readTerms, bound } from "../contract/describe.js";
  import Round from "./parts/Round.svelte";
  import Home from "./parts/Home.svelte";
  import Control from "./parts/Control.svelte";
  import Template from "./parts/Template.svelte";
  import Quick from "./parts/Quick.svelte";
  import Run from "./parts/Run.svelte";
  import Terms from "./parts/Terms.svelte";
  import Result from "./parts/Result.svelte";

  const { terminal, buffer } = $props();
  const recorded = buffer.mode.daemon.$files;
  const files = $derived($recorded);
  const data = buffer.$data;
  const connection = buffer.mode.connection;

  const NARROW = 700;
  const KEEP_DEBOUNCE = 400;
  const MEASURE_DEBOUNCE = 300;

  const call = (route, input = {}) => connection.call(route, input);
  const warn = (route) => (error) => console.warn(`[dojo] ${route} failed`, error);
  const since = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

  let language = $state.raw(buffer.mode.daemon.statics?.language ?? {});
  const labels = $derived({ known: language.known?.name, learning: language.learning?.name });

  const stored = preferences("dojo");
  let sound = $state(stored.read().sound ?? true);

  let width = $state(0);
  const tier = $derived(width > 0 && width < NARROW ? "narrow" : "wide");

  let held = $state.raw({ id: buffer.id, data: buffer.data ?? {}, literals: fold.items(buffer.literals) });
  const tab = $derived($data.tab ?? "home");
  let quickly = $state(false);
  let manual = $state.raw(stored.read().manual ?? null);
  const bench = $derived($data.bench ?? "template");
  const screen = $derived($data.screen ?? "home");
  const seg = $derived($data.seg ?? "templates");
  let lib = $state.raw({ templates: [], runs: [], contracts: [] });
  let readings = $state.raw([]);
  let pio = $state.raw(null);
  let traits = $state.raw([]);
  const selected = $derived($data.selected);
  const draft = $derived($data.draft);
  let draftReading = $state.raw(null);
  let measuring = $state(false);
  let busy = $state(false);
  let epoch = $state(0);
  let benched = $state(0);
  let progress = $state(0);

  const session = $derived(held.data?.session ?? null);
  const emitted = $derived(!session && (held.literals.length > 0 || (held.data?.knowables ?? []).length > 0));
  const implicit = $derived({
    kind: "quick",
    name: "set",
    legs: [{ name: (held.data?.set ?? []).map(describe).join(" · ") || "set", set: held.data?.set ?? [] }],
    at: 0,
    results: [],
    phase: "playing",
  });
  const live = $derived(session ?? implicit);
  const leg = $derived(live.legs[live.at] ?? null);


  const kindOf = (template) => {
    const axes = template?.axes ?? {};
    return [
      [].concat(axes.gameplay ?? "TYPE").map((entry) => entry.toLowerCase()).join("/"),
      [].concat(axes.prompt ?? "TEXT").includes("AUDIO") ? "audio" : null,
      axes.streak ? `×${axes.streak}` : null,
    ]
      .filter(Boolean)
      .join(" ");
  };

  const templateOf = (slug) => {
    const found = lib.templates.find((entry) => entry.slug === slug);
    return found ? { ...found, kind: kindOf(found) } : null;
  };

  const cards = $derived(lib.templates.map((template) => ({ ...template, kind: kindOf(template) })));
  const contractOf = (slug) => lib.contracts.find((entry) => entry.slug === slug) ?? null;

  const manualLine = $derived(manual ? [...(manual.set ?? []).map(describe), [].concat(manual.axes?.gameplay ?? types.DEFAULTS.gameplay).join("/").toLowerCase()].join(" · ") : "");

  const lineOf = (contract) => contract.note ?? readTerms(contract.terms ?? []);
  const tagOf = (reading) => {
    const open = reading.terms.find((term) => !term.met);
    return open ? `${bound(open, open.reading)} / ${bound(open)}` : "kept";
  };

  const contractsHome = $derived(
    readings.filter((reading) => contractOf(reading.slug)?.active !== false).map((reading) => {
      const contract = contractOf(reading.slug) ?? {};
      return {
        slug: reading.slug,
        name: reading.name,
        met: reading.met,
        terms: reading.terms,
        line: lineOf(contract),
        tag: tagOf(reading),
      };
    }),
  );

  const runsView = $derived(
    lib.runs.map((run) => ({
      slug: run.slug,
      name: run.name,
      builtin: Boolean(run.builtin),
      note: run.note,
      active: run.active !== false,
      legs: run.legs.map((slug) => {
        const found = templateOf(slug);
        return { name: found?.name ?? slug, kind: found?.kind ?? "", missing: !found };
      }),
    })),
  );

  const items = $derived(
    seg === "templates"
      ? cards.map((template) => ({ slug: template.slug, name: template.name, sub: template.note ?? (template.set ?? []).map(describe).join(" · "), meta: template.active === false ? "off" : template.builtin ? "built in" : template.kind, removable: !template.builtin, active: template.active !== false }))
      : seg === "runs"
        ? runsView.map((run) => ({ slug: run.slug, name: run.name, sub: run.note ?? (run.legs.map((entry) => entry.name).join(" · ") || "no legs yet"), meta: !run.active ? "off" : run.builtin ? "built in" : `${run.legs.length} legs`, removable: !run.builtin, active: run.active }))
        : lib.contracts.map((contract) => {
            const reading = readings.find((entry) => entry.slug === contract.slug);
            return { slug: contract.slug, name: contract.name, sub: lineOf(contract), meta: contract.active === false ? "off" : reading?.met ? "kept" : contract.builtin ? "built in" : "open", removable: !contract.builtin, active: contract.active !== false };
          }),
  );

  async function refresh() {
    const day = since();
    const [library, measured, fed] = await Promise.all([call("/library"), call("/measure", { since: day }), call("/pio")]);
    lib = library;
    readings = measured;
    pio = fed;
  }

  async function absorb(raw) {
    const fresh = (await terminal.client.runtime.entities.buffer.cast(raw)) ?? raw;
    held = { id: fresh.id ?? buffer.id, data: fresh.data ?? {}, literals: fold.items(fresh.literals) };
    buffer.data = held.data;
    return held;
  }

  let pending = null;

  const persist = () => {
    pending = null;
    terminal.client.runtime.entities.buffer
      .updateOne({ id: buffer.id }, { data: buffer.data })
      .catch(warn("updateOne"));
  };

  const hold = (patch) => {
    buffer.data = { ...buffer.data, ...patch };
    clearTimeout(pending);
  };

  const retain = (patch) => {
    hold(patch);
    persist();
  };

  const defer = (patch) => {
    hold(patch);
    pending = setTimeout(persist, KEEP_DEBOUNCE);
  };

  function aboard() {
    retain({ screen: "play" });
    epoch += 1;
  }

  const current = $derived(Boolean(session) || emitted);

  function enter() {
    if (session?.phase === "playing") {
      retain({ screen: "play" });
      epoch += 1;
    } else if (session?.phase === "done") retain({ screen: "done" });
    else if (emitted) aboard();
  }

  function go(id) {
    if (id === "run") return enter();
    retain({ tab: id, screen: id });
  }

  function back() {
    retain({ screen: tab });
  }

  function openContract(slug) {
    const found = contractOf(slug);
    if (!found) return;
    draftReading = readings.find((entry) => entry.slug === slug) ?? null;
    retain({ draft: found, screen: "contract" });
  }

  function openRun(slug) {
    if (lib.runs.some((entry) => entry.slug === slug)) stage({ kind: "run", ref: slug });
  }

  async function stage(input) {
    if (busy) return;
    busy = true;
    try {
      await absorb(await call("/stage", { buffer: buffer.id, since: since(), ...input }));
      retain({ screen: held.data.session?.phase === "done" ? "done" : "play" });
      epoch += 1;
      if (held.data.session?.phase === "done") refresh().catch(warn("refresh"));
    } catch (error) {
      warn("/stage")(error);
    } finally {
      busy = false;
    }
  }

  function openManual() {
    benched += 1;
    retain({
      selected: {
        name: "manual",
        builtin: true,
        set: manual?.set ?? [],
        axes: { ...types.DEFAULTS, ...(manual?.axes ?? {}) },
      },
      bench: "manual",
      screen: "template",
    });
  }

  function attempt(body) {
    if (bench === "manual") {
      manual = { set: body.set, axes: body.axes };
      stored.write({ manual });
    }
    stage({ kind: "quick", template: body });
  }

  async function ended(result) {
    const at = live.at;
    try {
      await absorb(await call("/advance", { buffer: buffer.id, at, result: { name: leg?.name ?? "set", ...result } }));
    } catch (error) {
      return warn("/advance")(error);
    }
    progress = 0;
    if (held.data.session?.phase === "done") {
      retain({ screen: "done" });
      refresh().catch(warn("refresh"));
    } else epoch += 1;
  }

  function again() {
    const done = held.data.session;
    if (!done) return back();
    if (done.kind === "quick" && !done.ref) return stage({ kind: "quick", template: { name: done.name, set: done.legs[0].set, axes: done.legs[0].axes } });
    stage({ kind: done.kind, ref: done.ref, stakes: done.stakes ?? [] });
  }

  async function keep(kind, body, slug) {
    const { slug: _slug, builtin, active, ...clean } = body;
    const kept = await call("/keep", { kind, body: clean, ...(slug ? { slug } : {}) });
    lib = await call("/library");
    return kept;
  }

  async function remove(slug) {
    await call("/drop", { slug }).catch(warn("/drop"));
    await refresh().catch(warn("refresh"));
  }

  function add() {
    if (seg === "templates") {
      benched += 1;
      retain({
        selected: { name: "new template", set: [], axes: { ...types.DEFAULTS } },
        bench: "template",
        screen: "template",
      });
      return;
    }
    if (seg === "runs") {
      retain({ draft: { name: "new run", legs: [] }, screen: "run" });
      return;
    }
    draftReading = null;
    retain({
      draft: { name: "new contract", terms: [{ measure: "updated", window: "day", value: 20 }] },
      screen: "contract",
    });
  }

  const SHELF = { template: "templates", run: "runs", contract: "contracts" };
  const isActive = (kind, slug) => lib[SHELF[kind]].find((entry) => entry.slug === slug)?.active !== false;

  async function activate(kind, slug, active) {
    lib = { ...lib, [SHELF[kind]]: lib[SHELF[kind]].map((entry) => (entry.slug === slug ? { ...entry, active } : entry)) };
    await call("/activate", { kind, slug, active }).catch(warn("/activate"));
    await refresh().catch(warn("refresh"));
  }

  function quick(slug) {
    quickly = false;
    if (cards.some((entry) => entry.slug === slug)) stage({ kind: "quick", ref: slug });
  }

  function edit(slug) {
    if (seg === "templates") {
      const found = lib.templates.find((entry) => entry.slug === slug);
      benched += 1;
      if (found) retain({ selected: found, bench: "template", screen: "template" });
      return;
    }
    if (seg === "contracts") return openContract(slug);
    const found = lib.runs.find((entry) => entry.slug === slug);
    if (!found) return;
    retain({ draft: found, screen: "run" });
  }

  let keepTimer = null;
  let measureTimer = null;
  let measured = 0;

  function revise(kind, body) {
    const slug = draft.slug;
    defer({ draft: { slug, ...body } });
    clearTimeout(keepTimer);
    if (slug)
      keepTimer = setTimeout(() => keep(kind, body, slug).catch(warn("/keep")), KEEP_DEBOUNCE);
    if (kind !== "contract") return;
    clearTimeout(measureTimer);
    measuring = true;
    const mine = ++measured;
    measureTimer = setTimeout(() => {
      call("/measure", { contract: body, since: since() })
        .then(([reading]) => mine === measured && (draftReading = reading))
        .catch(warn("/measure"))
        .finally(() => mine === measured && (measuring = false));
    }, MEASURE_DEBOUNCE);
  }

  async function save() {
    if (draft.slug) return leave();
    const kept = await keep(screen === "run" ? "run" : "contract", draft).catch(warn("/keep"));
    if (kept) await leave();
  }

  async function leave() {
    clearTimeout(keepTimer);
    if (draft.slug && !draft.builtin) {
      const { slug, builtin, ...body } = draft;
      await keep(screen === "run" ? "run" : "contract", body, slug).catch(warn("/keep"));
    }
    draftReading = null;
    await refresh().catch(warn("refresh"));
    retain({ draft: undefined, screen: tab });
  }


  function toggleSound() {
    sound = !sound;
    stored.write({ sound });
  }

  $effect(() => {
    buffer.mode.daemon.connection
      .call("/language", {})
      .then((pair) => {
        if (pair?.known || pair?.learning) language = pair;
      })
      .catch(warn("/language"));
  });

  onMount(() => {
    refresh().catch(warn("refresh"));
    call("/traits")
      .then((rows) => (traits = rows ?? []))
      .catch(warn("/traits"));
    if ($data.screen) return;
    if (session?.phase === "playing") retain({ screen: "play" });
    else if (session?.phase === "done") retain({ screen: "done" });
    else if (emitted) aboard();
  });
</script>

<ViewportLock />

<div class="dojo" bind:clientWidth={width}>
  {#if screen === "home" || screen === "control"}
    <div class="dj-scr">
      {#if screen === "home"}
        <Home {pio} runs={runsView.filter((run) => run.active)} contracts={contractsHome} manual={manualLine} onrun={openRun} oncontract={openContract} onmanual={openManual} />
      {:else}
        <Control
          {seg}
          {items}
          onseg={(id) => retain({ seg: id })}
          onopen={edit}
          onremove={remove}
          onadd={add} />
      {/if}
      <div class="dock">
        {#if screen === "home"}
          <button type="button" class="dj-b dj-ghost quick" onclick={() => (quickly = true)}>quick round <span aria-hidden="true">▴</span></button>
        {/if}
        <nav class="dj-tabs">
          {#each types.TABS as id (id)}
            <button type="button" class="dj-b dj-tab" class:on={tab === id} disabled={id === "run" && !current} onclick={() => go(id)}>{id}</button>
          {/each}
        </nav>
      </div>
    </div>
  {:else if screen === "template" && selected}
    {#key benched}
      <div class="dj-scr">
        <Template
          template={selected}
          manual={bench === "manual"}
          readonly={Boolean(selected.builtin) && bench !== "manual"}
          active={selected.slug && bench !== "manual" ? isActive("template", selected.slug) : null}
          onactive={(active) => activate("template", selected.slug, active)}
          {call}
          {traits}
          {labels}
          backName={tab}
          onkeep={(body, slug) => keep("template", body, slug)}
          ontry={attempt}
          onback={() => retain({ selected: undefined, screen: tab })} />
      </div>
    {/key}
  {:else if screen === "run" && draft}
    <div class="dj-scr">
      <Run
        run={draft}
        templates={cards}
        readonly={Boolean(draft.builtin)}
        active={isActive("run", draft.slug)}
        onactive={(active) => activate("run", draft.slug, active)}
        onchange={(body) => revise("run", body)}
        onsave={save}
        onback={leave} />
    </div>
  {:else if screen === "contract" && draft}
    <div class="dj-scr">
      <Terms
        contract={draft}
        reading={draftReading}
        {measuring}
        readonly={Boolean(draft.builtin)}
        active={isActive("contract", draft.slug)}
        onactive={(active) => activate("contract", draft.slug, active)}
        backName={tab}
        onsave={save}
        symbols={(input) => call("/symbols", input)}
        onchange={(body) => revise("contract", body)}
        onback={leave} />
    </div>
  {:else if screen === "play"}
    <div class="dj-scr playing">
      <div class="dots">
        {#each live.legs as entry, index (index)}
          <span class="dot" class:clean={live.results[index]?.clean} class:miss={live.results[index] && !live.results[index].clean} class:now={index === live.at}>
            {#if index === live.at}<span class="fill" style:width="{Math.round(progress * 100)}%"></span>{/if}
          </span>
        {/each}
      </div>
      {#key epoch}
        <Round
          {buffer}
          data={held.data}
          literals={held.literals}
          {files}
          {labels}
          {language}
          {sound}
          onsound={toggleSound}
          onquit={back}
          compact={tier === "narrow"}
          onend={ended}
          onkeep={(round) => {
            held = { ...held, data: { ...held.data, round } };
            buffer.data = { ...buffer.data, round };
          }}
          onprogress={(value) => (progress = value)} />
      {/key}
    </div>
  {:else if screen === "done" && session}
    <div class="dj-scr done"><Result {session} {pio} backName={tab} onback={back} onagain={again} /></div>
  {:else}
    <div class="dj-scr"><button type="button" class="dj-b dj-ghost" onclick={() => go("home")}>home</button></div>
  {/if}

  {#if quickly && screen === "home"}
    <Quick templates={cards.filter((template) => template.active !== false)} onpick={quick} onclose={() => (quickly = false)} />
  {/if}
</div>

<style>
  .dojo {
    position: relative;
    container-type: size;
    height: 100%;
    max-height: var(--viva-h, 100%);
    min-height: 0;
    overflow: hidden;
    background: var(--plane);
    color: var(--text-ink);
    font-family: var(--font-family-sans-text);
    font-size: var(--size-type-sm);
  }
  :global(.dojo :where(.dj-scr)) {
    height: 100%;
    width: 100%;
    box-sizing: border-box;
    padding: var(--size-space-lg);
    display: flex;
    flex-direction: column;
    gap: var(--size-space-lg);
    overflow-y: auto;
  }
  :global(.dojo :where(.dj-b)) {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    padding: 0;
    margin: 0;
    cursor: pointer;
    text-align: left;
  }
  :global(.dojo :where(.dj-b:disabled)) {
    cursor: default;
    opacity: var(--dim);
  }
  :global(.dojo :where(.dj-lb)) {
    font-family: var(--font-family-code);
    font-size: var(--size-type-2xs);
    text-transform: var(--shape-label-case);
    letter-spacing: var(--shape-label-track);
    color: var(--text-light);
  }
  :global(.dojo :where(.dj-mono)) {
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  :global(.dojo :where(.dj-h1)) {
    margin: 0;
    font-family: var(--font-family-sans-heading);
    font-weight: 600;
    font-size: var(--size-type-3xl);
    color: var(--text-strong);
  }
  :global(.dojo :where(.dj-name)) {
    width: 100%;
    box-sizing: border-box;
    padding: 0;
    border: 0;
    border-bottom: 1px dashed transparent;
    background: none;
  }
  :global(.dojo :where(.dj-name:focus)) {
    outline: none;
    border-bottom-color: var(--boundary-strong);
  }
  :global(.dojo :where(.dj-sub)) {
    font-size: var(--size-type-xs);
    color: var(--text-light);
  }
  :global(.dojo :where(.dj-row)) {
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--size-space-sm);
    padding: 14px var(--size-space-md);
    border-radius: var(--shape-radius-card);
  }
  :global(.dojo :where(.dj-chip)) {
    padding: 4px 10px;
    border-radius: var(--shape-radius-pill);
    background: var(--signal-primary-tint);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
    color: var(--signal-primary-ink);
    white-space: nowrap;
  }
  :global(.dojo :where(.dj-back)) {
    height: 44px;
    display: flex;
    align-items: center;
    font-size: var(--size-type-sm);
    color: var(--text-light);
  }
  :global(.dojo :where(.dj-cta)) {
    height: 56px;
    padding: 0 var(--size-space-xl);
    border-radius: var(--shape-radius-pill);
    background: var(--signal-primary);
    color: var(--signal-primary-on);
    font-family: var(--font-family-sans-heading);
    font-weight: 600;
    font-size: var(--size-type-lg);
    text-align: center;
  }
  :global(.dojo :where(.dj-ghost)) {
    min-height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--size-space-xs);
    border-radius: var(--shape-radius-pill);
    border: 1px solid var(--boundary-strong);
    color: var(--text-strong);
    font-size: var(--size-type-sm);
    text-align: center;
  }
  :global(.dojo :where(.dj-dash)) {
    width: 100%;
    min-height: 48px;
    flex: none;
    border-radius: var(--shape-radius-card);
    border: 1px dashed var(--boundary-strong);
    color: var(--text-light);
    text-align: center;
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  :global(.dojo :where(.dj-tabs)) {
    flex: none;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    background: var(--plane-sunk);
    border-radius: var(--shape-radius-pill);
  }
  :global(.dojo :where(.dj-tab)) {
    height: 44px;
    border-radius: var(--shape-radius-pill);
    text-align: center;
    font-size: var(--size-type-sm);
    color: var(--text-light);
  }
  :global(.dojo :where(.dj-tab.on)) {
    background: var(--plane);
    color: var(--text-strong);
    font-weight: 600;
    box-shadow: var(--shape-lift);
  }
  :global(.dojo :where(.dj-term)) {
    display: flex;
    justify-content: space-between;
    gap: var(--size-space-sm);
    padding: var(--size-space-sm) 0;
    border-bottom: 1px solid var(--divider);
    font-size: var(--size-type-sm);
  }
  :global(.dojo :where(.dj-field)),
  :global(.dojo :where(.dj-select)) {
    height: 36px;
    box-sizing: border-box;
    padding: 0 10px;
    border-radius: var(--shape-radius-field);
    border: 1px solid var(--boundary);
    background: var(--control-field);
    color: var(--text-strong);
    font-family: var(--font-family-code);
    font-size: var(--size-type-xs);
  }
  :global(.dojo :where(.dj-pill)) {
    height: 36px;
    padding: 0 14px;
    flex: none;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
    color: var(--text-light);
    font-size: var(--size-type-xs);
    text-align: center;
    white-space: nowrap;
  }
  :global(.dojo :where(.dj-pill.on)) {
    background: var(--signal-primary-tint);
    color: var(--signal-primary-ink);
    box-shadow: inset 0 0 0 2px var(--signal-primary);
    font-weight: 600;
  }
  :global(.dojo :where(.dj-pills)) {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  :global(.dojo :where(.dj-card)) {
    display: flex;
    flex-direction: column;
    gap: var(--size-space-sm);
    padding: var(--size-space-md);
    background: var(--plane-sunk);
    border-radius: var(--shape-radius-card);
  }
  :global(.dojo :where(.dj-big)) {
    font-family: var(--font-family-sans-heading);
    font-weight: 600;
    font-size: var(--size-type-3xl);
    line-height: 1;
    color: var(--text-strong);
  }
  :global(.dojo :where(.dj-scr) > *) {
    flex-shrink: 0;
  }
  .playing {
    gap: var(--size-space-sm);
  }
  .dots {
    display: flex;
    gap: 6px;
  }
  .dot {
    position: relative;
    flex: 1;
    height: 6px;
    overflow: hidden;
    border-radius: var(--shape-radius-pill);
    background: var(--plane-sunk);
  }
  .dot.now {
    background: var(--signal-primary-tint);
  }
  .dot.clean {
    background: var(--signal-primary);
  }
  .dot.miss {
    background: var(--signal-caution);
  }
  .dot .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--signal-primary);
    transition: width 200ms;
  }
  .dojo :global(.dj-scr) {
    isolation: isolate;
  }
  .dock {
    display: contents;
  }
  nav.dj-tabs {
    position: sticky;
    bottom: 0;
    z-index: 2;
    margin-top: auto;
    box-shadow: 0 var(--size-space-lg) 0 var(--size-space-lg) var(--plane);
  }
  .quick {
    position: sticky;
    bottom: calc(52px + var(--size-space-xs));
    z-index: 3;
    margin-top: auto;
    margin-bottom: calc(var(--size-space-xs) - var(--size-space-lg));
    background: var(--plane);
    box-shadow:
      0 0 0 var(--size-space-xs) var(--plane),
      calc(-1 * var(--size-space-md)) 0 0 var(--size-space-xs) var(--plane),
      var(--size-space-md) 0 0 var(--size-space-xs) var(--plane);
  }
  .quick + nav {
    margin-top: 0;
  }
  :global(.dojo :where(.dj-group)) {
    display: contents;
  }
  :global(.dojo :where(.dj-group) > *) {
    flex-shrink: 0;
  }
  @container (min-width: 900px) {
    :global(.dojo :where(.dj-scr)) {
      display: grid;
      grid-template-columns: repeat(12, minmax(0, 1fr));
      align-content: start;
      column-gap: var(--size-space-xl);
      padding: var(--size-space-xl);
    }
    :global(.dojo :where(.dj-scr) > *) {
      grid-column: 1 / -1;
    }
    :global(.dojo :where(.dj-scr) > .dj-lead) {
      grid-column: 1 / span 5;
    }
    :global(.dojo :where(.dj-scr) > .dj-rest) {
      grid-column: 6 / -1;
    }
    :global(.dojo :where(.dj-group)) {
      display: flex;
      flex-direction: column;
      gap: var(--size-space-lg);
      min-width: 0;
      align-self: start;
    }
    .playing,
    .done {
      display: flex;
    }
    :global(.dojo .dj-scr:has(.dj-dock)) {
      padding-bottom: calc(34px + 2 * var(--size-space-sm) + var(--size-space-lg));
    }
    :global(.dojo .dj-scr .dj-dock) {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 2;
      margin: 0;
      padding: var(--size-space-sm) var(--size-space-xl);
      background: var(--plane);
      border-top: 1px solid var(--divider);
    }
    :global(.dojo .dj-scr .dj-dock > .dj-b.dj-cta) {
      height: 34px;
      min-width: 144px;
      padding: 0 var(--size-space-lg);
      font-size: var(--size-type-sm);
    }
    :global(.dojo .dj-scr .dj-dock > .dj-b.dj-ghost) {
      height: 34px;
      min-height: 34px;
    }
    .dj-scr:has(.dock) {
      padding-bottom: calc(52px + 2 * var(--size-space-md) + var(--size-space-lg));
    }
    .dock {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: var(--size-space-md);
      padding: var(--size-space-md) var(--size-space-xl);
      background: var(--plane);
      border-top: 1px solid var(--divider);
    }
    nav.dj-tabs {
      position: static;
      order: -1;
      flex: 0 1 60%;
      margin-top: 0;
      box-shadow: none;
    }
    .quick {
      position: static;
      flex: 1;
      height: 52px;
      margin: 0;
      box-shadow: none;
    }
  }
</style>
