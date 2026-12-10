import { useMutation, useQuery } from "convex/react";
import { Prose } from "./Prose";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, Search, X } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";
import { findByName } from "./open5e";
import {
  addToSheet,
  GROUPS,
  groupOf,
  useItems,
  useMagicItems,
  weaponTraits,
  type Entry,
  type Group,
} from "./catalog";

// Costs come in gold pieces ("0.10"): show them in the coin people actually say.
function coins(gp: string) {
  const n = Number(gp);
  if (!n) return "";
  if (n >= 1) return `${n.toLocaleString()} gp`;
  if (n >= 0.1) return `${Math.round(n * 10)} sp`;
  return `${Math.round(n * 100)} cp`;
}

// The equipment catalog: every item in the free 2024 rules, grouped, with "Add to my sheet".
export function Catalog({
  campaignId,
  onClose,
}: {
  campaignId?: Id<"campaigns">; // none on the homepage: browse only, no "Add to my sheet"
  onClose: () => void;
}) {
  const items = useItems();
  const magic = useMagicItems();
  const [group, setGroup] = useState<Group>("weapons");
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const sheet = useQuery(api.sheets.get, campaignId ? { campaignId } : "skip");
  const save = useMutation(api.sheets.set);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const all: Entry[] = [
    ...(items ?? []),
    ...(magic ?? []).map((m) => ({ ...m, magic: true as const })),
  ];
  const counts = new Map<Group, number>();
  for (const e of all)
    counts.set(groupOf(e), (counts.get(groupOf(e)) ?? 0) + 1);
  // Typing searches every group; an empty search shows the chosen tab.
  const list = findByName(
    query.trim() ? all : all.filter((e) => groupOf(e) === group),
    query,
    1000,
  );
  const open = list.find((e) => e.key === openKey) ?? list[0];

  const add = (e: Entry) => {
    const { values } = addToSheet(e, sheet ?? {});
    if (!values || !campaignId) return;
    setError(null);
    save({ campaignId, values }).then(
      () => setAdded(e.key),
      (err: unknown) => setError(errorText(err)),
    );
  };

  return createPortal(
    <div
      className="hud fixed inset-0 z-50 grid place-items-center bg-deep/60 p-4"
      onPointerDown={(e) => {
        // A portal still bubbles through the React tree: keep the board from grabbing the pointer.
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Catalog"
        className="flex h-[min(680px,100%)] w-full max-w-4xl flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
      >
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <h2 className="font-medium">Catalog</h2>
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line bg-raised px-3 focus-within:border-accent">
            <Search size={15} strokeWidth={1.5} className="shrink-0 text-fg3" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search everything"
              aria-label="Search the catalog"
              className="min-w-0 flex-1 bg-transparent text-[14px] outline-none! placeholder:text-fg3"
            />
          </label>
          <button
            aria-label="Close"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </header>
        <nav
          aria-label="Groups"
          className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2"
        >
          {GROUPS.map(([g, label]) => {
            const on = !query.trim() && group === g;
            return (
              <button
                key={g}
                aria-pressed={on}
                onClick={() => {
                  setGroup(g);
                  setQuery("");
                  setOpenKey(null);
                }}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] transition-colors ${on ? "bg-raised text-fg" : "text-fg2 hover:text-fg"}`}
              >
                {label}
                <span className="text-[11px] text-fg3 tabular-nums">
                  {counts.get(g) ?? ""}
                </span>
              </button>
            );
          })}
        </nav>
        {error && (
          <p role="alert" className="px-4 pt-2 text-[13px] text-neg">
            {error}
          </p>
        )}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto border-r border-line p-2">
            {!items && !magic && (
              <li className="px-2 text-[13px] text-fg3">
                Loading the catalog…
              </li>
            )}
            {(items ?? magic) && !list.length && (
              <li className="px-2 text-[13px] text-fg3">Nothing matches</li>
            )}
            {list.map((e) => (
              <li key={e.key}>
                <button
                  aria-current={open?.key === e.key}
                  onClick={() => setOpenKey(e.key)}
                  className={`flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] transition-colors ${open?.key === e.key ? "bg-raised text-fg" : "text-fg2 hover:bg-raised hover:text-fg"}`}
                >
                  <span className="truncate">{e.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-fg3">
                    {e.magic ? e.rarity?.name : coins(e.cost)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-h-0 overflow-y-auto p-4">
            {open && (
              <Details
                key={open.key}
                e={open}
                action={campaignId && addToSheet(open, sheet ?? {}).label}
                full={!addToSheet(open, sheet ?? {}).values}
                done={added === open.key}
                onAdd={() => add(open)}
              />
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Details({
  e,
  action,
  full,
  done,
  onAdd,
}: {
  e: Entry;
  action: string | undefined;
  full: boolean;
  done: boolean;
  onAdd: () => void;
}) {
  const rows: [string, string][] = [];
  if (e.magic) {
    rows.push(["Type", e.category.name]);
    if (e.rarity) rows.push(["Rarity", e.rarity.name]);
    if (e.requires_attunement)
      rows.push(["Attunement", e.attunement_detail || "Required"]);
  } else {
    rows.push(["Type", e.category.name]);
    if (e.weapon) {
      const w = e.weapon;
      rows.push([
        "Damage",
        `${w.damage_dice} ${w.damage_type.name.toLowerCase()}`,
      ]);
      rows.push(["Kind", w.is_simple ? "Simple" : "Martial"]);
      const traits = weaponTraits(w);
      if (traits) rows.push(["Properties", traits]);
    }
    if (e.armor) {
      const a = e.armor;
      rows.push(["Armor class", a.ac_display]);
      if (a.strength_score_required)
        rows.push(["Strength", String(a.strength_score_required)]);
      if (a.grants_stealth_disadvantage) rows.push(["Stealth", "Disadvantage"]);
    }
    if (coins(e.cost)) rows.push(["Cost", coins(e.cost)]);
    if (Number(e.weight)) rows.push(["Weight", `${Number(e.weight)} lb`]);
  }
  return (
    <div className="flex max-w-prose flex-col gap-3">
      <h3 className="text-[17px] font-medium">{e.name}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg3">{k}</dt>
            <dd className="text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      {action && (
        <button
          disabled={full}
          onClick={onAdd}
          className="flex h-8 w-fit items-center gap-1.5 rounded-[8px] bg-raised px-3 text-[13px] font-medium text-fg hover:bg-raised/70 disabled:text-fg3"
        >
          {done ? (
            <Check size={14} strokeWidth={1.75} />
          ) : (
            !full && <Plus size={14} strokeWidth={1.75} />
          )}
          {done ? "Added" : action}
        </button>
      )}
      {e.desc && (
        <div className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg2">
          <Prose text={e.desc} />
        </div>
      )}
    </div>
  );
}
