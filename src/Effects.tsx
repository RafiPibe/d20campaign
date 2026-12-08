import { useMutation, useQuery } from "convex/react";
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  clampScale,
  EFFECT_KINDS,
  ELEMENTS,
  modeOf,
  ring,
} from "../convex/effectTypes";
import { active, attach, castHere, place, play } from "./fx";
import { setSettings, useSettings } from "./settings";
import { Toggle } from "./SettingsPanel";

/** Effects tool window: what kind of effect, and what it's made of. */
export function EffectsPanel({
  stageId,
  meId,
  isDm,
}: {
  stageId?: Id<"stages">;
  meId: Id<"users">;
  isDm: boolean;
}) {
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
      <Toggle
        k="fxLinger"
        label="Linger"
        hint="Stays on the map until it's removed. With the Select tool, click one to move it, drag its handle to resize, Delete to remove"
      />
      {stageId && <Lingering stageId={stageId} meId={meId} isDm={isDm} />}
    </div>
  );
}

const label = (kind: string) =>
  EFFECT_KINDS.find((k) => k.id === kind)?.label ?? kind;

/** Lingering effects on this scene that I can take off: my own, or all of them for the DM. */
function Lingering({
  stageId,
  meId,
  isDm,
}: {
  stageId: Id<"stages">;
  meId: Id<"users">;
  isDm: boolean;
}) {
  const rows = useQuery(api.effects.recent, { stageId });
  const remove = useMutation(api.effects.remove);
  const mine = (rows ?? []).filter(
    (r) => r.linger && (isDm || r.userId === meId),
  );
  if (!mine.length) return null;
  return (
    <section className="flex flex-col gap-1 border-t border-line pt-3">
      <h3 className="px-1 text-[12px] text-fg3">Lingering on this scene</h3>
      <ul className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
        {mine.map((r) => {
          const el = ELEMENTS.find((e) => e.id === r.element) ?? ELEMENTS[0];
          return (
            <li
              key={r._id}
              className="flex h-8 items-center gap-2 rounded-[8px] pr-1 pl-2 text-[13px] text-fg2 hover:bg-raised"
            >
              <span
                className="size-2.5 shrink-0 rounded-full border border-black/30"
                style={{ background: el.dark ? el.core : el.mid }}
              />
              <span className="min-w-0 flex-1 truncate">
                {el.label} {label(r.kind).toLowerCase()}
              </span>
              <button
                type="button"
                aria-label={`Remove ${el.label} ${label(r.kind)}`}
                onClick={() => void remove({ effectId: r._id })}
                className="grid size-6 place-items-center rounded-[6px] text-fg3 transition-colors hover:text-fg"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </li>
          );
        })}
      </ul>
      {mine.length > 1 && (
        <button
          type="button"
          onClick={() => mine.forEach((r) => void remove({ effectId: r._id }))}
          className="self-end rounded-[6px] px-2 py-1 text-[12px] text-fg3 transition-colors hover:text-fg"
        >
          Remove all
        </button>
      )}
    </section>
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
      // Passing effects already here on load never replay; lingering ones are still on the map.
      seen.current = new Set(rows.filter((r) => !r.linger).map((r) => r._id));
    }
    const live = new Set(rows.map((r) => r._id as string));
    for (const fx of active)
      if (fx.linger && fx.rowId && !live.has(fx.rowId)) {
        // Removed: a held one fades out, a repeating one finishes this round and stops.
        fx.linger = false;
        fx.ended = true;
      }
    for (const r of rows) {
      if (!seen.current.has(r._id)) {
        seen.current.add(r._id);
        // Echo of my own cast: already playing. Everything else plays, even a hold that has
        // already ended (a quick tap), so it still flashes briefly; the loop below ends it.
        if (!(r.nonce && castHere.has(r.nonce)))
          play(r.kind, r.element, r.points, r._id, r.linger).scale = r.scale;
      }
      for (const fx of active)
        if (fx.rowId === r._id) {
          if (r.ended) fx.ended = true;
          else if (fx.busy)
            continue; // I'm moving it right now
          // Someone else's held one, or a lingering one moved: glide there. Mine already follows my cursor.
          else if (
            r.linger ||
            (fx.pts.length === 2 && !(r.nonce && castHere.has(r.nonce)))
          ) {
            fx.goal = r.points;
            fx.scale = r.scale;
          }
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

/** With the Select tool: lingering effects I can edit get a ring. Click to select, drag to move,
 * drag the handle to resize. Lives inside the board's zoomed layer, so sizes are board px. */
export function LingerEditor({
  stageId,
  meId,
  isDm,
  zoom,
  selected,
  grouped,
  drag: groupMove,
  onSelect,
  onGroupDrag,
}: {
  stageId: Id<"stages">;
  meId: Id<"users">;
  isDm: boolean;
  zoom: number;
  selected: Id<"effects">[];
  grouped: boolean; // more than one thing selected: dragging a selected ring moves them all
  drag: { ids: string[]; dx: number; dy: number } | null; // a group drag in progress
  onSelect: (id: Id<"effects">, toggle: boolean) => void;
  onGroupDrag: (e: React.PointerEvent) => void;
}) {
  const rows = useQuery(api.effects.recent, { stageId });
  const placeFx = useMutation(api.effects.place);
  const [live, setLive] = useState<{
    id: string;
    pts: number[];
    scale: number;
  } | null>(null);
  const mine = (rows ?? []).filter(
    (r) => r.linger && (isDm || r.userId === meId),
  );
  return mine.map((r) => {
    const cur =
      live?.id === r._id ? live : { pts: r.points, scale: r.scale ?? 1 };
    const c = ring(r.kind, cur.pts, cur.scale);
    if (groupMove?.ids.includes(r._id)) {
      c.x += groupMove.dx;
      c.y += groupMove.dy;
    }
    const isSel = selected.includes(r._id);
    const drag = (e: React.PointerEvent, how: "move" | "size") => {
      if (e.button !== 0) return; // right/middle drag still pans
      e.stopPropagation();
      // Shift/Ctrl/Cmd-click adds or removes it, like tokens.
      if (how === "move" && (e.shiftKey || e.ctrlKey || e.metaKey))
        return onSelect(r._id, true);
      if (how === "move" && isSel && grouped) return onGroupDrag(e);
      onSelect(r._id, false);
      const el = e.currentTarget as HTMLElement;
      el.setPointerCapture(e.pointerId);
      const [sx, sy] = [e.clientX, e.clientY];
      const fx = active.find((f) => f.rowId === r._id);
      if (fx) fx.busy = true;
      let next = cur;
      const move = (m: PointerEvent) => {
        const dx = (m.clientX - sx) / zoom;
        const dy = (m.clientY - sy) / zoom;
        next =
          how === "move"
            ? { ...cur, pts: cur.pts.map((p, i) => p + (i % 2 ? dy : dx)) }
            : { ...cur, scale: clampScale((cur.scale * (c.r + dx)) / c.r) };
        setLive({ id: r._id, ...next });
        if (fx) place(fx, next.pts, next.scale);
      };
      const up = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        const done = () => {
          if (fx) fx.busy = false;
          setLive(null);
        };
        if (next === cur) return done();
        placeFx({ effectId: r._id, points: next.pts, scale: next.scale })
          .catch((err) => console.warn("Effect not moved", err))
          .finally(done);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    };
    return (
      <div key={r._id}>
        <div
          role="button"
          aria-label={`${label(r.kind)}: drag to move`}
          aria-pressed={isSel}
          onPointerDown={(e) => drag(e, "move")}
          className={`absolute z-[9] cursor-move rounded-full border-dashed transition-colors ${isSel ? "border-accent" : "border-transparent hover:border-line-strong"}`}
          style={{
            left: c.x - c.r,
            top: c.y - c.r,
            width: c.r * 2,
            height: c.r * 2,
            borderWidth: 1.5 / zoom,
          }}
        />
        {isSel && !grouped && (
          <div
            role="button"
            aria-label={`${label(r.kind)}: drag to resize`}
            title="Drag to resize"
            onPointerDown={(e) => drag(e, "size")}
            className="absolute z-30 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize"
            style={{ left: c.x + c.r, top: c.y, scale: 1 / zoom }}
          >
            <span className="block size-4 rounded-[4px] border-2 border-deep bg-accent" />
          </div>
        )}
      </div>
    );
  });
}
