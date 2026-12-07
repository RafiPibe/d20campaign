// Shared by the server (validation) and the client (the effects panel). Pure.
// mode: aim = drag from caster to target, hold = lasts while the mouse is down, click = one spot.
export const EFFECT_KINDS = [
  { id: "breath", label: "Breath", mode: "aim" },
  { id: "beam", label: "Beam", mode: "aim" },
  { id: "rocket", label: "Rocket", mode: "aim" },
  { id: "missile", label: "Missile", mode: "aim" },
  { id: "splatter", label: "Splatter", mode: "aim" },
  { id: "burn", label: "Burn", mode: "hold" },
  { id: "glow", label: "Glow", mode: "hold" },
  { id: "sparkle", label: "Sparkle", mode: "hold" },
  { id: "shield", label: "Shield", mode: "hold" },
  { id: "burst", label: "Burst", mode: "hold" },
  { id: "bubbling", label: "Bubbling", mode: "hold" },
  { id: "bomb", label: "Bomb", mode: "click" },
  { id: "explode", label: "Explode", mode: "click" },
  { id: "nova", label: "Nova", mode: "click" },
  { id: "pooling", label: "Pooling", mode: "click" },
] as const;

// core = hottest centre, mid = body, edge = outer fringe. All three stay in the element's own hue
// (no near-white cores), so fire reads red and acid green even where light piles up. `dark` ones draw normally;
// the rest add light, so they glow over the map.
export const ELEMENTS = [
  {
    id: "fire",
    label: "Fire",
    core: "#ff8a3d",
    mid: "#f0461e",
    edge: "#b3170c",
    dark: false,
  },
  {
    id: "charm",
    label: "Charm",
    core: "#ff8fd8",
    mid: "#e83fb4",
    edge: "#9e1a80",
    dark: false,
  },
  {
    id: "acid",
    label: "Acid",
    core: "#b6f24a",
    mid: "#6cc02a",
    edge: "#2f7d14",
    dark: false,
  },
  {
    id: "death",
    label: "Death",
    core: "#3a2448",
    mid: "#1c1024",
    edge: "#08050a",
    dark: true,
  },
  {
    id: "holy",
    label: "Holy",
    core: "#ffe27a",
    mid: "#e8b83c",
    edge: "#a87a1e",
    dark: false,
  },
  {
    id: "blood",
    label: "Blood",
    core: "#c0282b",
    mid: "#8a1218",
    edge: "#4a070b",
    dark: true,
  },
  {
    id: "frost",
    label: "Frost",
    core: "#9fe0ff",
    mid: "#5aa8f0",
    edge: "#2f5cc8",
    dark: false,
  },
  {
    id: "slime",
    label: "Slime",
    core: "#9dff6a",
    mid: "#4fd93a",
    edge: "#1f9a24",
    dark: false,
  },
  {
    id: "smoke",
    label: "Smoke",
    core: "#ffffff",
    mid: "#e6e3de",
    edge: "#b4b0aa",
    dark: true,
  },
  {
    id: "water",
    label: "Water",
    core: "#5fb8ff",
    mid: "#2a74e0",
    edge: "#163c9e",
    dark: false,
  },
  {
    id: "magic",
    label: "Magic",
    core: "#d9b8ff",
    mid: "#9a6cff",
    edge: "#5a3cff",
    dark: false,
  }, // drawn in shifting hues
] as const;

export type EffectKind = (typeof EFFECT_KINDS)[number]["id"];
export type Element = (typeof ELEMENTS)[number]["id"];
export const modeOf = (kind: string) =>
  EFFECT_KINDS.find((k) => k.id === kind)?.mode ?? "aim";
export const isHold = (kind: string) => modeOf(kind) === "hold";
// Held effects that can stay on the map after the mouse is let go. Burst goes off on release.
export const canLinger = (kind: string) => isHold(kind) && kind !== "burst";
