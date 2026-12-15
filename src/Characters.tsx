import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  Folder,
  FolderPlus,
  ImageUp,
  MapPin,
  MoreHorizontal,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { cropImage } from "./compress";
import { TokenCropModal } from "./TokenCropModal";
import type { CropRect } from "./tokenCrop";
import { BAR_COLORS } from "./color";
import { errorText } from "./errors";
import { TokenDisc, TokenFramePicker } from "./TokenFrame";
import { Button, Field } from "./ui";

export const CHARACTER_DRAG = "application/x-d20-character";

type Member = {
  userId: Id<"users">;
  name: string;
  role: "dm" | "player";
  color: string;
};

export function Characters({
  campaignId,
  isDm,
  members,
  meId,
  onPlace,
}: {
  campaignId: Id<"campaigns">;
  isDm: boolean;
  members: Member[];
  meId: Id<"users">;
  onPlace?: (characterId: Id<"characters">) => Promise<unknown>; // drops its token mid-view
}) {
  const characters = useQuery(api.characters.list, { campaignId });
  const create = useMutation(api.characters.create);
  const [open, setOpen] = useState<Id<"characters"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const update = useMutation(api.characters.update);
  const [extraFolders, setExtraFolders] = useState<string[]>([]); // made with +, still empty
  const [dropOn, setDropOn] = useState<string | null>(null);
  // Folders take character rows dragged onto them; the empty list area means "no folder".
  const dropProps = (folder: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!isDm || !e.dataTransfer.types.includes(CHARACTER_DRAG)) return;
      e.preventDefault();
      e.stopPropagation();
      setDropOn(folder);
    },
    onDragLeave: () => setDropOn(null),
    onDrop: (e: React.DragEvent) => {
      e.stopPropagation();
      setDropOn(null);
      const characterId = e.dataTransfer.getData(
        CHARACTER_DRAG,
      ) as Id<"characters">;
      if (characterId)
        void update({ characterId, folder }).catch((err) =>
          setError(errorText(err)),
        );
    },
  });
  if (characters === undefined)
    return <p className="p-4 text-[13px] text-fg3">Loading</p>;

  const folders = [
    ...new Set([...characters.map((c) => c.folder ?? ""), ...extraFolders]),
  ].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isDm && (
        <div className="flex items-center gap-2 border-b border-line p-3">
          <Button
            size="sm"
            className="whitespace-nowrap"
            onClick={() => {
              setError(null);
              create({ campaignId, name: "New character" }).then(setOpen, (e) =>
                setError(errorText(e)),
              );
            }}
          >
            <Plus size={16} strokeWidth={1.5} />
            New character
          </Button>
          <Button
            size="sm"
            title="New folder (drag characters into it)"
            aria-label="New folder"
            onClick={() => {
              const name = prompt("Folder name")?.trim().slice(0, 40);
              if (name) setExtraFolders((f) => [...f, name]);
            }}
          >
            <FolderPlus size={16} strokeWidth={1.5} />
          </Button>
          <p className="text-[12px] text-fg3">Drag onto the map to place, or open one and tap Place on map</p>
        </div>
      )}
      {!isDm && characters.length > 0 && (
        <p className="border-b border-line px-4 py-3 text-[12px] text-fg3">
          Drag your character onto the map to place it
        </p>
      )}
      {error && <p className="px-4 pt-3 text-[13px] text-neg">{error}</p>}
      <div
        className={`min-h-0 flex-1 overflow-y-auto p-2 ${dropOn === "" ? "bg-raised/40" : ""}`}
        {...dropProps("")}
      >
        {characters.length === 0 && (
          <p className="px-2 py-1 text-[13px] text-fg3">
            {isDm
              ? "No characters yet. Add your party and the monsters they'll meet"
              : "The DM hasn't given you a character yet"}
          </p>
        )}
        {folders.map((folder) => {
          const list = characters
            .filter((c) => (c.folder ?? "") === folder)
            .sort((a, b) => a.name.localeCompare(b.name));
          const rows = list.map((c) => (
            <CharacterRow
              key={c._id}
              c={c}
              isDm={isDm}
              members={members}
              open={open === c._id}
              onToggle={() => setOpen(open === c._id ? null : c._id)}
              onPlace={
                onPlace && (isDm || c.controllers.includes(meId))
                  ? () =>
                      void onPlace(c._id).catch((e) => setError(errorText(e)))
                  : undefined
              }
            />
          ));
          if (!folder) return <div key="">{rows}</div>;
          return (
            <details
              key={folder}
              open
              className={`group/folder mt-2 rounded-[10px] ${dropOn === folder ? "ring-2 ring-accent" : ""}`}
              {...dropProps(folder)}
            >
              <summary className="flex h-8 cursor-pointer list-none items-center gap-2 rounded-[8px] px-2 text-[13px] text-fg2 hover:bg-raised">
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className="-rotate-90 transition-transform group-open/folder:rotate-0"
                />
                <Folder size={14} strokeWidth={1.5} />
                <span className="flex-1 truncate">{folder}</span>
                <span className="text-[12px] text-fg3 tabular-nums">
                  {list.length}
                </span>
              </summary>
              <div className="ml-4">{rows}</div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

type Character = NonNullable<
  ReturnType<typeof useQuery<typeof api.characters.list>>
>[number];

function Avatar({ c, size = 32 }: { c: Character; size?: number }) {
  return (
    <TokenDisc
      frame={c.frame}
      imageUrl={c.imageUrl}
      label={c.name.slice(0, 1).toUpperCase()}
      size={size}
      fontSize={Math.round(size * 0.38)}
      className="shrink-0"
    />
  );
}

function CharacterRow({
  c,
  isDm,
  members,
  open,
  onToggle,
  onPlace,
}: {
  c: Character;
  isDm: boolean;
  members: Member[];
  open: boolean;
  onToggle: () => void;
  onPlace?: () => void;
}) {
  const controllerNames = members
    .filter((m) => c.controllers.includes(m.userId))
    .map((m) => m.name);
  const [sheet, setSheet] = useState(false);
  return (
    <div
      className={`group/row relative rounded-[10px] ${open ? "bg-card" : ""}`}
    >
      {isDm && (
        <button
          title="Character settings: token bars, nameplate"
          aria-label={`${c.name} settings`}
          onClick={() => setSheet(true)}
          className="absolute top-2 right-1.5 z-10 grid size-8 place-items-center rounded-[8px] text-fg3 hover:bg-raised hover:text-fg"
        >
          <MoreHorizontal size={16} strokeWidth={1.5} />
        </button>
      )}
      {sheet && (
        <CharacterSheet
          c={c}
          members={members}
          onClose={() => setSheet(false)}
        />
      )}
      <button
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(CHARACTER_DRAG, c._id);
          e.dataTransfer.effectAllowed = "copy";
        }}
        onClick={onToggle}
        aria-expanded={open}
        className={`flex h-12 w-full cursor-grab items-center gap-3 rounded-[10px] px-2 text-left transition-colors hover:bg-raised ${isDm ? "pr-10" : ""}`}
      >
        <Avatar c={c} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px]">{c.name}</span>
          <span className="block truncate text-[12px] text-fg3">
            {controllerNames.join(", ") || "DM only"}
          </span>
        </span>
      </button>
      {/* Tap alternative to dragging the row onto the map (phones can't drag it). */}
      {open && onPlace && (
        <div className="px-2 pt-1 pb-2">
          <Button size="sm" onClick={onPlace}>
            <MapPin size={14} strokeWidth={1.5} />
            Place on map
          </Button>
        </div>
      )}
      {open && isDm && <CharacterEditor c={c} members={members} />}
    </div>
  );
}

function CharacterEditor({ c, members }: { c: Character; members: Member[] }) {
  // Optimistic, so ticking a controller or frame responds instantly.
  const update = useMutation(api.characters.update).withOptimisticUpdate(
    (store, { characterId, ...patch }) => {
      const list = store.getQuery(api.characters.list, {
        campaignId: c.campaignId,
      });
      if (list)
        store.setQuery(
          api.characters.list,
          { campaignId: c.campaignId },
          list.map((x) =>
            x._id === characterId
              ? {
                  ...x,
                  ...patch,
                  folder:
                    patch.folder === ""
                      ? undefined
                      : (patch.folder ?? x.folder),
                  sheetId:
                    patch.sheetId === undefined
                      ? x.sheetId
                      : (patch.sheetId ?? undefined),
                }
              : x,
          ),
        );
    },
  );
  const getUrl = useMutation(api.characters.generateUploadUrl);
  const setImage = useMutation(api.characters.setImage);
  const remove = useMutation(api.characters.remove);
  const [name, setName] = useState(c.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropping, setCropping] = useState<{ file: File; url: string } | null>(
    null,
  );
  const cropUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (cropUrl.current) URL.revokeObjectURL(cropUrl.current);
    },
    [],
  );
  const closeCrop = () => {
    if (cropUrl.current) URL.revokeObjectURL(cropUrl.current);
    cropUrl.current = null;
    setCropping(null);
    setError(null);
  };
  const openCrop = (file: File) => {
    if (cropUrl.current) URL.revokeObjectURL(cropUrl.current);
    const url = URL.createObjectURL(file);
    cropUrl.current = url;
    setError(null);
    setCropping({ file, url });
  };
  const confirmCrop = (rect: CropRect) => {
    if (!cropping || busy) return;
    setBusy(true);
    setError(null);
    (async () => {
      // Token art is small on the grid; 512 px is plenty and stays light.
      const { blob } = await cropImage(cropping.file, rect, 512);
      const res = await fetch(await getUrl({ campaignId: c.campaignId }), {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = await res.json();
      await setImage({ characterId: c._id, storageId });
      closeCrop();
    })()
      .catch((err) => setError(errorText(err)))
      .finally(() => setBusy(false));
  };
  const save = (patch: Parameters<typeof update>[0]) =>
    void update(patch).catch((e) => setError(errorText(e)));
  const players = members.filter((m) => m.role === "player");

  return (
    <div className="flex flex-col gap-3 px-2 pt-1 pb-3">
      {cropping && (
        <TokenCropModal
          key={cropping.url}
          url={cropping.url}
          busy={busy}
          error={error}
          onCancel={closeCrop}
          onConfirm={confirmCrop}
        />
      )}
      <div className="flex items-center gap-3">
        <Avatar c={c} size={56} />
        <label
          className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded-[8px] border border-line bg-raised px-3 text-[13px] transition-colors hover:border-line-strong ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <ImageUp size={14} strokeWidth={1.5} />
          {busy ? "Uploading" : c.imageUrl ? "Change picture" : "Add picture"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) openCrop(file);
            }}
          />
        </label>
      </div>
      <TokenFramePicker
        value={c.frame}
        onChange={(frame) => save({ characterId: c._id, frame })}
      />
      <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg2">
        <input
          type="checkbox"
          role="switch"
          className="size-4 accent-[var(--color-accent)]"
          checked={c.showName ?? false}
          onChange={(e) =>
            save({ characterId: c._id, showName: e.target.checked })
          }
        />
        Always show name on the map
      </label>
      <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg2">
        <input
          type="checkbox"
          role="switch"
          className="size-4 accent-[var(--color-accent)]"
          checked={c.nameGmOnly}
          onChange={(e) =>
            save({ characterId: c._id, nameGmOnly: e.target.checked })
          }
        />
        Name only for the GM
      </label>
      <Field label="Name">
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== c.name && save({ characterId: c._id, name })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </Field>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-[13px] text-fg2">Controlled by</legend>
        {players.length === 0 && (
          <p className="text-[12px] text-fg3">No players have joined yet</p>
        )}
        {players.length > 1 && (
          <label className="flex h-8 cursor-pointer items-center gap-2 rounded-[8px] px-1 text-[14px] hover:bg-raised">
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-accent)]"
              checked={players.every((m) => c.controllers.includes(m.userId))}
              onChange={(e) =>
                save({
                  characterId: c._id,
                  controllers: e.target.checked
                    ? players.map((m) => m.userId)
                    : [],
                })
              }
            />
            Select all
          </label>
        )}
        {players.map((m) => (
          <label
            key={m.userId}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-[8px] px-1 text-[14px] hover:bg-raised"
          >
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-accent)]"
              checked={c.controllers.includes(m.userId)}
              onChange={(e) =>
                save({
                  characterId: c._id,
                  controllers: e.target.checked
                    ? [...c.controllers, m.userId]
                    : c.controllers.filter((id) => id !== m.userId),
                })
              }
            />
            <span
              className="size-2 rounded-full"
              style={{ background: m.color }}
            />
            {m.name}
          </label>
        ))}
      </fieldset>
      {error && <p className="text-[13px] text-neg">{error}</p>}
      <Button
        variant="danger"
        size="sm"
        className="self-start"
        onClick={() => {
          if (confirm(`Delete ${c.name}? Their tokens leave the map too.`))
            void remove({ characterId: c._id });
        }}
      >
        <Trash2 size={16} strokeWidth={1.5} />
        Delete character
      </Button>
    </div>
  );
}

// The bigger settings window from the "..." button: everything in the row editor, plus token bars.
export function CharacterSheet({
  c,
  members,
  onClose,
}: {
  c: Character;
  members: Member[];
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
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
        aria-label={`${c.name} settings`}
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
      >
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-medium">{c.name}</h2>
          <button
            aria-label="Close"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </header>
        <div className="grid min-h-0 gap-4 overflow-y-auto p-4 sm:grid-cols-2">
          <section>
            <h3 className="px-2 pb-1 text-[13px] text-fg2">General</h3>
            <CharacterEditor c={c} members={members} />
          </section>
          <section className="flex flex-col gap-3">
            <h3 className="text-[13px] text-fg2">Sheet</h3>
            <SheetLink c={c} members={members} />
            <h3 className="text-[13px] text-fg2">Token bars</h3>
            {/* Remounts when the linked sheet's HP changes, so the boxes show the sheet. */}
            <BarsEditor
              key={c.sheetId ? `${c.sheetId}:${JSON.stringify(c.bars[2])}` : ""}
              c={c}
            />
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Bar = Character["bars"][number];

// Link to sheets: the HP bar becomes the sheet's HP, and Add turn rolls the sheet's initiative.
// Ticking the box only shows the picker; nothing links until a sheet is picked.
function SheetLink({ c, members }: { c: Character; members: Member[] }) {
  const sheets = useQuery(api.sheets.names, { campaignId: c.campaignId });
  const update = useMutation(api.characters.update);
  const createNpc = useMutation(api.sheets.createNpc);
  const saveSheet = useMutation(api.sheets.set);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(errorText(e));
  const link = (sheetId: Id<"sheets"> | null) =>
    void update({ characterId: c._id, sheetId }).catch(fail);
  const players = members.filter((m) => m.role === "player");
  const npcs = sheets?.filter((s) => !s.userId) ?? [];
  const linked = sheets?.find((s) => s.sheetId === c.sheetId);
  // Players are picked as "u:<userId>": one who hasn't started a sheet gets an empty one.
  const pick = (value: string) => {
    setError(null);
    if (value === "new")
      void createNpc({ campaignId: c.campaignId, name: c.name }).then(
        link,
        fail,
      );
    else if (value.startsWith("u:")) {
      const userId = value.slice(2) as Id<"users">;
      const have = sheets?.find((s) => s.userId === userId)?.sheetId;
      if (have) link(have);
      else
        void saveSheet({ campaignId: c.campaignId, userId, values: {} }).then(
          link,
          fail,
        );
    } else link(value as Id<"sheets">);
  };
  const shown = open || !!c.sheetId;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          className="size-3.5 accent-[var(--color-accent)]"
          checked={shown}
          disabled={!sheets}
          onChange={(e) => {
            setOpen(e.target.checked);
            if (!e.target.checked && c.sheetId) link(null);
          }}
        />
        Link to sheet
      </label>
      {shown && sheets && (
        <select
          aria-label="Linked sheet"
          value={
            linked
              ? linked.userId
                ? `u:${linked.userId}`
                : linked.sheetId
              : ""
          }
          onChange={(e) => pick(e.target.value)}
          className="h-8 rounded-[8px] border border-line bg-raised px-2 text-[13px] outline-none focus:border-accent"
        >
          {!linked && (
            <option value="" disabled>
              Pick a sheet
            </option>
          )}
          {players.length > 0 && (
            <optgroup label="Players">
              {players.map((p) => {
                const name = sheets.find((s) => s.userId === p.userId)?.name;
                return (
                  <option key={p.userId} value={`u:${p.userId}`}>
                    {p.name}
                    {name ? ` - ${name}` : ""}
                  </option>
                );
              })}
            </optgroup>
          )}
          <optgroup label="NPCs and enemies">
            {npcs.map((s) => (
              <option key={s.sheetId} value={s.sheetId}>
                {s.name || "Unnamed NPC"}
              </option>
            ))}
            <option value="new">New NPC sheet</option>
          </optgroup>
        </select>
      )}
      <p className="text-[12px] text-fg3">
        {c.sheetId
          ? "HP below is the sheet's HP. Add turn rolls the sheet's initiative"
          : "A linked sheet's HP shows on the token, and Add turn rolls its initiative"}
      </p>
      {error && <p className="text-[13px] text-neg">{error}</p>}
    </div>
  );
}

// Three bars: value / max, shown on the token or not, and whether players see it.
function BarsEditor({ c }: { c: Character }) {
  const update = useMutation(api.characters.update);
  const [bars, setBars] = useState<Bar[]>(() =>
    [0, 1, 2].map((i) => c.bars[i] ?? {}),
  );
  const [error, setError] = useState<string | null>(null);
  const save = (next: Bar[]) => {
    setBars(next);
    void update({ characterId: c._id, bars: next }).catch((e) =>
      setError(errorText(e)),
    );
  };
  const set = (i: number, patch: Partial<Bar>) =>
    bars.map((b, j) => (j === i ? { ...b, ...patch } : b));
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));
  const box =
    "h-8 w-20 rounded-[8px] border border-line bg-raised px-2 text-center text-[14px] tabular-nums outline-none focus:border-accent";
  const toggle = (i: number, k: "show" | "gmOnly", label: string) => (
    <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-fg2">
      <input
        type="checkbox"
        className="size-3.5 accent-[var(--color-accent)]"
        checked={!!bars[i][k]}
        onChange={(e) => save(set(i, { [k]: e.target.checked }))}
      />
      {label}
    </label>
  );
  return (
    <>
      {bars.map((b, i) => (
        <div
          key={i}
          className="flex flex-col gap-1.5 rounded-[10px] border border-line p-2.5"
        >
          <div className="flex items-center gap-2 text-[13px]">
            <span
              className="size-2.5 rounded-full"
              style={{ background: BAR_COLORS[i] }}
            />
            {i === 2 ? "Bar 3 · HP" : `Bar ${i + 1}`}
            {(b.value !== undefined ||
              b.max !== undefined ||
              b.temp !== undefined) && (
              <button
                onClick={() =>
                  save(
                    set(i, {
                      value: undefined,
                      max: undefined,
                      temp: undefined,
                    }),
                  )
                }
                aria-label={`Clear bar ${i + 1}`}
                className="ml-auto rounded-[6px] px-1.5 py-0.5 text-[12px] text-fg3 hover:bg-raised hover:text-fg"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              aria-label={`Bar ${i + 1} value`}
              placeholder="Value"
              className={box}
              value={b.value ?? ""}
              onChange={(e) => setBars(set(i, { value: num(e.target.value) }))}
              onBlur={() => save(bars)}
            />
            <span className="text-fg3">/</span>
            <input
              type="number"
              aria-label={`Bar ${i + 1} max`}
              placeholder="Max"
              className={box}
              value={b.max ?? ""}
              onChange={(e) => setBars(set(i, { max: num(e.target.value) }))}
              onBlur={() => save(bars)}
            />
            {i === 2 && (
              <>
                <span className="text-fg3">+</span>
                <input
                  type="number"
                  min={0}
                  aria-label="Temporary HP"
                  title="Temporary HP: damage takes it first"
                  placeholder="Temp"
                  className={box}
                  value={b.temp ?? ""}
                  onChange={(e) =>
                    setBars(set(i, { temp: num(e.target.value) }))
                  }
                  onBlur={() => save(bars)}
                />
              </>
            )}
          </div>
          <div className="flex gap-4">
            {toggle(i, "show", "Show on token")}
            {toggle(i, "gmOnly", "GM only")}
          </div>
        </div>
      ))}
      <p className="text-[12px] text-fg3">
        Shared by every token of this character. A bar shows once it has a max
      </p>
      {error && <p className="text-[13px] text-neg">{error}</p>}
    </>
  );
}
