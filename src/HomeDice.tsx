import { useCallback, useEffect, useState } from "react";
import {
  abilityRoll,
  hpRoll,
  roll,
  splitAdvantage,
  withAdvantage,
  type Roll,
} from "../convex/dice";
import { AS_TIP, HP_TIP, Kbd, RollCard, SuggestInput } from "./Chat";
import { suggest } from "./suggest";
import { DiceTray } from "./Dice";
import { play } from "./rolls";
import { getSettings } from "./settings";

const QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];
// The table's dice are sized for a whole map; in this small field they'd land half out of view.
const FIELD = { baseScale: 55, strength: 1 };

type Entry = {
  _id: string;
  roll: Roll;
  text: string;
  name: string;
  at: number;
};

// The homepage has no campaign chat, so rolls stay in this browser, for 30 minutes.
const KEY = "homeRolls";
const KEEP_MS = 30 * 60 * 1000;
const fresh = (l: Entry[]) => l.filter((r) => Date.now() - r.at < KEEP_MS);
function load(): Entry[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? fresh(v as Entry[]) : [];
  } catch {
    return []; // storage blocked or corrupt: start empty
  }
}

export function HomeDice() {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rolls, setRolls] = useState<Entry[]>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(rolls));
    } catch {
      // storage blocked: history just won't survive a reload
    }
  }, [rolls]);
  // Drop rolls as they pass 30 minutes, even while the page stays open.
  useEffect(() => {
    const t = setInterval(
      () => setRolls((l) => (fresh(l).length === l.length ? l : fresh(l))),
      30_000,
    );
    return () => clearInterval(t);
  }, []);
  // Rolls still tumbling in the field wait here; their cards show once the dice land.
  const [queue, setQueue] = useState<string[]>([]);
  const done = useCallback(() => {
    // Same "landed" ping the table plays when a roll's dice settle.
    if (getSettings().chatSound) play("/notif.mp3");
    setQueue((q) => q.slice(1));
  }, []);
  const current = rolls.find((r) => r._id === queue[0]) ?? null;

  // Accepts "1d20+3", "/r 1d20+3 stealth", "/hpr wizard+1" or "/asr".
  const submit = (text: string) => {
    const hp = text.match(/^\/hpr\s+(.*)$/i);
    let out: { roll: Roll; label: string } | null;
    if (/^\/asr$/i.test(text))
      out = { roll: abilityRoll(), label: "Ability score" };
    else if (hp) out = hpRoll(hp[1]);
    else {
      const { text: what, keep } = splitAdvantage(
        text.replace(/^\/r(oll)?\s+/i, ""),
      );
      const [, expr, label = ""] =
        what.match(/^([\dd+\-\s]+?)(?:\s+([^\d+\-\s].*))?$/i) ?? [];
      const r = expr ? roll(expr) : null;
      out = r && { roll: keep ? withAdvantage(r, keep) : r, label };
    }
    if (!out) {
      setError(
        hp
          ? `Can't roll HP for "${hp[1]}". Try /hpr fighter`
          : `Can't roll "${text}". Try 1d20+3`,
      );
      return;
    }
    setError(null);
    if (text === body) setBody("");
    const _id = String(Date.now() + Math.random());
    setRolls((l) =>
      [
        { _id, roll: out.roll, text: out.label, name: "", at: Date.now() },
        ...l,
      ].slice(0, 5),
    );
    setQueue((q) => [...q, _id]);
    if (getSettings().diceSound) play("/dice-roll.mp3");
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative h-72 overflow-hidden rounded-[14px] border border-line bg-[radial-gradient(ellipse_at_center,var(--color-raised),var(--color-deep))]"
        title="The dice field: rolls tumble here"
      >
        {!current && rolls.length === 0 && (
          <p className="absolute inset-0 grid place-items-center text-[13px] text-fg3">
            Roll to throw dice here
          </p>
        )}
        <DiceTray message={current} onDone={done} options={FIELD} />
      </div>
      {/* Same controls as the chat box at the table. */}
      <div>
        <div className="mb-2 flex gap-1">
          {QUICK_DICE.map((d) => (
            <button
              key={d}
              title={`Roll 1d${d}`}
              onClick={() => submit(`1d${d}`)}
              className="h-7 flex-1 rounded-[6px] border border-line bg-card text-[12px] text-fg2 tabular-nums transition-colors hover:border-line-strong hover:text-fg"
            >
              d{d}
            </button>
          ))}
        </div>
        <SuggestInput
          value={body}
          onChange={setBody}
          // No campaign here: only the roll commands, not whispers or secret rolls.
          options={suggest(body, []).filter((o) =>
            /^\/(r|hpr|asr)\b/.test(o.value),
          )}
          onSubmit={() => body.trim() && submit(body.trim())}
          placeholder="/r 1d20+3 or /hpr wizard"
          label="Dice to roll"
        />
        {error ? (
          <p className="mt-2 text-[12px] text-neg">{error}</p>
        ) : (
          <p className="mt-2 text-[12px] leading-4 text-fg3">
            <Kbd tip="Roll dice: /r 1d20+3, or just 2d6. Add adv or dis for advantage or disadvantage">
              /r
            </Kbd>{" "}
            roll <Kbd tip={HP_TIP}>/hpr class</Kbd> HP{" "}
            <Kbd tip={AS_TIP}>/asr</Kbd> ability
          </p>
        )}
        {rolls.length > 0 && (
          <button
            onClick={() => {
              setRolls([]);
              setQueue([]);
            }}
            className="mt-3 h-7 w-full rounded-[6px] border border-line text-[12px] text-fg3 transition-colors hover:border-line-strong hover:text-fg"
          >
            Clear history
          </button>
        )}
        <p className="mt-2 text-[12px] text-fg3">
          Rolls here are only saved in this browser and are erased after 30
          minutes.
        </p>
      </div>
      <div aria-live="polite" className="-ml-4 flex flex-col gap-1">
        {rolls
          .filter((r) => !queue.includes(r._id))
          .map((r) => (
            <RollCard key={r._id} roll={r.roll} label={r.text} />
          ))}
      </div>
    </div>
  );
}
