// Pure, so it can be tested with plain node.
// D&D 5e grid rule: every square is 5 ft and a diagonal step counts as one square.
export const FT_PER_SQ = 5;
type Cell = { x: number; y: number };

const steps = (a: Cell, b: Cell) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// Running total of squares at each point of a path (first point is 0).
export function cumulativeSquares(path: Cell[]): number[] {
  const out = [0];
  for (let i = 1; i < path.length; i++) out.push(out[i - 1] + steps(path[i - 1], path[i]));
  return out;
}
