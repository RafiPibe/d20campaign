// Pure, so it can be tested with plain node. Points are flat [x0, y0, x1, y1, ...] in board px.
import { bounds, drawPath } from "./draw.ts";

export type FogKind = "ellipse" | undefined; // undefined = closed polygon

export function fogPath(kind: FogKind, p: number[]): string {
  return kind === "ellipse" ? drawPath("ellipse", p) : `M${p.join(" ")}Z`;
}

// Resize by dragging the box's bottom-right corner to (x, y); the top-left stays put.
export function resizePoints(
  p: number[],
  x: number,
  y: number,
  min = 10,
): number[] {
  const { l, t, r, b } = bounds(p, 0);
  const sx = Math.max(min, x - l) / Math.max(1, r - l);
  const sy = Math.max(min, y - t) / Math.max(1, b - t);
  return p.map((v, i) => (i % 2 ? t + (v - t) * sy : l + (v - l) * sx));
}

// Corner points for a rectangle dragged from (x0, y0) to (x1, y1).
export const rectPoints = (x0: number, y0: number, x1: number, y1: number) => [
  x0,
  y0,
  x1,
  y0,
  x1,
  y1,
  x0,
  y1,
];
