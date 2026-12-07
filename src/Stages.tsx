import { useMutation } from "convex/react";
import { Plus, Trash2, Users, UsersRound } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";

type StageInfo = { _id: Id<"stages">; name: string };

// DM's stage switcher. Clicking a stage only changes what the DM sees; players stay on the
// stage marked with the people icon until the DM moves them. Double-click a name to rename.
export function StageBar({
  campaignId,
  stages,
  current,
  playerStageId,
  onPick,
}: {
  campaignId: Id<"campaigns">;
  stages: StageInfo[];
  current: Id<"stages">;
  playerStageId: Id<"stages"> | null;
  onPick: (id: Id<"stages"> | null) => void;
}) {
  const create = useMutation(api.stages.create);
  const rename = useMutation(api.stages.rename);
  const remove = useMutation(api.stages.remove);
  const movePlayers = useMutation(api.stages.setPlayerStage);
  const fail = (err: unknown) => alert(errorText(err));
  const iconBtn =
    "grid size-6 shrink-0 place-items-center rounded-[6px] text-fg3 hover:bg-card hover:text-fg";

  return (
    <nav
      aria-label="Stages"
      className="hud absolute bottom-3 left-1/2 z-20 flex max-w-[min(70%,720px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-[12px] border border-line bg-card/90 p-1 backdrop-blur-sm"
    >
      {stages.map((s) => {
        const active = s._id === current;
        const players = s._id === playerStageId;
        return (
          <div
            key={s._id}
            className={`flex h-8 shrink-0 items-center gap-0.5 rounded-[8px] pr-1 pl-2.5 text-[13px] ${active ? "bg-raised text-fg" : "text-fg2 hover:bg-raised hover:text-fg"}`}
          >
            <button
              aria-current={active ? "page" : undefined}
              title={
                players
                  ? "Players are on this stage. Double-click to rename"
                  : "Double-click to rename"
              }
              onClick={() => onPick(s._id)}
              onDoubleClick={() => {
                const name = prompt("Rename stage", s.name);
                if (name?.trim()) rename({ stageId: s._id, name }).catch(fail);
              }}
              className="flex items-center gap-1.5 whitespace-nowrap"
            >
              {players && (
                <Users
                  size={13}
                  strokeWidth={1.75}
                  className="text-accent"
                  aria-label="Players here"
                />
              )}
              {s.name}
            </button>
            {active && !players && (
              <>
                <button
                  title="Move players to this stage"
                  className={iconBtn}
                  onClick={() => void movePlayers({ stageId: s._id }).catch(fail)}
                >
                  <UsersRound size={14} strokeWidth={1.5} />
                </button>
                <button
                  title="Delete this stage and everything on it"
                  className={`${iconBtn} hover:text-neg`}
                  onClick={() => {
                    if (confirm(`Delete "${s.name}" and everything on it?`))
                      remove({ stageId: s._id }).then(() => onPick(null), fail);
                  }}
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                </button>
              </>
            )}
          </div>
        );
      })}
      <button
        title="New stage"
        aria-label="New stage"
        className="grid size-8 shrink-0 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
        onClick={() => void create({ campaignId, name: "" }).then(onPick, fail)}
      >
        <Plus size={16} strokeWidth={1.5} />
      </button>
    </nav>
  );
}
