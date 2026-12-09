import { useEffect, useState } from "react";

// Lists from Open5e (the free 2024 rules, SRD 5.2): spells, items, magic items. Each list is
// fetched once, sorted by name, and kept in this browser for a week, so later visits open
// instantly. The cache is a convenience: without storage it just fetches again.
const BASE = "https://api.open5e.com/v2/";
const WEEK = 7 * 864e5;
const memory = new Map<string, Promise<unknown[]>>();

export function loadList<T extends { name: string }>(path: string) {
  let p = memory.get(path);
  if (!p) {
    const key = `d20campaign.open5e.${path}`;
    p = (async () => {
      try {
        const c = JSON.parse(localStorage.getItem(key) ?? "null") as {
          at: number;
          results: T[];
        } | null;
        if (c && Date.now() - c.at < WEEK) return c.results;
      } catch {
        // no storage: fetch below
      }
      const r = await fetch(BASE + path);
      if (!r.ok) throw new Error(String(r.status));
      const { results } = (await r.json()) as { results: T[] };
      results.sort((a, b) => a.name.localeCompare(b.name));
      try {
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), results }));
      } catch {
        // full or blocked: fine, it's only a cache
      }
      return results;
    })().catch(() => {
      memory.delete(path); // let the next try fetch again
      throw new Error("Couldn't reach Open5e. Check your connection");
    });
    memory.set(path, p);
  }
  return p as Promise<T[]>;
}

// Starts loading when first used; list is undefined until it arrives.
export function useList<T extends { name: string }>(path: string) {
  const [state, setState] = useState<{ list?: T[]; error?: string }>({});
  useEffect(() => {
    let live = true;
    loadList<T>(path).then(
      (list) => live && setState({ list }),
      (e: Error) => live && setState({ error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return state;
}

// Names that start with what was typed first, then names that contain it.
export function findByName<T extends { name: string }>(
  list: T[],
  query: string,
  max = 8,
) {
  const q = query.trim().toLowerCase();
  if (!q) return list.slice(0, max);
  const starts = list.filter((s) => s.name.toLowerCase().startsWith(q));
  const inside = list.filter(
    (s) => !starts.includes(s) && s.name.toLowerCase().includes(q),
  );
  return [...starts, ...inside].slice(0, max);
}
