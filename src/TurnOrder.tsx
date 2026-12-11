import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, X } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { setSettings, useSettings } from "./settings";
import { TokenDisc } from "./TokenFrame";
import { Button, D20Icon } from "./ui";
import { errorText } from "./errors";

/** Turn order window: everyone sees it while it's open; the DM moves it along. */
export function TurnOrder({
  campaignId,
  isDm,
  onFind,
}: {
  campaignId: Id<"campaigns">;
  isDm: boolean;
  onFind: (tokenId: Id<"tokens">) => void; // show that token on the map
}) {
  const turns = useQuery(api.turns.list, { campaignId });
  const setValue = useMutation(api.turns.setValue);
  const remove = useMutation(api.turns.remove);
  const next = useMutation(api.turns.next);
  const end = useMutation(api.turns.end);
  const rollAll = useMutation(api.turns.rollAll);
  const { turnPos: saved, turnMin: min } = useSettings();
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const pos = dragPos ?? saved;
  if (!turns) return null;

  // Drag the header to move the window; where it lands is kept in this browser.
  const dragStart = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest("button")) return;
    const box = e.currentTarget.closest("[data-turns]")!;
    const area = box.parentElement!.getBoundingClientRect();
    const r = box.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    let last = { x: r.left - area.left, y: r.top - area.top };
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      last = {
        x: Math.round(
          Math.min(
            Math.max(0, m.clientX - area.left - dx),
            area.width - r.width,
          ),
        ),
        y: Math.round(
          Math.min(Math.max(0, m.clientY - area.top - dy), area.height - 48),
        ),
      };
      setDragPos(last);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      setSettings({ turnPos: last });
      setDragPos(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  const save = (turnId: Id<"turns">, raw: string, was: number | null) => {
    const value = raw.trim() === "" ? null : Number(raw);
    if (value === was || (value !== null && !Number.isFinite(value))) return;
    void setValue({ turnId, value });
  };

  return (
    // Outer box holds the position in screen px; the .hud zoom sits inside it.
    <div
      data-turns
      // On a narrow map it starts below the selection bar, which spans the whole width.
      className={`absolute z-30 ${pos ? "" : "top-3 right-14 @max-5xl:top-[4.5rem]"}`}
      // Clamped so a smaller window never strands it off screen.
      style={
        pos
          ? {
              left: `clamp(0px, ${pos.x}px, calc(100% - 16rem * var(--hud)))`,
              top: `clamp(0px, ${pos.y}px, calc(100% - 48px))`,
            }
          : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
    >
      <section
        aria-label="Turn order"
        className="hud flex w-64 flex-col rounded-[14px] border border-line bg-card/95 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-sm motion-safe:animate-[rise_200ms_var(--ease-out)]"
      >
        <header
          onPointerDown={dragStart}
          title="Drag to move"
          className="flex h-8 cursor-grab touch-none items-center justify-between pr-1 pl-2 select-none active:cursor-grabbing"
        >
          <h2 className="min-w-0 truncate text-[13px] font-medium">
            Turn order
            {/* Folded: still say whose turn it is. */}
            {min && turns.rows[0] && (
              <span className="font-normal text-fg2">
                {" · "}
                {turns.rows[0].name}
              </span>
            )}
          </h2>
          <span className="flex items-center">
            {isDm && !min && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("End the encounter and clear the turn order?"))
                    void end({ campaignId });
                }}
                className="rounded-[6px] px-2 text-[12px] text-fg3 transition-colors hover:text-fg"
              >
                End
              </button>
            )}
            <button
              type="button"
              aria-label={min ? "Expand turn order" : "Minimise turn order"}
              title={min ? "Expand" : "Minimise"}
              aria-expanded={!min}
              onClick={() => setSettings({ turnMin: !min })}
              className="grid size-6 place-items-center rounded-[6px] text-fg3 transition-colors hover:text-fg"
            >
              {min ? (
                <ChevronDown size={16} strokeWidth={1.5} />
              ) : (
                <ChevronUp size={16} strokeWidth={1.5} />
              )}
            </button>
          </span>
        </header>
        {min ? null : turns.rows.length === 0 ? (
          <p className="px-2 py-3 text-[13px] text-fg3">
            Right-click a token and pick Add turn
          </p>
        ) : (
          <ol className="flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto">
            {turns.rows.map((r) => {
              const now = r._id === turns.current;
              return (
                <li
                  key={r._id}
                  className={`group flex h-11 items-center gap-2 rounded-[8px] pr-1 pl-1.5 transition-opacity ${now ? "bg-raised" : "opacity-45 grayscale-[60%] hover:opacity-100 hover:grayscale-0 focus-within:opacity-100 focus-within:grayscale-0"}`}
                >
                  <button
                    type="button"
                    disabled={!r.tokenId}
                    title="Show on the map"
                    onClick={() => r.tokenId && onFind(r.tokenId)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] text-left enabled:hover:[&>span]:text-fg"
                  >
                    <TokenDisc
                      frame={r.frame}
                      imageUrl={r.imageUrl}
                      label={r.name.slice(0, 1).toUpperCase()}
                      fallbackColor={r.color}
                      size={32}
                      fontSize={13}
                      className="shrink-0"
                    />
                    <span
                      className={`min-w-0 flex-1 truncate text-[14px] transition-colors ${now ? "font-medium text-fg" : "text-fg2"}`}
                    >
                      {r.name}
                    </span>
                  </button>
                  {r.canEdit ? (
                    <input
                      key={r.value ?? "none"} // a change from someone else replaces what's shown
                      defaultValue={r.value ?? ""}
                      inputMode="numeric"
                      aria-label={`${r.name} initiative`}
                      placeholder="–"
                      onBlur={(e) => save(r._id, e.target.value, r.value)}
                      onKeyDown={(e) =>
                        e.key === "Enter" && e.currentTarget.blur()
                      }
                      className="h-8 w-12 rounded-[8px] border border-line bg-transparent text-center text-[14px] text-fg tabular-nums outline-none placeholder:text-fg3 focus:border-accent"
                    />
                  ) : (
                    <span className="w-12 text-center text-[14px] text-fg2 tabular-nums">
                      {r.value ?? "–"}
                    </span>
                  )}
                  {r.canEdit && (
                    <button
                      type="button"
                      aria-label={`Remove ${r.name}`}
                      onClick={() => void remove({ turnId: r._id })}
                      className="grid size-6 place-items-center rounded-[6px] text-fg3 opacity-0 transition-opacity group-hover:opacity-100 hover:text-fg focus-visible:opacity-100 pointer-coarse:opacity-100"
                    >
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {!min && (
          <Button
            size="sm"
            className="mt-2"
            // A player not in the order yet can roll: rolling adds them.
            disabled={
              !turns.rows.some((r) => r.canEdit && r.value === null) &&
              (isDm || turns.rows.some((r) => r.canEdit))
            }
            title={
              !isDm
                ? "Rolls your initiative with your sheet's bonus, and adds you if you're not in the order yet"
                : turns.rows.length
                  ? "Rolls for every row without a number. Characters linked to a sheet add their initiative"
                  : "Add turns first: right-click a token, Add turn"
            }
            onClick={() =>
              void rollAll({ campaignId }).catch((e) => alert(errorText(e)))
            }
          >
            <D20Icon size={16} />
            Roll initiative
          </Button>
        )}
        {isDm && !min && turns.rows.length > 1 && (
          <Button
            variant="primary"
            size="sm"
            className="mt-2"
            onClick={() => void next({ campaignId })}
          >
            Next turn
            <ChevronRight size={16} strokeWidth={1.5} />
          </Button>
        )}
      </section>
    </div>
  );
}
