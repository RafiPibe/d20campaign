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
            aria-checked={s.fogHide !== reveal}
            onClick={() => setSettings({ fogHide: !reveal })}
            className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[11px] transition-colors ${s.fogHide !== reveal ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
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
        Draw a shape to {s.fogHide ? "hide" : "reveal"} an area. Click the edge
        of a shape to drag its points or resize it.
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
type Point = { x: number; y: number };

// DM-only overlay in board pixels. With the Fog tool a shape is picked by its edge, so a new
// shape can still be drawn inside it; with Select it's picked anywhere inside and dragged to
// move. Once selected, each point can be dragged, a polygon's mid-edge dots add points,
// its corner square resizes it, and Delete removes it.
export function FogEditor({
  byEdge,
  shapes,
  selected,
  scale,
  onSelect,
  toBoard,
  onPreview,
  onCommit,
}: {
  byEdge: boolean;
  shapes: FogShape[];
  selected: Id<"fog"> | null;
  scale: number;
  onSelect: (id: Id<"fog">) => void;
  toBoard: (clientX: number, clientY: number) => Point;
  onPreview: (edit: { id: Id<"fog">; points: number[] } | null) => void;
  onCommit: (id: Id<"fog">, points: number[]) => void;
}) {
  const sel = shapes.find((f) => f._id === selected);
  const pts = sel?.points;
  const r = 6 / scale;
  const drag = (
    e: React.PointerEvent,
    f: FogShape,
    next: (at: Point, start: Point) => number[],
    initial?: number[], // shown and saved even without moving (a new point)
  ) => {
    if (!f.points) return;
    const from = f.points;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const start = toBoard(e.clientX, e.clientY);
    let out = initial ?? from;
    if (initial) onPreview({ id: f._id, points: initial });
    const move = (m: PointerEvent) =>
      onPreview({
        id: f._id,
        points: (out = next(toBoard(m.clientX, m.clientY), start)),
      });
    const end = () => {
      el.removeEventListener("pointermove", move as EventListener);
      el.removeEventListener("pointerup", end);
      if (out !== from) onCommit(f._id, out);
      onPreview(null);
    };
    el.addEventListener("pointermove", move as EventListener);
    el.addEventListener("pointerup", end);
  };
  const box = pts && bounds(pts, 0);
  return (
    <>
      {/* With Select it sits under tokens and GM drawings (z-3), so those stay clickable on top. */}
      <svg
        className={`pointer-events-none absolute inset-0 size-full overflow-visible ${byEdge ? "z-[19]" : "z-[3]"}`}
      >
        {shapes.map(
          (f) =>
            f.points && (
              <path
                key={f._id}
                d={fogPath(f.kind, f.points)}
                fill={byEdge ? "none" : "transparent"}
                stroke={
                  f._id === selected ? "var(--color-accent)" : "transparent"
                }
                strokeOpacity={0.6}
                strokeWidth={(byEdge ? 14 : 3) / scale}
                strokeLinejoin="round"
                className={byEdge ? "cursor-pointer" : "cursor-move"}
                style={{ pointerEvents: byEdge ? "stroke" : "visiblePainted" }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onSelect(f._id);
                  if (!byEdge)
                    drag(e, f, (at, start) =>
                      f.points!.map(
                        (v, i) => v + (i % 2 ? at.y - start.y : at.x - start.x),
                      ),
                    );
                }}
              />
            ),
        )}
      </svg>
      {sel && pts && box && (
        <svg className="pointer-events-none absolute inset-0 z-[21] size-full overflow-visible">
          {Array.from({ length: pts.length / 2 }, (_, i) => (
            <circle
              key={i}
              cx={pts[i * 2]}
              cy={pts[i * 2 + 1]}
              r={r}
              fill="var(--color-fg)"
              stroke="var(--color-accent)"
              strokeWidth={2 / scale}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                drag(e, sel, (at) =>
                  pts.map((v, j) =>
                    j === i * 2 ? at.x : j === i * 2 + 1 ? at.y : v,
                  ),
                );
              }}
            />
          ))}
          {/* Polygons: a dot mid-edge adds a point there; drag it to place the point. */}
          {!sel.kind &&
            Array.from({ length: pts.length / 2 }, (_, i) => {
              const j = ((i + 1) % (pts.length / 2)) * 2;
              const mx = (pts[i * 2] + pts[j]) / 2;
              const my = (pts[i * 2 + 1] + pts[j + 1]) / 2;
              const at = i * 2 + 2; // new point goes right after point i
              return (
                <circle
                  key={`mid${i}`}
                  cx={mx}
                  cy={my}
                  r={r * 0.65}
                  fill="var(--color-accent)"
                  fillOpacity={0.75}
                  className="pointer-events-auto cursor-copy"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    const withPoint = [
                      ...pts.slice(0, at),
                      mx,
                      my,
                      ...pts.slice(at),
                    ];
                    drag(
                      e,
                      sel,
                      (p) =>
                        withPoint.map((v, k) =>
                          k === at ? p.x : k === at + 1 ? p.y : v,
                        ),
                      withPoint,
                    );
                  }}
                >
                  <title>Add a point</title>
                </circle>
              );
            })}
          {!sel.kind && (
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
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                drag(e, sel, (at) => resizePoints(pts, at.x - r, at.y - r));
              }}
            >
              <title>Resize</title>
            </rect>
          )}
        </svg>
      )}
    </>
  );
}
