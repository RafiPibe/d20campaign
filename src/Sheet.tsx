import { useMutation, useQuery } from "convex/react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";
import { D20Icon } from "./ui";

// A 5e (2024) character sheet: one per player, seen only by that player and the DM.
// Fields are stored as a flat map; scores, modifiers, saves, skills and spell DC are computed.

type Data = Record<string, string | boolean>;
type Member = { userId: Id<"users">; name: string; role: "dm" | "player" };

const Ctx = createContext<{
  data: Data;
  set: (k: string, v: string | boolean) => void;
  roll: (expr: string, label: string) => void;
}>(null!);

const ABILITIES = [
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
const MAX_SPELLS = 40;

const int = (v: string | boolean | undefined) => {
  const x = parseInt(typeof v === "string" ? v : "", 10);
  return Number.isFinite(x) ? x : undefined;
};
const signed = (x: number) => (x >= 0 ? `+${x}` : `${x}`);
const skillKey = (s: string) => "sk" + s.replace(/\s/g, "");

const input =
  "h-8 min-w-0 rounded-[8px] border border-line bg-raised px-2 text-[13px] text-fg outline-none placeholder:text-fg3 focus:border-accent";

function useSheet() {
  const { data, ...rest } = useContext(Ctx);
  const mod = (a: string) => Math.floor(((int(data[a]) ?? 10) - 10) / 2);
  const level = Math.max(1, int(data.level) ?? 1);
  const prof = int(data.prof) ?? 2 + Math.floor((level - 1) / 4);
  return { data, mod, prof, ...rest };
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
  const [picked, setPicked] = useState<Id<"users"> | null>(null);
  const userId = isDm ? (picked ?? players[0]?.userId) : undefined;
  const [tab, setTab] = useState<"main" | "spells" | "gear" | "story">("main");
  const data = useQuery(
    api.sheets.get,
    isDm && !userId ? "skip" : { campaignId, userId },
  );
  const save = useMutation(api.sheets.set);
  const remove = useMutation(api.sheets.remove);
  const send = useMutation(api.messages.send);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(errorText(e));

  if (isDm && !players.length)
    return (
      <p className="p-4 text-[13px] text-fg3">
        No players have joined yet. Each player gets a sheet here
      </p>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-line p-2">
        <div className="flex items-center gap-2">
          {isDm ? (
            <select
              aria-label="Player"
              value={userId}
              onChange={(e) => setPicked(e.target.value as Id<"users">)}
              className={`${input} flex-1`}
            >
              {players.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="flex-1 px-1 text-[13px] text-fg2">My sheet</span>
          )}
          <button
            disabled={!data || !Object.keys(data).length}
            onClick={() => {
              const whose = isDm
                ? `${players.find((p) => p.userId === userId)?.name}'s sheet`
                : "your sheet";
              if (!confirm(`Delete ${whose}? Everything on it is wiped`))
                return;
              setError(null);
              void remove({ campaignId, userId }).catch(fail);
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
              void save({ campaignId, userId, key, value }).catch(fail);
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
            key={userId ?? "me"}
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

// Proficiency mark: empty, proficient, or (skills only) expertise. Click cycles.
function ProfMark({ k, max, label }: { k: string; max: 1 | 2; label: string }) {
  const { data, set } = useContext(Ctx);
  const level = int(data[k]) ?? 0;
  const names = ["Not proficient", "Proficient", "Expertise"];
  return (
    <button
      aria-label={`${label}: ${names[level]}`}
      title={`${names[level]}. Click to change`}
      onClick={() => set(k, level >= max ? "" : String(level + 1))}
      className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-raised"
    >
      <span
        className={`size-2.5 rounded-full border ${level ? "border-fg bg-fg" : "border-fg3"} ${level === 2 ? "ring-2 ring-fg/35 ring-offset-1 ring-offset-card" : ""}`}
      />
    </button>
  );
}

// A computed bonus that rolls 1d20 plus it in chat.
function RollRow({
  label,
  bonus,
  mark,
  strong,
}: {
  label: string;
  bonus: number;
  mark?: ReactNode;
  strong?: boolean;
}) {
  const { roll } = useContext(Ctx);
  return (
    <div className="flex items-center gap-1">
      {mark}
      <button
        onClick={() => roll(`1d20${signed(bonus)}`, label)}
        title={`Roll ${label}`}
        className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 text-left text-[12px] hover:bg-raised"
      >
        <span className="w-7 shrink-0 text-right font-medium text-fg tabular-nums">
          {signed(bonus)}
        </span>
        <span className={`truncate ${strong ? "text-fg" : "text-fg2"}`}>
          {label}
        </span>
      </button>
    </div>
  );
}

function Main() {
  const { data, set, mod, prof, roll } = useSheet();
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
              onClick={() => roll(`1d20${signed(mod("dex"))}`, "Initiative")}
              title="Roll initiative"
              className="h-8 rounded-[8px] border border-line text-[13px] font-medium tabular-nums hover:bg-raised"
            >
              {signed(mod("dex"))}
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
          <Check k="inspiration" label="Heroic inspiration" />
        </div>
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
            <RollRow label={`${name} check`} bonus={mod(a)} strong />
            <RollRow
              label="Saving throw"
              bonus={mod(a) + (int(data[`${a}Save`]) ? prof : 0)}
              mark={
                <ProfMark
                  k={`${a}Save`}
                  max={1}
                  label={`${name} saving throw`}
                />
              }
            />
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
        <Text k={`atk${i}Name`} label="Name" className="flex-1" />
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

function Spells() {
  const { data, set, mod, prof, roll } = useSheet();
  const ability =
    typeof data.spellAbility === "string" ? data.spellAbility : "";
  const m = ability ? mod(ability) : undefined;
  const rows = Math.min(MAX_SPELLS, int(data.spellRows) ?? 8);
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
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
            const total = Math.max(0, int(data[`slot${lvl}`]) ?? 0);
            const used = Math.min(total, int(data[`slot${lvl}Used`]) ?? 0);
            const step =
              "grid size-6 place-items-center rounded-[6px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
            return (
              <div key={lvl} className="flex items-center gap-1">
                <span className="w-3 text-[12px] text-fg3 tabular-nums">
                  {lvl}
                </span>
                <Text
                  k={`slot${lvl}`}
                  label={`Level ${lvl} slots`}
                  placeholder="0"
                  numeric
                  className="h-7 w-8 px-0"
                />
                <button
                  aria-label={`Spend a level ${lvl} slot`}
                  disabled={used >= total}
                  onClick={() => set(`slot${lvl}Used`, String(used + 1))}
                  className={step}
                >
                  <Minus size={14} strokeWidth={1.75} />
                </button>
                <span
                  className="w-8 text-center text-[12px] tabular-nums"
                  aria-label={`Level ${lvl}: ${total - used} of ${total} left`}
                >
                  {total - used}
                  <span className="text-fg3">/{total}</span>
                </span>
                <button
                  aria-label={`Get back a level ${lvl} slot`}
                  disabled={used <= 0}
                  onClick={() =>
                    set(`slot${lvl}Used`, used > 1 ? String(used - 1) : "")
                  }
                  className={step}
                >
                  <Plus size={14} strokeWidth={1.75} />
                </button>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-fg3">
          Type the total, then − spends a slot and + gets one back
        </p>
      </Section>

      <Section title="Cantrips and prepared spells">
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-1 border-b border-line pb-2 last:border-0 last:pb-0"
          >
            <div className="flex gap-1.5">
              <Text
                k={`sp${i}Level`}
                label="Level"
                placeholder="Lv"
                numeric
                className="w-9 px-0"
              />
              <Text
                k={`sp${i}Name`}
                label="Spell name"
                placeholder="Name"
                className="flex-1"
              />
              <Text
                k={`sp${i}Time`}
                label="Casting time"
                placeholder="Time"
                className="w-16"
              />
              <Text
                k={`sp${i}Range`}
                label="Range"
                placeholder="Range"
                className="w-16"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  ["C", "Conc", "Concentration"],
                  ["R", "Rit", "Ritual"],
                  ["V", "V", "Verbal"],
                  ["S", "S", "Somatic"],
                  ["M", "M", "Material"],
                ] as const
              ).map(([c, short, full]) => {
                const k = `sp${i}${c}`;
                const on = data[k] === true;
                return (
                  <button
                    key={c}
                    aria-pressed={on}
                    title={full}
                    onClick={() => set(k, !on)}
                    className={`h-6 rounded-[6px] px-1.5 text-[11px] transition-colors ${on ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
                  >
                    {short}
                  </button>
                );
              })}
              <Text
                k={`sp${i}Notes`}
                label="Notes"
                className="h-7 flex-1 text-[12px]"
              />
            </div>
          </div>
        ))}
        {rows < MAX_SPELLS && (
          <button
            onClick={() => set("spellRows", String(rows + 4))}
            className="flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-[12px] text-fg2 hover:bg-raised hover:text-fg"
          >
            <Plus size={14} strokeWidth={1.75} />
            More rows
          </button>
        )}
      </Section>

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
        <Text k="armorWorn" label="Armor worn" />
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
            <Text
              k={`magic${i}`}
              label={`Magic item ${i + 1}`}
              placeholder="Magic item"
              className="flex-1"
            />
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
