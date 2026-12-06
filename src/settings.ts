import { useSyncExternalStore } from "react";

// Per-viewer display preferences. Browser storage is fine here: they're conveniences,
// and the page works the same when storage is blocked.
export type Settings = {
  dice3d: boolean;
  lowFx: boolean;
  grid: boolean;
  sideWidth: number;
  sideCollapsed: boolean;
  theme: "dark" | "light";
};
const KEY = "d20campaign.settings";
const DEFAULTS: Settings = { dice3d: true, lowFx: false, grid: true, sideWidth: 340, sideCollapsed: false, theme: "dark" };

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
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSettings,
  );
}
