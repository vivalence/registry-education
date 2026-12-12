<script>
  import { onMount } from "svelte";
  import { painter } from "../paint.js";
  import { dragged } from "../play.js";

  const { game, focus, inset, onpoint, onhold, onlet } = $props();

  const GLIDE = 120;
  const SETTLE = 180;
  const ACROSS = 9;
  const TILE = {
    least: 30,
    most: 96,
  };

  let host;
  let canvas;
  let view = null;
  let pressed = null;
  let tapped = null;
  let stick = $state(null);

  const down = (event) => {
    if (!event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed = {
      x: event.clientX,
      y: event.clientY,
      way: null,
    };
  };

  const move = (event) => {
    if (pressed === null) return;
    const way = dragged(event.clientX - pressed.x, event.clientY - pressed.y);
    if (way === null || way === pressed.way) return;
    pressed.way = way;
    stick = {
      x: pressed.x,
      y: pressed.y,
      way,
    };
    onhold(way);
  };

  const up = (event) => {
    if (pressed === null) return;
    const held = pressed;
    pressed = null;
    stick = null;
    if (held.way !== null) return onlet();
    if (view === null) return;
    const box = canvas.getBoundingClientRect();
    const ratio = canvas.width / box.width;
    const cell = {
      x: Math.floor(((event.clientX - box.left) * ratio + view.x) / view.tile),
      y: Math.floor(((event.clientY - box.top) * ratio + view.y) / view.tile),
    };
    tapped = {
      ...cell,
      at: performance.now(),
    };
    onpoint(cell);
  };

  onMount(() => {
    const pen = canvas.getContext("2d", { alpha: false });
    const paint = painter();
    const steps = new Map();
    let lifted = inset.bottom;
    let last = performance.now();
    let pane = {
      width: host.clientWidth,
      height: host.clientHeight,
    };
    const observer = new ResizeObserver(([entry]) => {
      pane = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      };
    });
    observer.observe(host);

    const along = (step, time) => {
      const done = Math.min(1, Math.max(0, (time - step.start) / GLIDE));
      return {
        x: step.from.x + (step.to.x - step.from.x) * done,
        y: step.from.y + (step.to.y - step.from.y) * done,
      };
    };

    let frame = requestAnimationFrame(function draw(time) {
      frame = requestAnimationFrame(draw);
      if (pane.width === 0 || pane.height === 0) return;
      const glided = new Map();
      for (const entity of Object.values(game.entities)) {
        if (!entity.traits.includes("POS")) continue;
        const cell = entity.trait.POS;
        const seen = steps.get(entity.id);
        const far =
          seen === undefined || Math.abs(seen.to.x - cell.x) + Math.abs(seen.to.y - cell.y) > 1;
        const step = far
          ? {
              from: cell,
              to: cell,
              start: -Infinity,
            }
          : seen.to.x === cell.x && seen.to.y === cell.y
            ? seen
            : {
                from: along(seen, time),
                to: cell,
                start: time,
              };
        steps.set(entity.id, step);
        glided.set(entity.id, along(step, time));
      }
      const ratio = window.devicePixelRatio;
      const width = Math.round(pane.width * ratio);
      const height = Math.round(pane.height * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const tile = Math.round(
        Math.min(Math.max(pane.width / ACROSS, TILE.least), TILE.most) * ratio,
      );
      const lead = glided.get(game.world.lead);
      const top = inset.top * ratio;
      lifted += (inset.bottom - lifted) * Math.min(1, Math.max(0, time - last) / SETTLE);
      last = time;
      const clear = height - top - lifted * ratio;
      view = {
        x: Math.round((lead.x + 0.5) * tile - width / 2),
        y: Math.round((lead.y + 0.5) * tile - top - clear / 2),
        tile,
        width,
        height,
      };
      paint(pen, {
        state: game,
        view,
        time,
        glided,
        focus,
        tapped,
        striding: time - steps.get(game.world.lead).start < GLIDE,
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });
</script>

<div class="stage" bind:this={host}>
  <canvas
    bind:this={canvas}
    role="img"
    aria-label="the hall: tap a place to walk there, drag to walk on"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}></canvas>
  {#if stick !== null}
    <div class="stick {stick.way}" style="left: {stick.x}px; top: {stick.y}px"></div>
  {/if}
</div>

<style>
  .stage {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--plane-sunk);
  }
  canvas {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  .stick {
    position: fixed;
    width: 4.5em;
    height: 4.5em;
    margin: -2.25em 0 0 -2.25em;
    border: 2px solid var(--text-light);
    border-radius: var(--shape-radius-disc);
    opacity: 0.5;
    pointer-events: none;
  }
  .stick::after {
    content: "";
    position: absolute;
    left: 50%;
    top: 50%;
    width: 1.6em;
    height: 1.6em;
    margin: -0.8em 0 0 -0.8em;
    border-radius: var(--shape-radius-disc);
    background: var(--text-light);
    transition: transform 80ms ease-out;
  }
  .stick.north::after {
    transform: translateY(-1.3em);
  }
  .stick.south::after {
    transform: translateY(1.3em);
  }
  .stick.east::after {
    transform: translateX(1.3em);
  }
  .stick.west::after {
    transform: translateX(-1.3em);
  }
</style>
