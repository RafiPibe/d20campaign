import { useQuery } from "convex/react";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { EFFECT_KINDS, ELEMENTS, modeOf } from "../convex/effectTypes";
import { active, attach, castHere, play } from "./fx";
import { setSettings, useSettings } from "./settings";

/** Effects tool window: what kind of effect, and what it's made of. */
export function EffectsPanel() {
  const s = useSettings();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-medium">Effects</h2>
      <KindPicker />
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
        {
          {
            hold: "Hold the mouse on the map. Everyone sees it until you let go",
            aim: "Drag from the caster to the target. Everyone sees it",
            click: "Click the map. Everyone sees it",
          }[modeOf(s.fxKind)]
        }
      </p>
    </div>
  );
}

const MODE = { aim: "Aim", hold: "Hold", click: "Click" } as const;

/** Dropdown of effect kinds, each with how you cast it. */
function KindPicker() {
  const { fxKind } = useSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cur = EFFECT_KINDS.find((k) => k.id === fxKind) ?? EFFECT_KINDS[0];
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) =>
      !ref.current?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", close, true);
    return () => removeEventListener("pointerdown", close, true);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Effect type"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-line bg-deep px-3 text-[14px] transition-colors hover:border-line-strong"
      >
        {cur.label}
        <span className="text-[12px] text-fg3">{MODE[cur.mode]}</span>
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          className={`ml-auto text-fg3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Effect type"
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)] motion-safe:animate-[rise_160ms_var(--ease-out)]"
        >
          {EFFECT_KINDS.map((k) => (
            <li key={k.id} role="option" aria-selected={k.id === cur.id}>
              <button
                type="button"
                autoFocus={k.id === cur.id}
                onClick={() => {
                  setSettings({ fxKind: k.id });
                  setOpen(false);
                }}
                className={`flex h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[14px] transition-colors hover:bg-raised ${k.id === cur.id ? "bg-raised text-fg" : "text-fg2"}`}
              >
                {k.label}
                <span className="text-[12px] text-fg3">{MODE[k.mode]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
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
        // Echo of my own cast: already playing. Everything else plays, even a hold that has
        // already ended (a quick tap), so it still flashes briefly; the loop below ends it.
        if (!(r.nonce && castHere.has(r.nonce)))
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
