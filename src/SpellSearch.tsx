import { useMutation, useQuery } from "convex/react";
import { Prose } from "./Prose";
import { useState } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";
import {
  castingTime,
  findSpells,
  levelText,
  MAX_SPELLS,
  toSheetFields,
  useSpells,
  type Spell,
} from "./spells";

// Left-sidebar spell lookup: search the 2024 free rules, read a spell, add it to my sheet.
// No campaignId (the homepage): browse only.
export function SpellSearch({ campaignId }: { campaignId?: Id<"campaigns"> }) {
  const { spells, error: loadError } = useSpells();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<number | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sheet = useQuery(api.sheets.get, campaignId ? { campaignId } : "skip");
  const save = useMutation(api.sheets.set);

  // Spell rows already used on my sheet, and the names on it.
  const used = new Set<number>();
  const mine = new Set<string>();
  for (const [k, v] of Object.entries(sheet ?? {})) {
    const m = /^sp(\d+)([A-Z]\w*)$/.exec(k);
    if (!m) continue;
    used.add(Number(m[1]));
    if (m[2] === "Name" && typeof v === "string") mine.add(v.toLowerCase());
  }
  const free = Array.from({ length: MAX_SPELLS }, (_, i) => i).find(
    (i) => !used.has(i),
  );
  // A class name anywhere in the search ("wizard", "cleric fire") keeps that class's spells;
  // the other words search the names.
  const classes = new Set(
    spells?.flatMap((s) => s.classes.map((c) => c.name.toLowerCase())),
  );
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const byClass = words.filter((w) => classes.has(w));
  const list = spells
    ? findSpells(
        spells.filter(
          (s) =>
            (level === null || s.level === level) &&
            byClass.every((c) =>
              s.classes.some((x) => x.name.toLowerCase() === c),
            ),
        ),
        words.filter((w) => !classes.has(w)).join(" "),
        byClass.length ? 500 : 60,
      )
    : [];

  const add = (s: Spell) => {
    if (free === undefined || !campaignId) return;
    setError(null);
    void save({ campaignId, values: toSheetFields(s, free) }).catch((e) =>
      setError(errorText(e)),
    );
  };

  return (
    <div className="flex max-h-[calc(100dvh-120px)] flex-col gap-3">
      <h2 className="font-medium">Spells</h2>
      <label className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-raised px-3 focus-within:border-accent">
        <Search size={15} strokeWidth={1.5} className="shrink-0 text-fg3" />
        <input
          autoFocus
          // outline-none! beats the global focus ring: the box around it already shows focus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search spells or a class"
          aria-label="Search spells"
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none! placeholder:text-fg3"
        />
      </label>
      <div
        className="grid grid-cols-11 gap-0.5"
        role="group"
        aria-label="Level"
      >
        {[null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
          <button
            key={String(l)}
            aria-pressed={level === l}
            onClick={() => setLevel(l)}
            className={`h-7 rounded-[6px] text-[12px] tabular-nums transition-colors ${level === l ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
          >
            {l === null ? "All" : l === 0 ? "C" : l}
          </button>
        ))}
      </div>
      {(loadError ?? error) && (
        <p role="alert" className="text-[13px] text-neg">
          {loadError ?? error}
        </p>
      )}
      {!spells && !loadError && (
        <p className="text-[13px] text-fg3">Loading spells…</p>
      )}
      {spells && !list.length && (
        <p className="text-[13px] text-fg3">No spells match</p>
      )}
      <ul className="-mx-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto px-1">
        {list.map((s) => {
          const open = openKey === s.key;
          return (
            <li key={s.key} className="flex flex-col">
              <button
                aria-expanded={open}
                onClick={() => setOpenKey(open ? null : s.key)}
                className={`flex h-8 items-center gap-2 rounded-[6px] px-2 text-left text-[13px] transition-colors ${open ? "bg-raised text-fg" : "text-fg2 hover:bg-raised hover:text-fg"}`}
              >
                <span className="truncate">{s.name}</span>
                <span className="ml-auto shrink-0 text-[11px] text-fg3">
                  {s.level ? `Level ${s.level}` : "Cantrip"}
                </span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className={`shrink-0 text-fg3 transition-transform ${open ? "" : "-rotate-90"}`}
                />
              </button>
              {open && (
                <SpellDetails
                  s={s}
                  onSheet={mine.has(s.name.toLowerCase())}
                  full={free === undefined}
                  onAdd={campaignId && (() => add(s))}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SpellDetails({
  s,
  onSheet,
  full,
  onAdd,
}: {
  s: Spell;
  onSheet: boolean;
  full: boolean;
  onAdd: (() => void) | undefined;
}) {
  const components = [
    s.verbal && "V",
    s.somatic && "S",
    s.material && (s.material_specified ? `M (${s.material_specified})` : "M"),
  ]
    .filter(Boolean)
    .join(", ");
  const rows: [string, string][] = [
    ["Casting time", castingTime(s) + (s.ritual ? " or ritual" : "")],
    ["Range", s.range_text],
    ["Duration", (s.concentration ? "Concentration, " : "") + s.duration],
    ["Components", components || "None"],
  ];
  if (s.damage_roll)
    rows.push(["Dice", [s.damage_roll, ...s.damage_types].join(" ")]);
  if (s.saving_throw_ability)
    rows.push([
      "Save",
      s.saving_throw_ability.replace(/^./, (c) => c.toUpperCase()),
    ]);
  if (s.classes.length)
    rows.push(["Classes", s.classes.map((c) => c.name).join(", ")]);
  return (
    <div className="mt-1 mb-2 flex flex-col gap-2 rounded-[10px] border border-line p-2.5">
      <p className="text-[12px] text-fg3">{levelText(s)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg3">{k}</dt>
            <dd className="text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="text-[12px] leading-snug whitespace-pre-wrap text-fg2">
        <Prose text={s.desc} />
      </div>
      {s.higher_level && (
        <p className="text-[12px] leading-snug text-fg2">
          <span className="text-fg">Using a higher-level spell slot. </span>
          <Prose text={s.higher_level} />
        </p>
      )}
      {onAdd && (
        <button
          disabled={onSheet || full}
          onClick={onAdd}
          className="flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-raised text-[13px] font-medium text-fg hover:bg-raised/70 disabled:text-fg3"
        >
          {!onSheet && <Plus size={14} strokeWidth={1.75} />}
          {onSheet
            ? "On your sheet"
            : full
              ? "Your spell list is full"
              : "Add to my sheet"}
        </button>
      )}
    </div>
  );
}
