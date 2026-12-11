// Pure dice parser/roller. No Convex imports so it can be tested with plain node.
export type Roll = {
  expr: string;
  dice: { sides: number; results: number[]; sign: 1 | -1 }[];
  modifier: number;
  total: number;
  keep?: "high" | "low"; // advantage / disadvantage: the first d20 group holds both dice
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

// Hit die per class (2024 rules), for "/hpr fighter" or "/hpr wizard +1".
export const HIT_DICE: Record<string, number> = {
  barbarian: 12,
  fighter: 10,
  paladin: 10,
  ranger: 10,
  bard: 8,
  cleric: 8,
  druid: 8,
  monk: 8,
  rogue: 8,
  warlock: 8,
  sorcerer: 6,
  wizard: 6,
};

// "fighter+2" → 1d10+2 labelled "Fighter HP"; null for an unknown class or bad modifier.
export function hpRoll(rest: string): { roll: Roll; label: string } | null {
  const [, cls, mod = ""] =
    rest.trim().match(/^([a-z]+)\s*([+-]\s*\d+)?$/i) ?? [];
  const sides = cls && HIT_DICE[cls.toLowerCase()];
  const r = sides ? roll(`1d${sides}${mod.replace(/\s/g, "")}`) : null;
  return (
    r && {
      roll: r,
      label: `${cls[0].toUpperCase()}${cls.slice(1).toLowerCase()} HP`,
    }
  );
}

// "stealth adv" -> "stealth", high; "1d20+3 dis" -> "1d20+3", low. Also advantage, disadv, disadvantage.
export function splitAdvantage(text: string): {
  text: string;
  keep?: "high" | "low";
} {
  const m = text
    .trim()
    .match(/^(?:(.*\S)\s+)?(adv|advantage|dis|disadv|disadvantage)$/i);
  if (!m) return { text: text.trim() };
  return { text: m[1] ?? "", keep: /^adv/i.test(m[2]) ? "high" : "low" };
}

// Rolls the roll's first lone d20 a second time and keeps the higher (or lower) one.
// A roll without a d20 is returned as it was.
export function withAdvantage(
  r: Roll,
  keep: "high" | "low",
  rand: () => number = Math.random,
): Roll {
  const i = r.dice.findIndex((d) => d.sides === 20 && d.results.length === 1);
  if (i < 0) return r;
  const first = r.dice[i].results[0];
  const second = 1 + Math.floor(rand() * 20);
  const kept =
    keep === "high" ? Math.max(first, second) : Math.min(first, second);
  return {
    ...r,
    expr: `${r.expr} ${keep === "high" ? "adv" : "dis"}`,
    keep,
    dice: r.dice.map((d, j) =>
      j === i ? { ...d, results: [first, second] } : d,
    ),
    total: r.total + r.dice[i].sign * (kept - first),
  };
}

// "/asr": an ability score, 4d6 with the lowest die dropped (shown as a minus).
export function abilityRoll(rand: () => number = Math.random): Roll {
  const results = Array.from({ length: 4 }, () => 1 + Math.floor(rand() * 6));
  const low = Math.min(...results);
  const sum = results.reduce((a, b) => a + b, 0);
  return {
    expr: "4d6 drop lowest",
    dice: [{ sides: 6, results, sign: 1 }],
    modifier: -low,
    total: sum - low,
  };
}
