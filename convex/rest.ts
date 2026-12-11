// Short and long rests (2024 rules) on a sheet's fields. Pure, so it can be tested with plain node.
import { ConvexError } from "convex/values";
import { roll, type Roll } from "./dice.ts";
import { int, sheetMath, signed } from "./sheetRolls.ts";

type Data = Record<string, string | boolean>;

// "Hit dice max": "5d10" = 5 dice of d10; "d10" = one per level.
// shortcut: multiclass "2d10+3d8" counts 5 dice of the biggest (d10); track per die if anyone asks.
export function hitDice(data: Data) {
  const max = typeof data.hdMax === "string" ? data.hdMax : "";
  const terms = [...max.matchAll(/(\d*)\s*d\s*(\d+)/gi)];
  if (!terms.length) return null;
  const level = Math.max(1, int(data.level) ?? 1);
  const count = terms.reduce((n, t) => n + (t[1] ? Number(t[1]) : level), 0);
  const sides = Math.max(...terms.map((t) => Number(t[2])));
  const spent = Math.min(count, Math.max(0, int(data.hdSpent) ?? 0));
  return { count, sides, spent, left: count - spent };
}

const hpText = (hp: number, max: number | undefined) =>
  `${hp}${max !== undefined ? `/${max}` : ""} HP`;

// Spends hit dice: each heals its roll + CON modifier, up to max HP. Pact slots come back.
// No number: one die if there's one left, else none (the rest still brings pact slots back).
export function shortRest(
  data: Data,
  dice: number = hitDice(data)?.left ? 1 : 0,
): { values: Data; roll?: Roll; text: string } {
  if (!Number.isInteger(dice) || dice < 0 || dice > 40)
    throw new ConvexError(
      "Spend a whole number of hit dice, like /shortrest 2",
    );
  const max = int(data.hpMax);
  const hp = int(data.hp) ?? 0;
  // Pact Magic slots come back on any short rest, dice spent or not.
  const pact: Data = int(data.pactUsed) ? { pactUsed: "" } : {};
  const pactText = int(data.pactUsed) ? ", pact slots back" : "";
  if (dice === 0)
    return {
      values: pact,
      text: `Short rest · ${hpText(hp, max)}${pactText}`,
    };
  const hd = hitDice(data);
  if (!hd)
    throw new ConvexError("Fill in Hit dice max on the sheet first, like 5d10");
  if (dice > hd.left)
    throw new ConvexError(
      hd.left
        ? `Only ${hd.left} hit ${hd.left === 1 ? "die" : "dice"} left`
        : "No hit dice left. A long rest brings them back",
    );
  const con = sheetMath(data).mod("con") * dice;
  const r = roll(`${dice}d${hd.sides}${con ? signed(con) : ""}`)!;
  const healed = Math.max(0, r.total);
  const next = max !== undefined ? Math.min(max, hp + healed) : hp + healed;
  return {
    values: { ...pact, hp: String(next), hdSpent: String(hd.spent + dice) },
    roll: r,
    text: `Short rest · ${hpText(next, max)}${pactText}`,
  };
}

// Back to max HP, every hit die and spell slot (Pact Magic too) back, one less exhaustion, death saves cleared.
export function longRest(data: Data): { values: Data; text: string } {
  const max = int(data.hpMax);
  const exhaustion = Math.max(0, (int(data.exhaustion) ?? 0) - 1);
  const values: Data = {
    hdSpent: "",
    exhaustion: exhaustion ? String(exhaustion) : "",
  };
  if (max !== undefined) values.hp = String(max);
  for (let lvl = 1; lvl <= 9; lvl++) values[`slot${lvl}Used`] = "";
  values.pactUsed = "";
  for (const kind of ["Successes", "Failures"])
    for (let i = 0; i < 3; i++) values[`death${kind}${i}`] = false;
  const hp = max ?? int(data.hp) ?? 0;
  return {
    values,
    text: `Long rest · ${hpText(hp, max)}, hit dice and spell slots back`,
  };
}
