import { useMutation } from "convex/react";
import { Eye, EyeOff } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setSettings, useSettings } from "./settings";
import { Button } from "./ui";

export function FogPanel({ campaignId, on }: { campaignId: Id<"campaigns">; on: boolean }) {
  const s = useSettings();
  const setEnabled = useMutation(api.fog.setEnabled);
  const reset = useMutation(api.fog.reset);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-medium">Fog of war</h2>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          role="switch"
          className="mt-0.5 size-4 accent-[var(--color-accent)]"
          checked={on}
          onChange={(e) => void setEnabled({ campaignId, on: e.target.checked })}
        />
        <span>
          <span className="block text-[14px]">Fog on</span>
          <span className="block text-[12px] text-fg3">Players only see revealed areas. You see the fog dimmed.</span>
        </span>
      </label>
      <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Fog brush">
        {(
          [
            [true, "Reveal", Eye],
            [false, "Hide", EyeOff],
          ] as const
        ).map(([reveal, text, Icon]) => (
          <button
            key={text}
            role="radio"
            aria-checked={s.fogReveal === reveal}
            onClick={() => setSettings({ fogReveal: reveal })}
            className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[11px] transition-colors ${s.fogReveal === reveal ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
          >
            <Icon size={16} strokeWidth={1.5} />
            {text}
          </button>
        ))}
      </div>
      <p className="-mt-2 text-[12px] text-fg3">Drag on the map to {s.fogReveal ? "reveal" : "hide"} squares.</p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => confirm("Fog the whole map again?") && void reset({ campaignId, reveal: false })}>
          Cover all
        </Button>
        <Button size="sm" onClick={() => void reset({ campaignId, reveal: true })}>
          Reveal all
        </Button>
      </div>
    </div>
  );
}
