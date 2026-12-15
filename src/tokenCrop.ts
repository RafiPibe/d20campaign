// Pure, so it can be tested with plain node.
// Circular token crop math: the image covers a circle of `diameter` px at zoom 1,
// centered at offset `(ox, oy)` relative to the circle center.

export const MAX_ZOOM = 6;

export type CropRect = { sx: number; sy: number; sw: number; sh: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Scale factor so the shorter side fills `diameter`. */
export function coverScale(natW: number, natH: number, diameter: number) {
  return diameter / Math.max(1, Math.min(natW, natH));
}

/** Clamp zoom to [1, MAX_ZOOM] and pan offsets so the image always covers the circle. */
export function clampCrop(
  natW: number,
  natH: number,
  diameter: number,
  zoom: number,
  ox: number,
  oy: number,
) {
  const z = clamp(Number.isFinite(zoom) ? zoom : 1, 1, MAX_ZOOM);
  const s = coverScale(natW, natH, diameter) * z;
  const maxX = Math.max(0, (natW * s - diameter) / 2);
  const maxY = Math.max(0, (natH * s - diameter) / 2);
  return {
    zoom: z,
    ox: clamp(Number.isFinite(ox) ? ox : 0, -maxX, maxX) || 0,
    oy: clamp(Number.isFinite(oy) ? oy : 0, -maxY, maxY) || 0,
  };
}

/** Update zoom while keeping the pixel at the center of the circle stationary. */
export function zoomCrop(
  natW: number,
  natH: number,
  diameter: number,
  prev: { zoom: number; ox: number; oy: number },
  nextZoom: number,
) {
  const z = clamp(Number.isFinite(nextZoom) ? nextZoom : prev.zoom, 1, MAX_ZOOM);
  const ratio = prev.zoom > 0 ? z / prev.zoom : 1;
  return clampCrop(natW, natH, diameter, z, prev.ox * ratio, prev.oy * ratio);
}

/** Square source rectangle (in natural image px) covered by the circular frame. */
export function sourceRect(
  natW: number,
  natH: number,
  diameter: number,
  zoom: number,
  ox: number,
  oy: number,
): CropRect {
  const c = clampCrop(natW, natH, diameter, zoom, ox, oy);
  const s = coverScale(natW, natH, diameter) * c.zoom;
  const size = Math.min(natW, natH, diameter / s);
  const sx = clamp((natW - size) / 2 - c.ox / s, 0, Math.max(0, natW - size));
  const sy = clamp((natH - size) / 2 - c.oy / s, 0, Math.max(0, natH - size));
  return { sx, sy, sw: size, sh: size };
}
