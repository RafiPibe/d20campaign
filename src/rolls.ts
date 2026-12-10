import { useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { getSettings } from "./settings";

type Message = Doc<"messages">;
type Roll = NonNullable<Message["roll"]>;

const SHAPES = new Set([4, 6, 8, 10, 12, 20, 100]); // dice the 3D box can draw
const MAX_DICE = 20;

/**
 * Split a 1..100 roll into the tens die (10..90, or 100 for "00") and
 * ones die (1..9, or 10 for "0") used by dice-box-threejs.
 */
export function percentileDice(value: number): [tens: number, ones: number] {
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  return [tens === 0 ? 100 : tens * 10, ones === 0 ? 10 : ones];
}

// "2d20+1d6@3,17,4": same-sided dice grouped, results listed in that order,
// so the 3D dice land on what the server already rolled.
export function notation(roll: Roll): string | null {
  const groups = new Map<number, number[]>();
  let count = 0;
  const add = (sides: number, value: number) => {
    count++;
    const list = groups.get(sides);
    if (list) list.push(value);
    else groups.set(sides, [value]);
  };
  for (const d of roll.dice) {
    if (!SHAPES.has(d.sides)) return null;
    for (const r of d.results) {
      // Big rolls throw only the first MAX_DICE physical dice; chat still shows every result.
      if (count + (d.sides === 100 ? 2 : 1) > MAX_DICE) break;
      if (d.sides === 100) {
        const [tens, ones] = percentileDice(r);
        add(100, tens);
        add(10, ones);
      } else {
        add(d.sides, r);
      }
    }
  }
  const all = [...groups.values()].flat();
  if (all.length === 0) return null;
  return (
    [...groups].map(([s, r]) => `${r.length}d${s}`).join("+") +
    "@" +
    all.join(",")
  );
}

// Browsers may block audio until the viewer has interacted with the page; skipping then is fine.
export function play(src: string) {
  const a = new Audio(src);
  a.volume = getSettings().volume;
  if (a.volume > 0) a.play().catch(() => {});
}

// New rolls wait here until their dice land; history loaded on open never animates.
export function useRollQueue(campaignId: Id<"campaigns">) {
  const messages = useQuery(api.messages.list, { campaignId });
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<Message[]>([]);
  useEffect(() => {
    if (!messages) return;
    if (!seen.current) {
      seen.current = new Set(messages.map((m) => m._id));
      return;
    }
    const fresh = messages.filter((m) => !seen.current!.has(m._id));
    fresh.forEach((m) => seen.current!.add(m._id));
    if (getSettings().diceSound && fresh.some((m) => m.roll))
      play("/dice-roll.mp3");
    const rolls = fresh.filter((m) => m.roll && notation(m.roll));
    // Animated rolls ping when their dice land (in done); everything else pings now.
    if (getSettings().chatSound && fresh.length > rolls.length)
      play("/notif.mp3");
    if (rolls.length) setQueue((q) => [...q, ...rolls]);
  }, [messages]);
  const done = useCallback(() => {
    if (getSettings().chatSound) play("/notif.mp3");
    setQueue((q) => q.slice(1));
  }, []);
  return {
    hidden: new Set(queue.map((m) => m._id)),
    current: queue[0] ?? null,
    done,
  };
}
