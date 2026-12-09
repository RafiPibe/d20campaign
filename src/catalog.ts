import { useList } from "./open5e";
import { sheetMath, signed } from "../convex/sheetRolls";

// Equipment from the free 2024 rules (SRD 5.2) via Open5e: 203 items with their weapon and
// armor stats (~17 KB) and 760 magic items (~69 KB), both loaded once and searched locally.

type Data = Record<string, string | boolean>;
type Named = { name: string };

export type Weapon = {
  damage_type: Named;
  damage_dice: string;
  is_simple: boolean;
  properties: {
    property: { name: string; type: string | null; desc: string };
    detail: string | null;
  }[];
};
export type Armor = {
  category: string;
  ac_base: number;
  ac_display: string;
  ac_add_dexmod: boolean;
  ac_cap_dexmod: number | null;
  grants_stealth_disadvantage: boolean;
  strength_score_required: number | null;
};
export type Item = {
  key: string;
  name: string;
  desc: string;
  category: Named;
  weapon: Weapon | null;
  armor: Armor | null;
  weight: string;
  cost: string;
};
export type MagicItem = {
  key: string;
  name: string;
  desc: string;
  category: Named;
  rarity: Named | null;
  requires_attunement: boolean;
  attunement_detail: string | null;
};
// One list for the catalog: plain items and magic items side by side.
export type Entry = (Item & { magic?: false }) | (MagicItem & { magic: true });

export const useItems = () =>
  useList<Item>(
    "items/?document__key__in=srd-2024&limit=500&depth=1&fields=key,name,desc,category,weapon,armor,weight,cost",
  ).list;
export const useMagicItems = () =>
  useList<MagicItem>(
    "magicitems/?document__key__in=srd-2024&limit=1000&fields=key,name,desc,category,rarity,requires_attunement,attunement_detail",
  ).list;

export const GROUPS = [
  ["weapons", "Weapons"],
  ["armor", "Armor"],
  ["tools", "Tools"],
  ["gear", "Gear"],
  ["potions", "Potions and poisons"],
  ["magic", "Magic items"],
  ["mounts", "Mounts and vehicles"],
] as const;
export type Group = (typeof GROUPS)[number][0];

export function groupOf(e: Entry): Group {
  const c = e.category.name;
  if (c === "Potion" || c === "Poison") return "potions";
  if (e.magic) return "magic";
  if (c === "Weapon") return "weapons";
  if (c === "Armor" || c === "Shield") return "armor";
  if (c === "Tools") return "tools";
  if (c === "Mount" || c.endsWith("Vehicle")) return "mounts";
  return "gear";
}

// "Finesse, Light, Thrown (range 20/60), Mastery: Nick"
export function weaponTraits(w: Weapon) {
  return w.properties
    .map(({ property: p, detail }) =>
      p.type === "Mastery"
        ? `Mastery: ${p.name}`
        : detail
          ? `${p.name} (${detail})`
          : p.name,
    )
    .join(", ");
}

const has = (w: Weapon, name: string) =>
  w.properties.some((p) => p.property.name === name);

// A weapon as an attack row: bonus = proficiency + STR (DEX for ranged, the better one for
// finesse), and damage adds the same modifier.
export function weaponRow(
  item: Item & { weapon: Weapon },
  data: Data,
  i: number,
) {
  const { mod, prof } = sheetMath(data);
  const w = item.weapon;
  const m = has(w, "Ammunition")
    ? mod("dex")
    : has(w, "Finesse")
      ? Math.max(mod("str"), mod("dex"))
      : mod("str");
  return {
    [`atk${i}Name`]: item.name,
    [`atk${i}Bonus`]: signed(prof + m),
    [`atk${i}Damage`]: `${w.damage_dice}${m ? signed(m) : ""} ${w.damage_type.name.toLowerCase()}`,
    [`atk${i}Notes`]: weaponTraits(w),
  };
}

// Armor sets what's worn and the AC; a shield ticks the shield box.
export function armorFields(item: Item & { armor: Armor }, data: Data): Data {
  if (item.name === "Shield") return { shield: true };
  const a = item.armor;
  const dex = sheetMath(data).mod("dex");
  const add = a.ac_add_dexmod
    ? a.ac_cap_dexmod === null
      ? dex
      : Math.min(dex, a.ac_cap_dexmod)
    : 0;
  return { armorWorn: item.name, ac: String(a.ac_base + add) };
}

const text = (v: string | boolean | undefined) =>
  typeof v === "string" ? v : "";
const firstFree = (data: Data, key: (i: number) => string, n: number) =>
  Array.from({ length: n }, (_, i) => i).find((i) => !text(data[key(i)]));
const appendLine = (data: Data, k: string, line: string) => ({
  [k]: [text(data[k]).trimEnd(), line].filter(Boolean).join("\n"),
});

// Where "Add to my sheet" puts an entry, and the fields it writes (null: nowhere left).
export function addToSheet(
  e: Entry,
  data: Data,
): { label: string; values: Data | null } {
  if (!e.magic && e.weapon) {
    const i = firstFree(data, (i) => `atk${i}Name`, 6);
    if (i !== undefined)
      return {
        label: "Add to attacks",
        values: weaponRow({ ...e, weapon: e.weapon }, data, i),
      };
    return {
      label: "Add to weapons",
      values: appendLine(data, "weapons", e.name),
    };
  }
  if (!e.magic && e.armor)
    return {
      label: e.name === "Shield" ? "Use shield" : "Wear it (sets AC)",
      values: armorFields({ ...e, armor: e.armor }, data),
    };
  const g = groupOf(e);
  // Potions, poisons and thrown things like Acid with no weapon stats get used up.
  if (g === "potions" || g === "weapons")
    return {
      label: "Add to consumables",
      values: appendLine(data, "consumables", e.name),
    };
  if (e.magic) {
    const i = firstFree(data, (i) => `magic${i}`, 5);
    return {
      label:
        i === undefined ? "Magic item rows are full" : "Add to magic items",
      values: i === undefined ? null : { [`magic${i}`]: e.name },
    };
  }
  return { label: "Add to gear", values: appendLine(data, "gear", e.name) };
}
