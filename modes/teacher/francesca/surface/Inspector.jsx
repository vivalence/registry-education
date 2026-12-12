import {
  createEffect,
  createMemo,
  createSignal,
  For,
  from,
  Match,
  onMount,
  Show,
  Switch,
} from "solid-js";
import { Dynamic, render } from "solid-js/web";
import { Minds } from "./Minds.jsx";
import sheet from "./inspector.css";
import { poured, shown } from "./folds.js";

export const PANES = ["thread", "actor", "director", "packets"];

export const SIZES = { thread: 1, actor: 1, director: 1, packets: 1 };

export const NAMES = {
  thread: { user: "you", assistant: "francesca" },
  actor: { user: "learner", assistant: "actor", system: "direction" },
  director: { user: "conversation", assistant: "director" },
};

export const ROLED = [
  [(turn) => turn.parts.some((part) => part.type === "tool_result"), () => "tools"],
  [() => true, (turn, names) => NAMES[names][turn.role]],
];

export const WRITES = {
  francesca_direction: { tag: "direction", told: "direction → the actor" },
  post_to_main_thread: { tag: "post", told: "post → the thread" },
};

export const ENVELOPE = /^<([a-z]+)([^>]*)>\n([\s\S]*)\n<\/\1>$/;

export const HIDDEN = {
  deltas: (packet) => packet.event === "/part/delta",
};

export const TOLD = [
  [(packet) => packet.event === "/turn/open", (packet) => packet.turn.role],
  [
    (packet) => packet.event === "/turn/full",
    (packet) => `${packet.turn.role} · ${packet.turn.parts.map((part) => part.type).join(" ")}`,
  ],
  [
    (packet) => packet.event === "/part/open" && packet.part.type === "tool_use",
    (packet) => packet.part.name,
  ],
  [(packet) => packet.event === "/part/open", (packet) => packet.part.type],
  [(packet) => packet.event === "/part/delta", (packet) => packet.part.text],
  [(packet) => packet.event === "/turn/close", (packet) => packet.turn.meta?.state],
  [(packet) => packet.event === "/response/close", (packet) => packet.response.meta.state],
  [() => true, () => ""],
];

export const moved = (panes, dragged, onto) =>
  panes.filter((name) => name !== dragged).toSpliced(panes.indexOf(onto), 0, dragged);

export const shifted = (panes, name, by) =>
  moved(panes, name, panes[Math.max(0, Math.min(panes.length - 1, panes.indexOf(name) + by))]);

export const SIDES = [
  [(panes, dragged, onto) => dragged === onto, () => null],
  [(panes, dragged) => !panes.includes(dragged), () => "before"],
  [(panes, dragged, onto) => panes.indexOf(dragged) > panes.indexOf(onto), () => "before"],
  [() => true, () => "after"],
];

export const Inspector = (props) => {
  const held = props.buffer.mode.conversation;
  const entities = props.terminal.client.runtime.entities;
  const voice = from(props.terminal.client.app.bridge.$call);
  const paused = from(props.terminal.client.app.box.device.microphone.$paused);
  const conversed = from(props.terminal.thread.$conversed);
  const stored = from(props.buffer.$data);
  const kept = createMemo(() => ({ panes: PANES, sizes: SIZES, ...stored() }));
  const [pair, setPair] = createSignal(null);
  const [phase, setPhase] = createSignal("idle");
  const [history, setHistory] = createSignal({ thread: [], actor: [], director: [] });
  const [posted, setPosted] = createSignal(null);
  const [actor, setActor] = createSignal(null);
  const [director, setDirector] = createSignal(null);
  const [contexts, setContexts] = createSignal(null);
  const [packets, setPackets] = createSignal([]);
  const [sent, setSent] = createSignal(false);
  const [docked, setDocked] = createSignal(false);
  const [showing, setShowing] = createSignal({ deltas: false });
  const [dragged, setDragged] = createSignal(null);
  const [over, setOver] = createSignal(null);
  const [solo, setSolo] = createSignal(null);
  const [sizing, setSizing] = createSignal({});
  let root;
  let opened = 0;

  const logged = (stream, packet) =>
    setPackets((log) => [...log, { stream, at: performance.now() - opened, packet }]);

  const read = async (made) => ({
    actor: await held.actor.hallucination({ thread: made.thread.id }),
    director: await held.director.hallucination({ thread: made.thread.id }),
  });

  const chained = (thread) =>
    entities.turn.find({ thread: thread.id }, { orderBy: { createdAt: "ASC" } });

  const watching = async (name, thread, pour) => {
    for await (const packet of held.thread.stream({ thread: thread.id })) {
      pour((transcript) => poured(transcript, packet));
      logged(name, packet);
    }
  };

  const seat = async (made) => {
    setPosted(null);
    setActor(null);
    setDirector(null);
    watching("thread", made.thread, setPosted);
    watching("actor", made.actorThread, setActor);
    watching("director", made.directorThread, setDirector);
    setHistory({
      thread: await chained(made.thread),
      actor: await chained(made.actorThread),
      director: await chained(made.directorThread),
    });
    setPair(made);
    setPhase("open");
    setContexts(await read(made));
  };

  const open = async () => {
    opened = performance.now();
    setPackets([]);
    await seat(await held.open({ thread: props.terminal.thread.id }));
  };

  onMount(async () => {
    const children = await entities.thread.find(
      { parent: props.terminal.thread.id },
      { orderBy: { createdAt: "ASC" } },
    );
    const directorThread = children.findLast((child) => child.traits.includes("DIRECTED"));
    if (directorThread === undefined) return;
    await seat({
      thread: { id: props.terminal.thread.id },
      actorThread: children.find((child) => child.id === directorThread.trait.DIRECTED.actor),
      directorThread,
    });
  });

  const dial = async () => {
    setPhase("live");
    try {
      await props.terminal.repl.dispatch("/call");
    } finally {
      setPhase("ended");
    }
  };

  const sending = async () => {
    setContexts(await read(pair()));
    setSent(true);
  };

  const arranged = (panes) =>
    props.terminal.client.runtime.entities.buffer.updateOne(
      { id: props.buffer.id },
      { data: { ...stored(), panes } },
    );

  const alone = () => (kept().panes.includes(solo()) ? solo() : null);

  const sized = () => ({ ...SIZES, ...kept().sizes, ...sizing() });

  const edged = (event) => {
    const edge = event.currentTarget;
    const [left, right] = [edge.parentElement, edge.parentElement.nextElementSibling];
    const [here, next] = [left.dataset.pane, right.dataset.pane];
    const [wide, both] = [left.offsetWidth, left.offsetWidth + right.offsetWidth];
    const grown = sized()[here] + sized()[next];
    const from = event.clientX;
    edge.setPointerCapture(event.pointerId);
    edge.onpointermove = (moving) => {
      const share = Math.max(0.1, Math.min(0.9, (wide + moving.clientX - from) / both));
      setSizing({ [here]: grown * share, [next]: grown * (1 - share) });
    };
    edge.onpointerup = async () => {
      edge.onpointermove = null;
      edge.onpointerup = null;
      await props.terminal.client.runtime.entities.buffer.updateOne(
        { id: props.buffer.id },
        { data: { ...stored(), sizes: sized() } },
      );
      setSizing({});
    };
  };

  const shut = () => PANES.filter((name) => !kept().panes.includes(name));

  const reopened = async (name) => {
    await arranged([...kept().panes, name]);
    root
      .querySelector(`.column[data-pane="${name}"]`)
      .scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  };

  const side = (name) => {
    if (dragged() === null || over() !== name) return null;
    return SIDES.find(([matches]) => matches(kept().panes, dragged(), name))[1]();
  };

  const COUNTED = {
    thread: () => history().thread.length + shown(posted()).length,
    actor: () => history().actor.length + shown(actor()).length,
    director: () => history().director.length + shown(director()).length,
    packets: () => packets().length,
  };

  const grabbed = (name) => ({
    draggable: "true",
    onDragStart: (event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", name);
      setDragged(name);
    },
    onDragEnd: () => {
      setDragged(null);
      setOver(null);
    },
  });

  const landed = (name) => ({
    onDragOver: (event) => {
      event.preventDefault();
      setOver(name);
    },
    onDrop: (event) => {
      event.preventDefault();
      arranged(moved(kept().panes, dragged(), name));
    },
  });

  const listed = () =>
    packets().filter((entry) =>
      Object.entries(HIDDEN).every(([name, hides]) => showing()[name] || !hides(entry.packet)),
    );

  createEffect(() => {
    packets();
    history();
    sent();
    docked();
    contexts();
    queueMicrotask(() => {
      for (const element of root.querySelectorAll(".scroll:not([data-held])"))
        element.scrollTop = element.scrollHeight;
    });
  });

  const Part = (given) => (
    <Switch
      fallback={
        <details class="part raw">
          <summary>{given.part.type}</summary>
          <pre>{JSON.stringify(given.part, null, 2)}</pre>
        </details>
      }>
      <Match when={given.part.type === "text" && ENVELOPE.exec(given.part.text)}>
        {(enclosed) => (
          <div class="part envelope" data-tag={enclosed()[1]}>
            <span class="tag">{`${enclosed()[1]}${enclosed()[2]}`}</span>
            <p>{enclosed()[3]}</p>
          </div>
        )}
      </Match>
      <Match when={given.part.type === "text"}>
        <p class="part text">{given.part.text}</p>
      </Match>
      <Match when={given.part.type === "tool_use" && given.part.name in WRITES}>
        <div class="part envelope" data-tag={WRITES[given.part.name].tag}>
          <span class="tag">{WRITES[given.part.name].told}</span>
          <p>{given.part.input.text}</p>
        </div>
      </Match>
      <Match when={given.part.type === "tool_use"}>
        <details class="part tool">
          <summary>
            <code>{given.part.name}</code>
          </summary>
          <pre>{JSON.stringify(given.part.input, null, 2)}</pre>
        </details>
      </Match>
      <Match when={given.part.type === "tool_result" && "message" in given.part.product}>
        <details class="part result">
          <summary>{`→ ${given.part.product.message}`}</summary>
          <pre>{JSON.stringify(given.part.product, null, 2)}</pre>
        </details>
      </Match>
      <Match when={given.part.type === "tool_result"}>
        <p class="part result quiet">→ nothing returned</p>
      </Match>
    </Switch>
  );

  const Turn = (given) => (
    <article class="turn" data-role={given.turn.role} data-state={given.turn.meta?.state}>
      <header>
        <span class="role">
          {ROLED.find(([matches]) => matches(given.turn))[1](given.turn, given.names)}
        </span>
        <Show when={given.turn.meta?.state === "interrupted"}>
          <span class="cut">cut</span>
        </Show>
        <Show when={"createdAt" in given.turn}>
          <time>{given.turn.createdAt.slice(11, 23)}</time>
        </Show>
      </header>
      <For each={given.turn.parts}>{(part) => <Part part={part} />}</For>
    </article>
  );

  const Wearing = (given) => (
    <details class="fold">
      <summary>{`wears ${given.thread.traits.join(" · ")}`}</summary>
      <pre>{JSON.stringify(given.thread.trait, null, 2)}</pre>
    </details>
  );

  const System = (given) => (
    <details class="fold">
      <summary>{`system · ${Object.keys(given.system).length} sections`}</summary>
      <For each={Object.entries(given.system)}>
        {([nature, text]) => (
          <details class="fold inner">
            <summary>{nature}</summary>
            <pre>{text}</pre>
          </details>
        )}
      </For>
    </details>
  );

  const Column = (given) => (
    <section
      class="column"
      data-pane={given.name}
      data-side={side(given.name)}
      style={{ "flex-grow": Math.max(1, 100 * sized()[given.name]) }}
      classList={{
        dragged: dragged() === given.name,
        away: alone() !== null && alone() !== given.name,
      }}
      {...landed(given.name)}>
      {given.children}
      <span class="edge" title="drag to resize" onPointerDown={edged} />
    </section>
  );

  const Head = (given) => (
    <header
      class="head"
      title="drag to move · double-click to show alone"
      {...grabbed(given.name)}
      onDblClick={(event) => {
        if (event.target.closest("button") !== null) return;
        setSolo(alone() === given.name ? null : given.name);
      }}>
      <span class="grip">⠿</span>
      <h2>{given.name}</h2>
      {given.children}
      <span class="arrange">
        <button
          title="move left"
          disabled={kept().panes.indexOf(given.name) === 0}
          onClick={() => arranged(shifted(kept().panes, given.name, -1))}>
          ‹
        </button>
        <button
          title="move right"
          disabled={kept().panes.indexOf(given.name) === kept().panes.length - 1}
          onClick={() => arranged(shifted(kept().panes, given.name, 1))}>
          ›
        </button>
        <button
          title="close this panel"
          onClick={() => arranged(kept().panes.filter((name) => name !== given.name))}>
          ×
        </button>
      </span>
    </header>
  );

  const Scroll = (given) => {
    let top = 0;
    return (
      <div
        class="scroll"
        onScroll={(event) => {
          const element = event.currentTarget;
          const away = element.scrollHeight - element.scrollTop - element.clientHeight;
          if (away <= 24) element.removeAttribute("data-held");
          if (away > 24 && element.scrollTop < top) element.setAttribute("data-held", "");
          top = element.scrollTop;
        }}>
        {given.children}
        <button
          class="latest"
          onClick={(event) => {
            const element = event.currentTarget.parentElement;
            element.scrollTop = element.scrollHeight;
          }}>
          ↓ latest
        </button>
      </div>
    );
  };

  const PANELS = {
    thread: () => (
      <Column name="thread">
        <Head name="thread">
          <code>{pair().thread.id.slice(-6)}</code>
          <button classList={{ on: !docked() }} onClick={() => setDocked(false)}>stored</button>
          <button classList={{ on: docked() }} onClick={() => setDocked(true)}>as shown</button>
        </Head>
        <p class="note">
          The chat. A call writes here only what the director posts; the dock folds the call's
          spoken turns in.
        </p>
        <Scroll>
          <Show
            when={docked()}
            fallback={
              <For each={[...history().thread, ...shown(posted())]}>
                {(turn) => <Turn turn={turn} names="thread" />}
              </For>
            }>
            <For each={conversed()}>{(turn) => <Turn turn={turn} names="thread" />}</For>
          </Show>
        </Scroll>
      </Column>
    ),
    actor: () => (
      <Column name="actor">
        <Head name="actor">
          <code>{pair().actorThread.id.slice(-6)}</code>
          <button classList={{ on: !sent() }} onClick={() => setSent(false)}>said</button>
          <button classList={{ on: sent() }} onClick={sending}>as sent</button>
        </Head>
        <Wearing thread={pair().actorThread} />
        <Show when={contexts() !== null}>
          <System system={contexts().actor.system} />
          <p class="note">
            {[
              contexts().actor.policy.id,
              contexts().actor.policy.provider,
              `window ${props.terminal.thread.trait.CONVERSATIONAL.actor.window}`,
              "no tools",
            ].join(" · ")}
          </p>
        </Show>
        <Scroll>
          <Show
            when={sent() && contexts() !== null}
            fallback={
              <For each={[...history().actor, ...shown(actor())]}>
                {(turn) => <Turn turn={turn} names="actor" />}
              </For>
            }>
            <For each={contexts().actor.turns}>
              {(turn) => <Turn turn={turn} names="actor" />}
            </For>
          </Show>
        </Scroll>
      </Column>
    ),
    director: () => (
      <Column name="director">
        <Head name="director">
          <code>{pair().directorThread.id.slice(-6)}</code>
        </Head>
        <Wearing thread={pair().directorThread} />
        <Show when={contexts() !== null}>
          <System system={contexts().director.system} />
          <details class="fold">
            <summary>{`tools · ${Object.keys(contexts().director.tools).length}`}</summary>
            <For each={Object.entries(contexts().director.tools)}>
              {([name, tool]) => (
                <p class="tool-entry">
                  <code>{name}</code>
                  <span>{tool.valence}</span>
                </p>
              )}
            </For>
          </details>
          <p class="note">
            {[
              props.terminal.thread.trait.HARNESSED.tier,
              props.terminal.thread.trait.HARNESSED.provider,
              `${props.terminal.thread.trait.HARNESSED.rounds} rounds`,
              "the harness adds this thread's own primer and tools",
            ].join(" · ")}
          </p>
        </Show>
        <Scroll>
          <For each={[...history().director, ...shown(director())]}>
            {(turn) => <Turn turn={turn} names="director" />}
          </For>
        </Scroll>
      </Column>
    ),
    packets: () => (
      <Column name="packets">
        <Head name="packets">
          <span class="count">{`${listed().length} of ${packets().length}`}</span>
          <For each={Object.keys(HIDDEN)}>
            {(name) => (
              <button
                classList={{ on: showing()[name] }}
                onClick={() => setShowing((now) => ({ ...now, [name]: !now[name] }))}>
                {name}
              </button>
            )}
          </For>
        </Head>
        <p class="note">
          Every packet of the three threads, as its watcher receives it.
        </p>
        <Scroll>
          <For each={listed()}>
            {(entry) => (
              <details class="packet" data-stream={entry.stream}>
                <summary>
                  <time>{(entry.at / 1000).toFixed(2)}</time>
                  <span class="stream">{entry.stream}</span>
                  <code>{entry.packet.event}</code>
                  <span class="told">
                    {TOLD.find(([tells]) => tells(entry.packet))[1](entry.packet)}
                  </span>
                </summary>
                <pre>{JSON.stringify(entry.packet, null, 2)}</pre>
              </details>
            )}
          </For>
        </Scroll>
      </Column>
    ),
  };

  return (
    <div class="inspector" ref={root}>
      <header class="bar">
        <h1>conversation</h1>
        <Minds terminal={props.terminal} buffer={props.buffer} />
        <span
          class="phase"
          data-phase={voice() === null ? phase() : voice().state}
          classList={{ muted: paused() }}>
          {voice() === null ? phase() : voice().state}
        </span>
        <button disabled={voice() !== null} onClick={open}>
          {phase() === "idle" ? "open" : "open anew"}
        </button>
        <button disabled={phase() !== "open"} onClick={dial}>call</button>
        <Show when={voice() !== null}>
          <button
            classList={{ on: paused() }}
            aria-pressed={paused()}
            onClick={() => props.terminal.repl.dispatch(paused() ? "/mic on" : "/mic mute")}>
            {paused() ? "unmute" : "mute"}
          </button>
          <button class="end" onClick={() => props.terminal.repl.dispatch("/call/end")}>end</button>
        </Show>
      </header>

      <nav class="panes">
        <For each={kept().panes}>
          {(name) => (
            <button
              class="chip on"
              classList={{ away: alone() !== null && alone() !== name }}
              aria-pressed="true"
              title="close · drag to move · while one is alone, show this one"
              data-side={side(name)}
              {...grabbed(name)}
              {...landed(name)}
              onClick={() => {
                if (alone() === null) return arranged(kept().panes.filter((open) => open !== name));
                setSolo(alone() === name ? null : name);
              }}>
              {name}
              <span class="count">{COUNTED[name]()}</span>
            </button>
          )}
        </For>
        <For each={shut()}>
          {(name) => (
            <button
              class="chip"
              aria-pressed="false"
              title="open · drag onto a panel to place it"
              {...grabbed(name)}
              onClick={() => reopened(name)}>
              {name}
              <span class="count">{COUNTED[name]()}</span>
            </button>
          )}
        </For>
      </nav>

      <Show
        when={pair() !== null}
        fallback={
          <div class="empty">
            <p>No conversation is open on this thread.</p>
            <p class="muted">
              Open makes the pair: an actor thread and a director thread, both children of this
              thread. The director's opening round starts with the call.
            </p>
          </div>
        }>
        <Show
          when={kept().panes.length > 0}
          fallback={
            <div class="empty">
              <p>Every panel is closed.</p>
              <p class="muted">A name above opens its panel.</p>
            </div>
          }>
          <main class="columns" classList={{ alone: alone() !== null }}>
            <For each={kept().panes}>{(name) => <Dynamic component={PANELS[name]} />}</For>
          </main>
        </Show>
      </Show>
    </div>
  );
};

export default (element, props) => {
  const shadow = element.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = sheet;
  shadow.append(style);
  const dispose = render(() => <Inspector {...props} />, shadow);
  return { destroy: dispose };
};
