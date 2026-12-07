import { useMutation, useQuery } from "convex/react";
import { ChevronRight, X } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Button } from "./ui";

/** Turn order window: everyone sees it while it's open; the DM moves it along. */
export function TurnOrder({
  campaignId,
  isDm,
}: {
  campaignId: Id<"campaigns">;
  isDm: boolean;
}) {
  const turns = useQuery(api.turns.list, { campaignId });
  const setValue = useMutation(api.turns.setValue);
  const remove = useMutation(api.turns.remove);
  const next = useMutation(api.turns.next);
  const end = useMutation(api.turns.end);
  if (!turns) return null;

  const save = (turnId: Id<"turns">, raw: string, was: number | null) => {
    const value = raw.trim() === "" ? null : Number(raw);
    if (value === was || (value !== null && !Number.isFinite(value))) return;
    void setValue({ turnId, value });
  };

  return (
    <section
      aria-label="Turn order"
      className="hud absolute top-3 right-14 z-30 flex w-64 flex-col rounded-[14px] border border-line bg-card/95 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-sm motion-safe:animate-[rise_200ms_var(--ease-out)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="flex h-8 items-center justify-between pr-1 pl-2">
        <h2 className="text-[13px] font-medium">Turn order</h2>
        {isDm && (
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
      </header>
      {turns.rows.length === 0 ? (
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
                className={`group flex h-9 items-center gap-2 rounded-[8px] pr-1 pl-2 ${now ? "bg-raised shadow-[inset_2px_0_0_var(--color-accent)]" : ""}`}
              >
                <span
                  className={`min-w-0 flex-1 truncate text-[14px] ${now ? "font-medium text-fg" : "text-fg2"}`}
                >
                  {r.name}
                </span>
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
                    className="h-7 w-12 rounded-[6px] border border-line bg-deep text-center text-[14px] text-fg tabular-nums outline-none placeholder:text-fg3 focus:border-accent"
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
                    className="grid size-6 place-items-center rounded-[6px] text-fg3 opacity-0 transition-opacity group-hover:opacity-100 hover:text-fg focus-visible:opacity-100"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {isDm && turns.rows.length > 1 && (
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
  );
}
