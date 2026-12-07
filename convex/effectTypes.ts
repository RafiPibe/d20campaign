// Shared by the server (validation) and the client (the effects panel). Pure.
export const EFFECT_KINDS = [
  { id: "breath", label: "Breath", hold: false },
  { id: "beam", label: "Beam", hold: false },
  { id: "rocket", label: "Rocket", hold: false },
  { id: "burn", label: "Burn", hold: true },
  { id: "glow", label: "Glow", hold: true },
] as const;

// core = hottest centre, mid = body, edge = outer fringe. `dark` ones draw normally;
// the rest add light, so they glow over the map.
export const ELEMENTS = [
  {
    id: "fire",
    label: "Fire",
    core: "#fff1a8",
    mid: "#ffa22b",
    edge: "#e8401c",
    dark: false,
  },
  {
    id: "charm",
    label: "Charm",
    core: "#ffd6f2",
    mid: "#f056c2",
    edge: "#a8248a",
    dark: false,
  },
  {
    id: "acid",
    label: "Acid",
    core: "#eaffb0",
    mid: "#8fdc3a",
    edge: "#3f9a1e",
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
    core: "#fffbe0",
    mid: "#f3d27a",
    edge: "#b98a2e",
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
    core: "#f2fbff",
    mid: "#9fd6ff",
    edge: "#5876e0",
    dark: false,
  },
  {
    id: "slime",
    label: "Slime",
    core: "#e8ffc8",
    mid: "#7dff5a",
    edge: "#2fae2a",
    dark: false,
  },
  {
    id: "smoke",
    label: "Smoke",
    core: "#c9c6c0",
    mid: "#8d8a85",
    edge: "#55524e",
    dark: true,
  },
  {
    id: "water",
    label: "Water",
    core: "#d6f0ff",
    mid: "#3d8ee8",
    edge: "#1a3fa8",
    dark: false,
  },
  {
    id: "magic",
    label: "Magic",
    core: "#ffffff",
    mid: "#b18cff",
    edge: "#5a3cff",
    dark: false,
  }, // drawn in shifting hues
] as const;

export type EffectKind = (typeof EFFECT_KINDS)[number]["id"];
export type Element = (typeof ELEMENTS)[number]["id"];
export const isHold = (kind: string) =>
  EFFECT_KINDS.some((k) => k.id === kind && k.hold);
