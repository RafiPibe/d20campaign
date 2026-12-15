import { useMutation, useQuery } from "convex/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FlipHorizontal2,
  FlipVertical2,
  ListOrdered,
  Radio,
  Redo2,
  Settings2,
  Undo2,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";

const PING_MS = 2600;

// Pings that arrive while the table is open; ones already there on load never play.
export function usePings(stageId: Id<"stages">) {
  const pings = useQuery(api.pings.recent, { stageId });
  const seen = useRef<Set<string> | null>(null);
  const [live, setLive] = useState<Doc<"pings">[]>([]);
  useEffect(() => {
    if (!pings) return;
    if (!seen.current) {
      seen.current = new Set(pings.map((p) => p._id));
      return;
    }
    const fresh = pings.filter((p) => !seen.current!.has(p._id));
    if (!fresh.length) return;
    fresh.forEach((p) => seen.current!.add(p._id));
    setLive((l) => [...l, ...fresh]);
    // No cleanup on purpose: a newer ping mustn't cancel the removal of older ones.
    setTimeout(
      () => setLive((l) => l.filter((p) => !fresh.includes(p))),
      PING_MS,
    );
  }, [pings]);
  return live;
}

// Drawn inside the board's zoomed layer; sizes divide by the zoom to stay screen-sized.
export function PingRings({
  pings,
  scale,
}: {
  pings: Doc<"pings">[];
  scale: number; // board zoom: the ping is sized in screen pixels so it reads at any zoom
}) {
  const size = 220 / scale;
  const ring = 9 / scale;
  return pings.map((p) => (
    <div
      key={p._id}
      className="pointer-events-none absolute z-[22]"
      style={{
        left: p.x - size / 2,
        top: p.y - size / 2,
        width: size,
        height: size,
      }}
      aria-hidden
    >
      {[0, 300, 600].map((delay) => (
        <span
          key={delay}
          data-motion
          className="absolute inset-0 rounded-full opacity-0"
          style={{
            border: `${ring}px solid ${p.color}`,
            // Thin dark edges keep the ring readable on any map colour; the glow adds pop.
            boxShadow: `0 0 0 ${2 / scale}px rgb(0 0 0 / 0.45), inset 0 0 0 ${2 / scale}px rgb(0 0 0 / 0.45), 0 0 ${18 / scale}px ${p.color}`,
            animation: `ping-ring 1.2s var(--ease-out) ${delay}ms 2 both`,
          }}
        />
      ))}
      {/* Solid centre dot marks the exact spot. */}
      <span
        data-motion
        className="absolute top-1/2 left-1/2 rounded-full"
        style={{
          width: 22 / scale,
          height: 22 / scale,
          translate: "-50% -50%",
          background: p.color,
          border: `${3 / scale}px solid white`,
          boxShadow: `0 0 ${14 / scale}px ${p.color}`,
          animation: "ping-dot 2.6s ease-out both",
        }}
      />
    </div>
  ));
}

export type MenuSpot = {
  left: number; // screen px inside the board
  top: number;
  x: number; // board px
  y: number;
  tokenId?: Id<"tokens">; // right-clicked on a token I control
};

export function BoardMenu({
  campaignId,
  stageId,
  isDm,
  spot,
  onCharacterSettings,
  onClose,
}: {
  campaignId: Id<"campaigns">;
  stageId: Id<"stages">;
  isDm: boolean;
  spot: MenuSpot;
  onCharacterSettings?: () => void; // DM, right-clicked a character's token
  onClose: () => void;
}) {
  const status = useQuery(api.history.status, { campaignId });
  const ping = useMutation(api.pings.send);
  const undo = useMutation(api.history.undo);
  const redo = useMutation(api.history.redo);
  const addTurn = useMutation(api.turns.add);
  const flip = useMutation(api.tokens.flip).withOptimisticUpdate(
    (store, { tokenId, axis }) => {
      const list = store.getQuery(api.tokens.list, { stageId });
      if (!list) return;
      const field = axis === "x" ? "flipX" : "flipY";
      store.setQuery(
        api.tokens.list,
        { stageId },
        list.map((t) =>
          t._id === tokenId ? { ...t, [field]: !t[field] } : t,
        ),
      );
    },
  );
  const turns = useQuery(api.turns.list, { campaignId });
  const ref = useRef<HTMLDivElement>(null);
  // Near the board's right or bottom edge (a long press on a phone), open the menu inward.
  const [shift, setShift] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const menu = ref.current!.getBoundingClientRect();
    const board = ref.current!.parentElement!.offsetParent!;
    setShift({
      x: Math.min(0, board.clientWidth - 8 - spot.left - menu.width),
      y: Math.min(0, board.clientHeight - 8 - spot.top - menu.height),
    });
  }, [spot]);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !ref.current?.contains(e.target as Node)
      )
        onClose();
    };
    addEventListener("pointerdown", close, true);
    addEventListener("keydown", close);
    return () => {
      removeEventListener("pointerdown", close, true);
      removeEventListener("keydown", close);
    };
  }, [onClose]);

  const item = (
    label: string,
    Icon: typeof Radio,
    enabled: boolean,
    run: () => unknown,
  ) => (
    <button
      key={label}
      role="menuitem"
      disabled={!enabled}
      onClick={() => {
        void run();
        onClose();
      }}
      className="flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] font-medium text-fg enabled:hover:bg-raised disabled:text-fg3/60"
    >
      <Icon size={16} strokeWidth={1.75} />
      {label}
    </button>
  );

  return (
    // Position outside the .hud zoom so left/top stay in screen pixels.
    <div
      className="absolute z-40"
      style={{ left: spot.left + shift.x, top: spot.top + shift.y }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()} // keep clicks from reaching the board under it
    >
      <div
        ref={ref}
        role="menu"
        className="hud min-w-48 rounded-[12px] border border-line bg-card p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
      >
        {item("Ping everyone", Radio, true, () =>
          ping({ stageId, x: spot.x, y: spot.y }),
        )}
        {item(isDm ? "Undo GM" : "Undo", Undo2, !!status?.undo, () =>
          undo({ campaignId, scope: "mine" }),
        )}
        {item(isDm ? "Redo GM" : "Redo", Redo2, !!status?.redo, () =>
          redo({ campaignId, scope: "mine" }),
        )}
        {spot.tokenId && (
          <>
            <div className="mx-2 my-1 h-px bg-line" />
            {/* Players join once the DM has started the turn order. */}
            {item("Add turn", ListOrdered, isDm || !!turns, () =>
              addTurn({ tokenId: spot.tokenId! }),
            )}
            {item("Flip horizontal", FlipHorizontal2, true, () =>
              flip({ tokenId: spot.tokenId!, axis: "x" }),
            )}
            {item("Flip vertical", FlipVertical2, true, () =>
              flip({ tokenId: spot.tokenId!, axis: "y" }),
            )}
            {onCharacterSettings &&
              item("Character settings", Settings2, true, onCharacterSettings)}
          </>
        )}
        {isDm && (
          <>
            <div className="mx-2 my-1 h-px bg-line" />
            {item("Undo player", Undo2, !!status?.undoPlayers, () =>
              undo({ campaignId, scope: "players" }),
            )}
            {item("Redo player", Redo2, !!status?.redoPlayers, () =>
              redo({ campaignId, scope: "players" }),
            )}
          </>
        )}
      </div>
    </div>
  );
}
