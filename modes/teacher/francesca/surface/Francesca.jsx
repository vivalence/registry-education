import { createSignal, from, Match, onCleanup, Show, Switch } from "solid-js";
import { render } from "solid-js/web";
import { Minds } from "./Minds.jsx";
import sheet from "./francesca.css";

export const clocked = (milliseconds) =>
  [Math.floor(milliseconds / 60000), String(Math.floor(milliseconds / 1000) % 60).padStart(2, "0")]
    .join(":");

export const Francesca = (props) => {
  const voice = from(props.terminal.client.app.bridge.$call);
  const paused = from(props.terminal.client.app.box.device.microphone.$paused);
  const [phase, setPhase] = createSignal("idle");
  const [now, setNow] = createSignal(Date.now());
  const [lasted, setLasted] = createSignal(0);
  const [fault, setFault] = createSignal(null);
  const clock = setInterval(() => setNow(Date.now()), 250);

  onCleanup(() => {
    clearInterval(clock);
    if (voice() !== null) props.terminal.repl.dispatch("/call/end");
  });

  const elapsed = () => clocked(Math.max(0, now() - voice().since));

  const start = async () => {
    const since = Date.now();
    setFault(null);
    setPhase("live");
    try {
      await props.terminal.repl.dispatch("/call");
    } catch (error) {
      setFault(error.message);
    } finally {
      setLasted(Date.now() - since);
      setPhase("ended");
    }
  };

  return (
    <div class="francesca" data-phase={phase()}>
      <section class="stage">
        <div
          class="avatar"
          data-voice={voice() === null ? phase() : voice().state}
          classList={{ muted: paused() }}>
          <span>F</span>
        </div>
        <h1>Francesca</h1>
        <p class="voice">
          <Switch fallback="ready when you are">
            <Match when={phase() === "live" && voice() === null}>connecting…</Match>
            <Match when={voice() !== null && paused()}>
              {`muted · she hears nothing · ${elapsed()}`}
            </Match>
            <Match when={voice() !== null}>{`${voice().state} · ${elapsed()}`}</Match>
            <Match when={phase() === "ended"}>{`call ended · ${clocked(lasted())}`}</Match>
          </Switch>
        </p>
        <Show when={fault() !== null}>
          <p class="fault">{fault()}</p>
        </Show>
        <Show
          when={voice() !== null}
          fallback={
            <>
              <div class="controls">
                <button
                  class="call"
                  aria-label={phase() === "ended" ? "call again" : "call"}
                  disabled={phase() === "live"}
                  onClick={start}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5-2.5l5 2v4
                         a2 2 0 0 1-2 2a16 16 0 0 1-15-15a2 2 0 0 1 2-2"
                    />
                  </svg>
                </button>
              </div>
            </>
          }>
          <div class="controls">
            <button
              classList={{ on: paused() }}
              aria-label={paused() ? "unmute" : "mute"}
              aria-pressed={paused()}
              onClick={() => props.terminal.repl.dispatch(paused() ? "/mic on" : "/mic mute")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z" />
                <path d="M5 10a7 7 0 0 0 14 0" />
                <path d="M12 17v4M8 21h8" />
                <Show when={paused()}>
                  <path d="M3 3l18 18" />
                </Show>
              </svg>
            </button>
            <button
              class="end"
              aria-label="end call"
              onClick={() => props.terminal.repl.dispatch("/call/end")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5-2.5l5 2v4
                     a2 2 0 0 1-2 2a16 16 0 0 1-15-15a2 2 0 0 1 2-2"
                />
              </svg>
            </button>
          </div>
        </Show>
      </section>
      <footer class="dock">
        <Show when={voice() === null && phase() !== "live"}>
          <Minds terminal={props.terminal} buffer={props.buffer} />
        </Show>
      </footer>
    </div>
  );
};

export default (element, props) => {
  const shadow = element.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = sheet;
  shadow.append(style);
  const dispose = render(() => <Francesca {...props} />, shadow);
  return { destroy: dispose };
};
