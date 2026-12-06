// Pure, so it can be tested with plain node.
// An image shows the part `crop` of its picture (fractions 0..1) inside `box` (board px).
// Dragging one edge trims or restores that side without stretching the picture.
export type Box = { x: number; y: number; w: number; h: number };
export type Crop = { x: number; y: number; w: number; h: number };
export type Edge = "left" | "right" | "top" | "bottom";

export const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.02; // keep at least 2% of the picture on each axis

export function cropEdge(box: Box, crop: Crop, edge: Edge, delta: number): { box: Box; crop: Crop } {
  const kx = box.w / crop.w; // board px per whole picture width
  const ky = box.h / crop.h;
  const b = { ...box };
  const c = { ...crop };
  if (edge === "right") {
    c.w = clamp(crop.w + delta / kx, MIN, 1 - crop.x);
  } else if (edge === "bottom") {
    c.h = clamp(crop.h + delta / ky, MIN, 1 - crop.y);
  } else if (edge === "left") {
    c.x = clamp(crop.x + delta / kx, 0, crop.x + crop.w - MIN);
    c.w = crop.x + crop.w - c.x;
    b.x = box.x + (c.x - crop.x) * kx;
  } else {
    c.y = clamp(crop.y + delta / ky, 0, crop.y + crop.h - MIN);
    c.h = crop.y + crop.h - c.y;
    b.y = box.y + (c.y - crop.y) * ky;
  }
  b.w = c.w * kx;
  b.h = c.h * ky;
  return { box: b, crop: c };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
