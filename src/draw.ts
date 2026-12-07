// Pure, so it can be tested with plain node. Points are flat [x0, y0, x1, y1, ...] in board px.
export type DrawKind = "free" | "line" | "rect" | "ellipse";
export const MAX_COORDS = 4000; // 2000 points; well under Convex's 8192-item array limit

// Keep a freehand point only once the pen has moved `min` px, so strokes stay small.
export function thin(points: number[], min: number): number[] {
  if (points.length <= 4) return points;
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length; i += 2) {
    const dx = points[i] - out[out.length - 2];
    const dy = points[i + 1] - out[out.length - 1];
    if (dx * dx + dy * dy >= min * min) out.push(points[i], points[i + 1]);
  }
  const lx = points[points.length - 2],
    ly = points[points.length - 1];
  if (out[out.length - 2] !== lx || out[out.length - 1] !== ly)
    out.push(lx, ly); // always end where the pen lifted
  return out.slice(0, MAX_COORDS);
}

// SVG path for any drawing kind. Line/rect/ellipse use the first and last point.
export function drawPath(kind: DrawKind, p: number[]): string {
  const n = (v: number) => +v.toFixed(1);
  if (kind === "free") {
    let d = `M ${n(p[0])} ${n(p[1])}`;
    for (let i = 2; i < p.length; i += 2) d += ` L ${n(p[i])} ${n(p[i + 1])}`;
    return p.length === 2 ? `${d} l 0.01 0` : d; // a single tap still shows a dot
  }
  const [x0, y0] = [p[0], p[1]];
  const [x1, y1] = [p[p.length - 2], p[p.length - 1]];
  if (kind === "line") return `M ${n(x0)} ${n(y0)} L ${n(x1)} ${n(y1)}`;
  if (kind === "rect")
    return `M ${n(x0)} ${n(y0)} H ${n(x1)} V ${n(y1)} H ${n(x0)} Z`;
  const rx = Math.abs(x1 - x0) / 2,
    ry = Math.abs(y1 - y0) / 2;
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  return `M ${n(cx - rx)} ${n(cy)} A ${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)} A ${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)} Z`;
}

// Box around a drawing including its stroke, for box-selecting.
export function bounds(p: number[], width: number) {
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) {
    l = Math.min(l, p[i]);
    r = Math.max(r, p[i]);
    t = Math.min(t, p[i + 1]);
    b = Math.max(b, p[i + 1]);
  }
  const h = width / 2;
  return { l: l - h, t: t - h, r: r + h, b: b + h };
}

// Ids are stored on drawings; convex/drawings.ts checks against the same list.
export const FONTS = {
  sans: { label: "Instrument Sans", family: '"Instrument Sans", sans-serif' },
  serif: { label: "Instrument Serif", family: '"Instrument Serif", serif' },
  cinzel: { label: "Cinzel", family: "Cinzel, serif" },
  mono: { label: "Monospace", family: "ui-monospace, Menlo, monospace" },
} as const;
export const LINE = 1.2; // line height, as a share of the font size

export type TextStyle = {
  text: string;
  width: number; // font size
  font?: string;
  bold?: boolean;
  italic?: boolean;
  color: string;
  fill?: string; // outline
};

export const family = (font?: string) =>
  (FONTS[font as keyof typeof FONTS] ?? FONTS.sans).family;

let measurer: CanvasRenderingContext2D | null = null;
/** Box a text drawing covers, in board pixels, for selecting and hit-testing. */
export function textBox(t: TextStyle, x: number, y: number) {
  if (typeof document !== "undefined")
    measurer ??= document.createElement("canvas").getContext("2d");
  const lines = t.text.split("\n");
  let w = t.width * 0.6 * Math.max(...lines.map((l) => l.length)); // no canvas: rough guess
  if (measurer) {
    measurer.font = `${t.italic ? "italic " : ""}${t.bold ? 700 : 400} ${t.width}px ${family(t.font)}`;
    w = Math.max(...lines.map((l) => measurer!.measureText(l).width));
  }
  const pad = t.fill ? t.width * 0.08 : 0;
  return {
    l: x - pad,
    t: y - pad,
    r: x + w + pad,
    b: y + lines.length * t.width * LINE + pad,
  };
}
