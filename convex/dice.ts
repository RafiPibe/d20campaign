// Pure dice parser/roller. No Convex imports so it can be tested with plain node.
export type Roll = {
  expr: string;
  dice: { sides: number; results: number[]; sign: 1 | -1 }[];
  modifier: number;
  total: number;
};

const TERM = /([+-]?)\s*(?:(\d*)d(\d+)|(\d+))/gy;

// Returns null when the expression isn't a valid roll like "2d6+1d4-1".
export function roll(
  expr: string,
  rand: () => number = Math.random,
): Roll | null {
  const src = expr
    .trim()
    .toLowerCase()
    .replace(/\s*([+-])\s*/g, "$1");
  if (!src || /\s/.test(src)) return null; // "1d20 2" must not become "1d202"
  const out: Roll = { expr: src, dice: [], modifier: 0, total: 0 };
  TERM.lastIndex = 0;
  let pos = 0;
  let diceCount = 0;
  for (let m; (m = TERM.exec(src)); pos = TERM.lastIndex) {
    if (m[0] === "" || (pos > 0 && !m[1])) return null; // terms after the first need a sign
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) {
      const count = m[2] ? Number(m[2]) : 1;
      const sides = Number(m[3]);
      diceCount += count;
      if (count < 1 || sides < 2 || sides > 1000 || diceCount > 100)
        return null;
      const results = Array.from(
        { length: count },
        () => 1 + Math.floor(rand() * sides),
      );
      out.dice.push({ sides, results, sign });
      out.total += sign * results.reduce((a, b) => a + b, 0);
    } else {
      out.modifier += sign * Number(m[4]);
      out.total += sign * Number(m[4]);
    }
  }
  return pos === src.length && out.dice.length > 0 ? out : null;
}
