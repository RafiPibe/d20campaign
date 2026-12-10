import { useState } from "react";
import { HIT_DICE, hpRoll, roll, type Roll } from "../convex/dice";
import { HP_TIP, RollCard } from "./Chat";

const QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];

// The homepage has no campaign chat, so rolls stay in this browser.
export function HomeDice() {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rolls, setRolls] = useState<{ id: number; roll: Roll; label: string }[]>([]);

  // Accepts "1d20+3", "/r 1d20+3 stealth" or "/hpr wizard+1".
  const submit = (text: string) => {
    const hp = text.match(/^\/hpr\s+(.*)$/i);
    let out: { roll: Roll; label: string } | null;
    if (hp) out = hpRoll(hp[1]);
    else {
      const [, expr, label = ""] =
        text.replace(/^\/r(oll)?\s+/i, "").match(/^([\dd+\-\s]+?)(?:\s+([^\d+\-\s].*))?$/i) ?? [];
      const r = expr ? roll(expr) : null;
      out = r && { roll: r, label };
    }
    if (!out) {
      setError(hp ? `Can't roll HP for "${hp[1]}". Try /hpr fighter` : `Can't roll "${text}". Try 1d20+3`);
      return;
    }
    setError(null);
    if (text === body) setBody("");
    setRolls((l) => [{ id: Date.now() + Math.random(), ...out }, ...l].slice(0, 5));
  };

  const chip =
    "h-7 rounded-[6px] border border-line bg-raised px-2 text-[12px] text-fg2 tabular-nums transition-colors hover:border-line-strong hover:text-fg";

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-5">
      <div className="flex gap-1">
        {QUICK_DICE.map((d) => (
          <button key={d} title={`Roll 1d${d}`} onClick={() => submit(`1d${d}`)} className={`${chip} flex-1`}>
            d{d}
          </button>
        ))}
      </div>
      <div>
        <p className="mb-1 text-[12px] text-fg3" title={HP_TIP}>
          Hit points by class
        </p>
        <div className="flex flex-wrap gap-1">
          {Object.entries(HIT_DICE).map(([c, d]) => (
            <button
              key={c}
              title={`${c[0].toUpperCase()}${c.slice(1)}: d${d} hit die. Same as /hpr ${c}`}
              onClick={() => submit(`/hpr ${c}`)}
              className={`${chip} capitalize`}
            >
              {c} <span className="text-fg3">d{d}</span>
            </button>
          ))}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) submit(body.trim());
        }}
      >
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="2d6+3 or /hpr wizard+1"
          aria-label="Dice to roll"
          title={`Type dice like 1d20+3, or /hpr class. ${HP_TIP}`}
          autoComplete="off"
          className="h-10 w-full rounded-[10px] border border-line bg-raised px-3 text-fg outline-none transition-colors placeholder:text-fg3 focus:border-accent"
        />
      </form>
      {error && <p className="text-[12px] text-neg">{error}</p>}
      <div aria-live="polite" className="-ml-4 flex flex-col gap-1">
        {rolls.map((r) => (
          <RollCard key={r.id} roll={r.roll} label={r.label} />
        ))}
      </div>
    </div>
  );
}
