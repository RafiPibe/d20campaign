// Particle engine for spell effects. One canvas over the map, in screen pixels;
// effects live in board pixels and are drawn through the current view.
import { ELEMENTS } from "../convex/effectTypes";

type El = (typeof ELEMENTS)[number];
type Part = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  s0: number; // size at birth and death, board px
  s1: number;
  hue: number; // magic only: which rainbow sprite
  ring?: boolean; // drawn as an outline (bubbles)
  flat?: boolean; // a splat on the ground: body colour, stays solid, then fades
};
export type Fx = {
  kind: string;
  el: El;
  pts: number[];
  age: number; // seconds
  ended: boolean; // held effects: mouse let go
  rowId?: string;
  parts: Part[];
  carry: number; // fractional particles owed to the emitter
  boomed?: boolean; // rocket/splatter has landed, burst has gone off, a click effect has fired
  endAge?: number; // held effects: age when let go
  goal?: number[]; // someone else's held effect: where their cursor last was; we glide there
};

export const CELL = 70; // keep in step with Table.tsx
const HOLD_MAX = 20; // a held effect whose sender vanished stops by itself
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Soft round sprites, one per colour, drawn once and reused for every particle.
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(color: string) {
  let c = sprites.get(color);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(0.4, color + "99");
  grad.addColorStop(1, color + "00");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, c);
  return c;
}
const RAINBOW = Array.from({ length: 12 }, (_, i) => hsl(i * 30));
function hsl(h: number) {
  // #rrggbb for hsl(h, 90%, 62%), so the sprite can append alpha.
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = 0.9 * Math.min(0.62, 1 - 0.62);
    const v = 0.62 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export const active: Fx[] = [];
export let aim: {
  from: [number, number];
  to: [number, number];
  el: El;
} | null = null;
export const setAim = (a: typeof aim) => {
  aim = a;
  kick();
};

export function play(
  kind: string,
  element: string,
  pts: number[],
  rowId?: string,
) {
  const el = ELEMENTS.find((e) => e.id === element) ?? ELEMENTS[0];
  const fx: Fx = {
    kind,
    el,
    pts,
    age: 0,
    ended: false,
    rowId,
    parts: [],
    carry: 0,
  };
  active.push(fx);
  kick();
  return fx;
}

function emit(fx: Fx, n: number, make: () => Omit<Part, "age" | "hue">) {
  fx.carry += n;
  for (; fx.carry >= 1 && fx.parts.length < 1500; fx.carry--)
    fx.parts.push({ ...make(), age: 0, hue: (Math.random() * 12) | 0 });
}

// Advance one effect by dt seconds; returns false once it has nothing left to show.
function step(fx: Fx, dt: number, density: number) {
  fx.age += dt;
  if (fx.goal) {
    // Updates arrive a few times a second; ease toward them so the motion stays smooth.
    const k = Math.min(1, dt * 12);
    fx.pts = fx.pts.map((p, i) => p + (fx.goal![i] - p) * k);
  }
  const [x0, y0, x1 = x0, y1 = y0] = fx.pts;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.max(CELL, Math.hypot(dx, dy));
  const dir = Math.atan2(dy, dx);
  if (fx.age > HOLD_MAX) fx.ended = true;
  const rate = (r: number) => r * dt * density;
  if (fx.ended) fx.endAge ??= fx.age;
  // Radial blast: rocket, bomb, burst.
  const boom = (x: number, y: number, n: number, reach: number, big: number) =>
    emit(fx, n * density, () => {
      const a = rand(0, Math.PI * 2);
      const life = rand(0.6, 1.1);
      const v = (rand(0.4, 1) * reach) / life;
      return {
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        s0: CELL * 0.5 * big,
        s1: CELL * rand(1, 1.5) * big,
      };
    });
  // A splat on the ground: a blob with droplets flung round it. Splatter and pooling.
  const splat = (x: number, y: number, k: number) => {
    emit(fx, 26 * density, () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, 0.45) * CELL * k;
      const sz = rand(0.35, 0.7) * CELL * k;
      return {
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        life: rand(1.6, 2.2),
        s0: sz,
        s1: sz,
        flat: true,
      };
    });
    emit(fx, 18 * density, () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0.6, 1.3) * CELL * k;
      const sz = rand(0.12, 0.28) * CELL * k;
      return {
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        life: rand(1.4, 2),
        s0: sz,
        s1: sz,
        flat: true,
      };
    });
  };
  const travel = Math.max(
    0.25,
    dist / (CELL * (fx.kind === "splatter" ? 10 : 14)),
  );

  if (fx.kind === "breath" && fx.age < 0.9)
    emit(fx, rate(320), () => {
      const a = dir + rand(-0.45, 0.45);
      const life = rand(0.55, 0.8);
      const v = (dist / life) * rand(0.75, 1.05);
      return {
        x: x0,
        y: y0,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        s0: CELL * 0.3,
        s1: CELL * rand(1, 1.4),
      };
    });
  if (fx.kind === "beam" && fx.age < 1.1)
    emit(fx, rate(140), () => {
      const t = Math.random();
      const a = dir + ((Math.random() < 0.5 ? 1 : -1) * Math.PI) / 2;
      const v = rand(0.2, 0.6) * CELL;
      return {
        x: x0 + dx * t,
        y: y0 + dy * t,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(0.3, 0.5),
        s0: CELL * 0.25,
        s1: CELL * 0.1,
      };
    });
  if (fx.kind === "rocket" || fx.kind === "missile") {
    const t = Math.min(1, fx.age / travel);
    if (t < 1)
      emit(fx, rate(180), () => ({
        x: x0 + dx * t,
        y: y0 + dy * t,
        vx: -Math.cos(dir) * CELL * 0.8 + rand(-0.3, 0.3) * CELL,
        vy: -Math.sin(dir) * CELL * 0.8 + rand(-0.3, 0.3) * CELL,
        life: rand(0.3, 0.45),
        s0: CELL * 0.18,
        s1: CELL * 0.4,
      }));
    else if (!fx.boomed) {
      fx.boomed = true;
      if (fx.kind === "rocket") boom(x1, y1, 110, CELL * 2.6, 1); // a missile just stops
    }
  }
  if (fx.kind === "splatter") {
    const t = Math.min(1, fx.age / travel);
    if (t < 1)
      emit(fx, rate(90), () => ({
        x: x0 + dx * t + rand(-0.15, 0.15) * CELL,
        y: y0 + dy * t + rand(-0.15, 0.15) * CELL,
        vx: 0,
        vy: 0,
        life: rand(0.2, 0.35),
        s0: CELL * 0.3,
        s1: CELL * 0.12,
      }));
    else if (!fx.boomed) {
      fx.boomed = true;
      // Two splats: where it hits, and a smaller one where it skids on to.
      const side = rand(-0.4, 0.4) * CELL;
      splat(x1, y1, 1);
      splat(
        x1 + Math.cos(dir) * CELL * 1.1 - Math.sin(dir) * side,
        y1 + Math.sin(dir) * CELL * 1.1 + Math.cos(dir) * side,
        0.6,
      );
    }
  }
  // One-spot effects fire once, on the first frame.
  if (
    !fx.boomed &&
    (fx.kind === "bomb" ||
      fx.kind === "explode" ||
      fx.kind === "pooling" ||
      fx.kind === "nova")
  ) {
    fx.boomed = true;
    if (fx.kind === "bomb") boom(x0, y0, 150, CELL * 2.2, 1.1);
    if (fx.kind === "pooling") splat(x0, y0, 1.1);
    if (fx.kind === "explode")
      // Every particle at the same speed, so they travel out as one ring.
      emit(fx, 180 * density, () => {
        const a = rand(0, Math.PI * 2);
        const life = rand(0.8, 0.95);
        const v = (CELL * 3) / 0.9;
        return {
          x: x0,
          y: y0,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life,
          s0: CELL * 0.6,
          s1: CELL * 1.1,
        };
      });
    if (fx.kind === "nova")
      emit(fx, 40 * density, () => {
        const a = rand(0, Math.PI * 2);
        const v = rand(1, 2.5) * CELL;
        return {
          x: x0,
          y: y0,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: rand(0.6, 1),
          s0: CELL * 0.3,
          s1: CELL * 0.1,
        };
      });
  }
  if (fx.kind === "sparkle" && !fx.ended)
    emit(fx, rate(80), () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, 0.7) * CELL;
      return {
        x: x0 + Math.cos(a) * r,
        y: y0 + Math.sin(a) * r,
        vx: rand(-0.15, 0.15) * CELL,
        vy: rand(-0.15, 0.15) * CELL,
        life: rand(0.35, 0.8),
        s0: CELL * 0.5,
        s1: CELL * 0.1,
      };
    });
  if (fx.kind === "shield" && !fx.ended)
    emit(fx, rate(160), () => {
      const a = rand(0, Math.PI * 2);
      const R = CELL * 1.6;
      return {
        x: x0 + Math.cos(a) * R,
        y: y0 + Math.sin(a) * R,
        vx: -Math.sin(a) * CELL * 0.3,
        vy: Math.cos(a) * CELL * 0.3,
        life: rand(0.5, 0.8),
        s0: CELL * 0.4,
        s1: CELL * 0.5,
      };
    });
  if (fx.kind === "burst") {
    const waiting = fx.ended ? fx.age - (fx.endAge ?? fx.age) : 0;
    if (waiting < 1)
      // Charging: light drawn in from a ring toward the centre, faster once let go.
      emit(fx, rate(fx.ended ? 260 : 140), () => {
        const a = rand(0, Math.PI * 2);
        const R = CELL * 1.5;
        const life = rand(0.5, 0.8);
        const v = (R / life) * 0.85;
        return {
          x: x0 + Math.cos(a) * R,
          y: y0 + Math.sin(a) * R,
          vx: -Math.cos(a) * v,
          vy: -Math.sin(a) * v,
          life,
          s0: CELL * 0.45,
          s1: CELL * 0.2,
        };
      });
    else if (!fx.boomed) {
      fx.boomed = true;
      boom(x0, y0, 120, CELL * 3.2, 1.2);
    }
  }
  if (fx.kind === "bubbling" && !fx.ended) {
    emit(fx, rate(26), () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, 0.9) * CELL;
      return {
        x: x0 + Math.cos(a) * r,
        y: y0 + Math.sin(a) * r,
        vx: rand(-0.1, 0.1) * CELL,
        vy: rand(-0.1, 0.1) * CELL,
        life: rand(0.6, 1.3),
        s0: CELL * 0.1,
        s1: CELL * rand(0.3, 0.55),
        ring: true,
      };
    });
    emit(fx, rate(20), () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, 0.6) * CELL;
      return {
        x: x0 + Math.cos(a) * r,
        y: y0 + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        life: rand(0.5, 0.9),
        s0: CELL * 0.3,
        s1: CELL * 0.5,
      };
    });
  }
  if (fx.kind === "burn" && !fx.ended)
    emit(fx, rate(150), () => {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, 0.5) * CELL;
      const v = rand(0.3, 0.8) * CELL;
      return {
        x: x0 + Math.cos(a) * r,
        y: y0 + Math.sin(a) * r,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(0.5, 0.9),
        s0: CELL * 0.5,
        s1: CELL * 1.05,
      };
    });
  if (fx.kind === "glow" && !fx.ended)
    emit(fx, rate(420), () => {
      const a = rand(0, Math.PI * 2);
      const R = CELL * 1.3;
      return {
        x: x0 + Math.cos(a) * R,
        y: y0 + Math.sin(a) * R,
        vx: Math.cos(a) * CELL * 0.25,
        vy: Math.sin(a) * CELL * 0.25,
        life: rand(0.5, 0.8),
        s0: CELL * 0.55,
        s1: CELL * 0.75,
      };
    });

  for (const p of fx.parts) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (fx.kind === "breath" || fx.kind === "explode") continue; // these must reach their mark
    p.vx *= 1 - 1.2 * dt; // a little drag, so bursts settle
    p.vy *= 1 - 1.2 * dt;
  }
  fx.parts = fx.parts.filter((p) => p.age < p.life);

  const once = [
    "rocket",
    "missile",
    "splatter",
    "bomb",
    "explode",
    "pooling",
    "burst",
  ];
  const emitting =
    fx.kind === "breath"
      ? fx.age < 0.9
      : fx.kind === "beam"
        ? fx.age < 1.4
        : fx.kind === "nova"
          ? fx.age < 1.4
          : once.includes(fx.kind)
            ? !fx.boomed
            : !fx.ended || fx.age - (fx.endAge ?? fx.age) < 0.3; // held: core fades for 0.3 s after release
  return emitting || fx.parts.length > 0;
}

type View = { x: number; y: number; s: number };

function draw(g: CanvasRenderingContext2D, fx: Fx, v: View) {
  const { el } = fx;
  g.globalCompositeOperation = el.dark ? "source-over" : "lighter";
  const S = (x: number, y: number) => [x * v.s + v.x, y * v.s + v.y] as const;
  const blob = (
    color: string,
    x: number,
    y: number,
    size: number,
    alpha: number,
  ) => {
    if (alpha <= 0) return;
    const [sx, sy] = S(x, y);
    const d = size * v.s;
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(sprite(color), sx - d / 2, sy - d / 2, d, d);
  };
  const [x0, y0, x1 = x0, y1 = y0] = fx.pts;

  // Steady shapes under the particles: the beam's body, the rocket head, the burn's core.
  if (fx.kind === "beam") {
    const a =
      Math.min(1, fx.age / 0.12) *
      Math.min(1, Math.max(0, (1.4 - fx.age) / 0.35));
    const flicker = 1 + 0.06 * Math.sin(fx.age * 40);
    // Soft blobs along the line, so the beam has fuzzy edges rather than a hard tube.
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.ceil(len / (CELL * 0.2)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const w = flicker * (1 + 0.12 * Math.sin(fx.age * 30 + i * 0.7));
      const hue =
        fx.el.id === "magic" ? RAINBOW[(i + ((fx.age * 10) | 0)) % 12] : el.mid;
      blob(el.edge, x, y, CELL * 1.5 * w, a * 0.16);
      blob(hue, x, y, CELL * 0.9 * w, a * 0.28);
      blob(el.core, x, y, CELL * 0.45 * w, a * 0.4);
    }
    blob(el.mid, x0, y0, CELL * 1.3, a);
  }
  const fade = fx.ended
    ? Math.max(0, 1 - (fx.age - (fx.endAge ?? fx.age)) / 0.3)
    : Math.min(1, fx.age / 0.15);
  if (fx.kind === "shield") {
    blob(el.edge, x0, y0, CELL * 4.4, 0.3 * fade);
    blob(el.mid, x0, y0, CELL * 3.4, 0.22 * fade);
  }
  if (fx.kind === "burst" && !fx.boomed) {
    const charge = Math.min(1, fx.age / 1.5);
    const pulse = 1 + 0.08 * Math.sin(fx.age * (fx.ended ? 30 : 10));
    blob(el.mid, x0, y0, CELL * (0.8 + charge) * pulse, 0.6);
    blob(el.core, x0, y0, CELL * (0.4 + charge * 0.5) * pulse, 0.6);
  }
  if (fx.kind === "nova")
    for (const d of [0, 0.22, 0.44]) {
      const t = (fx.age - d) / 0.95;
      if (t <= 0 || t >= 1) continue;
      const [cx, cy] = S(x0, y0);
      const r = CELL * 2.6 * (1 - (1 - t) ** 3) * v.s;
      g.strokeStyle =
        el.id === "magic" ? RAINBOW[((fx.age * 10) | 0) % 12] : el.mid;
      for (const [w, al] of [
        [0.5, 0.25],
        [0.2, 0.8],
      ] as const) {
        g.globalAlpha = (1 - t) * al;
        g.lineWidth = CELL * w * v.s;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
      }
    }
  if ((fx.kind === "bomb" || fx.kind === "explode") && fx.age < 0.3)
    blob(
      el.core,
      x0,
      y0,
      CELL * (fx.kind === "bomb" ? 3 : 2),
      0.7 * (1 - fx.age / 0.3),
    );
  if (fx.kind === "splatter" && !fx.boomed) {
    const travel = Math.max(0.25, Math.hypot(x1 - x0, y1 - y0) / (CELL * 10));
    const t = Math.min(1, fx.age / travel);
    blob(el.mid, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, CELL * 0.6, 0.9);
  }
  if ((fx.kind === "rocket" || fx.kind === "missile") && !fx.boomed) {
    const travel = Math.max(0.25, Math.hypot(x1 - x0, y1 - y0) / (CELL * 14));
    const t = Math.min(1, fx.age / travel);
    blob(el.mid, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, CELL * 0.7, 0.8);
    blob(el.core, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, CELL * 0.35, 0.7);
  }
  if (fx.kind === "burn") {
    const pulse = 1 + 0.05 * Math.sin(fx.age * 9);
    blob(el.mid, x0, y0, CELL * 2.2 * pulse, 0.6 * fade);
    blob(el.core, x0, y0, CELL * 1.4 * pulse, 0.7 * fade);
  }

  for (const p of fx.parts) {
    const t = p.age / p.life;
    if (p.ring) {
      // Bubble: an outline that grows, then pops.
      const [cx, cy] = S(p.x, p.y);
      g.globalAlpha = (1 - t ** 3) * 0.8;
      g.strokeStyle = el.id === "magic" ? RAINBOW[p.hue] : el.mid;
      g.lineWidth = Math.max(1, CELL * 0.06 * v.s);
      g.beginPath();
      g.arc(cx, cy, ((p.s0 + (p.s1 - p.s0) * t) * v.s) / 2, 0, Math.PI * 2);
      g.stroke();
      continue;
    }
    if (p.flat) {
      // Splat: holds its colour, then fades over the last 40% of its life.
      blob(
        el.id === "magic" ? RAINBOW[p.hue] : el.mid,
        p.x,
        p.y,
        p.s0,
        (t < 0.6 ? 1 : (1 - t) / 0.4) * 0.9,
      );
      continue;
    }
    const color =
      el.id === "magic"
        ? RAINBOW[(p.hue + ((p.age * 8) | 0)) % 12]
        : t < 0.2 && fx.kind !== "glow" // the glow ring stays in the element's body colour
          ? el.core
          : t < 0.55 || fx.kind === "glow"
            ? el.mid
            : el.edge;
    blob(
      color,
      p.x,
      p.y,
      p.s0 + (p.s1 - p.s0) * t,
      (1 - t) ** 1.2 *
        (el.dark
          ? 0.55
          : fx.kind === "glow"
            ? 0.35
            : fx.kind === "burn" ||
                (fx.boomed && (fx.kind === "burst" || fx.kind === "bomb"))
              ? 0.3
              : 0.5),
    );
  }
  if (fx.kind === "rocket" && fx.boomed && fx.parts.length) {
    // One bright flash where it lands.
    const since =
      fx.age - Math.max(0.25, Math.hypot(x1 - x0, y1 - y0) / (CELL * 14));
    blob(el.core, x1, y1, CELL * 3.2, 0.7 * (1 - since / 0.3));
  }
}

// The render loop runs only while something is on screen.
let canvas: HTMLCanvasElement | null = null;
let getView: () => View = () => ({ x: 0, y: 0, s: 1 });
let density = 1;
let running = false;
let last = 0;
export function attach(
  c: HTMLCanvasElement | null,
  view: () => View,
  dens: number,
) {
  canvas = c;
  getView = view;
  density = dens;
  kick();
}
function kick() {
  if (running || !canvas) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}
function frame(now: number) {
  const c = canvas;
  if (!c) return void (running = false);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dpr = devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const v = getView();
  for (let i = active.length - 1; i >= 0; i--)
    if (!step(active[i], dt, density)) active.splice(i, 1);
  for (const fx of active) draw(g, fx, v);
  if (aim) {
    // Aiming: a dashed line from the caster to the target.
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 0.9;
    g.setLineDash([8, 6]);
    g.lineWidth = 2;
    g.strokeStyle = aim.el.dark ? aim.el.core : aim.el.mid;
    g.beginPath();
    g.moveTo(aim.from[0] * v.s + v.x, aim.from[1] * v.s + v.y);
    g.lineTo(aim.to[0] * v.s + v.x, aim.to[1] * v.s + v.y);
    g.stroke();
    g.setLineDash([]);
  }
  g.globalAlpha = 1;
  if (active.length || aim) requestAnimationFrame(frame);
  else {
    g.clearRect(0, 0, w, h);
    running = false;
  }
}
