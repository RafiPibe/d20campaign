import { useMutation } from "convex/react";
import { Circle, Eye, EyeOff, Pencil, Square } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setSettings, useSettings } from "./settings";
import { Button } from "./ui";
import { bounds } from "./draw";
import { fogPath, resizePoints, type FogKind } from "./fogShape";

export function FogPanel({
  campaignId,
  on,
}: {
  campaignId: Id<"campaigns">;
  on: boolean;
}) {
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
          onChange={(e) =>
            void setEnabled({ campaignId, on: e.target.checked })
          }
        />
        <span>
          <span className="block text-[14px]">Fog on</span>
          <span className="block text-[12px] text-fg3">
            Players only see revealed areas. You see the fog dimmed.
          </span>
        </span>
      </label>
      <div
        className="grid grid-cols-2 gap-1"
        role="radiogroup"
        aria-label="Fog brush"
      >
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
      <div
        className="grid grid-cols-3 gap-1"
        role="radiogroup"
        aria-label="Fog shape"
      >
        {(
          [
            ["free", "Freehand", Pencil],
            ["rect", "Rectangle", Square],
            ["ellipse", "Ellipse", Circle],
          ] as const
        ).map(([v, text, Icon]) => (
          <button
            key={v}
            role="radio"
            aria-checked={s.fogShape === v}
            onClick={() => setSettings({ fogShape: v })}
            className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[11px] transition-colors ${s.fogShape === v ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
          >
            <Icon size={16} strokeWidth={1.5} />
            {text}
          </button>
        ))}
      </div>
      <p className="-mt-2 text-[12px] text-fg3">
        Draw a shape to {s.fogReveal ? "reveal" : "hide"} an area. Click the
        edge of a shape to drag its points or resize it.
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() =>
            confirm("Fog the whole map again?") &&
            void reset({ campaignId, reveal: false })
          }
        >
          Cover all
        </Button>
        <Button
          size="sm"
          onClick={() => void reset({ campaignId, reveal: true })}
        >
          Reveal all
        </Button>
      </div>
    </div>
  );
}

type FogShape = { _id: Id<"fog">; kind?: FogKind; points?: number[] };

// DM-only overlay in board pixels. Clicking a shape's edge selects it; then each point
// can be dragged, and a polygon's corner square resizes it. Edges only, so drawing a new
// shape inside an existing one still works.
export function FogEditor({
  shapes,
  selected,
  scale,
  onSelect,
  toBoard,
  onPreview,
  onCommit,
}: {
  shapes: FogShape[];
  selected: Id<"fog"> | null;
  scale: number;
  onSelect: (id: Id<"fog">) => void;
  toBoard: (clientX: number, clientY: number) => { x: number; y: number };
  onPreview: (edit: { id: Id<"fog">; points: number[] } | null) => void;
  onCommit: (id: Id<"fog">, points: number[]) => void;
}) {
  const sel = shapes.find((f) => f._id === selected);
  const pts = sel?.points;
  const r = 6 / scale;
  const drag = (
    e: React.PointerEvent,
    next: (b: { x: number; y: number }) => number[],
  ) => {
    if (e.button !== 0 || !sel || !pts) return;
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    let out = pts;
    const move = (m: PointerEvent) =>
      onPreview({
        id: sel._id,
        points: (out = next(toBoard(m.clientX, m.clientY))),
      });
    const end = () => {
      el.removeEventListener("pointermove", move as EventListener);
      el.removeEventListener("pointerup", end);
      if (out !== pts) onCommit(sel._id, out);
      onPreview(null);
    };
    el.addEventListener("pointermove", move as EventListener);
    el.addEventListener("pointerup", end);
  };
  const box = pts && bounds(pts, 0);
  return (
    <svg className="pointer-events-none absolute inset-0 z-[19] size-full overflow-visible">
      {shapes.map(
        (f) =>
          f.points && (
            <path
              key={f._id}
              d={fogPath(f.kind, f.points)}
              fill="none"
              stroke={
                f._id === selected ? "var(--color-accent)" : "transparent"
              }
              strokeOpacity={0.5}
              strokeWidth={14 / scale}
              strokeLinejoin="round"
              className="cursor-pointer"
              style={{ pointerEvents: "stroke" }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                onSelect(f._id);
              }}
            />
          ),
      )}
      {sel &&
        pts &&
        Array.from({ length: pts.length / 2 }, (_, i) => (
          <circle
            key={i}
            cx={pts[i * 2]}
            cy={pts[i * 2 + 1]}
            r={r}
            fill="var(--color-fg)"
            stroke="var(--color-accent)"
            strokeWidth={2 / scale}
            className="pointer-events-auto cursor-move"
            onPointerDown={(e) =>
              drag(e, (b) =>
                pts.map((v, j) =>
                  j === i * 2 ? b.x : j === i * 2 + 1 ? b.y : v,
                ),
              )
            }
          />
        ))}
      {sel && pts && box && !sel.kind && (
        <rect
          x={box.r + r}
          y={box.b + r}
          width={r * 2}
          height={r * 2}
          rx={r / 3}
          fill="var(--color-accent)"
          stroke="var(--color-deep)"
          strokeWidth={2 / scale}
          className="pointer-events-auto cursor-nwse-resize"
          onPointerDown={(e) =>
            drag(e, (b) => resizePoints(pts, b.x - r, b.y - r))
          }
        >
          <title>Resize</title>
        </rect>
      )}
    </svg>
  );
}
