// Pure, so it can be tested with plain node.
// Scale (w, h) down so the longest side is at most `max`, keeping the shape.
export function fit(w: number, h: number, max: number) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}
