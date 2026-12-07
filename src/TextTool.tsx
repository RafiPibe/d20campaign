import { Bold, Italic, X } from "lucide-react";
import { FONTS, family, LINE, textBox, type TextStyle } from "./draw";
import { setSettings, useSettings } from "./settings";

const SIZES = [12, 16, 20, 26, 32, 40, 56, 72, 96, 128];

/** SVG text for a text drawing; x/y is its top-left. */
export function TextShape({ t, x, y }: { t: TextStyle; x: number; y: number }) {
  return (
    <text
      x={x}
      y={y}
      fontFamily={family(t.font)}
      fontSize={t.width}
      fontWeight={t.bold ? 700 : 400}
      fontStyle={t.italic ? "italic" : undefined}
      fill={t.color}
      // Outline drawn under the letters so it never eats into them.
      stroke={t.fill}
      strokeWidth={t.fill ? Math.max(2, t.width * 0.16) : undefined}
      strokeLinejoin="round"
      paintOrder="stroke"
      style={{ whiteSpace: "pre" }}
    >
      {t.text.split("\n").map((line, i) => (
        <tspan key={i} x={x} y={y + t.width * (LINE * i + 0.95)}>
          {line || " "}
        </tspan>
      ))}
    </text>
  );
}

/** Where new text is typed: sits on the board at the click, in the chosen style. */
export function TextEntry({
  x,
  y,
  value,
  onChange,
  onDone,
  onCancel,
}: {
  x: number;
  y: number;
  value: string;
  onChange: (v: string) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const s = useSettings();
  const style: TextStyle = {
    text: value || "M",
    width: s.textSize,
    font: s.textFont,
    bold: s.textBold,
    italic: s.textItalic,
    color: s.textColor,
    fill: s.textOutline || undefined,
  };
  const box = textBox(style, x, y);
  return (
    <textarea
      // Focus after the click that opened it has finished, or the board takes focus back.
      ref={(el) => {
        if (el) requestAnimationFrame(() => el.focus());
      }}
      value={value}
      aria-label="Text"
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        // Enter places the text, Shift+Enter starts a new line, Escape drops it.
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          onDone();
        } else if (e.key === "Escape") {
          e.nativeEvent.stopPropagation(); // keep the tool window open
          onCancel();
        }
      }}
      className="absolute z-40 resize-none overflow-hidden border-0 bg-transparent p-0 outline-1 outline-offset-4 outline-[#3b82f6] outline-dashed"
      style={{
        left: x,
        top: y,
        width: box.r - box.l + style.width,
        height: box.b - box.t,
        fontFamily: family(style.font),
        fontSize: style.width,
        fontWeight: style.bold ? 700 : 400,
        fontStyle: style.italic ? "italic" : undefined,
        lineHeight: LINE,
        color: style.color,
        caretColor: style.color,
        WebkitTextStroke: style.fill
          ? `${Math.max(2, style.width * 0.16)}px ${style.fill}`
          : undefined,
        paintOrder: "stroke fill",
        whiteSpace: "pre",
      }}
    />
  );
}

const swatch =
  "size-9 cursor-pointer rounded-[8px] border border-line-strong bg-transparent p-0 [&::-webkit-color-swatch]:rounded-[7px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-moz-color-swatch]:rounded-[7px] [&::-moz-color-swatch]:border-0";
const select =
  "h-9 rounded-[8px] border border-line bg-deep px-2 text-[14px] text-fg outline-none focus:border-accent";
const toggle = (on: boolean) =>
  `grid size-9 place-items-center rounded-[8px] transition-colors ${on ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`;

/** Text style bar: colour, outline, font, size, bold, italic. */
export function TextPanel({ isDm, onGm }: { isDm: boolean; onGm?: boolean }) {
  const s = useSettings();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          type="color"
          title="Text colour"
          aria-label="Text colour"
          value={s.textColor}
          onChange={(e) => setSettings({ textColor: e.target.value })}
          className={swatch}
        />
        <span className="relative">
          <input
            type="color"
            title="Outline colour"
            aria-label="Outline colour"
            value={s.textOutline || "#12110f"}
            onChange={(e) => setSettings({ textOutline: e.target.value })}
            className={`${swatch} ${s.textOutline ? "" : "opacity-40"}`}
          />
          {s.textOutline && (
            <button
              type="button"
              title="No outline"
              aria-label="No outline"
              onClick={() => setSettings({ textOutline: "" })}
              className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full border border-line-strong bg-card text-fg2 hover:text-fg"
            >
              <X size={10} strokeWidth={2} />
            </button>
          )}
        </span>
        <div className="mx-1 h-6 w-px bg-line" />
        <select
          aria-label="Font"
          value={s.textFont}
          onChange={(e) =>
            setSettings({ textFont: e.target.value as typeof s.textFont })
          }
          className={`${select} w-40`}
          style={{ fontFamily: FONTS[s.textFont].family }}
        >
          {Object.entries(FONTS).map(([id, f]) => (
            <option key={id} value={id} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Size"
          value={s.textSize}
          onChange={(e) => setSettings({ textSize: Number(e.target.value) })}
          className={`${select} w-16 tabular-nums`}
        >
          {SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <div className="mx-1 h-6 w-px bg-line" />
        <button
          type="button"
          aria-label="Bold"
          aria-pressed={s.textBold}
          onClick={() => setSettings({ textBold: !s.textBold })}
          className={toggle(s.textBold)}
        >
          <Bold size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label="Italic"
          aria-pressed={s.textItalic}
          onClick={() => setSettings({ textItalic: !s.textItalic })}
          className={toggle(s.textItalic)}
        >
          <Italic size={16} strokeWidth={1.5} />
        </button>
      </div>
      <p className="text-[12px] text-fg3">
        {isDm && onGm ? "Writing on the GM layer, hidden from players. " : ""}
        Click the map to write. Enter places it, Shift+Enter adds a line
      </p>
    </div>
  );
}
