export type TokenFrame = "gold" | "silver" | "bronze";

type FrameStyle = {
  id: TokenFrame;
  label: string;
  swatch: string;
  rim: string;
  innerBg: string;
  text: string;
  accent: string;
};

const TOKEN_FRAMES: readonly FrameStyle[] = [
  {
    id: "gold",
    label: "Gold",
    swatch: "linear-gradient(135deg, #fff2b2 0%, #e6b641 48%, #8d5b12 100%)",
    rim: "conic-gradient(from 215deg, #f6d472, #8d5b12, #fff2b2, #e6b641, #70440a, #f6d472)",
    innerBg: "radial-gradient(circle at 35% 30%, #3a2b14 0%, #1d160c 100%)",
    text: "#faebb4",
    accent: "#fff2b2",
  },
  {
    id: "silver",
    label: "Silver",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #bcc7d6 48%, #536070 100%)",
    rim: "conic-gradient(from 215deg, #dde5ef, #536070, #f8fafc, #bcc7d6, #3e4a59, #dde5ef)",
    innerBg: "radial-gradient(circle at 35% 30%, #2b333d 0%, #161a1f 100%)",
    text: "#eef3f8",
    accent: "#f8fafc",
  },
  {
    id: "bronze",
    label: "Bronze",
    swatch: "linear-gradient(135deg, #f2bc8e 0%, #bc6633 48%, #54240d 100%)",
    rim: "conic-gradient(from 215deg, #d98750, #54240d, #f2bc8e, #bc6633, #3f1a09, #d98750)",
    innerBg: "radial-gradient(circle at 35% 30%, #362015 0%, #1b110c 100%)",
    text: "#f2d1b6",
    accent: "#f2bc8e",
  },
];

const BY_ID: Record<TokenFrame, FrameStyle> = {
  gold: TOKEN_FRAMES[0],
  silver: TOKEN_FRAMES[1],
  bronze: TOKEN_FRAMES[2],
};

// Coordinates on a 100x100 ring centered at (50, 50) with bevel radius ~45.75.
const CARDINAL_DIAMONDS = [
  "50,1.6 52.8,4.4 50,7.2 47.2,4.4",
  "98.4,50 95.6,52.8 92.8,50 95.6,47.2",
  "50,98.4 47.2,95.6 50,92.8 52.8,95.6",
  "1.6,50 4.4,47.2 7.2,50 4.4,52.8",
];

const BRONZE_RIVETS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  return {
    cx: +(50 + Math.cos(a) * 45.75).toFixed(2),
    cy: +(50 + Math.sin(a) * 45.75).toFixed(2),
  };
});

/**
 * Circular character/map token disc with an optional Gold, Silver, or Bronze metallic frame.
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
  const detailed = size === undefined || size > 36;

  return (
    <div
      className={`relative rounded-full p-[8.5%] shadow-[0_2px_8px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)] ${selClass} ${className}`}
      style={{
        ...sizedStyle,
        background: meta.rim,
        rotate: `${rotation}deg`,
      }}
    >
      <div
        className="relative grid size-full place-items-center overflow-hidden rounded-full font-semibold ring-1 ring-black/60"
        style={{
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
          {frame === "gold" && (
            <>
              <circle
                cx="50"
                cy="50"
                r="47.2"
                fill="none"
                stroke={meta.accent}
                strokeOpacity="0.5"
                strokeWidth="0.7"
              />
              {CARDINAL_DIAMONDS.map((pts, i) => (
                <polygon
                  key={i}
                  points={pts}
                  fill={meta.accent}
                  fillOpacity="0.9"
                  stroke="rgb(0 0 0 / 0.55)"
                  strokeWidth="0.6"
                />
              ))}
            </>
          )}
          {frame === "silver" && (
            <>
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
            </>
          )}
          {frame === "bronze" &&
            BRONZE_RIVETS.map((r, i) => (
              <circle
                key={i}
                cx={r.cx}
                cy={r.cy}
                r="1.45"
                fill={meta.accent}
                fillOpacity="0.85"
                stroke="rgb(0 0 0 / 0.6)"
                strokeWidth="0.6"
              />
            ))}
        </svg>
      )}
    </div>
  );
}

/**
 * Gold, Silver, and Bronze selector for the character editor.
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
