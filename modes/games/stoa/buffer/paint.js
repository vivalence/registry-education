import { glimpsed } from "./play.js";

const INK = {
  night: "#05060a",
  floor: ["#3b3a40", "#35343a", "#403f46", "#38373d"],
  joint: "#26252a",
  rubble: "#5a5860",
  wall: {
    top: "#1b1a20",
    face: "#4a4653",
    light: "#5e596a",
    dark: "#2a2730",
  },
  door: {
    post: "#6b5132",
    sill: "#8a6a42",
  },
  water: {
    base: "#1f4a63",
    light: "#3f86a8",
    glint: "#bfe9f7",
  },
  stair: {
    tread: "#6a6672",
    riser: "#2d2a33",
    sky: "#cfe6f2",
  },
  gate: {
    bar: "#8a909a",
    dark: "#2d3036",
    lock: "#e0ad46",
  },
  stele: {
    stone: "#7d7a86",
    dark: "#4b4852",
    rune: "#7fe3c4",
    freed: "#f4c95d",
  },
  lamp: "#ffc96b",
  skin: "#e8c39e",
  shade: "#000000",
  ring: "#ffe7a8",
  cloak: {
    druid: ["#4f8c3a", "#2d5a22"],
    scholar: ["#4f7fc0", "#2c4a78"],
    enchanter: ["#c0563f", "#7a3023"],
    algebrist: ["#8a63c7", "#523683"],
    teller: ["#d7a43a", "#8a6418"],
  },
};

const noise = (x, y, salt) => {
  const mixed = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const cell = (level, x, y) =>
  x < 0 || y < 0 || x >= level.w || y >= level.h ? "#" : level.cells[y * level.w + x];

const floor = (pen, x, y, unit) => {
  pen.fillStyle = INK.floor[Math.floor(noise(x, y, 1) * INK.floor.length)];
  pen.fillRect(x * unit, y * unit, unit, unit);
  pen.fillStyle = INK.joint;
  pen.fillRect(x * unit, y * unit, unit, Math.max(1, unit * 0.04));
  pen.fillRect(x * unit, y * unit, Math.max(1, unit * 0.04), unit);
};

const GROUND = {
  "#": (pen, level, x, y, unit) => {
    const open = cell(level, x, y + 1) !== "#";
    pen.fillStyle = INK.wall.top;
    pen.fillRect(x * unit, y * unit, unit, unit);
    if (!open) return;
    pen.fillStyle = INK.wall.face;
    pen.fillRect(x * unit, (y + 0.42) * unit, unit, unit * 0.58);
    pen.fillStyle = INK.wall.light;
    pen.fillRect(x * unit, (y + 0.42) * unit, unit, unit * 0.07);
    pen.fillStyle = INK.wall.dark;
    pen.fillRect((x + noise(x, y, 2) * 0.6 + 0.1) * unit, (y + 0.62) * unit, unit * 0.22, 1.5);
    pen.fillRect(x * unit, (y + 0.94) * unit, unit, unit * 0.06);
  },
  ",": (pen, level, x, y, unit) => {
    floor(pen, x, y, unit);
    pen.fillStyle = INK.rubble;
    for (const salt of [3, 4, 5]) {
      pen.beginPath();
      pen.arc(
        (x + 0.2 + noise(x, y, salt) * 0.6) * unit,
        (y + 0.2 + noise(y, x, salt) * 0.6) * unit,
        unit * (0.05 + noise(x, y, salt + 9) * 0.05),
        0,
        Math.PI * 2,
      );
      pen.fill();
    }
  },
  "+": (pen, level, x, y, unit) => {
    floor(pen, x, y, unit);
    const across = cell(level, x - 1, y) === "#";
    pen.fillStyle = INK.door.sill;
    pen.fillRect((x + 0.08) * unit, (y + 0.08) * unit, unit * 0.84, unit * 0.84);
    pen.fillStyle = INK.door.post;
    if (across) {
      pen.fillRect(x * unit, y * unit, unit * 0.12, unit);
      pen.fillRect((x + 0.88) * unit, y * unit, unit * 0.12, unit);
    } else {
      pen.fillRect(x * unit, y * unit, unit, unit * 0.12);
      pen.fillRect(x * unit, (y + 0.88) * unit, unit, unit * 0.12);
    }
  },
  "~": (pen, level, x, y, unit, time) => {
    pen.fillStyle = INK.water.base;
    pen.fillRect(x * unit, y * unit, unit, unit);
    pen.fillStyle = INK.water.light;
    const drift = Math.sin(time / 900 + x * 1.7 + y * 0.9) * 0.12;
    pen.fillRect((x + 0.15 + drift) * unit, (y + 0.3) * unit, unit * 0.4, unit * 0.06);
    pen.fillRect((x + 0.45 - drift) * unit, (y + 0.66) * unit, unit * 0.34, unit * 0.06);
    pen.fillStyle = INK.water.glint;
    if (noise(x, y, Math.floor(time / 700)) > 0.82)
      pen.fillRect((x + 0.5) * unit, (y + 0.45) * unit, unit * 0.08, unit * 0.08);
  },
  "=": (pen, level, x, y, unit) => {
    pen.fillStyle = INK.stair.riser;
    pen.fillRect(x * unit, y * unit, unit, unit);
    pen.fillStyle = INK.stair.tread;
    for (const step of [0, 1, 2])
      pen.fillRect((x + step / 3) * unit, (y + 0.08) * unit, unit * 0.26, unit * 0.84);
  },
};

const ground = (pen, level, x, y, unit, time) => {
  const drawn = GROUND[cell(level, x, y)];
  if (drawn === undefined) return floor(pen, x, y, unit);
  return drawn(pen, level, x, y, unit, time);
};

const figure = (pen, at, unit, slug, time, striding) => {
  const [cloak, dark] = INK.cloak[slug];
  const bob = striding ? Math.abs(Math.sin(time / 90)) * unit * 0.06 : 0;
  const breath = Math.sin(time / 600 + at.x) * unit * 0.012;
  const x = (at.x + 0.5) * unit;
  const y = (at.y + 0.5) * unit - bob;
  pen.fillStyle = "rgba(0, 0, 0, 0.35)";
  pen.beginPath();
  pen.ellipse(x, (at.y + 0.9) * unit, unit * 0.26, unit * 0.09, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = dark;
  pen.beginPath();
  pen.moveTo(x - unit * 0.27, y + unit * 0.38);
  pen.quadraticCurveTo(x, y - unit * 0.34 - breath, x + unit * 0.27, y + unit * 0.38);
  pen.closePath();
  pen.fill();
  pen.fillStyle = cloak;
  pen.beginPath();
  pen.moveTo(x - unit * 0.21, y + unit * 0.34);
  pen.quadraticCurveTo(x, y - unit * 0.26 - breath, x + unit * 0.21, y + unit * 0.34);
  pen.closePath();
  pen.fill();
  pen.fillStyle = INK.skin;
  pen.beginPath();
  pen.arc(x, y - unit * 0.16, unit * 0.15, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = cloak;
  pen.beginPath();
  pen.arc(x, y - unit * 0.2, unit * 0.165, Math.PI, Math.PI * 2);
  pen.fill();
  pen.fillStyle = INK.shade;
  pen.fillRect(x - unit * 0.07, y - unit * 0.17, unit * 0.035, unit * 0.045);
  pen.fillRect(x + unit * 0.04, y - unit * 0.17, unit * 0.035, unit * 0.045);
};

const gate = (pen, at, unit) => {
  pen.fillStyle = INK.gate.dark;
  pen.fillRect(at.x * unit, (at.y + 0.1) * unit, unit, unit * 0.8);
  pen.fillStyle = INK.gate.bar;
  for (const bar of [0.14, 0.38, 0.62, 0.86])
    pen.fillRect((at.x + bar - 0.04) * unit, (at.y + 0.06) * unit, unit * 0.08, unit * 0.88);
  pen.fillRect(at.x * unit, (at.y + 0.44) * unit, unit, unit * 0.1);
  pen.fillStyle = INK.gate.lock;
  pen.fillRect((at.x + 0.42) * unit, (at.y + 0.4) * unit, unit * 0.16, unit * 0.18);
};

const stele = (pen, at, unit, time, freed) => {
  const x = (at.x + 0.5) * unit;
  const rune = freed ? INK.stele.freed : INK.stele.rune;
  const pulse = 0.55 + Math.sin(time / 500) * 0.25;
  pen.fillStyle = INK.stele.dark;
  pen.fillRect(x - unit * 0.3, (at.y + 0.72) * unit, unit * 0.6, unit * 0.2);
  pen.fillStyle = INK.stele.stone;
  pen.beginPath();
  pen.moveTo(x - unit * 0.22, (at.y + 0.78) * unit);
  pen.lineTo(x - unit * 0.22, (at.y - 0.1) * unit);
  pen.quadraticCurveTo(x, (at.y - 0.36) * unit, x + unit * 0.22, (at.y - 0.1) * unit);
  pen.lineTo(x + unit * 0.22, (at.y + 0.78) * unit);
  pen.closePath();
  pen.fill();
  pen.globalAlpha = pulse;
  pen.fillStyle = rune;
  for (const line of [0.02, 0.2, 0.38, 0.56])
    pen.fillRect(x - unit * 0.13, (at.y + line) * unit, unit * (0.16 + line * 0.15), unit * 0.05);
  pen.globalAlpha = 1;
};

const marker = (pen, at, unit, time) => {
  const lift = Math.sin(time / 260) * unit * 0.06;
  const x = (at.x + 0.5) * unit;
  const y = (at.y - 0.42) * unit + lift;
  pen.fillStyle = INK.ring;
  pen.beginPath();
  pen.moveTo(x - unit * 0.13, y - unit * 0.12);
  pen.lineTo(x + unit * 0.13, y - unit * 0.12);
  pen.lineTo(x, y + unit * 0.06);
  pen.closePath();
  pen.fill();
};

const ripple = (pen, tapped, unit, time) => {
  const age = (time - tapped.at) / 420;
  if (age >= 1) return;
  pen.strokeStyle = INK.ring;
  pen.globalAlpha = 1 - age;
  pen.lineWidth = Math.max(1.5, unit * 0.05);
  pen.beginPath();
  pen.arc((tapped.x + 0.5) * unit, (tapped.y + 0.5) * unit, unit * (0.15 + age * 0.35), 0, 7);
  pen.stroke();
  pen.globalAlpha = 1;
};

export const painter = () => {
  const veil = document.createElement("canvas");
  return (pen, frame) => {
    const { state, view, time, glided, focus, tapped } = frame;
    const level = state.level;
    const unit = view.tile;
    const lead = glided.get(state.world.lead);
    const explored = new Set(state.world.explored);
    const sight = state.entities[state.world.lead].trait.SIGHT.r;
    const lit = state.world.organs.includes("lamp");

    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = INK.night;
    pen.fillRect(0, 0, view.width, view.height);
    pen.setTransform(1, 0, 0, 1, -view.x, -view.y);

    const west = Math.max(0, Math.floor(view.x / unit));
    const north = Math.max(0, Math.floor(view.y / unit));
    const east = Math.min(level.w - 1, Math.floor((view.x + view.width) / unit));
    const south = Math.min(level.h - 1, Math.floor((view.y + view.height) / unit));
    const known = (x, y) => glimpsed(explored, x, y);
    for (let y = north; y <= south; y += 1)
      for (let x = west; x <= east; x += 1)
        if (known(x, y)) ground(pen, level, x, y, unit, time);

    const folk = Object.values(state.entities)
      .filter((entity) => entity.traits.includes("POS"))
      .map((entity) => ({
        entity,
        at: glided.get(entity.id),
      }))
      .filter(({ entity }) => known(entity.trait.POS.x, entity.trait.POS.y))
      .sort((one, other) => one.at.y - other.at.y);
    for (const { entity, at } of folk) {
      if (entity.traits.includes("BLOCK")) gate(pen, at, unit);
      else if (entity.id === state.world.lead)
        figure(pen, at, unit, level.lead, time, frame.striding);
      else if (entity.traits.includes("MEMBER"))
        figure(pen, at, unit, entity.trait.MEMBER.slug, time, entity.trait.MEMBER.joined);
      else stele(pen, at, unit, time, state.world.freed > 0);
    }
    if (focus !== null && glided.has(focus)) marker(pen, glided.get(focus), unit, time);
    if (tapped !== null) ripple(pen, tapped, unit, time);

    if (veil.width !== view.width || veil.height !== view.height) {
      veil.width = view.width;
      veil.height = view.height;
    }
    const dark = veil.getContext("2d");
    const x = (lead.x + 0.5) * unit - view.x;
    const y = (lead.y + 0.5) * unit - view.y;
    const flicker = lit ? 1 + Math.sin(time / 130) * 0.015 + Math.sin(time / 47) * 0.01 : 1;
    const reach = (sight + 1.4) * unit * flicker;
    dark.globalCompositeOperation = "source-over";
    dark.clearRect(0, 0, view.width, view.height);
    dark.fillStyle = `rgba(3, 4, 8, ${lit ? 0.72 : 0.86})`;
    dark.fillRect(0, 0, view.width, view.height);
    dark.globalCompositeOperation = "destination-out";
    const hole = dark.createRadialGradient(x, y, unit * 0.4, x, y, reach);
    hole.addColorStop(0, "rgba(0, 0, 0, 1)");
    hole.addColorStop(0.6, "rgba(0, 0, 0, 0.92)");
    hole.addColorStop(1, "rgba(0, 0, 0, 0)");
    dark.fillStyle = hole;
    dark.fillRect(0, 0, view.width, view.height);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.drawImage(veil, 0, 0);
    if (!lit) return;
    const glow = pen.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, "rgba(255, 201, 107, 0.16)");
    glow.addColorStop(1, "rgba(255, 201, 107, 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, view.width, view.height);
  };
};
