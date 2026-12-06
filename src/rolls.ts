import { useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";

type Message = Doc<"messages">;
type Roll = NonNullable<Message["roll"]>;

const SHAPES = new Set([4, 6, 8, 10, 12, 20]); // dice the 3D box can draw
const MAX_DICE = 20;

// "2d20+1d6@3,17,4": same-sided dice grouped, results listed in that order,
// so the 3D dice land on what the server already rolled.
export function notation(roll: Roll): string | null {
  const groups = new Map<number, number[]>();
  for (const d of roll.dice) groups.set(d.sides, [...(groups.get(d.sides) ?? []), ...d.results]);
  const all = [...groups.values()].flat();
  if (all.length > MAX_DICE || [...groups.keys()].some((s) => !SHAPES.has(s))) return null;
  return [...groups].map(([s, r]) => `${r.length}d${s}`).join("+") + "@" + all.join(",");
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
    const rolls = fresh.filter((m) => m.roll && notation(m.roll));
    if (rolls.length) setQueue((q) => [...q, ...rolls]);
  }, [messages]);
  const done = useCallback(() => setQueue((q) => q.slice(1)), []);
  return {
    hidden: new Set(queue.map((m) => m._id)),
    current: queue[0] ?? null,
    done,
  };
}

