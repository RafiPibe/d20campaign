import { findByName, useList } from "./open5e";

// Spells from the free 2024 rules (SRD 5.2) via Open5e (~85 KB, loaded once, searched locally).
export type Spell = {
  key: string;
  name: string;
  level: number;
  school: { name: string };
  classes: { name: string }[];
  casting_time: string;
  range_text: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  verbal: boolean;
  somatic: boolean;
  material: boolean;
  material_specified: string | null;
  damage_roll: string | null;
  damage_types: string[];
  saving_throw_ability: string | null;
  attack_roll: boolean;
  desc: string;
  higher_level: string | null;
};

const PATH =
  "spells/?document__key=srd-2024&limit=500&fields=key,name,level,school,classes,casting_time,range_text,duration,concentration,ritual,verbal,somatic,material,material_specified,damage_roll,damage_types,saving_throw_ability,attack_roll,desc,higher_level";

export const MAX_SPELLS = 40; // spell rows a sheet holds

// Starts loading when first used; spells is undefined until it arrives.
export function useSpells() {
  const { list, error } = useList<Spell>(PATH);
  return { spells: list, error };
}

export const findSpells = findByName<Spell>;

const TIMES: Record<string, string> = {
  action: "1 Action",
  "bonus-action": "1 Bonus Action",
  reaction: "1 Reaction",
  "1minute": "1 minute",
  "10minutes": "10 minutes",
  "1hour": "1 hour",
  "8hours": "8 hours",
  "12hours": "12 hours",
  "24hours": "24 hours",
};
export const castingTime = (s: Spell) =>
  TIMES[s.casting_time] ?? s.casting_time;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const levelText = (s: Spell) =>
  s.level
    ? `Level ${s.level} ${s.school.name.toLowerCase()}`
    : `${s.school.name} cantrip`;

// The full text: description, then materials and what higher slots do.
export function spellText(s: Spell) {
  return [
    s.desc,
    s.material_specified && `Material: ${s.material_specified}`,
    s.higher_level && `Using a higher-level spell slot: ${s.higher_level}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// One spell as sheet fields for row i (sp{i}...). Empty values clear what was there,
// so picking a spell replaces the card; the source tag is left alone.
export function toSheetFields(s: Spell, i: number) {
  const p = `sp${i}`;
  return {
    [`${p}Level`]: s.level ? String(s.level) : "C",
    [`${p}Name`]: s.name,
    [`${p}Time`]: castingTime(s),
    [`${p}Range`]: s.range_text,
    [`${p}Dur`]: cap(s.duration),
    [`${p}Dice`]: s.damage_roll ?? "",
    [`${p}C`]: s.concentration,
    [`${p}R`]: s.ritual,
    [`${p}V`]: s.verbal,
    [`${p}S`]: s.somatic,
    [`${p}M`]: s.material,
    [`${p}Atk`]: s.attack_roll,
    [`${p}Notes`]: spellText(s).slice(0, 5000),
  } as Record<string, string | boolean>;
}
