import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import {
  Bookmark,
  Folder,
  FolderInput,
  FolderPlus,
  Map as MapIcon,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";

type StageInfo = {
  _id: Id<"stages">;
  name: string;
  folder: string | null;
  thumb: string | null;
};
type Player = {
  userId: Id<"users">;
  name: string;
  color: string;
  role: string;
};
const STAGE_DRAG = "application/x-d20-stage";

// DM's stage browser, Roll20-pages style: folders on the left, stage cards with map thumbnails,
// and the players' bookmark top right. Opening a stage only changes what the DM sees.
export function StageBrowser({
  campaignId,
  stages,
  current,
  playerStageId,
  members,
  onPick,
  onClose,
}: {
  campaignId: Id<"campaigns">;
  stages: StageInfo[];
  current: Id<"stages">;
  playerStageId: Id<"stages"> | null;
  members: Player[];
  onPick: (id: Id<"stages"> | null) => void;
  onClose: () => void;
}) {
  const create = useMutation(api.stages.create);
  const update = useMutation(api.stages.update);
  const remove = useMutation(api.stages.remove);
  const movePlayers = useMutation(api.stages.setPlayerStage);
  const [folder, setFolder] = useState<string | null>(null); // null = All
  const [query, setQuery] = useState("");
  const [dropOn, setDropOn] = useState<string | null>(null);
  const fail = (err: unknown) => alert(errorText(err));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const folders = [
    ...new Set(stages.map((s) => s.folder).filter((f): f is string => !!f)),
  ].sort();
  const count = (f: string) => stages.filter((s) => s.folder === f).length;
  const q = query.trim().toLowerCase();
  // Search looks everywhere; "All" shows loose stages plus folder cards; a folder shows its stages.
  const shown = q
    ? stages.filter((s) => s.name.toLowerCase().includes(q))
    : stages.filter((s) => s.folder === folder);
  const folderCards = !q && folder === null ? folders : [];
  const currentStage = stages.find((s) => s._id === current);
  const players = members.filter((m) => m.role !== "dm");

  const open = (id: Id<"stages">) => {
    onPick(id);
    onClose();
  };
  // Drop a dragged stage card on a folder ("" = out of folders).
  const dropProps = (target: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(STAGE_DRAG)) return;
      e.preventDefault();
      setDropOn(target);
    },
    onDragLeave: () => setDropOn(null),
    onDrop: (e: React.DragEvent) => {
      setDropOn(null);
      const id = e.dataTransfer.getData(STAGE_DRAG) as Id<"stages">;
      if (id) void update({ stageId: id, folder: target }).catch(fail);
    },
  });
  const dropRing = (target: string) =>
    dropOn === target ? "ring-2 ring-accent" : "";
  const iconBtn =
    "grid size-7 place-items-center rounded-[6px] bg-deep/80 text-fg2 backdrop-blur-sm hover:text-fg";

  return (
    <div
      role="dialog"
      aria-label="Stages"
      className="hud absolute inset-x-3 top-3 z-40 flex max-h-[78%] flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[0_12px_32px_rgba(0,0,0,0.5)] motion-safe:animate-[rise_200ms_var(--ease-out)]"
      onPointerDown={(e) => e.stopPropagation()}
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
        <span className="flex-1" />
        <label
          className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-raised pr-1 pl-2.5 text-[13px]"
          title="The stage every player sees"
        >
          <Bookmark
            size={15}
            strokeWidth={1.75}
            className="text-accent"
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
          title="New folder (starts with one new stage)"
          aria-label="New folder"
          className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-deep hover:opacity-90"
          onClick={() => {
            const name = prompt("Folder name")?.trim();
            if (name)
              void create({ campaignId, name: "", folder: name })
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
            placeholder="Search stages"
            className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] outline-none"
          />
        </label>
        <button
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-accent px-3 text-[14px] font-medium text-deep hover:opacity-90"
          onClick={() =>
            void create({
              campaignId,
              name: "",
              folder: folder ?? undefined,
            }).then(open, fail)
          }
        >
          <Plus size={16} strokeWidth={2} />
          Create stage
        </button>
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
              {...dropProps(f)}
              className={`flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[13px] ${folder === f && !q ? "bg-raised text-fg" : "text-fg2 hover:bg-raised"} ${dropRing(f)}`}
            >
              <Folder
                size={14}
                strokeWidth={1.5}
                className="shrink-0 text-accent"
              />
              <span className="min-w-0 flex-1 truncate">{f}</span>
              <span className="rounded-[4px] bg-deep px-1.5 text-[11px] text-fg3 tabular-nums">
                {count(f)}
              </span>
            </button>
          ))}
        </aside>

        <main className="overflow-y-auto p-4">
          <p className="pb-3 text-[13px] text-fg2">
            {q ? `Stages matching “${query.trim()}”` : (folder ?? "All stages")}
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3">
            {folderCards.map((f) => (
              <button
                key={`folder-${f}`}
                onClick={() => setFolder(f)}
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
                <span className="truncate px-0.5 text-[13px]">{f}</span>
              </button>
            ))}
            {shown.map((s) => {
              const isCurrent = s._id === current;
              const players = s._id === playerStageId;
              return (
                <div
                  key={s._id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(STAGE_DRAG, s._id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className={`group relative flex flex-col gap-1.5 rounded-[10px] border p-1.5 ${isCurrent ? "border-accent bg-raised" : "border-line hover:bg-raised"}`}
                >
                  <button
                    onClick={() => open(s._id)}
                    className="flex flex-col gap-1.5 text-left"
                    title={`Open ${s.name}`}
                  >
                    <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[6px] bg-deep">
                      {s.thumb ? (
                        <img
                          src={s.thumb}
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
                      {s.name}
                    </span>
                  </button>
                  {players && (
                    <span
                      title="Players are here"
                      className="absolute top-0.5 left-2.5 text-accent drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                    >
                      <Bookmark
                        size={18}
                        strokeWidth={1.75}
                        fill="currentColor"
                      />
                    </span>
                  )}
                  <span className="absolute top-2.5 right-2.5 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    {!players && (
                      <button
                        title="Move players here"
                        className={iconBtn}
                        onClick={() =>
                          void movePlayers({ stageId: s._id }).catch(fail)
                        }
                      >
                        <Bookmark size={14} strokeWidth={1.75} />
                      </button>
                    )}
                    <button
                      title="Rename"
                      className={iconBtn}
                      onClick={() => {
                        const name = prompt("Stage name", s.name);
                        if (name?.trim())
                          void update({ stageId: s._id, name }).catch(fail);
                      }}
                    >
                      <Pencil size={14} strokeWidth={1.5} />
                    </button>
                    <button
                      title="Move to folder (or drag the card onto a folder)"
                      className={iconBtn}
                      onClick={() => {
                        const to = prompt(
                          "Folder (leave empty for none)",
                          s.folder ?? "",
                        );
                        if (to !== null)
                          void update({ stageId: s._id, folder: to }).catch(
                            fail,
                          );
                      }}
                    >
                      <FolderInput size={14} strokeWidth={1.5} />
                    </button>
                    {!players && (
                      <button
                        title="Delete stage and everything on it"
                        className={`${iconBtn} hover:text-neg`}
                        onClick={() => {
                          if (
                            confirm(`Delete "${s.name}" and everything on it?`)
                          )
                            void remove({ stageId: s._id })
                              .then(() => isCurrent && onPick(null))
                              .catch(fail);
                        }}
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
              {q ? "No stages match" : "No stages here yet"}
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
