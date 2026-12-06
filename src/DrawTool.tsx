import { useMutation } from "convex/react";
import { Circle, Minus, Pencil, Square, Trash2 } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setSettings, useSettings } from "./settings";
import { Button } from "./ui";

const KINDS = [
  ["free", "Freehand", Pencil],
  ["line", "Line", Minus],
  ["rect", "Rectangle", Square],
  ["ellipse", "Ellipse", Circle],
] as const;
const SWATCHES = [
  "#e5484d",
  "#f5a524",
  "#d9a35b",
  "#4cc38a",
  "#3b82f6",
  "#a78bfa",
  "#efe9de",
  "#12110f",
];

function Swatches({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="radiogroup"
      aria-label={label}
    >
      {SWATCHES.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={`size-6 rounded-full border border-line-strong ${value === c ? "outline-2 outline-offset-2 outline-accent" : ""}`}
          style={{ background: c }}
        />
      ))}
      {/* Any hue: the browser's colour picker. */}
      <input
        type="color"
        aria-label={`${label}, any colour`}
        value={value || "#000000"}
        onChange={(e) => onChange(e.target.value)}
        className="size-6 cursor-pointer rounded-full border border-line-strong bg-transparent p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
      />
    </div>
  );
}

export function DrawPanel({
  campaignId,
  isDm,
  onGm,
}: {
  campaignId: Id<"campaigns">;
  isDm: boolean;
  onGm?: boolean;
}) {
  const s = useSettings();
  const clear = useMutation(api.drawings.clear);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-medium">Draw</h2>
      {isDm && onGm && (
        <p className="-mt-2 text-[12px] text-accent">
          Drawing on the GM layer (hidden from players)
        </p>
      )}
      <div
        className="grid grid-cols-4 gap-1"
        role="radiogroup"
        aria-label="Draw shape"
      >
        {KINDS.map(([v, text, Icon]) => (
          <button
            key={v}
            role="radio"
            aria-checked={s.drawKind === v}
            onClick={() => setSettings({ drawKind: v })}
            className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[11px] transition-colors ${s.drawKind === v ? "border-accent bg-raised text-fg" : "border-line text-fg2 hover:text-fg"}`}
          >
            <Icon size={16} strokeWidth={1.5} />
            {text}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-fg2">Colour</span>
        <Swatches
          label="Colour"
          value={s.drawColor}
          onChange={(c) => setSettings({ drawColor: c })}
        />
      </div>
      {(s.drawKind === "rect" || s.drawKind === "ellipse") && (
        <div className="flex flex-col gap-2">
          <span className="flex items-center justify-between text-[13px] text-fg2">
            Fill
            <button
              onClick={() => setSettings({ drawFill: "" })}
              aria-pressed={!s.drawFill}
              className={`rounded-[6px] px-2 text-[12px] ${!s.drawFill ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
            >
              No fill
            </button>
          </span>
          <Swatches
            label="Fill"
            value={s.drawFill}
            onChange={(c) => setSettings({ drawFill: c })}
          />
        </div>
      )}
      <label className="flex flex-col gap-2">
        <span className="flex items-center justify-between text-[13px] text-fg2">
          Thickness
          <span className="tabular-nums">{s.drawWidth}</span>
        </span>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={30}
            value={s.drawWidth}
            onChange={(e) => setSettings({ drawWidth: Number(e.target.value) })}
            className="flex-1 accent-[var(--color-accent)]"
          />
          <span className="grid size-8 place-items-center" aria-hidden>
            <span
              className="rounded-full"
              style={{
                width: Math.min(30, s.drawWidth),
                height: Math.min(30, s.drawWidth),
                background: s.drawColor,
              }}
            />
          </span>
        </div>
      </label>
      <Button
        variant="danger"
        size="sm"
        className="self-start"
        onClick={() => {
          if (
            confirm(
              isDm
                ? "Clear every drawing on the map?"
                : "Clear all of your drawings?",
            )
          )
            void clear({ campaignId });
        }}
      >
        <Trash2 size={16} strokeWidth={1.5} />
        {isDm ? "Clear all drawings" : "Clear my drawings"}
      </Button>
    </div>
  );
}
