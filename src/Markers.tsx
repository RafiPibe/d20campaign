import { useState } from "react";
import { CircleDot, X } from "lucide-react";
import { MARKER_ICONS } from "./markerIcons";

// Colour dots: free-form tags the table agrees on (team, "this one is the leader", ...).
const COLORS = [
  { id: "red", label: "Red", hex: "#d4493f" },
  { id: "blue", label: "Blue", hex: "#3f7fd4" },
  { id: "green", label: "Green", hex: "#56b04a" },
  { id: "orange", label: "Orange", hex: "#c47a2c" },
  { id: "purple", label: "Purple", hex: "#8a3fcc" },
  { id: "pink", label: "Pink", hex: "#d97fcf" },
  { id: "yellow", label: "Yellow", hex: "#e3dc76" },
] as const;
const COLOR_HEX: Record<string, string> = Object.fromEntries(
  COLORS.map((c) => [c.id, c.hex]),
);

// The 15 5e conditions, then common buffs and debuffs.
const CONDITIONS = [
  ["blinded", "Blinded"],
  ["charmed", "Charmed"],
  ["deafened", "Deafened"],
  ["exhaustion", "Exhaustion"],
  ["frightened", "Frightened"],
  ["grappled", "Grappled"],
  ["incapacitated", "Incapacitated"],
  ["invisible", "Invisible"],
  ["paralyzed", "Paralyzed"],
  ["petrified", "Petrified"],
  ["poisoned", "Poisoned"],
  ["prone", "Prone"],
  ["restrained", "Restrained"],
  ["stunned", "Stunned"],
  ["unconscious", "Unconscious"],
] as const;
const EFFECTS = [
  ["concentrating", "Concentrating"],
  ["blessed", "Blessed"],
  ["cursed", "Cursed"],
  ["hasted", "Hasted"],
  ["slowed", "Slowed"],
  ["raging", "Raging"],
  ["marked", "Marked"],
  ["inspired", "Inspired"],
  ["dodging", "Dodging"],
  ["hidden", "Hidden"],
  ["flying", "Flying"],
  ["shielded", "Shielded"],
  ["regenerating", "Regenerating"],
  ["silenced", "Silenced"],
  ["burning", "Burning"],
  ["bleeding", "Bleeding"],
  ["dead", "Dead"],
] as const;
const LABEL: Record<string, string> = Object.fromEntries([
  ...CONDITIONS,
  ...EFFECTS,
  ...COLORS.map((c) => [c.id, c.label]),
  ["crossed", "Crossed out"],
]);

function Glyph({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden>
      <path fill="currentColor" d={MARKER_ICONS[id]} />
    </svg>
  );
}

/** Active markers as round badges on the token's rim, starting top-right and running clockwise. */
export function MarkerBadges({
  markers,
  px,
}: {
  markers: string[];
  px: number;
}) {
  const known = markers.filter((m) => MARKER_ICONS[m] || COLOR_HEX[m]);
  const crossed = markers.includes("crossed");
  if (!known.length && !crossed) return null;
  const s = Math.max(12, Math.round(px * 0.26));
  const r = px * 0.4; // on the rim, so badges overlap the frame and not the face
  const step = (2 * Math.asin(Math.min(1, s / 2 / r)) * 180) / Math.PI + 4; // badge width as an angle, plus a gap
  return (
    <div
      className="pointer-events-none absolute inset-0"
      title={markers
        .map((m) => LABEL[m])
        .filter(Boolean)
        .join(", ")}
    >
      {crossed && (
        // Big red X over the whole token (down, dead, out of the fight).
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full"
          aria-hidden
        >
          <path
            d="M14 14 86 86M86 14 14 86"
            stroke="#d4493f"
            strokeOpacity="0.85"
            strokeWidth="9"
            strokeLinecap="round"
          />
        </svg>
      )}
      {known.map((m, i) => {
        const a = ((-45 + i * step) * Math.PI) / 180;
        return (
          <span
            key={m}
            className="absolute grid place-items-center rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.5)]"
            style={{
              width: s,
              height: s,
              left: px / 2 + r * Math.cos(a) - s / 2,
              top: px / 2 + r * Math.sin(a) - s / 2,
              // Fixed colours on the map in both themes, like the fog.
              background: COLOR_HEX[m] ?? "#efe9de",
              color: "#12110f",
            }}
          >
            {!COLOR_HEX[m] && <Glyph id={m} className="size-[72%]" />}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Small round button under the selected token; opens into the marker picker.
 * Lives in board space, so `scale` undoes the zoom and it stays the same size on screen.
 */
export function MarkerPicker({
  markers,
  scale,
  onToggle,
  onClear,
}: {
  markers: string[];
  scale: number;
  onToggle: (marker: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const match = (label: string) =>
    label.toLowerCase().includes(q.trim().toLowerCase());
  const tile = (id: string, label: string) => {
    const on = markers.includes(id);
    return (
      <button
        key={id}
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={on}
        onClick={() => onToggle(id)}
        className={`grid size-10 place-items-center rounded-[8px] border transition-colors ${on ? "border-accent bg-raised text-fg" : "border-line bg-deep text-fg2 hover:border-line-strong hover:text-fg"}`}
      >
        <Glyph id={id} className="size-6" />
      </button>
    );
  };
  const conditions = CONDITIONS.filter(([, l]) => match(l));
  const effects = EFFECTS.filter(([, l]) => match(l));

  return (
    <div
      className="absolute top-[calc(100%+40px)] left-1/2 z-30 cursor-default"
      style={{ scale: 1 / scale, transformOrigin: "0 0" }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="relative -translate-x-1/2">
        <button
          type="button"
          aria-label={open ? "Close markers" : "Status markers"}
          aria-expanded={open}
          title="Status markers"
          onClick={() => setOpen((o) => !o)}
          className={`relative z-10 grid size-10 place-items-center rounded-full border shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-colors ${open ? "border-line-strong bg-raised text-fg" : "border-line bg-card text-fg2 hover:text-fg"}`}
        >
          <CircleDot size={18} strokeWidth={1.5} />
        </button>
        {open && (
          <div
            className="absolute -top-2 -left-2 w-[440px] origin-[28px_28px] animate-[pop_160ms_var(--ease-out)] rounded-[16px] border border-line bg-card/95 py-3 pr-3 pl-14 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm"
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          >
            <div className="flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search"
                aria-label="Search markers"
                autoFocus
                className="h-9 min-w-0 flex-1 rounded-[10px] border border-line bg-deep px-3 text-[14px] text-fg outline-none placeholder:text-fg3 focus:border-accent"
              />
              <button
                type="button"
                onClick={onClear}
                disabled={!markers.length}
                className="h-9 rounded-[10px] border border-line px-3 text-[13px] font-medium text-fg2 transition-colors hover:bg-raised hover:text-fg disabled:opacity-40"
              >
                Clear all
              </button>
            </div>
            <div
              data-wheel-scroll
              className="mt-3 max-h-[300px] overflow-y-auto overscroll-contain"
            >
              {!q && (
                <div className="flex gap-2 pb-3">
                  {COLORS.map((c) => {
                    const on = markers.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        aria-label={c.label}
                        aria-pressed={on}
                        onClick={() => onToggle(c.id)}
                        className={`size-8 rounded-full border-2 transition-[border-color] ${on ? "border-fg" : "border-transparent hover:border-line-strong"}`}
                      >
                        <span
                          className="block size-full rounded-full border-2 border-card"
                          style={{ background: c.hex }}
                        />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    title="Cross out"
                    aria-label="Cross out"
                    aria-pressed={markers.includes("crossed")}
                    onClick={() => onToggle("crossed")}
                    className={`grid size-8 place-items-center rounded-[8px] border transition-colors ${markers.includes("crossed") ? "border-accent bg-raised" : "border-line bg-deep hover:border-line-strong"}`}
                  >
                    <X size={18} strokeWidth={2.5} color="#d4493f" />
                  </button>
                </div>
              )}
              {conditions.length > 0 && (
                <>
                  <p className="pb-2 text-[12px] text-fg3">Conditions</p>
                  <div className="grid grid-cols-8 gap-1">
                    {conditions.map(([id, l]) => tile(id, l))}
                  </div>
                </>
              )}
              {effects.length > 0 && (
                <>
                  <p className="pt-3 pb-2 text-[12px] text-fg3">Effects</p>
                  <div className="grid grid-cols-8 gap-1">
                    {effects.map(([id, l]) => tile(id, l))}
                  </div>
                </>
              )}
              {!conditions.length && !effects.length && (
                <p className="py-4 text-[13px] text-fg3">No marker matches</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
