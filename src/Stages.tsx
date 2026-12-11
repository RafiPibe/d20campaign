import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bookmark,
  Folder,
  FolderInput,
  FolderPlus,
  ImageUp,
  Map as MapIcon,
  Pencil,
  Plus,
  Search,
  Settings2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { compressImage } from "./compress";
import { errorText } from "./errors";
import { Button, Field } from "./ui";

type StageInfo = {
  _id: Id<"stages">;
  name: string;
  folder: string | null;
  thumb: string | null;
  gridCells: number;
  gridRows: number | null;
  gridLines: boolean;
  gridSnap: boolean;
};
type Player = {
  userId: Id<"users">;
  name: string;
  color: string;
  role: string;
};
export type BrowserTab = "stages" | "images";
const DRAG = "application/x-d20-browser-item";
// A library picture dragged out of the browser onto the board: JSON { id, w, h }.
const FOLDER_DRAG = "application/x-d20-browser-folder";

// Folders are paths: "Dungeon/Level 1" sits inside "Dungeon". A folder exists while something is in it.
const parentOf = (f: string) => f.slice(0, Math.max(0, f.lastIndexOf("/")));
const leaf = (f: string) => f.slice(f.lastIndexOf("/") + 1);
const within = (f: string | null, root: string) =>
  f === root || !!f?.startsWith(root + "/");
const join = (parent: string | null, name: string) =>
  parent ? `${parent}/${name}` : name;
const askName = (title: string, value = "") =>
  prompt(title, value)?.trim().replace(/\//g, "-").slice(0, 40) || null;
// Parents first, then their subfolders, alphabetically by each level.
const byPath = (a: string, b: string) => {
  const x = a.split("/");
  const y = b.split("/");
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = x[i].localeCompare(y[i]);
    if (c) return c;
  }
  return x.length - y.length;
};

export const LIBRARY_DRAG = "application/x-d20-library-picture";

// Compress, upload and add one picture to the campaign's library.
export function useUploadPicture(campaignId: Id<"campaigns">) {
  const getUrl = useMutation(api.images.generateUploadUrl);
  const savePic = useMutation(api.library.add);
  return async (file: File, folder?: string) => {
    const { blob, width, height } = await compressImage(file);
    const res = await fetch(await getUrl({ campaignId }), {
      method: "POST",
      headers: { "Content-Type": blob.type },
      body: blob,
    });
    if (!res.ok) throw new Error("Upload failed");
    const { storageId } = await res.json();
    const id = await savePic({
      campaignId,
      storageId,
      name: file.name.replace(/\.[^.]+$/, "") || "Picture",
      folder,
      w: width,
      h: height,
    });
    return { id, w: width, h: height };
  };
}

// One item in the grid, whichever tab: a stage or a library picture.
type Item = {
  id: string;
  name: string;
  folder: string | null;
  thumb: string | null;
};

// DM's browser, Roll20-pages style: folders on the left, cards with thumbnails, search.
// "Scenes" opens scenes (stages in code) and moves the players' bookmark; "Images" is the picture
// library (upload, organise, click to place on the stage being viewed).
export function StageBrowser({
  campaignId,
  stages,
  current,
  playerStageId,
  members,
  tab,
  size,
  onTab,
  onPick,
  onPlace,
  onClose,
}: {
  campaignId: Id<"campaigns">;
  stages: StageInfo[];
  current: Id<"stages"> | null; // null: no scene yet, so the DM can make the first one
  playerStageId: Id<"stages"> | null;
  members: Player[];
  tab: BrowserTab;
  size: { cols: number; rows: number } | null;
  onTab: (tab: BrowserTab) => void;
  onPick: (id: Id<"stages"> | null) => void;
  onPlace: (
    libraryId: Id<"library">,
    w: number,
    h: number,
    n?: number,
  ) => Promise<unknown>;
  onClose: () => void;
}) {
  const library = useQuery(api.library.list, { campaignId });
  const createStage = useMutation(api.stages.create);
  const updateStage = useMutation(api.stages.update);
  const removeStage = useMutation(api.stages.remove);
  const movePlayers = useMutation(api.stages.setPlayerStage);
  const uploadPicture = useUploadPicture(campaignId);
  const updatePic = useMutation(api.library.update);
  const removePic = useMutation(api.library.remove);
  const [folder, setFolder] = useState<string | null>(null); // null = All
  const [extraFolders, setExtraFolders] = useState<string[]>([]); // made here, still empty
  const [query, setQuery] = useState("");
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [editing, setEditing] = useState<Id<"stages"> | null>(null);
  const fail = (err: unknown) => alert(errorText(err));
  const images = tab === "images";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && (editing ? setEditing(null) : onClose());
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose, editing]);

  const items: Item[] = images
    ? (library ?? []).map((p) => ({
        id: p._id,
        name: p.name,
        folder: p.folder ?? null,
        thumb: p.url,
      }))
    : stages.map((s) => ({
        id: s._id,
        name: s.name,
        folder: s.folder,
        thumb: s.thumb,
      }));
  const folders = [
    ...new Set(
      [...items.map((i) => i.folder), ...extraFolders].flatMap((f) =>
        f ? f.split("/").map((_, n, a) => a.slice(0, n + 1).join("/")) : [],
      ),
    ),
  ].sort(byPath);
  const count = (f: string) => items.filter((i) => within(i.folder, f)).length;
  const q = query.trim().toLowerCase();
  // Search looks everywhere; otherwise a folder (or All) shows its own items plus its subfolder cards.
  const shown = (
    q
      ? items.filter((i) => i.name.toLowerCase().includes(q))
      : items.filter((i) => i.folder === folder)
  ).sort((a, b) => a.name.localeCompare(b.name));
  const folderCards = q
    ? []
    : folders.filter((f) => parentOf(f) === (folder ?? ""));
  const currentStage = stages.find((s) => s._id === current);
  const players = members.filter((m) => m.role !== "dm");

  const switchTab = (t: BrowserTab) => {
    onTab(t);
    setFolder(null);
    setQuery("");
  };
  const moveTo = (id: string, to: string) =>
    void (
      images
        ? updatePic({ libraryId: id as Id<"library">, folder: to })
        : updateStage({ stageId: id as Id<"stages">, folder: to })
    ).catch(fail);
  // Moves or renames a folder: everything inside it, subfolders too, follows.
  const repath = (from: string, to: string) => {
    if (from === to) return;
    const swap = (f: string) => to + f.slice(from.length);
    for (const it of items)
      if (within(it.folder, from)) moveTo(it.id, swap(it.folder!));
    setExtraFolders((list) => list.map((x) => (within(x, from) ? swap(x) : x)));
    if (within(folder, from)) setFolder(swap(folder!));
  };
  // A folder target ("" = All) takes cards and other folders.
  const dropProps = (target: string) => ({
    draggable: !!target,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(FOLDER_DRAG, target);
      e.dataTransfer.effectAllowed = "move";
    },
    onDragOver: (e: React.DragEvent) => {
      const t = e.dataTransfer.types;
      if (!t.includes(DRAG) && !t.includes(FOLDER_DRAG)) return;
      e.preventDefault();
      e.stopPropagation();
      setDropOn(target);
    },
    onDragLeave: () => setDropOn(null),
    onDrop: (e: React.DragEvent) => {
      e.stopPropagation();
      setDropOn(null);
      const moved = e.dataTransfer.getData(FOLDER_DRAG);
      if (moved) {
        if (within(target, moved)) return; // not into itself
        repath(moved, join(target, leaf(moved)));
        return;
      }
      const id = e.dataTransfer.getData(DRAG);
      if (id) moveTo(id, target);
    },
  });
  // Dropping a card on another card puts both in a new folder where they were.
  const cardDropProps = (it: Item) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return;
      e.preventDefault();
      setDropOn(`item:${it.id}`);
    },
    onDragLeave: () => setDropOn(null),
    onDrop: (e: React.DragEvent) => {
      setDropOn(null);
      const id = e.dataTransfer.getData(DRAG);
      if (!id || id === it.id) return;
      const name = askName("Name the new folder", "New folder");
      if (!name) return;
      const path = join(it.folder, name);
      moveTo(id, path);
      moveTo(it.id, path);
    },
  });
  const dropRing = (target: string) =>
    dropOn === target ? "ring-2 ring-accent" : "";

  const upload = async (files: File[]) => {
    for (const [n, file] of files.entries()) {
      setStatus(`Uploading ${n + 1} of ${files.length}`);
      await uploadPicture(file, folder ?? undefined);
    }
  };

  const openItem = (it: Item) => {
    if (images) {
      const pic = library?.find((p) => p._id === it.id);
      if (pic) void onPlace(pic._id, pic.w, pic.h).then(onClose, fail);
    } else {
      onPick(it.id as Id<"stages">); // the window stays open while the stage fades over
    }
  };
  const renameItem = (it: Item) => {
    const name = prompt("Name", it.name);
    if (!name?.trim()) return;
    void (
      images
        ? updatePic({ libraryId: it.id as Id<"library">, name })
        : updateStage({ stageId: it.id as Id<"stages">, name })
    ).catch(fail);
  };
  const deleteItem = (it: Item) => {
    if (
      !confirm(
        images
          ? `Remove "${it.name}" from the library?`
          : `Delete "${it.name}" and everything on it?`,
      )
    )
      return;
    if (images)
      void removePic({ libraryId: it.id as Id<"library"> }).catch(fail);
    else
      void removeStage({ stageId: it.id as Id<"stages"> })
        .then(() => it.id === current && onPick(null))
        .catch(fail);
  };
  // A folder is just a path its items share, so renaming or deleting it updates each item.
  // Deleting keeps the items: they move up into the folder around it.
  const renameFolder = (f: string) => {
    const to = askName("Folder name", leaf(f));
    if (to) repath(f, join(parentOf(f), to));
  };
  const deleteFolder = (f: string) => {
    const up = parentOf(f);
    if (
      !confirm(
        `Delete the folder "${leaf(f)}"? Its ${count(f)} item(s) move to ${up ? `"${leaf(up)}"` : "All"}.`,
      )
    )
      return;
    for (const it of items) if (within(it.folder, f)) moveTo(it.id, up);
    setExtraFolders((list) => list.filter((x) => !within(x, f)));
    if (within(folder, f)) setFolder(up || null);
  };
  // Right-click menu, positioned inside the dialog (which is zoomed with the HUD scale).
  const dialog = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{
    left: number;
    top: number;
    folder?: string;
    item?: Item;
  } | null>(null);
  const openMenu = (
    e: React.MouseEvent,
    target: { folder?: string; item?: Item },
  ) => {
    e.preventDefault();
    const el = dialog.current!;
    const box = el.getBoundingClientRect();
    const zoom = box.width / el.offsetWidth || 1;
    setMenu({
      left: (e.clientX - box.left) / zoom,
      top: (e.clientY - box.top) / zoom,
      ...target,
    });
  };
  const iconBtn =
    "grid size-7 place-items-center rounded-[6px] bg-deep/80 text-fg2 backdrop-blur-sm hover:text-fg";
  const tabBtn = (t: BrowserTab, label: string) => (
    <button
      role="tab"
      aria-selected={tab === t}
      onClick={() => switchTab(t)}
      className={`h-7 rounded-[6px] px-3 text-[13px] ${tab === t ? "bg-card text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
    >
      {label}
    </button>
  );

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-label="Scenes and images"
      className="hud absolute inset-x-3 top-3 z-[45] flex max-h-[78%] flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[0_12px_32px_rgba(0,0,0,0.5)] motion-safe:animate-[rise_200ms_var(--ease-out)]"
      onPointerDown={(e) => {
        e.stopPropagation();
        setMenu(null);
      }}
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="h-8 w-12 shrink-0 overflow-hidden rounded-[6px] bg-raised">
          {currentStage?.thumb && (
            <img
              src={currentStage.thumb}
              alt=""
              className="size-full object-cover"
            />
          )}
        </span>
        <span className="min-w-0 truncate font-medium">
          {currentStage?.name}
        </span>
        {/* Keyed by stage so the inputs show each stage's own size. */}
        {current && size && (
          <SizeForm
            key={current}
            stageId={current}
            size={size}
            onError={fail}
          />
        )}
        <div role="tablist" className="ml-2 flex rounded-[8px] bg-raised p-0.5">
          {tabBtn("stages", "Scenes")}
          {tabBtn("images", "Images")}
        </div>
        <span className="flex-1" />
        <label
          className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-raised pr-1 pl-2.5 text-[13px]"
          title="The scene every player sees"
        >
          <Bookmark
            key={playerStageId}
            size={15}
            strokeWidth={1.75}
            className="text-accent motion-safe:animate-[bookmark-drop_450ms_var(--ease-out)]"
            fill="currentColor"
          />
          <span className="flex -space-x-1">
            {players.map((p) => (
              <span
                key={p.userId}
                title={p.name}
                className="size-4 rounded-full border border-card"
                style={{ background: p.color }}
              />
            ))}
          </span>
          <span className="sr-only">Players are on</span>
          <select
            value={playerStageId ?? ""}
            onChange={(e) =>
              void movePlayers({
                stageId: e.target.value as Id<"stages">,
              }).catch(fail)
            }
            className="h-7 max-w-40 rounded-[6px] border-0 bg-transparent pr-6 text-[13px]"
          >
            {stages.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          aria-label="Close"
          onClick={onClose}
          className="grid size-9 place-items-center rounded-[10px] border border-line text-fg2 hover:bg-raised hover:text-fg"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </header>

      <div className="flex items-center gap-2 px-4 py-3">
        <button
          title={
            images ? "New folder" : "New folder (starts with one new scene)"
          }
          aria-label="New folder"
          className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-deep hover:opacity-90"
          onClick={() => {
            const typed = askName(
              folder ? `New folder inside "${leaf(folder)}"` : "Folder name",
            );
            if (!typed) return;
            const name = join(folder, typed);
            if (images) {
              setExtraFolders((f) => [...f, name]); // shows until you upload into it
              setFolder(name);
            } else
              void createStage({ campaignId, name: "", folder: name })
                .then(() => setFolder(name))
                .catch(fail);
          }}
        >
          <FolderPlus size={16} strokeWidth={1.75} />
        </button>
        <label className="flex h-9 flex-1 items-center gap-2 rounded-[10px] border border-line bg-raised px-3">
          <Search size={15} strokeWidth={1.5} className="text-fg3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={images ? "Search images" : "Search scenes"}
            className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] outline-none"
          />
        </label>
        {images ? (
          <label
            className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] bg-accent px-3 text-[14px] font-medium text-deep hover:opacity-90 ${status ? "pointer-events-none opacity-60" : ""}`}
          >
            <ImageUp size={16} strokeWidth={1.75} />
            {status ?? (folder ? `Upload to ${folder}` : "Upload images")}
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
                  void upload(files)
                    .catch(fail)
                    .finally(() => setStatus(null));
              }}
            />
          </label>
        ) : (
          <button
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-accent px-3 text-[14px] font-medium text-deep hover:opacity-90"
            onClick={() =>
              void createStage({
                campaignId,
                name: "",
                folder: folder ?? undefined,
              }).then(onPick, fail)
            }
          >
            <Plus size={16} strokeWidth={2} />
            Create scene
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[180px_1fr] border-t border-line">
        <aside className="overflow-y-auto border-r border-line p-2">
          <p className="px-2 pb-2 text-[12px] text-fg3">Folders</p>
          <button
            onClick={() => setFolder(null)}
            {...dropProps("")}
            className={`flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[13px] ${folder === null && !q ? "bg-raised text-fg" : "text-fg2 hover:bg-raised"} ${dropRing("")}`}
          >
            <Star size={14} strokeWidth={1.5} className="text-accent" />
            <span className="flex-1">All</span>
          </button>
          {folders.map((f) => (
            <button
              key={f}
              onClick={() => setFolder(f)}
              onContextMenu={(e) => openMenu(e, { folder: f })}
              {...dropProps(f)}
              style={{ paddingLeft: 8 + 14 * (f.split("/").length - 1) }}
              className={`flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[13px] ${folder === f && !q ? "bg-raised text-fg" : "text-fg2 hover:bg-raised"} ${dropRing(f)}`}
            >
              <Folder
                size={14}
                strokeWidth={1.5}
                className="shrink-0 text-accent"
              />
              <span className="min-w-0 flex-1 truncate">{leaf(f)}</span>
              <span className="rounded-[4px] bg-deep px-1.5 text-[11px] text-fg3 tabular-nums">
                {count(f)}
              </span>
            </button>
          ))}
        </aside>

        <main className="overflow-y-auto p-4">
          <p className="pb-3 text-[13px] text-fg2">
            {q
              ? `Matching “${query.trim()}”`
              : (folder?.split("/").join(" / ") ??
                (images
                  ? "All images. Click one to place it on this scene, or drag it onto the map"
                  : "All scenes"))}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3">
            {folderCards.map((f) => (
              <button
                key={`folder-${f}`}
                onClick={() => setFolder(f)}
                onContextMenu={(e) => openMenu(e, { folder: f })}
                {...dropProps(f)}
                className={`flex flex-col gap-1.5 rounded-[10px] border border-line p-1.5 text-left hover:bg-raised ${dropRing(f)}`}
              >
                <span className="relative grid aspect-[4/3] place-items-center rounded-[6px] bg-raised">
                  <Folder
                    size={44}
                    strokeWidth={1.25}
                    className="text-accent"
                    fill="currentColor"
                    fillOpacity={0.25}
                  />
                  <span className="absolute text-[13px] font-medium tabular-nums">
                    {count(f)}
                  </span>
                </span>
                <span className="truncate px-0.5 text-[13px]">{leaf(f)}</span>
              </button>
            ))}
            {shown.map((it) => {
              const isCurrent = !images && it.id === current;
              const playersHere = !images && it.id === playerStageId;
              return (
                <div
                  key={it.id}
                  draggable
                  onContextMenu={(e) => openMenu(e, { item: it })}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG, it.id);
                    const pic = images && library?.find((p) => p._id === it.id);
                    if (pic)
                      e.dataTransfer.setData(
                        LIBRARY_DRAG,
                        JSON.stringify({ id: pic._id, w: pic.w, h: pic.h }),
                      );
                    e.dataTransfer.effectAllowed = "copyMove";
                  }}
                  {...cardDropProps(it)}
                  className={`group relative flex flex-col gap-1.5 rounded-[10px] border p-1.5 ${isCurrent ? "border-accent bg-raised" : "border-line hover:bg-raised"} ${dropRing(`item:${it.id}`)}`}
                >
                  <button
                    onClick={() => openItem(it)}
                    className="flex flex-col gap-1.5 text-left"
                    title={
                      images
                        ? `Place ${it.name} on this scene`
                        : `Open ${it.name}`
                    }
                  >
                    <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[6px] bg-deep">
                      {it.thumb ? (
                        <img
                          src={it.thumb}
                          alt=""
                          draggable={false}
                          className="size-full object-cover"
                        />
                      ) : (
                        <MapIcon
                          size={28}
                          strokeWidth={1.25}
                          className="text-fg3"
                        />
                      )}
                    </span>
                    <span className="truncate px-0.5 text-[13px]">
                      {it.name}
                    </span>
                  </button>
                  {playersHere && (
                    <span
                      key={playerStageId}
                      title="Players are here"
                      className="absolute top-0.5 left-2.5 text-accent drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] motion-safe:animate-[bookmark-drop_450ms_var(--ease-out)]"
                    >
                      <Bookmark
                        size={18}
                        strokeWidth={1.75}
                        fill="currentColor"
                      />
                    </span>
                  )}
                  {/* Where the bookmark would sit: an outline on hover; click to move the players here. */}
                  {!images && !playersHere && (
                    <button
                      title="Move players here"
                      aria-label={`Move players to ${it.name}`}
                      className="absolute top-0.5 left-2.5 text-accent opacity-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 hover:[&>svg]:fill-current/40"
                      onClick={() =>
                        void movePlayers({
                          stageId: it.id as Id<"stages">,
                        }).catch(fail)
                      }
                    >
                      <Bookmark size={18} strokeWidth={1.75} />
                    </button>
                  )}
                  {/* Card actions sit along the bottom of the thumbnail. */}
                  <span className="absolute right-2.5 bottom-[38px] flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                    <button
                      title={images ? "Rename" : "Scene settings"}
                      className={iconBtn}
                      onClick={() =>
                        images
                          ? renameItem(it)
                          : setEditing(it.id as Id<"stages">)
                      }
                    >
                      <Pencil size={14} strokeWidth={1.5} />
                    </button>
                    <button
                      title="Move to folder (or drag the card onto a folder)"
                      className={iconBtn}
                      onClick={() => {
                        const to = prompt(
                          "Folder (empty for none, / for a folder inside a folder)",
                          it.folder ?? "",
                        );
                        if (to !== null) moveTo(it.id, to);
                      }}
                    >
                      <FolderInput size={14} strokeWidth={1.5} />
                    </button>
                    {!playersHere && (
                      <button
                        title={
                          images
                            ? "Remove from library (copies already on scenes stay)"
                            : "Delete scene and everything on it"
                        }
                        className={`${iconBtn} hover:text-neg`}
                        onClick={() => deleteItem(it)}
                      >
                        <Trash2 size={14} strokeWidth={1.5} />
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          {shown.length === 0 && folderCards.length === 0 && (
            <p className="text-[13px] text-fg3">
              {q
                ? "Nothing matches"
                : images
                  ? "No images here yet. Upload some"
                  : "No scenes here yet"}
            </p>
          )}
        </main>
      </div>
      {editing && (
        <SceneSettings
          key={editing}
          stage={stages.find((s) => s._id === editing)!}
          size={editing === current ? size : null}
          folders={folders}
          onError={fail}
          onClose={() => setEditing(null)}
        />
      )}
      {menu && (
        <div
          role="menu"
          className="absolute z-10 min-w-36 rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          style={{ left: menu.left, top: menu.top }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {(
            [
              ...(menu.item && !images
                ? ([
                    [
                      "Scene settings",
                      Settings2,
                      () => setEditing(menu.item!.id as Id<"stages">),
                    ],
                  ] as const)
                : []),
              [
                "Rename",
                Pencil,
                () =>
                  menu.folder
                    ? renameFolder(menu.folder)
                    : menu.item && renameItem(menu.item),
              ],
              [
                menu.folder
                  ? "Delete folder"
                  : images
                    ? "Remove from library"
                    : "Delete scene",
                Trash2,
                () =>
                  menu.folder
                    ? deleteFolder(menu.folder)
                    : menu.item && deleteItem(menu.item),
              ],
            ] as const
          ).map(([label, Icon, run]) => {
            const locked =
              !menu.folder &&
              !images &&
              menu.item?.id === playerStageId &&
              Icon === Trash2;
            return (
              <button
                key={label}
                role="menuitem"
                disabled={locked}
                title={
                  locked
                    ? "Players are on this scene. Move them first"
                    : undefined
                }
                onClick={() => {
                  setMenu(null);
                  run();
                }}
                className={`flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] enabled:hover:bg-raised disabled:text-fg3/60 ${Icon === Trash2 ? "text-neg" : "text-fg"}`}
              >
                <Icon size={14} strokeWidth={1.5} />
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// This stage's play area, in squares.
function SizeForm({
  stageId,
  size,
  onError,
}: {
  stageId: Id<"stages">;
  size: { cols: number; rows: number };
  onError: (err: unknown) => void;
}) {
  const setSize = useMutation(api.stages.setSize);
  const [cols, setCols] = useState(size.cols);
  const [rows, setRows] = useState(size.rows);
  return (
    <form
      className="flex items-center gap-1 text-[12px] text-fg3"
      onSubmit={(e) => {
        e.preventDefault();
        void setSize({ stageId, cols, rows }).catch(onError);
      }}
    >
      <input
        type="number"
        min={5}
        max={200}
        value={cols}
        aria-label="Width in squares"
        onChange={(e) => setCols(Number(e.target.value))}
        className="h-7 w-14 px-1.5 text-center text-[13px]"
      />
      ×
      <input
        type="number"
        min={5}
        max={200}
        value={rows}
        aria-label="Height in squares"
        onChange={(e) => setRows(Number(e.target.value))}
        className="h-7 w-14 px-1.5 text-center text-[13px]"
      />
      {(cols !== size.cols || rows !== size.rows) && (
        <button
          type="submit"
          className="h-7 rounded-[6px] bg-raised px-2 text-[12px] text-fg hover:bg-line-strong"
        >
          Save size
        </button>
      )}
    </form>
  );
}

// One scene's settings, Roll20 page-settings style: name, folder, size, grid.
function SceneSettings({
  stage,
  size,
  folders,
  onError,
  onClose,
}: {
  stage: StageInfo;
  size: { cols: number; rows: number } | null; // effective size when it's the open scene
  folders: string[];
  onError: (err: unknown) => void;
  onClose: () => void;
}) {
  const update = useMutation(api.stages.update);
  const setSize = useMutation(api.stages.setSize);
  const start = size ?? {
    cols: stage.gridCells,
    rows: stage.gridRows ?? stage.gridCells,
  };
  const [name, setName] = useState(stage.name);
  const [folder, setFolder] = useState(stage.folder ?? "");
  const [cols, setCols] = useState(start.cols);
  const [rows, setRows] = useState(start.rows);
  const [gridLines, setGridLines] = useState(stage.gridLines);
  const [gridSnap, setGridSnap] = useState(stage.gridSnap);
  const save = async () => {
    await update({ stageId: stage._id, name, folder, gridLines, gridSnap });
    if (cols !== start.cols || rows !== start.rows)
      await setSize({ stageId: stage._id, cols, rows });
    onClose();
  };
  const check = (
    label: string,
    hint: string,
    on: boolean,
    set: (on: boolean) => void,
  ) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-raised">
      <input
        type="checkbox"
        role="switch"
        className="mt-0.5 size-4 accent-[var(--color-accent)]"
        checked={on}
        onChange={(e) => set(e.target.checked)}
      />
      <span>
        <span className="block text-[14px]">{label}</span>
        <span className="block text-[12px] text-fg3">{hint}</span>
      </span>
    </label>
  );
  // Its own overlay over the whole app, not squeezed inside the browser window.
  return createPortal(
    <div
      className="hud fixed inset-0 z-50 grid place-items-center bg-deep/60 p-4"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-label="Scene settings"
        className="flex max-h-full w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-[14px] border border-line bg-card p-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(onError);
        }}
      >
        <h2 className="text-[15px] font-medium">Scene settings</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input
              value={name}
              maxLength={40}
              required
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Folder">
            <input
              value={folder}
              maxLength={200}
              list="scene-folders"
              placeholder="None (Dungeon/Level 1 nests)"
              onChange={(e) => setFolder(e.target.value)}
            />
          </Field>
          <datalist id="scene-folders">
            {folders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <Field label="Width (squares)">
            <input
              type="number"
              min={5}
              max={200}
              value={cols}
              onChange={(e) => setCols(Number(e.target.value))}
            />
          </Field>
          <Field label="Height (squares)">
            <input
              type="number"
              min={5}
              max={200}
              value={rows}
              onChange={(e) => setRows(Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="-mx-2 flex flex-col">
          {check(
            "Grid lines",
            "Show the square grid over the map, for everyone",
            gridLines,
            setGridLines,
          )}
          {check(
            "Snap tokens to the grid",
            "Off: tokens move freely instead of square by square",
            gridSnap,
            setGridSnap,
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" variant="primary">
            Save
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
