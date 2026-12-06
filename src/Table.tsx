import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Copy,
  Eye,
  EyeOff,
  ImageUp,
  Maximize,
  Minus,
  Plus,
  Trash2,
  UserPlus,
  Dices,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { Chat } from "./Chat";
import { DiceRoller } from "./DiceRoller";
import { DiceTray } from "./Dice";
import { useRollQueue } from "./rolls";
import { Button, Field } from "./ui";
import { errorText } from "./errors";
import { compressImage } from "./compress";

const CELL = 70; // px per grid square at zoom 1

type Campaign = NonNullable<ReturnType<typeof useCampaign>>;
const useCampaign = (campaignId: Id<"campaigns">) => useQuery(api.campaigns.get, { campaignId });

export function Table({ campaignId, onLeave }: { campaignId: Id<"campaigns">; onLeave: () => void }) {
  const campaign = useCampaign(campaignId);
  const images = useQuery(api.images.list, { campaignId });
  const rolls = useRollQueue(campaignId);
  const [panel, setPanel] = useState<"dice" | "token" | "map" | null>(null);
  const [view, setView] = useState({ x: 48, y: 48, s: 0.8 });

  if (campaign === undefined) return <div className="grid h-dvh place-items-center text-fg3">Loading table</div>;
  const isDm = campaign.me.role === "dm";
  // Center of the visible map, in grid cells, for placing new tokens.
  const center = () => ({
    x: Math.floor((innerWidth / 2 - 48 - view.x) / (CELL * view.s)),
    y: Math.floor((innerHeight / 2 - view.y) / (CELL * view.s)),
  });

  return (
    <div className="grid h-dvh grid-cols-[48px_1fr] grid-rows-[1fr_auto] overflow-hidden md:grid-cols-[48px_1fr_340px] md:grid-rows-1">
      <nav className="flex flex-col items-center gap-1 border-r border-line bg-deep py-2" aria-label="Tools">
        <RailButton label="Back to campaigns" onClick={onLeave}>
          <ArrowLeft size={18} strokeWidth={1.5} />
        </RailButton>
        <div className="my-2 h-px w-6 bg-line" />
        <RailButton label="Dice roller" active={panel === "dice"} onClick={() => setPanel(panel === "dice" ? null : "dice")}>
          <Dices size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton label="Add token" active={panel === "token"} onClick={() => setPanel(panel === "token" ? null : "token")}>
          <UserPlus size={18} strokeWidth={1.5} />
        </RailButton>
        {isDm && (
          <RailButton label="Map images" active={panel === "map"} onClick={() => setPanel(panel === "map" ? null : "map")}>
            <ImageUp size={18} strokeWidth={1.5} />
          </RailButton>
        )}
      </nav>

      <div className="relative min-h-0">
        <Board campaignId={campaignId} campaign={campaign} view={view} setView={setView} />
        <DiceTray message={rolls.current} onDone={rolls.done} />
        {isDm && images?.length === 0 && panel === null && (
          <Button className="absolute top-3 left-3" onClick={() => setPanel("map")}>
            <ImageUp size={16} strokeWidth={1.5} />
            Add map images
          </Button>
        )}
        {panel === "dice" && (
          <Popover onClose={() => setPanel(null)}>
            <DiceRoller campaignId={campaignId} />
          </Popover>
        )}
        {panel === "token" && (
          <Popover onClose={() => setPanel(null)}>
            <AddToken campaignId={campaignId} campaign={campaign} at={center} onDone={() => setPanel(null)} />
          </Popover>
        )}
        {panel === "map" && (
          <Popover onClose={() => setPanel(null)}>
            <MapImages campaignId={campaignId} gridCells={campaign.gridCells} view={view} onDone={() => setPanel(null)} />
          </Popover>
        )}
        <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-[10px] border border-line bg-card/90 backdrop-blur-sm">
          <ZoomButton label="Zoom in" onClick={() => setView((v) => zoomAt(v, 1.25))}>
            <Plus size={16} strokeWidth={1.5} />
          </ZoomButton>
          <span className="py-1 text-center text-[11px] text-fg3 tabular-nums">{Math.round(view.s * 100)}%</span>
          <ZoomButton label="Zoom out" onClick={() => setView((v) => zoomAt(v, 0.8))}>
            <Minus size={16} strokeWidth={1.5} />
          </ZoomButton>
          <ZoomButton label="Reset view" onClick={() => setView({ x: 48, y: 48, s: 0.8 })}>
            <Maximize size={16} strokeWidth={1.5} />
          </ZoomButton>
        </div>
        <ul className="absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1">
          {campaign.members.map((m) => (
            <li
              key={m.userId}
              className="flex h-8 items-center gap-2 rounded-[8px] border border-line bg-card/90 px-3 text-[13px] backdrop-blur-sm"
            >
              <span className="size-2 rounded-full" style={{ background: m.color }} />
              {m.name}
              {m.role === "dm" && <span className="text-[12px] text-fg3">DM</span>}
            </li>
          ))}
        </ul>
      </div>

      <aside className="col-span-2 flex h-[45dvh] min-h-0 flex-col border-t border-line bg-deep md:col-span-1 md:h-auto md:border-t-0 md:border-l">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
          <h1 className="flex-1 truncate font-medium">{campaign.name}</h1>
          {campaign.joinCode && <JoinCode code={campaign.joinCode} />}
        </header>
        <Chat campaignId={campaignId} hidden={rolls.hidden} />
      </aside>
    </div>
  );
}

// Zoom around the board's top-left visible area; wheel zoom handles cursor-anchored zoom.
function zoomAt(v: { x: number; y: number; s: number }, f: number, px = 200, py = 200) {
  const s = Math.min(3, Math.max(0.2, v.s * f));
  return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s };
}

// Pointer drag in board pixels (screen movement divided by zoom). One write on release.
function dragBoard(e: React.PointerEvent, scale: number, onMove: (dx: number, dy: number) => void, onEnd: (dx: number, dy: number) => void) {
  e.stopPropagation();
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const sx = e.clientX;
  const sy = e.clientY;
  let dx = 0;
  let dy = 0;
  const move = (m: PointerEvent) => {
    dx = (m.clientX - sx) / scale;
    dy = (m.clientY - sy) / scale;
    onMove(dx, dy);
  };
  const up = () => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    onEnd(dx, dy);
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}

type Box = { x: number; y: number; w: number; h: number };
type Selection = { kind: "token"; id: Id<"tokens"> } | { kind: "image"; id: Id<"images"> } | null;

function Board({
  campaignId,
  campaign,
  view,
  setView,
}: {
  campaignId: Id<"campaigns">;
  campaign: Campaign;
  view: { x: number; y: number; s: number };
  setView: React.Dispatch<React.SetStateAction<{ x: number; y: number; s: number }>>;
}) {
  const tokens = useQuery(api.tokens.list, { campaignId });
  const images = useQuery(api.images.list, { campaignId });
  const move = useMutation(api.tokens.move).withOptimisticUpdate((store, { tokenId, x, y }) => {
    const list = store.getQuery(api.tokens.list, { campaignId });
    if (list)
      store.setQuery(api.tokens.list, { campaignId }, list.map((t) => (t._id === tokenId ? { ...t, x: Math.round(x), y: Math.round(y) } : t)));
  });
  const resize = useMutation(api.tokens.resize).withOptimisticUpdate((store, { tokenId, size }) => {
    const list = store.getQuery(api.tokens.list, { campaignId });
    if (list) store.setQuery(api.tokens.list, { campaignId }, list.map((t) => (t._id === tokenId ? { ...t, size } : t)));
  });
  const updateImage = useMutation(api.images.update).withOptimisticUpdate((store, { imageId, ...box }) => {
    const list = store.getQuery(api.images.list, { campaignId });
    if (list) store.setQuery(api.images.list, { campaignId }, list.map((i) => (i._id === imageId ? { ...i, ...box } : i)));
  });
  const ref = useRef<HTMLDivElement>(null);
  // Live drag preview; the server only hears about the drop.
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; grow: number } | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const isDm = campaign.me.role === "dm";

  // Native listener: React's onWheel is passive and can't stop page zoom.
  useEffect(() => {
    const el = ref.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((v) => zoomAt(v, Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setView]);

  const width = campaign.gridCells * CELL;
  // The grid grows down to cover the lowest image, so tall maps stay gridded.
  const height = Math.max(width, ...(images ?? []).map((i) => Math.ceil((i.y + i.h) / CELL) * CELL));

  const panStart = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    setSelected(null);
    const sx = e.clientX - view.x;
    const sy = e.clientY - view.y;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const onMove = (m: PointerEvent) => setView((v) => ({ ...v, x: m.clientX - sx, y: m.clientY - sy }));
    const onUp = () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
  };

  const tokenDown = (e: React.PointerEvent, t: Doc<"tokens">) => {
    e.stopPropagation();
    setSelected({ kind: "token", id: t._id });
    if (!isDm && t.ownerId !== campaign.me.userId) return;
    dragBoard(e, view.s, (dx, dy) => setDrag({ id: t._id, dx, dy, grow: 0 }), (dx, dy) => {
      setDrag(null);
      const x = Math.round(t.x + dx / CELL);
      const y = Math.round(t.y + dy / CELL);
      // One write per drop, not per mouse move: keeps the free tier's 1M calls/month far away.
      if (x !== t.x || y !== t.y) void move({ tokenId: t._id, x, y });
    });
  };

  // DM only: drag the corner handle, size snaps to whole squares.
  const tokenResize = (e: React.PointerEvent, t: Doc<"tokens">) =>
    dragBoard(e, view.s, (dx, dy) => setDrag({ id: t._id, dx: 0, dy: 0, grow: Math.max(dx, dy) }), (dx, dy) => {
      setDrag(null);
      const size = Math.min(10, Math.max(1, Math.round((t.size ?? 1) + Math.max(dx, dy) / CELL)));
      if (size !== (t.size ?? 1)) void resize({ tokenId: t._id, size });
    });

  const imageDown = (e: React.PointerEvent, i: Box & { _id: Id<"images"> }) => {
    setSelected({ kind: "image", id: i._id });
    dragBoard(e, view.s, (dx, dy) => setDrag({ id: i._id, dx, dy, grow: 0 }), (dx, dy) => {
      setDrag(null);
      if (dx || dy) void updateImage({ imageId: i._id, x: i.x + dx, y: i.y + dy, w: i.w, h: i.h });
    });
  };

  // Corner handle keeps the picture's shape.
  const imageResize = (e: React.PointerEvent, i: Box & { _id: Id<"images"> }) =>
    dragBoard(e, view.s, (dx) => setDrag({ id: i._id, dx: 0, dy: 0, grow: dx }), (dx) => {
      setDrag(null);
      const w = Math.max(16, i.w + dx);
      if (w !== i.w) void updateImage({ imageId: i._id, x: i.x, y: i.y, w, h: (w * i.h) / i.w });
    });

  const handle = "absolute -right-2 -bottom-2 size-4 cursor-nwse-resize rounded-[4px] border-2 border-deep bg-accent";

  return (
    <div ref={ref} className="absolute inset-0 cursor-grab touch-none overflow-hidden bg-page active:cursor-grabbing" onPointerDown={panStart}>
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ width, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
      >
        <div className="absolute inset-0 bg-card" />
        {images?.map((i) => {
          const d = drag?.id === i._id ? drag : null;
          const w = Math.max(16, i.w + (d?.grow ?? 0));
          const isSel = selected?.kind === "image" && selected.id === i._id;
          return (
            <div
              key={i._id}
              onPointerDown={isDm ? (e) => imageDown(e, i) : undefined}
              className={`absolute ${isDm ? "cursor-move" : "pointer-events-none"} ${isSel ? "outline-2 outline-accent" : ""}`}
              style={{ left: i.x + (d?.dx ?? 0), top: i.y + (d?.dy ?? 0), width: w, height: (w * i.h) / i.w }}
            >
              {i.url && <img src={i.url} alt="" draggable={false} className="size-full select-none" />}
              {isSel && <div className={handle} style={{ scale: 1 / view.s }} onPointerDown={(e) => imageResize(e, i)} />}
            </div>
          );
        })}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgb(239 233 222 / 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgb(239 233 222 / 0.12) 1px, transparent 1px)",
            backgroundSize: `${CELL}px ${CELL}px`,
          }}
        />
        {tokens?.map((t) => {
          const d = drag?.id === t._id ? drag : null;
          const mine = isDm || t.ownerId === campaign.me.userId;
          const isSel = selected?.kind === "token" && selected.id === t._id;
          const px = Math.max(CELL, (t.size ?? 1) * CELL + (d?.grow ?? 0));
          return (
            <div
              key={t._id}
              onPointerDown={(e) => tokenDown(e, t)}
              className={`group absolute grid place-items-center p-1 ${mine ? "cursor-move" : "cursor-default"} ${d ? "z-20" : "z-10"}`}
              style={{
                width: px,
                height: px,
                transform: `translate(${t.x * CELL + (d?.dx ?? 0)}px, ${t.y * CELL + (d?.dy ?? 0)}px)`,
                transition: d ? "none" : "transform 200ms var(--ease-out), width 200ms var(--ease-out), height 200ms var(--ease-out)",
                opacity: t.hidden ? 0.5 : 1,
              }}
            >
              <div
                className="grid size-full place-items-center rounded-full border-[3px] bg-card font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.5)]"
                style={{ borderColor: t.color, fontSize: px * 0.3 }}
              >
                {initials(t.name)}
              </div>
              <span
                className={`pointer-events-none absolute top-full mt-1 rounded-[6px] bg-deep/90 px-2 py-0.5 text-[16px] whitespace-nowrap transition-opacity ${isSel || d ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
              >
                {t.name}
                {t.hidden && <span className="text-fg3"> · hidden</span>}
              </span>
              {isDm && isSel && <div className={handle} style={{ scale: 1 / view.s }} onPointerDown={(e) => tokenResize(e, t)} />}
            </div>
          );
        })}
      </div>
      {selected?.kind === "token" && tokens && (
        <TokenActions token={tokens.find((t) => t._id === selected.id)} isDm={isDm} meId={campaign.me.userId} onDone={() => setSelected(null)} />
      )}
      {selected?.kind === "image" && isDm && <ImageActions imageId={selected.id} onDone={() => setSelected(null)} />}
    </div>
  );
}

function ImageActions({ imageId, onDone }: { imageId: Id<"images">; onDone: () => void }) {
  const remove = useMutation(api.images.remove);
  return (
    <div
      className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="px-3 text-[13px] text-fg2">Drag to move, corner to resize</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          void remove({ imageId });
          onDone();
        }}
      >
        <Trash2 size={16} strokeWidth={1.5} />
        Delete image
      </Button>
    </div>
  );
}

function initials(name: string) {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function TokenActions({
  token,
  isDm,
  meId,
  onDone,
}: {
  token: Doc<"tokens"> | undefined;
  isDm: boolean;
  meId: Id<"users">;
  onDone: () => void;
}) {
  const setHidden = useMutation(api.tokens.setHidden);
  const remove = useMutation(api.tokens.remove);
  const resize = useMutation(api.tokens.resize);
  if (!token || (!isDm && token.ownerId !== meId)) return null;
  const size = token.size ?? 1;
  return (
    <div
      className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="px-3 text-[13px] font-medium">{token.name}</span>
      {isDm && (
        <div className="flex items-center rounded-[8px] border border-line" role="group" aria-label="Token size">
          <button aria-label="Smaller" disabled={size <= 1} onClick={() => void resize({ tokenId: token._id, size: size - 1 })} className="grid size-8 place-items-center text-fg2 transition-colors hover:text-fg disabled:opacity-40">
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <span className="w-10 text-center text-[13px] tabular-nums" aria-live="polite">{size}×{size}</span>
          <button aria-label="Bigger" disabled={size >= 10} onClick={() => void resize({ tokenId: token._id, size: size + 1 })} className="grid size-8 place-items-center text-fg2 transition-colors hover:text-fg disabled:opacity-40">
            <Plus size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}
      {isDm && (
        <Button variant="ghost" size="sm" onClick={() => void setHidden({ tokenId: token._id, hidden: !token.hidden })}>
          {token.hidden ? <Eye size={16} strokeWidth={1.5} /> : <EyeOff size={16} strokeWidth={1.5} />}
          {token.hidden ? "Show to players" : "Hide from players"}
        </Button>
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
  );
}

function AddToken({
  campaignId,
  campaign,
  at,
  onDone,
}: {
  campaignId: Id<"campaigns">;
  campaign: Campaign;
  at: () => { x: number; y: number };
  onDone: () => void;
}) {
  const add = useMutation(api.tokens.add);
  const isDm = campaign.me.role === "dm";
  const [name, setName] = useState(isDm ? "" : campaign.me.name);
  const [owner, setOwner] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        const ownerId = (owner || undefined) as Id<"users"> | undefined;
        add({ campaignId, name, ownerId, ...at() }).then(onDone, (err) => setError(errorText(err)));
      }}
    >
      <h2 className="font-medium">Add a token</h2>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Goblin archer" autoFocus />
      </Field>
      {isDm && (
        <Field label="Controlled by">
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">DM only</option>
            {campaign.members
              .filter((m) => m.role === "player")
              .map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      {error && <p className="text-[13px] text-neg">{error}</p>}
      <Button type="submit" variant="primary">Place in view</Button>
    </form>
  );
}

function MapImages({
  campaignId,
  gridCells,
  view,
  onDone,
}: {
  campaignId: Id<"campaigns">;
  gridCells: number;
  view: { x: number; y: number; s: number };
  onDone: () => void;
}) {
  const getUrl = useMutation(api.images.generateUploadUrl);
  const add = useMutation(api.images.add);
  const setGridCells = useMutation(api.campaigns.setGridCells);
  const [cells, setCells] = useState(gridCells);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    setError(null);
    // Drop new images around the middle of what the DM is looking at.
    const cx = (innerWidth / 2 - 48 - view.x) / view.s;
    const cy = (innerHeight / 2 - view.y) / view.s;
    for (const [n, file] of files.entries()) {
      setStatus(`Compressing ${n + 1} of ${files.length}`);
      const { blob, width, height } = await compressImage(file);
      setStatus(`Uploading ${n + 1} of ${files.length}`);
      const res = await fetch(await getUrl({ campaignId }), {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = await res.json();
      // Big maps start as wide as the board; small props keep their own size.
      const w = Math.min(width, gridCells * CELL);
      const h = (w * height) / width;
      await add({ campaignId, storageId, x: cx - w / 2 + n * 24, y: cy - h / 2 + n * 24, w, h });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-medium">Map images</h2>
      <p className="text-[13px] text-fg2">
        Add maps or scenery, then drag them into place. Select one to resize it from the corner.
      </p>
      <label className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-fg font-medium text-deep transition-colors hover:bg-white ${status ? "pointer-events-none opacity-60" : ""}`}>
        <ImageUp size={16} strokeWidth={1.5} />
        {status ?? "Choose images"}
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={!!status}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length)
              upload(files).then(onDone, (err) => {
                setError(errorText(err));
                setStatus(null);
              });
          }}
        />
      </label>
      <p className="text-[12px] text-fg3">Shrunk to 4096 px and WebP before upload, so maps stay sharp and light</p>
      <form
        className="flex items-end gap-2 border-t border-line pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          setGridCells({ campaignId, gridCells: cells }).catch((err) => setError(errorText(err)));
        }}
      >
        <Field label="Board width in squares">
          <input type="number" min={5} max={200} value={cells} onChange={(e) => setCells(Number(e.target.value))} />
        </Field>
        <Button type="submit" className="h-10">Save</Button>
      </form>
      {error && <p className="text-[13px] text-neg">{error}</p>}
    </div>
  );
}

function Popover({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="absolute top-3 left-3 z-30 w-72 rounded-[14px] border border-line bg-card p-4 shadow-[0_8px_24px_rgba(0,0,0,0.4)] motion-safe:animate-[rise_200ms_var(--ease-out)]">
      {children}
    </div>
  );
}

function RailButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-9 place-items-center rounded-[8px] transition-colors ${active ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`}
    >
      {children}
    </button>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      className="grid size-8 place-items-center text-fg2 transition-colors hover:bg-raised hover:text-fg"
    >
      {children}
    </button>
  );
}

function JoinCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      title="Copy join code for players"
      onClick={() => {
        void navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex h-8 items-center gap-2 rounded-[8px] border border-line px-2 text-[12px] text-fg2 tabular-nums transition-colors hover:border-line-strong hover:text-fg"
    >
      {copied ? "Copied" : <span className="tracking-[0.08em]">{code}</span>}
      <Copy size={14} strokeWidth={1.5} />
    </button>
  );
}
