import { useSyncExternalStore } from "react";

// Per-viewer display preferences. Browser storage is fine here: they're conveniences,
// and the page works the same when storage is blocked.
export type Settings = {
  dice3d: boolean;
  autoDamage: boolean; // "/r Flail" rolls damage straight after the attack instead of offering it
  diceSound: boolean;
  chatSound: boolean;
  lowFx: boolean;
  gridStrength: number; // grid line opacity, 0.04..0.4
  showNames: boolean; // every token's name always visible
  compactPlayers: boolean; // player pills folded into one pill (phones always are)
  reduceMotion: boolean; // no transitions or entrances; 3D dice skipped
  highContrast: boolean; // stronger lines and secondary text
  fxShow: boolean; // play spell effects (mine and others')
  volume: number; // 0..1 for dice and chat sounds
  chatSize: number; // chat text px
  chatTimes: boolean; // time beside each message
  diceColor: keyof typeof DICE_COLORS;
  sideWidth: number;
  sideCollapsed: boolean;
  theme: "dark" | "light";
  measureShape: "line" | "square" | "circle" | "cone";
  measureSnap: "center" | "corner" | "none";
  measureFade: "instant" | "linger";
  measurePrivate: boolean; // keep my measuring to myself
  coneAngle: number;
  coneEnd: "flat" | "rounded";
  hudScale: number; // 0.5..1.5
  fxKind: string; // effects tool: id from EFFECT_KINDS
  fxElement: string; // id from ELEMENTS
  fxLinger: boolean; // effects stay on the map until removed
  settingsOpen: string[]; // which settings sections are expanded
  turnMin: boolean; // turn order window folded to its header
  turnPos: { x: number; y: number } | null; // turn order window, px from the map's top-left; null = top right
  drawKind: "free" | "line" | "rect" | "ellipse";
  drawColor: string;
  drawFill: string; // "" = no fill
  drawWidth: number;
  textColor: string;
  textOutline: string; // "" = no outline
  textFont: "sans" | "serif" | "cinzel" | "mono";
  textSize: number;
  textBold: boolean;
  textItalic: boolean;
  imageSnap: boolean;
  fogHide: boolean; // fog tool: hide (default) or reveal. Renamed from fogReveal so the new default applies to everyone
  fogShape: "free" | "rect" | "ellipse";
};
// Settings → Dice colour. Numbers stay readable on each body.
export const DICE_COLORS = {
  ivory: { foreground: "#1c1a18", background: "#e9dfcc" },
  onyx: { foreground: "#efe9de", background: "#1f1d1b" },
  crimson: { foreground: "#fff1ea", background: "#9e1f24" },
  sapphire: { foreground: "#eef4ff", background: "#1f4fa8" },
  emerald: { foreground: "#eefff4", background: "#1d7a4a" },
  amethyst: { foreground: "#f6efff", background: "#5b2d91" },
  gold: { foreground: "#2a1d05", background: "#d9a35b" },
} as const;

const KEY = "d20campaign.settings";
const DEFAULTS: Settings = {
  dice3d: true,
  autoDamage: false,
  diceSound: true,
  chatSound: true,
  lowFx: false,
  gridStrength: 0.12,
  showNames: false,
  compactPlayers: false,
  reduceMotion: false,
  highContrast: false,
  fxShow: true,
  volume: 0.8,
  chatSize: 14,
  chatTimes: false,
  diceColor: "ivory",
  sideWidth: 340,
  sideCollapsed: false,
  theme: "dark",
  measureShape: "line",
  measureSnap: "center",
  measureFade: "instant",
  measurePrivate: false,
  coneAngle: 60,
  coneEnd: "flat",
  hudScale: 1,
  fxKind: "breath",
  fxElement: "fire",
  fxLinger: false,
  settingsOpen: ["display"],
  turnMin: false,
  turnPos: null,
  drawKind: "free",
  drawColor: "#e5484d",
  drawFill: "",
  drawWidth: 6,
  textColor: "#efe9de",
  textOutline: "#12110f",
  textFont: "sans",
  textSize: 26,
  textBold: false,
  textItalic: false,
  imageSnap: true,
  fogHide: true,
  fogShape: "free",
};

function read(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const listeners = new Set<() => void>();

export const getSettings = () => current;

export function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage blocked: the change still applies for this visit
  }
  listeners.forEach((l) => l());
}

export function useSettings() {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getSettings);
}
