import { Circle, Minus, Square, Triangle } from "lucide-react";
import { setSettings, useSettings, type Settings } from "./settings";
import { conePath, fmtFt, legFeet, reach, type Snap } from "./shapes";

export type P = { x: number; y: number };
// Each measurement keeps the options it was drawn with, so a lingering cone stays a cone
// when the panel is switched to another shape.
export type Measurement = {
  start: P;
  end: P;
  waypoints: P[];
  opts: Pick<
    Settings,
    "measureShape" | "measureSnap" | "coneAngle" | "coneEnd"
  >;
};

const SHAPES = [
  ["line", "Line", Minus],
  ["square", "Square", Square],
  ["circle", "Circle", Circle],
  ["cone", "Cone", Triangle],
] as const;

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] text-fg2">{label}</span>
      <div
        className="flex gap-1 rounded-[10px] border border-line bg-deep p-1"
        role="radiogroup"
        aria-label={label}
      >
        {options.map(([v, text]) => (
          <button
            key={v}
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`h-7 flex-1 rounded-[6px] px-2 text-[13px] whitespace-nowrap transition-colors ${value === v ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MeasurePanel() {
  const s = useSettings();
  const preset = [40, 60, 90].includes(s.coneAngle);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-medium">Measure</h2>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-fg2">Shape</span>
        <div
          className="grid grid-cols-4 gap-1"
          role="radiogroup"
          aria-label="Shape"
        >
          {SHAPES.map(([v, text, Icon]) => (
            <button
              key={v}
              role="radio"
              aria-checked={s.measureShape === v}
              onClick={() => setSettings({ measureShape: v })}
              className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[12px] transition-colors ${s.measureShape === v ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
            >
              <Icon size={16} strokeWidth={1.5} />
              {text}
            </button>
          ))}
        </div>
      </div>
      {s.measureShape === "cone" && (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-fg2">Cone width</span>
            <div className="flex gap-1">
              {[40, 60, 90].map((a) => (
                <button
                  key={a}
                  aria-pressed={s.coneAngle === a}
                  onClick={() => setSettings({ coneAngle: a })}
                  className={`h-8 flex-1 rounded-[8px] border text-[13px] tabular-nums transition-colors ${s.coneAngle === a ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
                >
                  {a}°
                </button>
              ))}
              <label
                className={`flex h-8 w-24 items-center gap-1 rounded-[8px] border px-2 text-[13px] ${preset ? "border-line text-fg2" : "border-accent bg-raised text-fg"}`}
              >
                <input
                  type="number"
                  min={5}
                  max={180}
                  aria-label="Custom cone width in degrees"
                  placeholder="Custom"
                  value={preset ? "" : s.coneAngle}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n)
                      setSettings({ coneAngle: Math.min(180, Math.max(5, n)) });
                  }}
                  className="w-full bg-transparent tabular-nums outline-none placeholder:text-fg3"
                />
                °
              </label>
            </div>
          </div>
          <Segmented
            label="Cone end"
            value={s.coneEnd}
            options={
              [
                ["flat", "Flat"],
                ["rounded", "Rounded"],
              ] as const
            }
            onChange={(v) => setSettings({ coneEnd: v })}
          />
        </>
      )}
      <Segmented
        label="Grid snapping"
        value={s.measureSnap}
        options={
          [
            ["center", "Center"],
            ["corner", "Corner"],
            ["none", "None"],
          ] as const
        }
        onChange={(v) => setSettings({ measureSnap: v })}
      />
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          role="switch"
          className="mt-0.5 size-4 accent-[var(--color-accent)]"
          checked={s.measurePrivate}
          onChange={(e) => setSettings({ measurePrivate: e.target.checked })}
        />
        <span>
          <span className="block text-[14px]">Private</span>
          <span className="block text-[12px] text-fg3">
            Only you see what you measure. Off: everyone on this scene sees it
          </span>
        </span>
      </label>
      <Segmented
        label="Fade"
        value={s.measureFade}
        options={
          [
            ["instant", "Instant"],
            ["linger", "Linger"],
          ] as const
        }
        onChange={(v) => setSettings({ measureFade: v })}
      />
    </div>
  );
}

// Arrowhead whose tip is exactly at `tip`, sized for the screen at any zoom.
function arrow(from: P, tip: P, s: number) {
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const ux = (tip.x - from.x) / len;
  const uy = (tip.y - from.y) / len;
  const h = 16 / s;
  const pts = [
    tip,
    { x: tip.x - ux * h - uy * h * 0.55, y: tip.y - uy * h + ux * h * 0.55 },
    { x: tip.x - ux * h + uy * h * 0.55, y: tip.y - uy * h - ux * h * 0.55 },
  ];
  return {
    head: pts.map((p) => `${p.x},${p.y}`).join(" "),
    neck: { x: tip.x - ux * h * 0.6, y: tip.y - uy * h * 0.6 },
  };
}

// `color` is the measurer's player colour when showing someone else's measure.
export function MeasureOverlay({
  m,
  s,
  cell,
  color = "var(--color-accent)",
}: {
  m: Measurement;
  s: number;
  cell: number;
  color?: string;
}) {
  const set = m.opts;
  const snap: Snap = set.measureSnap;
  const stroke = {
    stroke: color,
    strokeWidth: 3,
    vectorEffect: "non-scaling-stroke" as const,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };
  const area = { ...stroke, fill: color, fillOpacity: 0.18 };
  let shape: React.ReactNode;
  let label: React.ReactNode;
  let at = m.end;

  if (set.measureShape === "line") {
    const pts = [m.start, ...m.waypoints, m.end];
    const cum = [0];
    for (let i = 1; i < pts.length; i++)
      cum.push(cum[i - 1] + legFeet(pts[i - 1], pts[i], snap, cell));
    const total = cum[cum.length - 1];
    const a = arrow(pts[pts.length - 2], m.end, s);
    const moved = total > 0;
    shape = (
      <>
        <polyline
          points={[...pts.slice(0, -1), moved ? a.neck : m.end]
            .map((p) => `${p.x},${p.y}`)
            .join(" ")}
          fill="none"
          {...stroke}
        />
        <circle cx={m.start.x} cy={m.start.y} r={6 / s} fill={color} />
        {moved && <polygon points={a.head} fill={color} />}
      </>
    );
    label = (
      <>
        {m.waypoints.map((w, i) => (
          <span
            key={i}
            className="absolute grid h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-accent bg-deep px-1 text-[11px] font-medium text-fg tabular-nums"
            style={{ left: w.x, top: w.y, scale: 1 / s }}
          >
            {Math.round(cum[i + 1] * 10) / 10}
          </span>
        ))}
        <Tag
          at={m.end}
          s={s}
          big={fmtFt(total)}
          small={`${Math.round(total / 5)} sq`}
        />
      </>
    );
    return <Layer shape={shape} label={label} />;
  }

  if (set.measureShape === "square") {
    // From the centre outward, like the circle: half the side is how far you dragged.
    // Center snap covers whole squares around the start square, so the edges sit on grid lines.
    const d = Math.max(
      Math.abs(m.end.x - m.start.x),
      Math.abs(m.end.y - m.start.y),
    );
    const half =
      snap === "none"
        ? d
        : Math.round(d / cell) * cell + (snap === "center" ? cell / 2 : 0);
    const side = fmtFt(((2 * half) / cell) * 5);
    shape = (
      <>
        <rect
          x={m.start.x - half}
          y={m.start.y - half}
          width={2 * half}
          height={2 * half}
          {...area}
        />
        <line
          x1={m.start.x}
          y1={m.start.y}
          x2={m.end.x}
          y2={m.end.y}
          {...stroke}
          strokeDasharray="6 6"
        />
      </>
    );
    label = <Tag at={at} s={s} big={side} small="square" />;
  } else {
    const r = reach(m.start, m.end, snap, cell);
    const ft = fmtFt(
      snap === "none" ? (r / cell) * 5 : Math.round(r / cell) * 5,
    );
    if (set.measureShape === "circle") {
      shape = (
        <>
          <circle cx={m.start.x} cy={m.start.y} r={r} {...area} />
          <line
            x1={m.start.x}
            y1={m.start.y}
            x2={m.end.x}
            y2={m.end.y}
            {...stroke}
            strokeDasharray="6 6"
          />
        </>
      );
      label = <Tag at={at} s={s} big={ft} small="radius" />;
    } else {
      shape = (
        <path
          d={conePath(
            m.start,
            m.end,
            r,
            set.coneAngle,
            set.coneEnd === "rounded",
          )}
          {...area}
        />
      );
      const len = Math.hypot(m.end.x - m.start.x, m.end.y - m.start.y) || 1;
      at = {
        x: m.start.x + ((m.end.x - m.start.x) / len) * r,
        y: m.start.y + ((m.end.y - m.start.y) / len) * r,
      };
      label = <Tag at={at} s={s} big={ft} small={`${set.coneAngle}° cone`} />;
    }
  }
  return <Layer shape={shape} label={label} />;
}

function Layer({
  shape,
  label,
}: {
  shape: React.ReactNode;
  label: React.ReactNode;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      <svg className="absolute inset-0 size-full overflow-visible">{shape}</svg>
      {label}
    </div>
  );
}

function Tag({
  at,
  s,
  big,
  small,
}: {
  at: P;
  s: number;
  big: string;
  small: string;
}) {
  return (
    <div
      // Beside the end point, so it never covers the arrowhead whichever way you measure.
      className="absolute flex origin-left -translate-y-1/2 flex-col items-center rounded-[8px] border border-line bg-deep/95 px-2 py-1 leading-none"
      style={{ left: at.x + 14 / s, top: at.y, scale: 1 / s }}
    >
      <span className="text-[15px] font-semibold whitespace-nowrap tabular-nums">
        {big}
      </span>
      <span className="mt-0.5 text-[11px] whitespace-nowrap text-fg2">
        {small}
      </span>
    </div>
  );
}
