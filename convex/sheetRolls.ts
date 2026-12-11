import { ConvexError } from "convex/values";

type Data = Record<string, string | boolean>;
type Planned = { expr: string; label: string; later?: boolean }; // later: damage, rolled on request

// Shared with the sheet (src/Sheet.tsx) so chat rolls and sheet buttons use the same math.
export const ABILITIES = [
  ["str", "Strength", ["Athletics"]],
  ["dex", "Dexterity", ["Acrobatics", "Sleight of Hand", "Stealth"]],
  ["con", "Constitution", []],
  [
    "int",
    "Intelligence",
    ["Arcana", "History", "Investigation", "Nature", "Religion"],
  ],
  [
    "wis",
    "Wisdom",
    ["Animal Handling", "Insight", "Medicine", "Perception", "Survival"],
  ],
  [
    "cha",
    "Charisma",
    ["Deception", "Intimidation", "Performance", "Persuasion"],
  ],
] as const;
export const int = (v: string | boolean | undefined) => {
  const x = parseInt(typeof v === "string" ? v : "", 10);
  return Number.isFinite(x) ? x : undefined;
};
export const signed = (x: number) => (x >= 0 ? `+${x}` : `${x}`);
export const skillKey = (s: string) => "sk" + s.replace(/\s/g, "");
// Ability modifier from the score (blank = 10), and proficiency bonus (typed, or from level).
export function sheetMath(data: Data) {
  const mod = (a: string) => Math.floor(((int(data[a]) ?? 10) - 10) / 2);
  const level = Math.max(1, int(data.level) ?? 1);
  const prof = int(data.prof) ?? 2 + Math.floor((level - 1) / 4);
  // Spell attack: proficiency + the spellcasting ability's modifier (none picked: proficiency alone).
  const ability =
    typeof data.spellAbility === "string" ? data.spellAbility : "";
  const spellAttack = prof + (ability ? mod(ability) : 0);
  // Initiative: DEX, plus proficiency once or twice for its two dots (Alert and the like).
  const init = mod("dex") + (int(data.initProf) ?? 0) * prof;
  return { mod, prof, spellAttack, init };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const text = (v: string | boolean | undefined) =>
  typeof v === "string" ? v : "";
// First dice expression in a field: "1d8+3 slashing" -> "1d8+3".
const diceIn = (s: string) =>
  /(\d*d\d+(?:\s*[+-]\s*\d+)?)/i.exec(s)?.[1].replace(/\s/g, "");

type Entry = {
  name: string;
  aliases?: string[];
  hint: string; // shown in chat's autocomplete
  plan: () => Planned[];
};

// Everything on a sheet that "/r <name>" can roll: weapons and spells first, then the d20 rolls.
function rollEntries(data: Data): Entry[] {
  const { mod, prof, spellAttack, init } = sheetMath(data);
  const d20 = (bonus: number, label: string) => ({
    hint: signed(bonus),
    plan: () => [{ expr: `1d20${signed(bonus)}`, label }],
  });
  const entries: Entry[] = [];
  for (let i = 0; i < 6; i++) {
    const name = text(data[`atk${i}Name`]).trim();
    if (!name) continue;
    const bonus = parseInt(text(data[`atk${i}Bonus`]), 10); // "DC 13" has no attack roll
    const dice = diceIn(text(data[`atk${i}Damage`]));
    const plan: Planned[] = [];
    if (Number.isFinite(bonus))
      plan.push({ expr: `1d20${signed(bonus)}`, label: `${name} attack` });
    if (dice)
      plan.push({
        expr: dice,
        label: `${name} damage`,
        later: plan.length > 0,
      });
    entries.push({
      name,
      hint: plan.map((p) => p.expr.replace(/^1d20/, "")).join(" · "),
      plan: () => plan,
    });
  }
  for (let i = 0; i < 40; i++) {
    const name = text(data[`sp${i}Name`]).trim();
    if (!name) continue;
    // The card's dice; older sheets only had dice in the notes.
    const dice =
      diceIn(text(data[`sp${i}Dice`])) ?? diceIn(text(data[`sp${i}Notes`]));
    // Attack spells (Eldritch Blast) roll 1d20 + spell attack bonus first; damage waits, as with weapons.
    const plan: Planned[] = [];
    if (data[`sp${i}Atk`] === true)
      plan.push({
        expr: `1d20${signed(spellAttack)}`,
        label: `${name} attack`,
      });
    if (dice)
      plan.push({
        expr: dice,
        label: plan.length ? `${name} damage` : name,
        later: plan.length > 0,
      });
    entries.push({
      name,
      hint: ["spell", ...plan.map((p) => p.expr.replace(/^1d20/, ""))].join(
        " · ",
      ),
      plan: () => plan,
    });
  }
  entries.push({
    name: "Initiative",
    aliases: ["init"],
    ...d20(init, "Initiative"),
  });
  for (const [a, ability, skills] of ABILITIES) {
    entries.push({
      name: ability,
      aliases: [a, `${a} check`, `${ability} check`],
      ...d20(mod(a), `${ability} check`),
    });
    entries.push({
      name: `${ability} save`,
      aliases: [`${a} save`, `${ability} saving throw`, `${a} saving throw`],
      ...d20(mod(a) + (int(data[`${a}Save`]) ? prof : 0), `${ability} save`),
    });
    for (const s of skills)
      entries.push({
        name: s,
        ...d20(mod(a) + (int(data[skillKey(s)]) ?? 0) * prof, s),
      });
  }
  return entries;
}

// For chat's autocomplete after "/r ".
export const rollOptions = (data: Data) =>
  rollEntries(data).map(({ name, hint }) => ({ name, hint }));

// "/r perception", "/r str save", "/r Flail" or "/r divine spark", from the roller's sheet.
// Skills, checks, saves and initiative roll 1d20 + their bonus. Weapons roll 1d20 + their attack
// bonus, then their damage dice; spells roll the dice in their notes. Null when nothing matches.
export function sheetRolls(data: Data, query: string): Planned[] | null {
  const q = norm(query);
  if (!q) return null;
  const entries = rollEntries(data);
  // Exact name first; otherwise one name that starts with or contains what was typed.
  let hits = entries.filter(
    (e) => norm(e.name) === q || e.aliases?.some((x) => norm(x) === q),
  );
  if (!hits.length) hits = entries.filter((e) => norm(e.name).startsWith(q));
  if (!hits.length) hits = entries.filter((e) => norm(e.name).includes(q));
  if (!hits.length) return null;
  const names = [...new Set(hits.map((e) => e.name))];
  if (names.length > 1)
    throw new ConvexError(`Which one? ${names.slice(0, 5).join(", ")}`);
  const plan = hits[0].plan();
  if (!plan.length)
    throw new ConvexError(
      `${hits[0].name} has nothing to roll. Add an attack bonus or dice (like 1d8+3) on your sheet`,
    );
  return plan;
}
