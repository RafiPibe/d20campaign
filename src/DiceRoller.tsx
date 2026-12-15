import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";

const DICE = [4, 6, 8, 10, 12, 20, 100];
const COUNTS = [1, 2, 3, 4, 5, 6];
const MODES = {
  all: { label: "All", cmd: "/r", hint: "Everyone sees the roll" },
  gm: { label: "GM", cmd: "/gr", hint: "Only the DM sees the result" },
  secret: { label: "Secret", cmd: "/sr", hint: "Only you and the DM can see this roll" },
} as const;

// One click rolls N dice; the result still lands in the chat on the right.
export function DiceRoller({ campaignId, isDm }: { campaignId: Id<"campaigns">; isDm: boolean }) {
  // Players don't get the GM option here; the DM sees every option.
  const modes = (Object.keys(MODES) as (keyof typeof MODES)[]).filter((m) => isDm || m !== "gm");
  const send = useMutation(api.messages.send);
  const [mode, setMode] = useState<keyof typeof MODES>("all");
  const [error, setError] = useState<string | null>(null);
  const roll = (n: number, d: number) => {
    setError(null);
    send({ campaignId, body: `${MODES[mode].cmd} ${n}d${d}` }).catch((e) => setError(errorText(e)));
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-medium">Dice roller</h2>
      <div className={`grid ${modes.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-[10px] border border-line bg-deep p-1`} role="tablist" aria-label="Who sees the roll">
        {modes.map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`h-7 rounded-[6px] text-[13px] transition-colors ${mode === m ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
          >
            {MODES[m].label}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-[12px] text-fg3">{MODES[mode].hint}</p>
      <table className="w-full border-separate border-spacing-1 text-[13px] tabular-nums">
        <tbody>
          {DICE.map((d) => (
            <tr key={d}>
              <th scope="row" className="w-12 pr-1 text-left font-medium text-fg2">
                d{d}
              </th>
              {COUNTS.map((n) => (
                <td key={n}>
                  <button
                    onClick={() => roll(n, d)}
                    aria-label={`Roll ${n}d${d}`}
                    className="h-7 w-full rounded-[6px] border border-line bg-raised text-fg2 transition-colors hover:border-line-strong hover:text-fg"
                  >
                    {n}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className="text-[13px] text-neg">{error}</p>}
    </div>
  );
}
