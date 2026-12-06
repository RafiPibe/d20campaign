// Pure, so it can be tested with plain node. Board pixels; CELL px per 5 ft square.
type P = { x: number; y: number };

// Centre of the grid square a point falls in.
export const cellCenter = (p: P, cell: number): P => ({
  x: Math.floor(p.x / cell) * cell + cell / 2,
  y: Math.floor(p.y / cell) * cell + cell / 2,
});

// Nearest grid intersection.
export const gridCorner = (p: P, cell: number): P => ({
  x: Math.round(p.x / cell) * cell,
  y: Math.round(p.y / cell) * cell,
});

// Length rounded to whole squares (5 ft steps), at least one square once you've moved.
export const snappedLength = (a: P, b: P, cell: number) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return d < cell / 2 ? 0 : Math.max(1, Math.round(d / cell)) * cell;
};

// Cone from `origin` pointing at `toward`, `deg` wide, flat or rounded end. SVG path data.
export function conePath(origin: P, toward: P, length: number, deg: number, rounded: boolean) {
  const dir = Math.atan2(toward.y - origin.y, toward.x - origin.x);
  const half = (Math.min(Math.max(deg, 5), 180) * Math.PI) / 360;
  const at = (a: number) => ({ x: origin.x + length * Math.cos(a), y: origin.y + length * Math.sin(a) });
  const l = at(dir - half);
  const r = at(dir + half);
  const n = (v: number) => +v.toFixed(2);
  const end = rounded ? `A ${n(length)} ${n(length)} 0 0 1 ${n(r.x)} ${n(r.y)}` : `L ${n(r.x)} ${n(r.y)}`;
  return `M ${n(origin.x)} ${n(origin.y)} L ${n(l.x)} ${n(l.y)} ${end} Z`;
}

export type Snap = "center" | "corner" | "none";

export const snapPoint = (p: P, snap: Snap, cell: number) =>
  snap === "center" ? cellCenter(p, cell) : snap === "corner" ? gridCorner(p, cell) : p;

// Feet for one leg of a line. Snapped: 5e squares (diagonal = 1). Free: straight-line feet.
export function legFeet(a: P, b: P, snap: Snap, cell: number) {
  if (snap === "none") return (Math.hypot(b.x - a.x, b.y - a.y) / cell) * 5;
  return Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / cell) * 5;
}

// Radius/length: whole squares when snapping, exact when free.
export const reach = (a: P, b: P, snap: Snap, cell: number) =>
  snap === "none" ? Math.hypot(b.x - a.x, b.y - a.y) : snappedLength(a, b, cell);

export const fmtFt = (ft: number) => `${Math.round(ft * 10) / 10} ft`; // "6 ft", "4.8 ft"
