// Pure, so it can be tested with plain node.
import { HIT_DICE } from "../convex/dice.ts";

export type Suggestion = { value: string; label: string; hint: string };

// dm: only the DM is shown it (players don't see /gr, like the dice roller's GM option).
const COMMANDS: (Suggestion & { dm?: boolean })[] = [
  { value: "/r ", label: "/r", hint: "roll for everyone" },
  {
    value: "/gr ",
    label: "/gr",
    hint: "GM roll, only the DM sees it",
    dm: true,
  },
  { value: "/sr ", label: "/sr", hint: "secret roll, only you and the DM see it" },
  { value: "/hpr ", label: "/hpr", hint: "roll hit points for a class" },
  {
    value: "/asr",
    label: "/asr",
    hint: "ability score: 4d6, drop the lowest",
  },
  {
    value: "/shortrest ",
    label: "/shortrest",
    hint: "spend hit dice to heal: /shortrest 2",
  },
  {
    value: "/longrest",
    label: "/longrest",
    hint: "full HP, hit dice and spell slots back",
  },
  { value: "/w ", label: "/w", hint: "whisper to a player or the DM" },
  {
    value: "/clearchat",
    label: "/clearchat",
    hint: "DM: delete the whole chat history",
    dm: true,
  },
];

const ADVANTAGE = [
  ["adv", "advantage: roll the d20 twice, keep the higher"],
  ["dis", "disadvantage: roll the d20 twice, keep the lower"],
] as const;

// "/" lists commands; "/w jo" lists players whose name starts with "jo";
// "/r fl" lists what on my sheet matches (weapons, spells, skills, saves); "/r fl " offers adv / dis.
export function suggest(
  input: string,
  names: string[],
  isDm = false,
  rollables: { name: string; hint: string }[] = [],
): Suggestion[] {
  if (/^\/\S*$/.test(input)) {
    const typed = input.toLowerCase();
    return COMMANDS.filter(
      (c) => (isDm || !c.dm) && c.label.startsWith(typed) && c.value !== input,
    ).map(({ value, label, hint }) => ({ value, label, hint }));
  }
  const hp = input.match(/^\/hpr (\S*)$/i);
  if (hp) {
    const q = hp[1].toLowerCase();
    if (HIT_DICE[q]) return [];
    return Object.entries(HIT_DICE)
      .filter(([c]) => c.startsWith(q))
      .map(([c, d]) => ({
        value: `/hpr ${c}`,
        label: c[0].toUpperCase() + c.slice(1),
        hint: `d${d} hit die`,
      }));
  }
  const r = input.match(/^\/(r|roll|gr|gmroll|sr) (.*)$/i);
  if (r) {
    // After a finished roll and a space: "adv" or "dis" ("/r stealth ", "/r 1d20+3 d").
    const finished = (s: string) =>
      /^\d*d\d+(?:[+-]\d*d?\d+)*$/i.test(s.replace(/\s/g, "")) ||
      rollables.some((x) => x.name.toLowerCase() === s.toLowerCase());
    const after = r[2].match(/^(.*\S)\s+(\S*)$/);
    if (after && finished(after[1]))
      return ADVANTAGE.filter(
        ([word]) =>
          word.startsWith(after[2].toLowerCase()) &&
          word !== after[2].toLowerCase(),
      ).map(([word, hint]) => ({
        value: `/${r[1]} ${after[1]} ${word}`,
        label: word,
        hint,
      }));
    const q = r[2].toLowerCase().trim();
    // Dice ("1d20+3", "d8") or a finished name: nothing to suggest.
    if (/^\d|^d\d/.test(q) || rollables.some((x) => x.name.toLowerCase() === q))
      return [];
    const starts = rollables.filter((x) => x.name.toLowerCase().startsWith(q));
    const inside = rollables.filter(
      (x) => !starts.includes(x) && x.name.toLowerCase().includes(q),
    );
    return [...starts, ...inside].slice(0, 6).map((x) => ({
      value: `/${r[1]} ${x.name}`,
      label: x.name,
      hint: x.hint,
    }));
  }
  const partial = input.match(/^\/w (.*)$/i)?.[1];
  if (partial === undefined) return [];
  const lower = partial.toLowerCase();
  // A full name plus a space means the message has started: stop suggesting.
  if (names.some((n) => lower.startsWith(n.toLowerCase() + " "))) return [];
  return names
    .filter((n) => n.toLowerCase().startsWith(lower))
    .slice(0, 6)
    .map((n) => ({ value: `/w ${n} `, label: n, hint: "whisper" }));
}
