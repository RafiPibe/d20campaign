import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import {
  Map as MapIcon,
  Minus,
  Plus,
  Shield,
  Trash2,
  Lock,
  LockOpen,
  Crop as CropIcon,
  Settings2,
  CornerUpLeft,
  Magnet,
  Users,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Button } from "./ui";
import { errorText } from "./errors";
import { CharacterSheet } from "./Characters";
import { BAR_COLORS } from "./color";
import { setSettings, useSettings } from "./settings";
import { type Campaign, type Layer, type Token } from "./grid";

const LAYERS: readonly [Layer, string, typeof Users, string][] = [
  ["tokens", "Token", Users, "Move to token layer (what players see)"],
  ["gm", "GM", Shield, "Move to GM layer (only you can see)"],
  ["map", "Map", MapIcon, "Move to map layer (below the grid)"],
];

function LayerPicker({
  value,
  allowMap = true,
  onChange,
}: {
  value: Layer;
  allowMap?: boolean;
  onChange: (next: Layer) => void;
}) {
  const options = allowMap ? LAYERS : LAYERS.filter(([id]) => id !== "map");
  return (
    <div
      className="flex items-center gap-0.5 rounded-[8px] border border-line bg-deep p-0.5"
      role="radiogroup"
      aria-label="Move to layer"
    >
      {options.map(([id, label, Icon, hint]) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={active}
            title={hint}
            onClick={() => onChange(id)}
            className={`flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium transition-colors ${active ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
          >
            <Icon
              size={14}
              strokeWidth={1.5}
              className={active ? "text-accent" : ""}
            />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function ImageActions({
  image,
  cropping,
  setCropping,
  onSnapTopLeft,
  onDone,
}: {
  image: { _id: Id<"images">; locked?: boolean; layer?: Layer } | undefined;
  cropping: boolean;
  setCropping: (on: boolean) => void;
  onSnapTopLeft: () => void;
  onDone: () => void;
}) {
  const remove = useMutation(api.images.remove);
  const setLocked = useMutation(api.images.setLocked);
  const setLayer = useMutation(api.images.setLayer);
  const { imageSnap } = useSettings();
  if (!image) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
      <div
        className="hud pointer-events-auto flex max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm [scrollbar-width:none] *:shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="px-3 text-[13px] text-fg2">
          {image.locked
            ? "Locked. Double-click it to select again"
            : cropping
              ? "Drag the edges to crop"
              : "Drag to move, corner to resize"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setCropping(false);
            void setLocked({ imageId: image._id, locked: !image.locked });
          }}
        >
          {image.locked ? (
            <LockOpen size={16} strokeWidth={1.5} />
          ) : (
            <Lock size={16} strokeWidth={1.5} />
          )}
          {image.locked ? "Unlock" : "Lock"}
        </Button>
        {!image.locked && (
          <>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={cropping}
              onClick={() => setCropping(!cropping)}
            >
              <CropIcon size={16} strokeWidth={1.5} />
              {cropping ? "Done cropping" : "Crop"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="Snap image to the top-left corner of the board (0, 0)"
              onClick={onSnapTopLeft}
            >
              <CornerUpLeft size={16} strokeWidth={1.5} />
              Top-left
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={imageSnap}
              title="Snap images to top-left, board edges, grid, and other images (hold Alt while dragging to bypass)"
              className={imageSnap ? "bg-raised text-fg" : ""}
              onClick={() => setSettings({ imageSnap: !imageSnap })}
            >
              <Magnet
                size={16}
                strokeWidth={1.5}
                className={imageSnap ? "text-accent" : ""}
              />
              Snap
            </Button>
          </>
        )}
        <LayerPicker
          value={image.layer ?? "map"}
          onChange={(next) => {
            setCropping(false);
            void setLayer({ imageId: image._id, layer: next });
            onDone();
          }}
        />
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            void remove({ imageId: image._id });
            onDone();
          }}
        >
          <Trash2 size={16} strokeWidth={1.5} />
          Delete image
        </Button>
      </div>
    </div>
  );
}

export function GroupActions({
  tokens,
  drawingIds,
  layer,
  isDm,
  barIds,
  onDone,
}: {
  tokens: Token[];
  drawingIds: Id<"drawings">[];
  layer: Layer;
  isDm: boolean;
  barIds: Id<"tokens">[][];
  onDone: () => void;
}) {
  const remove = useMutation(api.tokens.remove);
  const removeDrawing = useMutation(api.drawings.remove);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const setTokenLayer = useMutation(api.tokens.setLayer);
  const setDrawingsHidden = useMutation(api.drawings.setHidden);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
      <div
        className="hud pointer-events-auto flex max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm [scrollbar-width:none] *:shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="px-3 text-[13px] font-medium tabular-nums">
          {[
            tokens.length && plural(tokens.length, "token"),
            drawingIds.length && plural(drawingIds.length, "drawing"),
          ]
            .filter(Boolean)
            .join(" · ")}{" "}
          selected
        </span>
        {barIds.map(
          (ids, i) =>
            ids.length > 0 && <BarInput key={i} bar={i} tokenIds={ids} />,
        )}
        {isDm && (
          <LayerPicker
            value={layer}
            allowMap={tokens.length > 0}
            onChange={(next) => {
              for (const t of tokens)
                void setTokenLayer({ tokenId: t._id, layer: next });
              if (drawingIds.length && next !== "map")
                void setDrawingsHidden({ drawingIds, hidden: next === "gm" });
              onDone();
            }}
          />
        )}
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            for (const t of tokens) void remove({ tokenId: t._id });
            for (const id of drawingIds) void removeDrawing({ drawingId: id });
            onDone();
          }}
        >
          <Trash2 size={16} strokeWidth={1.5} />
          Remove all
        </Button>
      </div>
    </div>
  );
}

// One bar's change for the selected tokens: "-12" or "12" takes away, "+5" adds.
// Red (bar 3) is HP, with Half to round damage down for a made save.
export function BarInput({
  bar,
  tokenIds,
}: {
  bar: number;
  tokenIds: Id<"tokens">[];
}) {
  const adjustBar = useMutation(api.tokens.adjustBar);
  const [text, setText] = useState("");
  const [half, setHalf] = useState(false);
  const hp = bar === 2;
  const apply = () => {
    const m = /^\s*([+-]?)\s*(\d{1,5})\s*$/.exec(text);
    if (!m) return;
    const n = Number(m[2]);
    const delta = m[1] === "+" ? n : -(hp && half ? Math.floor(n / 2) : n);
    setText("");
    void adjustBar({ tokenIds, bar, delta }).catch((e) => alert(errorText(e)));
  };
  return (
    <div className="flex items-center gap-1.5 rounded-[8px] border border-line pl-2">
      <span
        className="size-2 rounded-full"
        style={{ background: BAR_COLORS[bar] }}
      />
      {hp && <span className="text-[12px] text-fg3">HP</span>}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && apply()}
        inputMode="numeric"
        aria-label={
          hp
            ? "Damage, or + to heal. Enter applies"
            : `Bar ${bar + 1}: amount to take away, or + to add. Enter applies`
        }
        title={
          hp
            ? "12 or -12 for damage, +5 to heal, then Enter"
            : "-3 takes away, +3 adds, then Enter"
        }
        placeholder={hp ? "-dmg / +heal" : "-n / +n"}
        className={`h-8 ${hp ? "w-24" : "w-16"} bg-transparent text-[13px] text-fg tabular-nums outline-none placeholder:text-fg3`}
      />
      {hp && (
        <button
          aria-pressed={half}
          title="Half damage (made the save)"
          onClick={() => setHalf(!half)}
          className={`h-8 rounded-r-[7px] border-l border-line px-2 text-[12px] transition-colors ${half ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
        >
          Half
        </button>
      )}
    </div>
  );
}

export function TokenActions({
  token,
  isDm,
  meId,
  campaign,
  barIds,
  onDone,
}: {
  token: Token | undefined;
  isDm: boolean;
  meId: Id<"users">;
  campaign: Campaign;
  barIds: Id<"tokens">[][];
  onDone: () => void;
}) {
  const characters = useQuery(
    api.characters.list,
    isDm && token?.characterId ? { campaignId: token.campaignId } : "skip",
  );
  const character = characters?.find((c) => c._id === token?.characterId);
  const [sheet, setSheet] = useState(false);
  const setLayer = useMutation(api.tokens.setLayer);
  const remove = useMutation(api.tokens.remove);
  const resize = useMutation(api.tokens.resize);
  if (
    !token ||
    (!isDm && token.ownerId !== meId && !token.controllers.includes(meId))
  )
    return null;
  const size = token.size ?? 1;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
      <div
        className="hud pointer-events-auto flex max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm [scrollbar-width:none] *:shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="px-3 text-[13px] font-medium">{token.name}</span>
        {barIds.map(
          (ids, i) =>
            ids.length > 0 && <BarInput key={i} bar={i} tokenIds={ids} />,
        )}
        {isDm && (
          <div
            className="flex items-center rounded-[8px] border border-line"
            role="group"
            aria-label="Token size"
          >
            <button
              aria-label="Smaller"
              disabled={size <= 1}
              onClick={() =>
                void resize({ tokenId: token._id, size: size - 1 })
              }
              className="grid size-8 place-items-center text-fg2 transition-colors hover:text-fg disabled:opacity-40"
            >
              <Minus size={14} strokeWidth={1.5} />
            </button>
            <span
              className="w-10 text-center text-[13px] tabular-nums"
              aria-live="polite"
            >
              {size}×{size}
            </span>
            <button
              aria-label="Bigger"
              disabled={size >= 10}
              onClick={() =>
                void resize({ tokenId: token._id, size: size + 1 })
              }
              className="grid size-8 place-items-center text-fg2 transition-colors hover:text-fg disabled:opacity-40"
            >
              <Plus size={14} strokeWidth={1.5} />
            </button>
          </div>
        )}
        {isDm && (
          <LayerPicker
            value={token.layer}
            onChange={(next) => {
              void setLayer({ tokenId: token._id, layer: next });
              onDone();
            }}
          />
        )}
        {character && (
          <Button variant="ghost" size="sm" onClick={() => setSheet(true)}>
            <Settings2 size={16} strokeWidth={1.5} />
            Character settings
          </Button>
        )}
        {sheet && character && (
          <CharacterSheet
            c={character}
            members={campaign.members}
            onClose={() => setSheet(false)}
          />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void remove({ tokenId: token._id });
            onDone();
          }}
        >
          <Trash2 size={16} strokeWidth={1.5} />
          Remove
        </Button>
      </div>
    </div>
  );
}
