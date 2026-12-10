import { Minus, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";

// D&D 5e point buy (same table in the 2014 and 2024 rules): 27 points, scores 8–15 before bonuses.
export const BUDGET = 27;
export const COST: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"] as const;
const NAMES = [
  "Strength",
  "Dexterity",
  "Constitution",
  "Intelligence",
  "Wisdom",
  "Charisma",
];

export const spent = (scores: number[]) =>
  scores.reduce((s, v) => s + COST[v], 0);
const mod = (n: number) => {
  const m = Math.floor((n - 10) / 2);
  return m >= 0 ? `+${m}` : `${m}`;
};

const step =
  "grid size-8 place-items-center rounded-[8px] border border-line text-fg2 hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-30";

export function PointBuy() {
  const [scores, setScores] = useState(() => ABILITIES.map(() => 8));
  // 2024 rules: the background adds +2/+1 or +1/+1/+1, which is any split totalling 3.
  const [bonus, setBonus] = useState(() => ABILITIES.map(() => 0));
  const left = BUDGET - spent(scores);
  const bonusLeft = 3 - bonus.reduce((a, b) => a + b, 0);
  const set = <T,>(arr: T[], i: number, v: T) =>
    arr.map((x, j) => (j === i ? v : x));

  return (
    <div className="flex flex-col gap-4">
      <p className="pr-8 text-[13px] text-fg3">
        Every score starts at 8. Spend 27 points; 15 is the highest you can buy.
      </p>
      <div className="flex items-center gap-3 rounded-[10px] border border-line bg-deep px-4 py-3">
        <span className="flex-1 text-fg2">Points left</span>
        <span
          className={`text-[24px] font-medium tabular-nums ${left === 0 ? "text-fg" : "text-accent"}`}
        >
          {left}
        </span>
        <span className="text-fg3">/ {BUDGET}</span>
      </div>

      <div className="overflow-hidden rounded-[10px] border border-line">
        <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line px-3 py-2 text-[12px] text-fg3">
          <span>Ability</span>
          <span className="w-[104px] text-center">Score · cost</span>
          <span className="w-[72px] text-center">Background</span>
          <span className="w-12 text-right">Total</span>
        </div>
        {ABILITIES.map((a, i) => {
          const s = scores[i];
          const total = s + bonus[i];
          const next = COST[s + 1] - COST[s];
          return (
            <div
              key={a}
              className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line px-3 py-2 last:border-b-0"
            >
              <span title={NAMES[i]} className="font-medium">
                {a}
              </span>
              <span className="flex w-[104px] items-center justify-between">
                <button
                  aria-label={`Lower ${NAMES[i]}`}
                  className={step}
                  disabled={s <= 8}
                  onClick={() => setScores(set(scores, i, s - 1))}
                >
                  <Minus size={14} />
                </button>
                <span className="text-center tabular-nums">
                  {s}
                  <span className="block text-[11px] text-fg3">
                    {COST[s]} pt
                  </span>
                </span>
                <button
                  aria-label={`Raise ${NAMES[i]}`}
                  title={
                    s < 15
                      ? `Costs ${next} point${next > 1 ? "s" : ""}`
                      : "15 is the max"
                  }
                  className={step}
                  disabled={s >= 15 || next > left}
                  onClick={() => setScores(set(scores, i, s + 1))}
                >
                  <Plus size={14} />
                </button>
              </span>
              <span className="flex w-[72px] justify-center gap-1">
                {[1, 2].map((b) => (
                  <button
                    key={b}
                    aria-pressed={bonus[i] === b}
                    disabled={bonus[i] !== b && b - bonus[i] > bonusLeft}
                    onClick={() =>
                      setBonus(set(bonus, i, bonus[i] === b ? 0 : b))
                    }
                    className={`h-7 w-8 rounded-[6px] border text-[12px] tabular-nums disabled:opacity-30 ${bonus[i] === b ? "border-accent bg-accent/15 text-fg" : "border-line text-fg2 hover:bg-raised"}`}
                  >
                    +{b}
                  </button>
                ))}
              </span>
              <span className="w-12 text-right tabular-nums">
                <span className="font-medium">{total}</span>
                <span className="block text-[11px] text-fg3">{mod(total)}</span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-fg3">
          Background (2024): +2 and +1, or +1 to three scores. {bonusLeft} left.
        </p>
        <button
          onClick={() => {
            setScores(ABILITIES.map(() => 8));
            setBonus(ABILITIES.map(() => 0));
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-[8px] px-2 py-1 text-[13px] text-fg2 hover:bg-raised hover:text-fg"
        >
          <RotateCcw size={14} strokeWidth={1.5} />
          Reset
        </button>
      </div>

      <details className="text-[13px] text-fg2">
        <summary className="cursor-pointer text-fg3">Cost table</summary>
        <div className="mt-2 grid grid-cols-8 overflow-hidden rounded-[8px] border border-line text-center tabular-nums">
          {Object.entries(COST).map(([s, c]) => (
            <span key={s} className="border-r border-line py-1 last:border-r-0">
              {s}
              <span className="block text-fg3">{c}</span>
            </span>
          ))}
        </div>
      </details>
    </div>
  );
}
