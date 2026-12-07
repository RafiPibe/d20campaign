import { useState } from "react";
import { HEX, hexToHsv, hsvToHex } from "./color";
import { Button } from "./ui";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Saturation/brightness square, hue strip and a hex box. Nothing is saved until Save. */
export function ColorPicker({
  value,
  onSave,
  onCancel,
}: {
  value: string;
  onSave: (hex: string) => void;
  onCancel: () => void;
}) {
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const [typed, setTyped] = useState<string | null>(null);

  // Drag inside an element; `at` gets the pointer as 0..1 across and down it.
  const drag =
    (at: (x: number, y: number) => void) => (e: React.PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      el.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect();
      const go = (m: { clientX: number; clientY: number }) =>
        at(
          clamp((m.clientX - r.left) / r.width),
          clamp((m.clientY - r.top) / r.height),
        );
      go(e);
      const up = () => {
        el.removeEventListener("pointermove", go);
        el.removeEventListener("pointerup", up);
      };
      el.addEventListener("pointermove", go);
      el.addEventListener("pointerup", up);
    };
  const keys = (dx: number, dy: number) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const d = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (!d) return;
    e.preventDefault();
    setHsv((c) =>
      dx
        ? { ...c, s: clamp(c.s + d[0] * step), v: clamp(c.v - d[1] * step) }
        : { ...c, h: (c.h + d[1] * dy * step * 360 + 360) % 360 },
    );
  };

  return (
    <div className="flex w-72 flex-col gap-3 p-2">
      <div className="flex gap-2">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Saturation and brightness"
          aria-valuetext={hex}
          onPointerDown={drag((x, y) =>
            setHsv((c) => ({ ...c, s: x, v: 1 - y })),
          )}
          onKeyDown={keys(1, 0)}
          className="relative h-40 flex-1 cursor-crosshair touch-none rounded-[8px]"
          style={{
            background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
          }}
        >
          <span
            className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
              background: hex,
            }}
          />
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          onPointerDown={drag((_, y) => setHsv((c) => ({ ...c, h: y * 360 })))}
          onKeyDown={keys(0, 1)}
          className="relative w-4 cursor-ns-resize touch-none rounded-[4px]"
          style={{
            background:
              "linear-gradient(to bottom, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00)",
          }}
        >
          <span
            className="pointer-events-none absolute inset-x-[-2px] h-1.5 -translate-y-1/2 rounded-[2px] border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
            style={{ top: `${(hsv.h / 360) * 100}%` }}
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span
          className="size-8 shrink-0 rounded-[8px] border border-line-strong"
          style={{ background: hex }}
        />
        <input
          aria-label="Hex colour"
          value={typed ?? hex.toUpperCase()}
          spellCheck={false}
          onChange={(e) => {
            const t = e.target.value.trim();
            setTyped(t);
            const full = t.startsWith("#") ? t : `#${t}`;
            if (HEX.test(full)) setHsv(hexToHsv(full));
          }}
          onBlur={() => setTyped(null)}
          onKeyDown={(e) => e.key === "Enter" && onSave(hex)}
          className="h-8 min-w-0 flex-1 rounded-[8px] border border-line bg-deep px-2 text-[13px] text-fg tabular-nums outline-none focus:border-accent"
        />
      </div>
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" onClick={() => onSave(hex)}>
          Save
        </Button>
      </div>
    </div>
  );
}
