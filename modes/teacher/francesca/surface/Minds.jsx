import { createSignal, For, Show } from "solid-js";
import { belt, traits } from "@vivalence/typology";

export const FACULTIES = [
  { key: "hear", query: { type: "verbatim", via: "stream" } },
  { key: "speak", query: { type: "speech", via: "stream", tier: "fast" } },
  { key: "actor", query: { type: "dialogue", via: "stream" }, effort: "none" },
  { key: "director", query: { type: "dialogue", via: "stream" }, effort: "low" },
  { key: "polish", query: { type: "dialogue", via: "render", tier: "fast" }, effort: "none" },
];

export const Minds = (props) => {
  const host =
    props.buffer.mode.daemon === null ? props.terminal.client.runtime : props.buffer.mode.daemon;
  const [held, setHeld] = createSignal(props.terminal.thread.trait.CONVERSATIONAL);

  const resolved = (faculty) =>
    host.cortex.findOne({
      ...faculty.query,
      ...belt.object.pluck(held()[faculty.key], ["provider", "id", "tier", "tune"]),
    });

  const offered = (faculty) =>
    host.cortex
      .find(faculty.query)
      .filter(
        (model) =>
          !("effort" in faculty) || (model.thinking ?? ["none"]).includes(faculty.effort),
      );

  const pace = () => held().speak.settings?.speed ?? 1;

  const hold = async (key, patch) => {
    const CONVERSATIONAL = { ...held(), [key]: { ...held()[key], ...patch } };
    await props.terminal.client.runtime.entities.thread.updateOne(
      { id: props.terminal.thread.id },
      traits.patch(props.terminal.thread, { CONVERSATIONAL }),
    );
    setHeld(CONVERSATIONAL);
  };

  const pin = (key, value) => {
    const [provider, ...id] = value.split(" ");
    return hold(key, value === "" ? { provider: null, id: null } : { provider, id: id.join(" ") });
  };

  return (
    <details class="minds">
      <summary>models</summary>
      <For each={FACULTIES}>
        {(faculty) => (
          <div class="mind">
            <label>
              <span>{faculty.key}</span>
              <select onChange={(event) => pin(faculty.key, event.currentTarget.value)}>
                <option value="" selected={!held()[faculty.key].id}>
                  {`${resolved(faculty).id} · ${resolved(faculty).provider} · by tier`}
                </option>
                <For each={offered(faculty)}>
                  {(model) => (
                    <option
                      value={`${model.provider} ${model.id}`}
                      selected={
                        held()[faculty.key].provider === model.provider &&
                        held()[faculty.key].id === model.id
                      }>
                      {`${model.id} · ${model.provider}`}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <Show when={faculty.key === "speak"}>
              <label class="set">
                <span>{`speed · ${pace()}`}</span>
                <input
                  type="range"
                  min="0.7"
                  max="1.2"
                  step="0.05"
                  value={pace()}
                  onChange={(event) =>
                    hold("speak", {
                      settings: {
                        ...held().speak.settings,
                        speed: Number(event.currentTarget.value),
                      },
                    })
                  }
                />
              </label>
            </Show>
            <Show when={faculty.key === "actor"}>
              <label class="set">
                <span>window</span>
                <input
                  type="number"
                  min="2"
                  max="200"
                  value={held().actor.window}
                  onChange={(event) => hold("actor", { window: Number(event.currentTarget.value) })}
                />
              </label>
            </Show>
            <Show when={faculty.key === "polish"}>
              <label class="set">
                <span>engaged</span>
                <input
                  type="checkbox"
                  checked={held().polish.engaged}
                  onChange={(event) => hold("polish", { engaged: event.currentTarget.checked })}
                />
              </label>
            </Show>
          </div>
        )}
      </For>
    </details>
  );
};
