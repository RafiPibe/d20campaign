export type TokenFrame = "gold" | "silver" | "bronze";

type FrameStyle = {
  id: TokenFrame;
  label: string;
  swatch: string;
  rim: string;
  inset: string; // rim thickness, as a share of the disc
  innerBg: string;
  text: string;
  accent: string;
};

// Picker order is type 1, 2, 3. Ids stay gold/bronze/silver so saved characters keep their frame.
const TOKEN_FRAMES: readonly FrameStyle[] = [
  {
    id: "gold", // type 1: playable characters, warm gold-to-copper rim
    label: "Player",
    swatch: "linear-gradient(135deg, #ffd65a 0%, #e8a93a 40%, #9a4a17 100%)",
    rim: "linear-gradient(135deg, #ffe07a 0%, #f2b640 30%, #c9742a 62%, #8a3f14 100%)",
    inset: "6%",
    innerBg: "radial-gradient(circle at 35% 30%, #3a2b14 0%, #1d160c 100%)",
    text: "#faebb4",
    accent: "#fff2b2",
  },
  {
    id: "bronze", // type 2: NPCs, flat tan rim
    label: "NPC",
    swatch: "#b89c74",
    rim: "#b89c74",
    inset: "5.5%",
    innerBg: "radial-gradient(circle at 35% 30%, #362a1d 0%, #1b150e 100%)",
    text: "#f0e2cc",
    accent: "#e6d3b3",
  },
  {
    id: "silver", // type 3
    label: "Silver",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #bcc7d6 48%, #536070 100%)",
    rim: "conic-gradient(from 215deg, #dde5ef, #536070, #f8fafc, #bcc7d6, #3e4a59, #dde5ef)",
    inset: "8.5%",
    innerBg: "radial-gradient(circle at 35% 30%, #2b333d 0%, #161a1f 100%)",
    text: "#eef3f8",
    accent: "#f8fafc",
  },
];

const BY_ID = Object.fromEntries(TOKEN_FRAMES.map((f) => [f.id, f])) as Record<
  TokenFrame,
  FrameStyle
>;

/**
 * Circular character/map token disc with an optional Player, NPC or Silver frame.
 */
export function TokenDisc({
  frame,
  imageUrl,
  label,
  fallbackColor = "#8a847a",
  size,
  fontSize,
  rotation = 0,
  selected = false,
  className = "",
}: {
  frame?: TokenFrame;
  imageUrl?: string | null;
  label: string;
  fallbackColor?: string;
  size?: number;
  fontSize?: number;
  rotation?: number;
  selected?: boolean;
  className?: string;
}) {
  const selClass = selected
    ? "outline-[3px] outline-offset-2 outline-[#3b82f6]"
    : "";
  const sizedStyle =
    size !== undefined && !className.includes("size-full")
      ? { width: size, height: size }
      : {};

  if (!frame) {
    return (
      <div
        className={`grid place-items-center overflow-hidden rounded-full border-[3px] bg-card font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.5)] ${selClass} ${className}`}
        style={{
          ...sizedStyle,
          borderColor: fallbackColor,
          fontSize,
          rotate: `${rotation}deg`,
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            draggable={false}
            className="size-full rounded-full object-cover select-none"
          />
        ) : (
          label
        )}
      </div>
    );
  }

  const meta = BY_ID[frame];
  // Only the silver frame carries engraved rings; the other two are plain rims.
  const detailed = frame === "silver" && (size === undefined || size > 36);

  return (
    <div
      className={`relative rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)] ${selClass} ${className}`}
      style={{
        ...sizedStyle,
        background: meta.rim,
        rotate: `${rotation}deg`,
      }}
    >
      <div
        // Inset, not padding: % padding is measured against the parent's width, which broke small discs in lists.
        className="absolute grid place-items-center overflow-hidden rounded-full font-semibold ring-1 ring-black/60"
        style={{
          inset: meta.inset,
          background: meta.innerBg,
          color: meta.text,
          fontSize,
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            draggable={false}
            className="size-full rounded-full object-cover select-none"
          />
        ) : (
          label
        )}
      </div>
      {detailed && (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full"
          aria-hidden
        >
          <circle
            cx="50"
            cy="50"
            r="49.2"
            fill="none"
            stroke="rgb(0 0 0 / 0.45)"
            strokeWidth="1.2"
          />
          <circle
            cx="50"
            cy="50"
            r="41.8"
            fill="none"
            stroke={meta.accent}
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
          {/* Every frame gets the same plain silver-style detailing: rings plus top/bottom marks. */}
          <circle
            cx="50"
            cy="50"
            r="47.6"
            fill="none"
            stroke={meta.accent}
            strokeOpacity="0.55"
            strokeWidth="0.8"
          />
          <line
            x1="50"
            y1="1.5"
            x2="50"
            y2="7.5"
            stroke={meta.accent}
            strokeOpacity="0.8"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="50"
            y1="92.5"
            x2="50"
            y2="98.5"
            stroke={meta.accent}
            strokeOpacity="0.8"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}

/**
 * Player, NPC and Silver frame picker for the character editor.
 */
export function TokenFramePicker({
  value,
  onChange,
}: {
  value: TokenFrame;
  onChange: (frame: TokenFrame) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] text-fg2">Token</span>
      <div
        className="grid grid-cols-3 gap-1 rounded-[10px] border border-line bg-deep p-1"
        role="radiogroup"
        aria-label="Token type"
      >
        {TOKEN_FRAMES.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={value === f.id}
            onClick={() => onChange(f.id)}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-[6px] text-[13px] transition-colors ${value === f.id ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
          >
            <span
              className="size-3 shrink-0 rounded-full border border-black/40"
              style={{ background: f.swatch }}
              aria-hidden
            />
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
