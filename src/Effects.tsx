import { useQuery } from "convex/react";
import { useEffect, useRef } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { EFFECT_KINDS, ELEMENTS } from "../convex/effectTypes";
import { active, attach, play } from "./fx";
import { setSettings, useSettings } from "./settings";

/** Effects tool window: what kind of effect, and what it's made of. */
export function EffectsPanel() {
  const s = useSettings();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-medium">Effects</h2>
      <div
        className="grid grid-cols-5 gap-1"
        role="radiogroup"
        aria-label="Effect type"
      >
        {EFFECT_KINDS.map((k) => (
          <button
            key={k.id}
            role="radio"
            aria-checked={s.fxKind === k.id}
            onClick={() => setSettings({ fxKind: k.id })}
            className={`flex h-12 flex-col items-center justify-center rounded-[10px] border text-[13px] transition-colors ${s.fxKind === k.id ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
          >
            {k.label}
            <span className="text-[11px] text-fg3">
              {k.hold ? "Hold" : "Aim"}
            </span>
          </button>
        ))}
      </div>
      <div
        className="flex flex-wrap gap-1"
        role="radiogroup"
        aria-label="Element"
      >
        {ELEMENTS.map((e) => (
          <button
            key={e.id}
            role="radio"
            aria-checked={s.fxElement === e.id}
            onClick={() => setSettings({ fxElement: e.id })}
            className={`flex h-8 items-center gap-2 rounded-[8px] border px-2.5 text-[13px] transition-colors ${s.fxElement === e.id ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
          >
            <span
              className="size-2.5 rounded-full border border-black/30"
              style={{
                background:
                  e.id === "magic"
                    ? "conic-gradient(#ff5a5a, #ffd23d, #5aff7a, #3dc2ff, #b05aff, #ff5a5a)"
                    : e.dark
                      ? e.core
                      : e.mid,
              }}
            />
            {e.label}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-fg3">
        {EFFECT_KINDS.find((k) => k.id === s.fxKind)?.hold
          ? "Hold the mouse on the map. Everyone sees it until you let go"
          : "Drag from the caster to the target. Everyone sees it"}
      </p>
    </div>
  );
}

/** Canvas the effects are drawn on, over the map. Plays everyone else's effects as they arrive. */
export function EffectsLayer({
  stageId,
  meId,
  view,
}: {
  stageId: Id<"stages">;
  meId: Id<"users">;
  view: { x: number; y: number; s: number };
}) {
  const { lowFx } = useSettings();
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    attach(ref.current, () => viewRef.current, lowFx ? 0.4 : 1);
    return () => attach(null, () => viewRef.current, 1);
  }, [lowFx]);

  // Effects already here on load never play; my own were played the moment I cast them.
  const rows = useQuery(api.effects.recent, { stageId });
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!rows) return;
    if (!seen.current) {
      seen.current = new Set(rows.map((r) => r._id));
      return;
    }
    for (const r of rows) {
      if (!seen.current.has(r._id)) {
        seen.current.add(r._id);
        if (r.userId !== meId && !r.ended)
          play(r.kind, r.element, r.points, r._id);
      }
      for (const fx of active)
        if (fx.rowId === r._id) {
          if (r.ended) fx.ended = true;
          else if (fx.pts.length === 2) fx.goal = r.points;
        }
    }
  }, [rows, meId]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[1] size-full"
    />
  );
}
