import { useMutation, useQuery } from "convex/react";
import { Prose } from "./Prose";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  ChevronDown,
  Coffee,
  FileUp,
  Minus,
  Moon,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { hitDice } from "../convex/rest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";
import { D20Icon } from "./ui";
import { findByName } from "./open5e";
import { armorFields, useItems, useMagicItems, weaponRow } from "./catalog";
import { MAX_SPELLS, toSheetFields, useSpells } from "./spells";
import {
  ABILITIES,
  int,
  sheetMath,
  signed,
  skillKey,
} from "../convex/sheetRolls";

// A 5e (2024) character sheet: one per player, seen only by that player and the DM.
// Fields are stored as a flat map; scores, modifiers, saves, skills and spell DC are computed.

type Data = Record<string, string | boolean>;
type Member = { userId: Id<"users">; name: string; role: "dm" | "player" };

const Ctx = createContext<{
  data: Data;
  set: (k: string, v: string | boolean) => void;
  setMany: (values: Data) => void;
  roll: (expr: string, label: string) => void;
  rest: (kind: "short" | "long", dice?: number) => void;
}>(null!);

const input =
  "h-8 min-w-0 rounded-[8px] border border-line bg-raised px-2 text-[13px] text-fg outline-none placeholder:text-fg3 focus:border-accent";

function useSheet() {
  const { data, ...rest } = useContext(Ctx);
  return { data, ...sheetMath(data), ...rest };
}

export function Sheet({
  campaignId,
  isDm,
  members,
}: {
  campaignId: Id<"campaigns">;
  isDm: boolean;
  members: Member[];
}) {
  const players = members.filter((m) => m.role === "player");
  const names = useQuery(api.sheets.names, isDm ? { campaignId } : "skip");
  const npcs = names?.filter((n) => !n.userId) ?? [];
  // The DM picks a player (by user id) or one of their NPC sheets (by sheet id).
  const [picked, setPicked] = useState<string | null>(null);
  const pick = isDm
    ? ((picked &&
        [...players.map((p) => p.userId), ...npcs.map((n) => n.sheetId)].find(
          (id) => id === picked,
        )) ??
      players[0]?.userId ??
      npcs[0]?.sheetId)
    : undefined;
  const npc = npcs.find((n) => n.sheetId === pick);
  const who = npc
    ? { sheetId: npc.sheetId }
    : { userId: pick as Id<"users"> | undefined };
  const [tab, setTab] = useState<"main" | "spells" | "gear" | "story">("main");
  const data = useQuery(
    api.sheets.get,
    isDm && !pick ? "skip" : { campaignId, ...who },
  );
  const save = useMutation(api.sheets.set);
  const remove = useMutation(api.sheets.remove);
  const createNpc = useMutation(api.sheets.createNpc);
  const rest = useMutation(api.sheets.rest);
  const send = useMutation(api.messages.send);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(errorText(e));
  const whose = npc
    ? `the sheet ${npc.name || "Unnamed NPC"}`
    : isDm
      ? `${players.find((p) => p.userId === pick)?.name}'s sheet`
      : "your sheet";
  const [importing, setImporting] = useState(false);
  // A filled copy of the PDF from Tools replaces the whole sheet.
  const importPdf = async (file: File) => {
    setError(null);
    setImporting(true);
    try {
      const { readPdf, toSheet } = await import("./pdfSheet");
      const values = toSheet(await readPdf(await file.arrayBuffer()));
      if (!Object.keys(values).length)
        return setError(
          "Nothing to import. Use a filled copy of the character sheet from Tools on the home page",
        );
      if (
        !confirm(`Replace ${whose} with the PDF? Everything on it now is wiped`)
      )
        return;
      // New fields first, then the old ones cleared, 40 to a save (the server's limit).
      const entries = [
        ...Object.entries(values),
        ...Object.keys(data ?? {})
          .filter((k) => !(k in values))
          .map((k) => [k, ""] as const),
      ];
      for (let i = 0; i < entries.length; i += 40)
        await save({
          campaignId,
          ...who,
          values: Object.fromEntries(entries.slice(i, i + 40)),
        });
    } catch (e) {
      fail(e);
    } finally {
      setImporting(false);
    }
  };
  const newNpc = () => {
    setError(null);
    void createNpc({ campaignId, name: "New NPC" }).then(setPicked, fail);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-line p-2">
        <div className="flex items-center gap-2">
          {isDm ? (
            <>
              <select
                aria-label="Sheet"
                value={pick}
                disabled={!pick}
                onChange={(e) => setPicked(e.target.value)}
                className={`${input} flex-1`}
              >
                {!pick && <option>No sheets yet</option>}
                {players.length > 0 && (
                  <optgroup label="Players">
                    {players.map((p) => {
                      const name = names?.find(
                        (n) => n.userId === p.userId,
                      )?.name;
                      return (
                        <option key={p.userId} value={p.userId}>
                          {p.name}
                          {name ? ` - ${name}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                )}
                {npcs.length > 0 && (
                  <optgroup label="NPCs and enemies">
                    {npcs.map((n) => (
                      <option key={n.sheetId} value={n.sheetId}>
                        {n.name || "Unnamed NPC"}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                onClick={newNpc}
                title="New NPC or enemy sheet"
                aria-label="New NPC sheet"
                className="grid size-8 shrink-0 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
              >
                <Plus size={16} strokeWidth={1.5} />
              </button>
            </>
          ) : (
            <span className="flex-1 px-1 text-[13px] text-fg2">My sheet</span>
          )}
          <label
            title="Import a filled PDF character sheet"
            className={`grid size-8 shrink-0 place-items-center rounded-[8px] text-fg2 focus-within:outline focus-within:outline-accent hover:bg-raised hover:text-fg ${!data || importing ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
          >
            <FileUp size={16} strokeWidth={1.5} />
            <input
              type="file"
              accept="application/pdf"
              aria-label="Import PDF sheet"
              disabled={!data || importing}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void importPdf(file);
              }}
            />
          </label>
          <button
            disabled={!data || (!npc && !Object.keys(data).length)}
            onClick={() => {
              if (!confirm(`Delete ${whose}? Everything on it is wiped`))
                return;
              setError(null);
              setPicked(null);
              void remove({ campaignId, ...who }).catch(fail);
            }}
            title="Delete this sheet"
            className="flex h-8 items-center gap-1.5 rounded-[8px] px-2 text-[12px] text-neg hover:bg-neg/10 disabled:text-fg3 disabled:opacity-50 disabled:hover:bg-transparent"
          >
            <Trash2 size={14} strokeWidth={1.5} />
            Delete sheet
          </button>
        </div>
        <div
          role="tablist"
          className="grid grid-cols-4 rounded-[8px] bg-raised p-0.5"
        >
          {(["main", "spells", "gear", "story"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`h-7 rounded-[6px] text-[12px] capitalize transition-colors ${tab === t ? "bg-card text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-fg3 hover:text-fg"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="px-3 pt-2 text-[13px] text-neg">
          {error}
        </p>
      )}
      {data && (
        <Ctx.Provider
          value={{
            data,
            set: (key, value) => {
              setError(null);
              void save({ campaignId, ...who, values: { [key]: value } }).catch(
                fail,
              );
            },
            setMany: (values) => {
              setError(null);
              void save({ campaignId, ...who, values }).catch(fail);
            },
            rest: (kind, dice) => {
              setError(null);
              void rest({ campaignId, ...who, kind, dice }).catch(fail);
            },
            roll: (expr, label) => {
              setError(null);
              void send({ campaignId, body: `/r ${expr} ${label}` }).catch(
                fail,
              );
            },
          }}
        >
          {/* Keyed by player so nothing typed for one shows on another's sheet. */}
          <div
            key={pick ?? "me"}
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
          >
            {tab === "main" && <Main />}
            {tab === "spells" && <Spells />}
            {tab === "gear" && <Gear />}
            {tab === "story" && <Story />}
          </div>
        </Ctx.Provider>
      )}
    </div>
  );
}

// Saves on blur or Enter. Keyed by the stored value, so someone else's edit replaces it.
function Text({
  k,
  label,
  className = "",
  placeholder,
  area,
  rows = 4,
  numeric,
}: {
  k: string;
  label: string;
  className?: string;
  placeholder?: string;
  area?: boolean;
  rows?: number;
  numeric?: boolean;
}) {
  const { data, set } = useContext(Ctx);
  const value = typeof data[k] === "string" ? data[k] : "";
  const props = {
    defaultValue: value,
    "aria-label": label,
    placeholder: placeholder ?? label,
    onBlur: (e: { target: { value: string } }) =>
      e.target.value !== value && set(k, e.target.value),
  };
  return area ? (
    <textarea
      key={value}
      rows={rows}
      {...props}
      className={`${input} h-auto resize-y py-1.5 leading-snug ${className}`}
    />
  ) : (
    <input
      key={value}
      {...props}
      inputMode={numeric ? "numeric" : undefined}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={`${input} ${numeric ? "text-center tabular-nums" : ""} ${className}`}
    />
  );
}

function Check({ k, label }: { k: string; label: string }) {
  const { data, set } = useContext(Ctx);
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-fg2">
      <input
        type="checkbox"
        className="size-3.5 accent-[var(--color-accent)]"
        checked={data[k] === true}
        onChange={(e) => set(k, e.target.checked)}
      />
      {label}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-[12px] border border-line p-3">
      <h3 className="text-[12px] font-medium text-fg2">{title}</h3>
      {children}
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] text-fg3">{label}</span>
      {children}
    </div>
  );
}

// Short rest spends hit dice (asks how many); long rest brings everything back. Both post in chat.
function Rests() {
  const { data, rest } = useSheet();
  const hd = hitDice(data);
  const btn =
    "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-line text-[12px] text-fg2 hover:bg-raised hover:text-fg";
  return (
    <div className="flex gap-2">
      <button
        className={btn}
        title="Spend hit dice: each heals its roll + your CON modifier"
        onClick={() => {
          if (!hd) return rest("short", 0); // no hit dice on the sheet: rest without healing
          const raw = prompt(
            `Short rest: how many hit dice to spend? ${hd.left} of ${hd.count} d${hd.sides} left`,
            hd.left ? "1" : "0",
          );
          if (raw !== null) rest("short", Number(raw.trim() || 0));
        }}
      >
        <Coffee size={14} strokeWidth={1.5} />
        Short rest
      </button>
      <button
        className={btn}
        title="Full HP, all hit dice and spell slots back, one less exhaustion"
        onClick={() =>
          confirm("Long rest? HP, hit dice and spell slots come back") &&
          rest("long")
        }
      >
        <Moon size={14} strokeWidth={1.5} />
        Long rest
      </button>
    </div>
  );
}

// Proficiency dots, like the paper sheet: the first is proficient, the second (skills only)
// expertise. Stored as "" / "1" / "2".
function ProfMark({ k, max, label }: { k: string; max: 1 | 2; label: string }) {
  const { data, set } = useContext(Ctx);
  const level = int(data[k]) ?? 0;
  const dots = max === 2 ? ["proficient", "expertise"] : ["proficient"];
  return (
    <span className="flex">
      {dots.map((name, i) => {
        const on = level > i;
        return (
          <button
            key={name}
            aria-pressed={on}
            aria-label={`${label}: ${name}`}
            title={on ? `Remove ${name}` : `Mark ${name}`}
            // Clearing the first dot clears both; ticking the second ticks both.
            onClick={() => set(k, on ? (i ? "1" : "") : String(i + 1))}
            className="grid size-4 place-items-center rounded-full hover:bg-raised"
          >
            <span
              className={`size-2.5 rounded-full border ${on ? "border-fg bg-fg" : "border-fg3"}`}
            />
          </button>
        );
      })}
    </span>
  );
}

// A computed bonus that rolls 1d20 plus it in chat.
function RollRow({
  label,
  text = label,
  bonus,
  mark,
  strong,
}: {
  label: string; // what the roll is called in chat
  text?: string; // shorter text shown in the row
  bonus: number;
  mark?: ReactNode;
  strong?: boolean;
}) {
  const { roll } = useContext(Ctx);
  return (
    <div className="flex items-center gap-1">
      {/* Fixed slot so rows with one, two or no dots line up. */}
      <span className="flex w-8 shrink-0">{mark}</span>
      <button
        onClick={() => roll(`1d20${signed(bonus)}`, label)}
        title={`Roll ${label}`}
        className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 text-left text-[12px] hover:bg-raised"
      >
        <span className="w-7 shrink-0 text-right font-medium text-fg tabular-nums">
          {signed(bonus)}
        </span>
        <span className={`truncate ${strong ? "text-fg" : "text-fg2"}`}>
          {text}
        </span>
      </button>
    </div>
  );
}

function Main() {
  const { data, set, mod, prof, init, roll } = useSheet();
  return (
    <>
      <Section title="Character">
        <Text
          k="name"
          label="Character name"
          className="h-9 text-[15px] font-medium"
        />
        <div className="grid grid-cols-2 gap-2">
          <Text k="class" label="Class" />
          <Text k="subclass" label="Subclass" />
          <Text k="species" label="Species" />
          <Text k="background" label="Background" />
          <Labeled label="Level">
            <Text k="level" label="Level" placeholder="1" numeric />
          </Labeled>
          <Labeled label="XP">
            <Text k="xp" label="XP" placeholder="0" numeric />
          </Labeled>
        </div>
      </Section>

      <Section title="Combat">
        <div className="grid grid-cols-4 gap-2">
          <Labeled label="Armor class">
            <Text k="ac" label="Armor class" placeholder="10" numeric />
          </Labeled>
          <Labeled label="Speed">
            <Text k="speed" label="Speed" placeholder="30 ft" />
          </Labeled>
          <Labeled label="Initiative">
            <button
              onClick={() => roll(`1d20${signed(init)}`, "Initiative")}
              title="Roll initiative"
              className="h-8 rounded-[8px] border border-line text-[13px] font-medium tabular-nums hover:bg-raised"
            >
              {signed(init)}
            </button>
          </Labeled>
          <Labeled label="Proficiency">
            <Text
              k="prof"
              label="Proficiency bonus"
              placeholder={signed(prof)}
              numeric
            />
          </Labeled>
        </div>
        <div className="flex gap-4">
          <Check k="shield" label="Shield" />
        </div>
        <Inspiration />
      </Section>

      <Section title="Hit points">
        <div className="grid grid-cols-3 gap-2">
          <Labeled label="Current">
            <Text k="hp" label="Current HP" placeholder="–" numeric />
          </Labeled>
          <Labeled label="Max">
            <Text k="hpMax" label="Max HP" placeholder="–" numeric />
          </Labeled>
          <Labeled label="Temp">
            <Text k="hpTemp" label="Temporary HP" placeholder="–" numeric />
          </Labeled>
          <Labeled label="Hit dice spent">
            <Text k="hdSpent" label="Hit dice spent" placeholder="0" numeric />
          </Labeled>
          <Labeled label="Hit dice max">
            <Text k="hdMax" label="Hit dice max" placeholder="1d10" />
          </Labeled>
          <Labeled label="Exhaustion">
            <Text
              k="exhaustion"
              label="Exhaustion level"
              placeholder="0"
              numeric
            />
          </Labeled>
        </div>
        <Rests />
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] text-fg3">Death saves</span>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(["Successes", "Failures"] as const).map((kind) => (
              <div
                key={kind}
                className="flex items-center gap-1.5 text-[12px] text-fg2"
              >
                {kind}
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="checkbox"
                    aria-label={`${kind} ${i + 1}`}
                    className="size-3.5 accent-[var(--color-accent)]"
                    checked={data[`death${kind}${i}`] === true}
                    onChange={(e) => set(`death${kind}${i}`, e.target.checked)}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <Labeled label="Conditions and effects">
          <Text
            k="conditions"
            label="Conditions and effects"
            placeholder="None"
          />
        </Labeled>
      </Section>

      <div className="grid grid-cols-2 gap-2">
        {ABILITIES.map(([a, name, skills]) => (
          <section
            key={a}
            className="flex flex-col gap-1 rounded-[12px] border border-line p-2"
          >
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[12px] font-medium">{name}</span>
              <Text
                k={a}
                label={`${name} score`}
                placeholder="10"
                numeric
                className="w-11"
              />
            </div>
            <RollRow
              label={`${name} check`}
              text="Check"
              bonus={mod(a)}
              strong
            />
            <RollRow
              label={`${name} save`}
              text="Save"
              bonus={mod(a) + (int(data[`${a}Save`]) ? prof : 0)}
              mark={
                <ProfMark
                  k={`${a}Save`}
                  max={1}
                  label={`${name} saving throw`}
                />
              }
            />
            {/* Same roll as the Combat section's, shown here so players see it's DEX. */}
            {a === "dex" && (
              <RollRow
                label="Initiative"
                bonus={init}
                mark={<ProfMark k="initProf" max={2} label="Initiative" />}
                strong
              />
            )}
            {skills.map((s) => (
              <RollRow
                key={s}
                label={s}
                bonus={mod(a) + (int(data[skillKey(s)]) ?? 0) * prof}
                mark={<ProfMark k={skillKey(s)} max={2} label={s} />}
              />
            ))}
          </section>
        ))}
      </div>

      <Section title="Weapons and damage cantrips">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Attack key={i} i={i} />
        ))}
      </Section>

      <Section title="Class features">
        <Text k="classFeatures" label="Class features" area rows={6} />
      </Section>
      <Section title="Species traits">
        <div className="grid grid-cols-2 gap-2">
          <Text k="size" label="Size" />
          <Text k="darkvision" label="Darkvision" />
        </div>
        <Text k="speciesTraits" label="Species traits" area />
      </Section>
      <Section title="Feats">
        <Text k="feats" label="Feats" area />
      </Section>
      <Section title="Equipment training and proficiencies">
        <span className="text-[11px] text-fg3">Armor training</span>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Check k="armorLight" label="Light" />
          <Check k="armorMedium" label="Medium" />
          <Check k="armorHeavy" label="Heavy" />
          <Check k="armorShields" label="Shields" />
        </div>
        <span className="text-[11px] text-fg3">Weapons training</span>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Check k="weaponSimple" label="Simple" />
          <Check k="weaponMartial" label="Martial" />
          <Check k="weaponImprovised" label="Improvised" />
        </div>
        <Text k="tools" label="Tools and other weapons" area rows={2} />
        <Text k="languages" label="Languages" area rows={2} />
      </Section>
    </>
  );
}

// Heroic inspiration as a count. Sheets saved before this stored a tick: that counts as 1.
function Inspiration() {
  const { data, set } = useContext(Ctx);
  const n = data.inspiration === true ? 1 : (int(data.inspiration) ?? 0);
  const step =
    "grid size-6 place-items-center rounded-[6px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-1 text-[12px] text-fg2">
      <span className="flex-1">Heroic inspiration</span>
      <button
        aria-label="Use heroic inspiration"
        disabled={n <= 0}
        onClick={() => set("inspiration", n > 1 ? String(n - 1) : "")}
        className={step}
      >
        <Minus size={14} strokeWidth={1.75} />
      </button>
      <span
        className="w-6 text-center text-fg tabular-nums"
        aria-label={`Heroic inspiration: ${n}`}
      >
        {n}
      </span>
      <button
        aria-label="Gain heroic inspiration"
        disabled={n >= 99}
        onClick={() => set("inspiration", String(n + 1))}
        className={step}
      >
        <Plus size={14} strokeWidth={1.75} />
      </button>
    </div>
  );
}

// Spells sit in folders by level (cantrips first), each as a card: tag, name, dice to roll,
// C R V S M, then time · range · duration and the description. The pencil edits a card.
// Stored as sp{i}Level / Name / Tag / Time / Range / Dur / Dice / C R V S M / Notes (the text).
const spellLevel = (v: string | boolean | undefined) => {
  const t = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (t === "c" || t.startsWith("cantrip")) return 0;
  const n = int(t);
  return n !== undefined && n >= 0 && n <= 9 ? n : undefined;
};
const SPELL_FIELDS = [
  "Level",
  "Name",
  "Tag",
  "Time",
  "Range",
  "Dur",
  "Dice",
  "C",
  "R",
  "V",
  "S",
  "M",
  "Atk",
  "Notes",
];

function SpellBook() {
  const { data, setMany } = useContext(Ctx);
  const [editing, setEditing] = useState<number | null>(null);
  const [closed, setClosed] = useState<Set<number>>(new Set());
  // A spell exists once any of its fields is filled.
  const used = new Set<number>();
  for (const k of Object.keys(data)) {
    const m = /^sp(\d+)[A-Z]/.exec(k);
    if (m) used.add(Number(m[1]));
  }
  const folders = new Map<number | undefined, number[]>();
  for (const i of [...used].sort((a, b) => a - b)) {
    const lvl = spellLevel(data[`sp${i}Level`]);
    folders.set(lvl, [...(folders.get(lvl) ?? []), i]);
  }
  const order = [...folders.keys()].sort((a, b) => (a ?? 99) - (b ?? 99));
  const free = Array.from({ length: MAX_SPELLS }, (_, i) => i).find(
    (i) => !used.has(i),
  );
  return (
    <section className="flex flex-col gap-2 rounded-[12px] border border-line p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[12px] font-medium text-fg2">
          Cantrips and prepared spells
        </h3>
        <button
          disabled={free === undefined}
          // A blank card: picking a spell from the list fills it, level included.
          onClick={() => free !== undefined && setEditing(free)}
          className="flex h-7 items-center gap-1 rounded-[6px] px-2 text-[12px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-40"
        >
          <Plus size={14} strokeWidth={1.75} />
          Add spell
        </button>
      </div>
      {editing !== null && !used.has(editing) && (
        // New and still empty: nothing is saved until a field is filled.
        <SpellEditor
          i={editing}
          isNew
          onDone={() => setEditing(null)}
          onDelete={() => setEditing(null)}
        />
      )}
      {!order.length && editing === null && (
        <p className="text-[12px] text-fg3">No spells yet</p>
      )}
      {order.map((lvl) => {
        const key = lvl ?? -1;
        const list = folders.get(lvl)!;
        // The card being edited stays visible when its level files it into a folded folder.
        const open =
          !closed.has(key) || (editing !== null && list.includes(editing));
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <button
              aria-expanded={open}
              onClick={() =>
                setClosed((c) => {
                  const n = new Set(c);
                  if (open) n.add(key);
                  else n.delete(key);
                  return n;
                })
              }
              className="flex h-7 items-center gap-1.5 rounded-[6px] px-1 text-left text-[12px] font-medium hover:bg-raised"
            >
              <ChevronDown
                size={14}
                strokeWidth={1.75}
                className={`text-fg3 transition-transform ${open ? "" : "-rotate-90"}`}
              />
              {lvl === 0
                ? "Cantrips"
                : lvl === undefined
                  ? "No level"
                  : `Level ${lvl}`}
              <span className="text-fg3 tabular-nums">{list.length}</span>
            </button>
            {open &&
              list.map((i) =>
                editing === i ? (
                  <SpellEditor
                    key={i}
                    i={i}
                    onDone={() => setEditing(null)}
                    onDelete={() => {
                      setMany(
                        Object.fromEntries(
                          SPELL_FIELDS.map((f) => [`sp${i}${f}`, ""]),
                        ),
                      );
                      setEditing(null);
                    }}
                  />
                ) : (
                  <SpellCard key={i} i={i} onEdit={() => setEditing(i)} />
                ),
              )}
          </div>
        );
      })}
    </section>
  );
}

function SpellCard({ i, onEdit }: { i: number; onEdit: () => void }) {
  const { data, roll, spellAttack } = useSheet();
  const [more, setMore] = useState(false);
  const f = (k: string) => {
    const v = data[`sp${i}${k}`];
    return typeof v === "string" ? v.trim() : "";
  };
  const name = f("Name") || "Untitled spell";
  const dice = /^\d*d\d+(?:\s*[+-]\s*\d+)?$/i.test(f("Dice")) ? f("Dice") : "";
  const meta = [f("Time"), f("Range"), f("Dur")].filter(Boolean).join(" · ");
  const text = f("Notes");
  return (
    <article className="group flex flex-col gap-1.5 rounded-[10px] border border-line bg-raised/40 p-2.5">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {f("Tag") && (
            <span className="self-start rounded-[4px] bg-raised px-1.5 py-0.5 text-[10px] text-fg2">
              {f("Tag")}
            </span>
          )}
          <h4 className="text-[14px] leading-tight font-medium text-fg">
            {name}
          </h4>
          {meta && <p className="text-[11px] text-fg2">{meta}</p>}
        </div>
        {data[`sp${i}Atk`] === true && (
          <button
            onClick={() => roll(`1d20${signed(spellAttack)}`, `${name} attack`)}
            title="Roll the spell attack"
            className="rounded-[6px] px-1.5 py-0.5 text-[12px] whitespace-nowrap text-fg2 tabular-nums hover:bg-raised hover:text-fg"
          >
            {signed(spellAttack)} to hit
          </button>
        )}
        {dice && (
          <button
            onClick={() => roll(dice.replace(/\s/g, ""), name)}
            title={`Roll ${dice}`}
            className="rounded-[6px] px-1.5 py-0.5 text-[15px] font-semibold text-accent tabular-nums hover:bg-raised"
          >
            {dice}
          </button>
        )}
        <div
          className="grid grid-cols-2 gap-x-1 text-[10px] leading-[14px]"
          aria-label="Components"
        >
          {(["C", "R", "V", "S", "M"] as const).map((c) => (
            <span
              key={c}
              title={
                {
                  C: "Concentration",
                  R: "Ritual",
                  V: "Verbal",
                  S: "Somatic",
                  M: "Material",
                }[c]
              }
              className={
                data[`sp${i}${c}`] === true
                  ? "font-semibold text-fg"
                  : "text-fg3/50"
              }
            >
              {c}
            </span>
          ))}
        </div>
        <button
          aria-label={`Edit ${name}`}
          onClick={onEdit}
          className="grid size-6 shrink-0 place-items-center rounded-[6px] text-fg3 opacity-60 group-hover:opacity-100 hover:bg-raised hover:text-fg focus-visible:opacity-100"
        >
          <Pencil size={13} strokeWidth={1.5} />
        </button>
      </div>
      {text && (
        <button
          onClick={() => setMore(!more)}
          aria-expanded={more}
          title={more ? "Show less" : "Show all"}
          className={`text-left text-[12px] leading-snug whitespace-pre-wrap text-fg2 ${more ? "" : "line-clamp-3"}`}
        >
          <Prose text={text} />
        </button>
      )}
    </article>
  );
}

// Spell name with suggestions from the 2024 free rules: picking one fills the whole card.
// Typing a name that isn't on the list just saves it, like any other field.
// A sheet text field that suggests names from a list (spells, weapons, armor, magic items)
// and fills the related fields when one is picked.
function Autocomplete<T extends { key: string; name: string }>({
  k,
  label,
  placeholder,
  className = "",
  autoFocus,
  options,
  hint,
  onPick,
}: {
  k: string;
  label: string;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  options: T[] | undefined;
  hint?: (t: T) => string | null | undefined;
  onPick: (t: T) => void;
}) {
  const { data, set } = useContext(Ctx);
  const stored = typeof data[k] === "string" ? data[k] : "";
  const [text, setText] = useState(stored);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const hits =
    open && options && text.trim().length >= 2
      ? findByName(options, text, 6)
      : [];
  const shown = hits.filter(
    (h) => h.name.toLowerCase() !== text.trim().toLowerCase(),
  );
  const pick = (t: T) => {
    setText(t.name);
    setOpen(false);
    onPick(t);
  };
  return (
    <div className={`relative min-w-0 ${className}`}>
      <input
        value={text}
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={placeholder ?? label}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={`${k}-list`}
        aria-activedescendant={
          shown.length ? `${k}-${active % shown.length}` : undefined
        }
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => {
          setOpen(false);
          if (text !== stored) set(k, text);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (
            shown.length &&
            (e.key === "ArrowDown" || e.key === "ArrowUp")
          ) {
            e.preventDefault();
            setActive(
              (a) => a + (e.key === "ArrowDown" ? 1 : shown.length - 1),
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (shown.length) pick(shown[active % shown.length]);
            else e.currentTarget.blur();
          }
        }}
        className={`${input} w-full`}
      />
      {shown.length > 0 && (
        <ul
          id={`${k}-list`}
          role="listbox"
          className="absolute top-full right-0 left-0 z-10 mt-1 min-w-48 overflow-hidden rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        >
          {shown.map((t, j) => (
            <li
              key={t.key}
              id={`${k}-${j}`}
              role="option"
              aria-selected={j === active % shown.length}
              // mousedown, not click, so the input doesn't blur first
              onMouseDown={(e) => {
                e.preventDefault();
                pick(t);
              }}
              className={`flex h-8 cursor-pointer items-center gap-2 rounded-[6px] px-2 text-[13px] ${j === active % shown.length ? "bg-raised text-fg" : "text-fg2"}`}
            >
              <span className="truncate">{t.name}</span>
              <span className="ml-auto shrink-0 text-[11px] text-fg3">
                {hint?.(t)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The wrappers key the field by the stored value, so someone else's edit replaces it.
function SpellName({ i, autoFocus }: { i: number; autoFocus?: boolean }) {
  const { data, setMany } = useContext(Ctx);
  const { spells } = useSpells();
  return (
    <Autocomplete
      key={String(data[`sp${i}Name`] ?? "")}
      k={`sp${i}Name`}
      label="Spell name"
      placeholder="Name: type to search spells"
      className="flex-1"
      autoFocus={autoFocus}
      options={spells}
      hint={(s) => (s.level ? `Level ${s.level}` : "Cantrip")}
      onPick={(s) => setMany(toSheetFields(s, i))}
    />
  );
}

function WeaponName({ i }: { i: number }) {
  const { data, setMany } = useContext(Ctx);
  const items = useItems();
  return (
    <Autocomplete
      key={String(data[`atk${i}Name`] ?? "")}
      k={`atk${i}Name`}
      label="Name"
      className="flex-1"
      options={items?.filter((t) => t.weapon)}
      hint={(t) => t.weapon?.damage_dice}
      onPick={(t) =>
        t.weapon && setMany(weaponRow({ ...t, weapon: t.weapon }, data, i))
      }
    />
  );
}

function ArmorName() {
  const { data, setMany } = useContext(Ctx);
  const items = useItems();
  return (
    <Autocomplete
      key={String(data.armorWorn ?? "")}
      k="armorWorn"
      label="Armor worn"
      options={items?.filter((t) => t.armor && t.name !== "Shield")}
      hint={(t) =>
        t.armor &&
        `AC ${t.armor.ac_base}${t.armor.ac_add_dexmod ? " + Dex" : ""}`
      }
      onPick={(t) =>
        t.armor && setMany(armorFields({ ...t, armor: t.armor }, data))
      }
    />
  );
}

function MagicName({ i }: { i: number }) {
  const { data, set } = useContext(Ctx);
  const magic = useMagicItems();
  return (
    <Autocomplete
      key={String(data[`magic${i}`] ?? "")}
      k={`magic${i}`}
      label={`Magic item ${i + 1}`}
      placeholder="Magic item"
      className="flex-1"
      options={magic}
      hint={(t) => t.rarity?.name}
      onPick={(t) => set(`magic${i}`, t.name)}
    />
  );
}

function SpellEditor({
  i,
  isNew,
  onDone,
  onDelete,
}: {
  i: number;
  isNew?: boolean; // blank card from Add spell: focus the name, Cancel instead of Delete
  onDone: () => void;
  onDelete: () => void;
}) {
  const { data, set } = useContext(Ctx);
  const lvl = spellLevel(data[`sp${i}Level`]);
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] border border-line-strong bg-raised/40 p-2.5">
      <div className="flex gap-1.5">
        <select
          aria-label="Spell level"
          value={lvl ?? ""}
          onChange={(e) =>
            set(`sp${i}Level`, e.target.value === "0" ? "C" : e.target.value)
          }
          className={`${input} w-24`}
        >
          {lvl === undefined && <option value="">No level</option>}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
            <option key={l} value={l}>
              {l ? `Level ${l}` : "Cantrip"}
            </option>
          ))}
        </select>
        <SpellName i={i} autoFocus={isNew} />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Text
          k={`sp${i}Tag`}
          label="Source: subclass, pact or feat the spell comes from"
          placeholder="Source (optional), like War Domain"
          className="col-span-2"
        />
        <Text k={`sp${i}Dice`} label="Dice" placeholder="Dice, like 3d8" />
        <Text k={`sp${i}Time`} label="Casting time" placeholder="1 Action" />
        <Text k={`sp${i}Range`} label="Range" placeholder="Self, 30 ft" />
        <Text k={`sp${i}Dur`} label="Duration" placeholder="1 minute" />
      </div>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ["C", "Concentration"],
            ["R", "Ritual"],
            ["V", "Verbal"],
            ["S", "Somatic"],
            ["M", "Material"],
            ["Atk", "Attack roll"],
          ] as const
        ).map(([c, full]) => {
          const on = data[`sp${i}${c}`] === true;
          return (
            <button
              key={c}
              aria-pressed={on}
              onClick={() => set(`sp${i}${c}`, !on)}
              className={`h-7 rounded-[6px] px-2 text-[11px] transition-colors ${on ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
            >
              {full}
            </button>
          );
        })}
      </div>
      <Text
        k={`sp${i}Notes`}
        label="Description"
        placeholder="What the spell does"
        area
        rows={5}
      />
      <div className="flex justify-between">
        {isNew ? (
          <button
            onClick={onDelete}
            className="h-7 rounded-[6px] px-2 text-[12px] text-fg2 hover:bg-raised hover:text-fg"
          >
            Cancel
          </button>
        ) : (
          <button
            onClick={() => confirm("Delete this spell?") && onDelete()}
            className="flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] text-neg hover:bg-neg/10"
          >
            <Trash2 size={13} strokeWidth={1.5} />
            Delete
          </button>
        )}
        <button
          onClick={onDone}
          className="h-7 rounded-[6px] bg-raised px-3 text-[12px] font-medium text-fg hover:bg-raised/70"
        >
          Done
        </button>
      </div>
    </div>
  );
}

// One weapon or cantrip: the d20 button rolls the attack, then the damage if it has dice.
function Attack({ i }: { i: number }) {
  const { data, roll } = useSheet();
  const name = (data[`atk${i}Name`] as string) || "Attack";
  const bonus = int(data[`atk${i}Bonus`]);
  const dice = /^\s*(\d*d\d+(?:\s*[+-]\s*\d+)?)/i.exec(
    (data[`atk${i}Damage`] as string) ?? "",
  )?.[1];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <WeaponName i={i} />
        <Text
          k={`atk${i}Bonus`}
          label="Attack bonus or DC"
          placeholder="+5"
          className="w-12"
        />
        <Text
          k={`atk${i}Damage`}
          label="Damage and type"
          placeholder="1d8+3 slashing"
          className="w-28"
        />
        <button
          aria-label={`Roll ${name}`}
          title={
            bonus === undefined && !dice
              ? "Add an attack bonus or damage dice to roll"
              : `Roll ${name}`
          }
          disabled={bonus === undefined && !dice}
          onClick={() => {
            if (bonus !== undefined)
              roll(`1d20${signed(bonus)}`, `${name} attack`);
            if (dice) roll(dice.replace(/\s/g, ""), `${name} damage`);
          }}
          className="grid size-8 shrink-0 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-40"
        >
          <D20Icon size={15} />
        </button>
      </div>
      <Text k={`atk${i}Notes`} label="Notes" className="h-7 text-[12px]" />
    </div>
  );
}

// One kind of spell slot: total typed in, − spends one, + gets one back ("<k>" and "<k>Used").
function SlotRow({
  k,
  name,
  tag,
}: {
  k: string;
  name: string;
  tag?: ReactNode;
}) {
  const { data, set } = useSheet();
  const total = Math.max(0, int(data[k]) ?? 0);
  const used = Math.min(total, int(data[`${k}Used`]) ?? 0);
  const step =
    "grid size-6 place-items-center rounded-[6px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-1">
      {tag}
      <Text
        k={k}
        label={`${name[0].toUpperCase()}${name.slice(1)} slots`}
        placeholder="0"
        numeric
        className="h-7 w-8 px-0"
      />
      <button
        aria-label={`Spend a ${name} slot`}
        disabled={used >= total}
        onClick={() => set(`${k}Used`, String(used + 1))}
        className={step}
      >
        <Minus size={14} strokeWidth={1.75} />
      </button>
      <span
        className="w-8 text-center text-[12px] tabular-nums"
        aria-label={`${name[0].toUpperCase()}${name.slice(1)}: ${total - used} of ${total} left`}
      >
        {total - used}
        <span className="text-fg3">/{total}</span>
      </span>
      <button
        aria-label={`Get back a ${name} slot`}
        disabled={used <= 0}
        onClick={() => set(`${k}Used`, used > 1 ? String(used - 1) : "")}
        className={step}
      >
        <Plus size={14} strokeWidth={1.75} />
      </button>
    </div>
  );
}

function Spells() {
  const { data, set, mod, prof, roll } = useSheet();
  const ability =
    typeof data.spellAbility === "string" ? data.spellAbility : "";
  const m = ability ? mod(ability) : undefined;
  return (
    <>
      <Section title="Spellcasting">
        <Labeled label="Spellcasting ability">
          <select
            aria-label="Spellcasting ability"
            value={ability}
            onChange={(e) => set("spellAbility", e.target.value)}
            className={input}
          >
            <option value="">None</option>
            {ABILITIES.map(([a, name]) => (
              <option key={a} value={a}>
                {name}
              </option>
            ))}
          </select>
        </Labeled>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Labeled label="Modifier">
            <span className="grid h-8 place-items-center rounded-[8px] border border-line text-[13px] font-medium tabular-nums">
              {m === undefined ? "–" : signed(m)}
            </span>
          </Labeled>
          <Labeled label="Save DC">
            <span className="grid h-8 place-items-center rounded-[8px] border border-line text-[13px] font-medium tabular-nums">
              {m === undefined ? "–" : 8 + prof + m}
            </span>
          </Labeled>
          <Labeled label="Attack bonus">
            <button
              disabled={m === undefined}
              onClick={() =>
                m !== undefined &&
                roll(`1d20${signed(prof + m)}`, "Spell attack")
              }
              title="Roll a spell attack"
              className="h-8 rounded-[8px] border border-line text-[13px] font-medium tabular-nums hover:bg-raised disabled:hover:bg-transparent"
            >
              {m === undefined ? "–" : signed(prof + m)}
            </button>
          </Labeled>
        </div>
      </Section>

      <Section title="Spell slots">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => (
            <SlotRow
              key={lvl}
              k={`slot${lvl}`}
              name={`level ${lvl}`}
              tag={
                <span className="w-3 text-[12px] text-fg3 tabular-nums">
                  {lvl}
                </span>
              }
            />
          ))}
        </div>
        {/* Warlock Pact Magic: its own slots, all one level, back on a short rest too. */}
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-fg2">Pact Magic</span>
          <Text
            k="pactLevel"
            label="Pact slot level"
            placeholder="Lv"
            numeric
            className="h-7 w-9 px-0"
          />
          <SlotRow k="pact" name="pact" />
        </div>
        <p className="text-[11px] text-fg3">
          Type the total, then − spends a slot and + gets one back. A long rest
          brings every slot back; a short rest brings back Pact Magic
        </p>
      </Section>

      <SpellBook />

      <Section title="Spell components">
        <Text k="spellFocus" label="Spellcasting focus" />
        <Text k="spellMaterials" label="Material components" area rows={3} />
      </Section>
    </>
  );
}

function Gear() {
  return (
    <>
      <Section title="Equipment">
        <ArmorName />
        <Text k="weapons" label="Weapons" area rows={3} />
        <Text
          k="consumables"
          label="Ammunition, potions and consumables"
          area
          rows={3}
        />
        <Text k="gear" label="Other gear" area rows={5} />
      </Section>
      <Section title="Magic items">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <Check k={`magic${i}Attuned`} label="" />
            <MagicName i={i} />
          </div>
        ))}
        <p className="text-[11px] text-fg3">Tick the items you're attuned to</p>
      </Section>
      <Section title="Coins">
        <div className="grid grid-cols-5 gap-1.5">
          {["CP", "SP", "EP", "GP", "PP"].map((c) => (
            <Labeled key={c} label={c}>
              <Text k={`coin${c}`} label={c} placeholder="0" numeric />
            </Labeled>
          ))}
        </div>
        <Text k="wealth" label="Other wealth" area rows={2} />
      </Section>
    </>
  );
}

function Story() {
  return (
    <>
      <Section title="Backstory and personality">
        <Text k="alignment" label="Alignment" />
        <Text k="backstory" label="Backstory and personality" area rows={8} />
      </Section>
      <Section title="Appearance">
        <Text k="appearance" label="Appearance" area rows={3} />
        <Text k="physical" label="Physical description" area rows={4} />
      </Section>
      <Section title="Additional features and notes">
        <Text k="notes" label="Additional features and notes" area rows={8} />
      </Section>
    </>
  );
}
