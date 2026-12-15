import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  ImageUp,
  Maximize,
  Minus,
  Plus,
  MessageSquare,
  Users,
  Settings as SettingsIcon,
  PanelRightClose,
  PanelRightOpen,
  ChevronLeft,
  ChevronRight,
  UserX,
  MousePointer2,
  Hand,
  Ruler,
  Brush,
  Map as MapIcon,
  Shield,
  CloudFog,
  FolderOpen,
  Type,
  WandSparkles,
  ListOrdered,
  ScrollText,
  BookOpen,
  Crown,
  Package,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Chat } from "./Chat";
import { Sheet } from "./Sheet";
import { SpellSearch } from "./SpellSearch";
import { Catalog } from "./CatalogPanel";
import { DiceRoller } from "./DiceRoller";
import { DiceTray } from "./Dice";
import { useRollQueue } from "./rolls";
import usePresence from "@convex-dev/presence/react";
import { Button, D20Icon } from "./ui";
import { errorText } from "./errors";
import { Characters } from "./Characters";
import { SettingsPanel } from "./SettingsPanel";
import { setSettings, useSettings } from "./settings";
import { MeasurePanel } from "./MeasureTool";
import { DrawPanel } from "./DrawTool";
import { ColorPicker } from "./ColorPicker";
import { TextPanel } from "./TextTool";
import { TurnOrder } from "./TurnOrder";
import { EffectsPanel } from "./Effects";
import { StageBrowser, type BrowserTab } from "./Stages";
import { FogPanel } from "./FogTool";
import {
  CELL,
  useCampaign,
  type Campaign,
  type Stage,
  type Tool,
  type Layer,
  boardSize,
  zoomAt,
} from "./grid";
import { Board } from "./Board";

// Like useState, but kept in this browser (per key) so a refresh comes back to the same spot.
// Storage can be blocked; then it behaves like plain useState.
function useSaved<T>(key: string, initial: T, valid: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      return valid(v) ? (v as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    // Debounced: panning changes the view every frame.
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* storage blocked: nothing to keep */
      }
    }, 300);
    return () => clearTimeout(t);
  }, [key, value]);
  return [value, setValue] as const;
}

export function Table({
  campaignId,
  onLeave,
}: {
  campaignId: Id<"campaigns">;
  onLeave: () => void;
}) {
  const campaign = useCampaign(campaignId);
  // The DM can look at any stage; players always see the one the DM bookmarked for them.
  // A stage that no longer exists falls back in pickStage.
  const [stagePick, setStagePick] = useSaved<Id<"stages"> | null>(
    `d20campaign.stage.${campaignId}`,
    null,
    (v) => typeof v === "string",
  );
  const [browser, setBrowser] = useState<BrowserTab | null>(null);
  const [readyStage, setReadyStage] = useState<Id<"stages"> | null>(null);
  // The board on screen lags the chosen stage so the old one can fade out first.
  const [shownId, setShownId] = useState<Id<"stages"> | null>(null);
  const targetId = (campaign && pickStage(campaign, stagePick)?._id) ?? null;
  useEffect(() => {
    if (targetId === shownId) return;
    const t = setTimeout(() => setShownId(targetId), shownId ? 300 : 0); // 300 ms = the veil's fade-in
    return () => clearTimeout(t);
  }, [targetId, shownId]);
  const shown = campaign?.stages.find((s) => s._id === shownId);
  const covered =
    targetId !== shownId || (shownId !== null && readyStage !== shownId);
  // DM: fetch every stage's map picture in the background so switching stages is quick.
  const thumbs =
    campaign?.me.role === "dm"
      ? campaign.stages.map((s) => s.thumb).join("|")
      : "";
  useEffect(() => {
    for (const url of thumbs.split("|")) if (url) new Image().src = url;
  }, [thumbs]);
  const addImage = useMutation(api.images.add);
  const addToken = useMutation(api.tokens.add);
  const turnList = useQuery(api.turns.list, { campaignId }); // null while the window is closed
  const setTurnsOpen = useMutation(api.turns.setOpen);
  const stage = campaign && pickStage(campaign, stagePick);
  const stageId = stage?._id;
  // The DM's view is their own: pin it to whatever stage they're on (also after that stage
  // is deleted), so moving the players' bookmark later doesn't drag the DM along.
  if (campaign?.me.role === "dm" && stageId && stagePick !== stageId)
    setStagePick(stageId);
  const images = useQuery(api.images.list, stageId ? { stageId } : "skip");
  const rolls = useRollQueue(campaignId);
  // Heartbeats keep me listed as online; the server uses my account, not this "me".
  const presence = usePresence(api.presence, campaignId, "me");
  const online =
    presence && new Set(presence.filter((p) => p.online).map((p) => p.userId));
  const [panel, setPanel] = useState<
    | "dice"
    | "spells"
    | "catalog"
    | "measure"
    | "draw"
    | "text"
    | "fx"
    | "fog"
    | null
  >(null);
  // Token picked in the turn order: the board rings it (and brings it into view).
  const [find, setFind] = useState<{ id: Id<"tokens">; at: number } | null>(
    null,
  );
  const [view, setView] = useSaved(
    `d20campaign.view.${campaignId}`,
    { x: 48, y: 48, s: 0.8 },
    (v) =>
      !!v &&
      ["x", "y", "s"].every((k) =>
        Number.isFinite((v as Record<string, unknown>)[k]),
      ) &&
      (v as { s: number }).s > 0,
  );
  const [side, setSide] = useState<
    "chat" | "characters" | "sheet" | "settings"
  >("chat");
  const [tool, setTool] = useState<Tool>("select");
  // DM's working layer. Players always work on the token layer.
  const [layerPick, setLayer] = useState<Layer>("tokens");
  // Cmd (Mac) / Ctrl (Windows) shortcuts for the tools. Ignored while typing.
  // shortcut: browsers keep Cmd+T (new tab) and Cmd+M (minimise) for themselves on some systems.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (
        el.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
      )
        return;
      const next = (
        { v: "select", p: "pan", f: "draw", t: "text", m: "measure" } as const
      )[e.key.toLowerCase() as "v"];
      if (!next) return;
      e.preventDefault();
      setTool(next);
      setBrowser(null);
      if (next === "select" || next === "pan") setPanel(null);
      else {
        if (next !== "measure") setLayer((l) => (l === "map" ? "tokens" : l));
        setPanel(next);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const mapArea = useRef<HTMLDivElement>(null);
  const { sideWidth, sideCollapsed } = useSettings();
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  // Phones: the sidebar tab toggles on a tap and follows the finger on a drag;
  // past halfway on release it closes, otherwise it opens.
  const [pull, setPull] = useState<number | null>(null);
  const pullSide = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const w = innerWidth;
    const start = sideCollapsed ? w : 0;
    let at: number | null = null;
    const move = (m: PointerEvent) => {
      const x = start + m.clientX - e.clientX;
      if (at !== null || Math.abs(x - start) > 6)
        setPull((at = Math.min(w, Math.max(0, x))));
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      setPull(null);
      setSettings({ sideCollapsed: at === null ? !sideCollapsed : at > w / 2 });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  // Drag the sidebar's left edge to resize it; saved once on release.
  const resizeSide = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const clamp = (w: number) =>
      Math.round(Math.min(Math.max(260, w), Math.min(720, innerWidth - 360)));
    let w = sideWidth;
    const move = (m: PointerEvent) =>
      setDragWidth((w = clamp(sideWidth - (m.clientX - startX))));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      setSettings({ sideWidth: w });
      setDragWidth(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  if (campaign === undefined)
    return (
      <div className="grid h-dvh place-items-center text-fg3">
        Loading table
      </div>
    );
  const isDm = campaign.me.role === "dm";
  const layer: Layer = isDm ? layerPick : "tokens";
  const switchLayer = (next: Layer) => {
    setLayer(next);
    if (next !== "gm" && tool === "fog") setTool("select");
    if (next !== "gm" && panel === "fog") setPanel(null);
    if (next === "map") {
      if (tool === "draw" || tool === "text") setTool("select");
      if (panel === "draw" || panel === "text") setPanel(null);
    }
  };
  // Puts a library picture on a stage: big maps fill the board width from its top-left,
  // small pieces land in the middle of what the DM is looking at.
  const placePicture = (
    on: Stage,
    libraryId: Id<"library">,
    pw: number,
    ph: number,
  ) => {
    const { cols } = boardSize(on, images);
    const r = mapArea.current!.getBoundingClientRect();
    const cx = (r.width / 2 - view.x) / view.s;
    const cy = (r.height / 2 - view.y) / view.s;
    const w = Math.min(pw, cols * CELL);
    const h = (w * ph) / pw;
    const full = pw >= cols * CELL;
    const x = full ? 0 : Math.max(0, Math.round((cx - w / 2) / CELL) * CELL);
    const y = full ? 0 : Math.max(0, Math.round((cy - h / 2) / CELL) * CELL);
    return addImage({ stageId: on._id, libraryId, x, y, w, h });
  };
  // A character's token in the middle of the view (the tap alternative to dragging it in).
  const placeCharacter = (characterId: Id<"characters">) => {
    const r = mapArea.current!.getBoundingClientRect();
    if (layer === "map") switchLayer("tokens");
    return addToken({
      stageId: stage!._id,
      name: "",
      characterId,
      x: Math.max(0, Math.floor((r.width / 2 - view.x) / view.s / CELL)),
      y: Math.max(0, Math.floor((r.height / 2 - view.y) / view.s / CELL)),
      hidden: layer === "gm",
    });
  };
  // Zoom and centre so the whole play area is in view.
  const fit = () => {
    const r = mapArea.current!.getBoundingClientRect();
    if (!stage) return;
    const { cols, rows } = boardSize(stage, images);
    const s = Math.min(
      3,
      Math.max(
        0.02,
        Math.min(
          (r.width - 96) / (cols * CELL),
          (r.height - 96) / (rows * CELL),
        ),
      ),
    );
    setView({
      s,
      x: (r.width - cols * CELL * s) / 2,
      y: (r.height - rows * CELL * s) / 2,
    });
  };

  return (
    <div
      className="grid h-dvh grid-cols-[calc(48px*var(--hud))_1fr] grid-rows-1 overflow-hidden md:grid-cols-[calc(48px*var(--hud))_1fr_var(--side)]"
      style={
        {
          "--side": sideCollapsed ? "48px" : `${dragWidth ?? sideWidth}px`,
        } as React.CSSProperties
      }
    >
      <nav
        className="hud flex min-h-0 flex-col items-center gap-1 overflow-y-auto border-r border-line bg-deep py-2"
        aria-label="Tools"
      >
        <RailButton label="Back to campaigns" onClick={onLeave}>
          <ArrowLeft size={18} strokeWidth={1.5} />
        </RailButton>
        <div className="my-2 h-px w-6 shrink-0 bg-line" />
        <RailButton
          label="Select (drag a box to pick several tokens)"
          active={tool === "select"}
          onClick={() => {
            setTool("select");
            // Picking Select or Pan closes any open window.
            setPanel(null);
            setBrowser(null);
          }}
        >
          <MousePointer2 size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Pan the map (or hold Space, or drag with the right mouse button)"
          active={tool === "pan"}
          onClick={() => {
            setTool("pan");
            setPanel(null);
            setBrowser(null);
          }}
        >
          <Hand size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Measure (lines, squares, circles, cones)"
          active={tool === "measure"}
          onClick={() => {
            setTool("measure");
            setPanel(panel === "measure" ? null : "measure");
          }}
        >
          <Ruler size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Draw on the map"
          active={tool === "draw"}
          onClick={() => {
            // Clicking the active tool again turns it off, not just its window.
            if (tool === "draw") {
              setTool("select");
              if (panel === "draw") setPanel(null);
              return;
            }
            if (layer === "map") setLayer("tokens");
            setTool("draw");
            setPanel("draw");
          }}
        >
          <Brush size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Write text on the map"
          active={tool === "text"}
          onClick={() => {
            if (tool === "text") {
              setTool("select");
              if (panel === "text") setPanel(null);
              return;
            }
            if (layer === "map") setLayer("tokens");
            setTool("text");
            setPanel("text");
          }}
        >
          <Type size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Effects: breath, beam, rocket, burn, glow"
          active={tool === "fx"}
          onClick={() => {
            if (tool === "fx") {
              setTool("select");
              if (panel === "fx") setPanel(null);
              return;
            }
            setTool("fx");
            setPanel("fx");
          }}
        >
          <WandSparkles size={18} strokeWidth={1.5} />
        </RailButton>
        {isDm && (
          <RailButton
            label="Fog of war (GM layer)"
            active={tool === "fog"}
            onClick={() => {
              if (tool === "fog") {
                setTool("select");
                if (panel === "fog") setPanel(null);
                return;
              }
              setLayer("gm");
              setTool("fog");
              setPanel("fog");
            }}
          >
            <CloudFog size={18} strokeWidth={1.5} />
          </RailButton>
        )}
        <div className="my-2 h-px w-6 shrink-0 bg-line" />
        <RailButton
          label="Dice roller"
          active={panel === "dice"}
          onClick={() => setPanel(panel === "dice" ? null : "dice")}
        >
          <D20Icon />
        </RailButton>
        <RailButton
          label="Spells: search the free 2024 rules"
          active={panel === "spells"}
          onClick={() => setPanel(panel === "spells" ? null : "spells")}
        >
          <BookOpen size={18} strokeWidth={1.5} />
        </RailButton>
        <RailButton
          label="Catalog: weapons, armor, gear and magic items"
          active={panel === "catalog"}
          onClick={() => setPanel(panel === "catalog" ? null : "catalog")}
        >
          <Package size={18} strokeWidth={1.5} />
        </RailButton>
        {isDm && (
          <RailButton
            label="Turn order: show or hide it for everyone"
            active={!!turnList}
            onClick={() =>
              void setTurnsOpen({ campaignId, open: !turnList }).catch((e) =>
                alert(errorText(e)),
              )
            }
          >
            <ListOrdered size={18} strokeWidth={1.5} />
          </RailButton>
        )}
        {isDm && (
          <RailButton
            label="Scenes and images: browse, organise in folders, upload, move the players"
            active={browser !== null}
            onClick={() => setBrowser(browser ? null : "stages")}
          >
            <FolderOpen size={18} strokeWidth={1.5} />
          </RailButton>
        )}
        {isDm && (
          <div className="mt-auto flex shrink-0 flex-col items-center gap-1 pt-2">
            <div className="mb-1 h-px w-6 bg-line" />
            <div
              className="flex flex-col items-center gap-1"
              role="radiogroup"
              aria-label="Layer"
            >
              {(
                [
                  ["tokens", "Token", Users, "Token layer: what players see"],
                  [
                    "gm",
                    "GM",
                    Shield,
                    "GM layer: tokens, images and drawings only you can see",
                  ],
                  [
                    "map",
                    "Map",
                    MapIcon,
                    "Map layer: images and map-layer tokens (below the grid)",
                  ],
                ] as const
              ).map(([id, label, Icon, hint]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={layer === id}
                  title={hint}
                  onClick={() => switchLayer(id)}
                  className={`flex w-9 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[8px] py-1.5 transition-colors ${layer === id ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`}
                >
                  <Icon
                    size={15}
                    strokeWidth={1.5}
                    className={layer === id ? "text-accent" : ""}
                  />
                  <span className="text-[9px] leading-none font-medium">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="@container relative min-h-0" ref={mapArea}>
        {!stage && (
          <p className="absolute inset-0 grid place-items-center text-fg3">
            {isDm
              ? "No scenes yet. Open the folder to make one"
              : "Waiting for the DM to open a scene"}
          </p>
        )}
        {isDm && browser && (
          <StageBrowser
            campaignId={campaignId}
            stages={campaign.stages}
            current={stage?._id ?? null}
            playerStageId={campaign.playerStageId}
            members={campaign.members}
            tab={browser}
            size={stage ? boardSize(stage, images) : null}
            onTab={setBrowser}
            onPick={setStagePick}
            onPlace={async (libraryId, pw, ph) => {
              if (!stage) throw new Error("Make a scene first");
              await placePicture(stage, libraryId, pw, ph);
              switchLayer("map");
            }}
            onClose={() => setBrowser(null)}
          />
        )}
        {shown && (
          // Keyed by stage: switching remounts the board.
          <div key={shown._id} className="absolute inset-0">
            <Board
              campaignId={campaignId}
              stage={shown}
              campaign={campaign}
              view={view}
              setView={setView}
              tool={tool}
              layer={layer}
              onSwitchLayer={switchLayer}
              find={find}
              onReady={() => setReadyStage(shown._id)}
            />
          </div>
        )}
        {/* Stage switch: fades over the old board, holds while the new one loads, fades away. */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 z-[25] bg-page transition-opacity ease-out ${covered ? "opacity-100 duration-300" : "opacity-0 duration-700"}`}
        />
        <DiceTray message={rolls.current} onDone={rolls.done} />
        {isDm && images?.length === 0 && panel === null && !browser && (
          <Button
            className="hud absolute top-3 left-3"
            onClick={() => setBrowser("images")}
          >
            <ImageUp size={16} strokeWidth={1.5} />
            Add images
          </Button>
        )}
        {panel === "draw" && stage && (
          <Popover onClose={() => setPanel(null)}>
            <DrawPanel stageId={stage._id} isDm={isDm} onGm={layer === "gm"} />
          </Popover>
        )}
        {panel === "fx" && (
          <Popover onClose={() => setPanel(null)} className="w-80">
            <EffectsPanel
              stageId={stageId}
              meId={campaign.me.userId}
              isDm={isDm}
            />
          </Popover>
        )}
        {panel === "text" && (
          <Popover onClose={() => setPanel(null)} className="w-auto">
            <TextPanel isDm={isDm} onGm={layer === "gm"} />
          </Popover>
        )}
        {panel === "fog" && stage && (
          <Popover onClose={() => setPanel(null)}>
            <FogPanel stageId={stage._id} on={stage.fog} />
          </Popover>
        )}
        {panel === "measure" && (
          <Popover onClose={() => setPanel(null)}>
            <MeasurePanel />
          </Popover>
        )}
        {panel === "dice" && (
          <Popover onClose={() => setPanel(null)}>
            <DiceRoller campaignId={campaignId} isDm={isDm} />
          </Popover>
        )}
        {panel === "spells" && (
          <Popover onClose={() => setPanel(null)} className="w-80">
            <SpellSearch campaignId={campaignId} />
          </Popover>
        )}
        {panel === "catalog" && (
          <Catalog campaignId={campaignId} onClose={() => setPanel(null)} />
        )}
        <TurnOrder
          campaignId={campaignId}
          isDm={isDm}
          onFind={(id) => setFind({ id, at: Date.now() })}
        />
        <div className="hud absolute top-3 right-3 flex flex-col overflow-hidden rounded-[10px] @max-5xl:top-[4.5rem] border border-line bg-card/90 backdrop-blur-sm">
          <ZoomButton
            label="Zoom in"
            onClick={() => setView((v) => zoomAt(v, 1.25))}
          >
            <Plus size={16} strokeWidth={1.5} />
          </ZoomButton>
          <span className="py-1 text-center text-[11px] text-fg3 tabular-nums">
            {Math.round(view.s * 100)}%
          </span>
          <ZoomButton
            label="Zoom out"
            onClick={() => setView((v) => zoomAt(v, 0.8))}
          >
            <Minus size={16} strokeWidth={1.5} />
          </ZoomButton>
          <ZoomButton label="Fit board" onClick={fit}>
            <Maximize size={16} strokeWidth={1.5} />
          </ZoomButton>
        </div>
        <PlayerPills
          campaignId={campaignId}
          members={campaign.members}
          isDm={isDm}
          meId={campaign.me.userId}
          online={online}
        />
      </div>

      {/* Phones: a full-screen panel that slides in from the right; its tab is tapped or dragged. */}
      <aside
        className={`hud flex min-h-0 flex-col bg-deep max-md:fixed max-md:inset-0 max-md:z-50 max-md:transition-transform max-md:duration-300 max-md:ease-[var(--ease-out)] md:relative md:border-l md:border-line ${sideCollapsed ? "max-md:translate-x-full" : ""}`}
        style={
          pull === null
            ? undefined
            : { translate: `${pull}px 0`, transition: "none" }
        }
      >
        <button
          aria-label={sideCollapsed ? "Show sidebar" : "Hide sidebar"}
          title={sideCollapsed ? "Show sidebar" : "Hide sidebar"}
          onPointerDown={pullSide}
          className={`absolute top-1/2 right-full -mt-7 grid h-14 w-6 touch-none place-items-center rounded-l-[10px] border border-r-0 border-line bg-card text-fg3 shadow-[0_4px_12px_rgba(0,0,0,0.35)] transition-transform duration-300 ease-[var(--ease-out)] md:hidden ${sideCollapsed ? "" : "translate-x-full rounded-l-none rounded-r-[10px] border-r border-l-0"}`}
        >
          {sideCollapsed ? (
            <ChevronLeft size={16} strokeWidth={1.75} />
          ) : (
            <ChevronRight size={16} strokeWidth={1.75} />
          )}
        </button>
        {!sideCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            onPointerDown={resizeSide}
            className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize transition-colors hover:bg-accent/40 md:block"
          />
        )}
        {sideCollapsed && (
          <button
            aria-label="Show sidebar"
            title="Show sidebar"
            onClick={() => setSettings({ sideCollapsed: false })}
            className="hidden h-14 w-full items-center justify-center text-fg2 transition-colors hover:bg-raised hover:text-fg md:flex"
          >
            <PanelRightOpen size={18} strokeWidth={1.5} />
          </button>
        )}
        <div
          className={sideCollapsed ? "contents md:hidden" : "contents"}
          inert={sideCollapsed}
        >
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
            <h1 className="flex-1 truncate font-medium">{campaign.name}</h1>
            {campaign.me.isAdmin && (
              <span
                title="Master of Masters"
                aria-label="Master of Masters"
                className="shrink-0 text-accent"
              >
                <Crown size={14} strokeWidth={1.75} />
              </span>
            )}
            {campaign.joinCode && <JoinCode code={campaign.joinCode} />}
            <button
              aria-label="Minimise sidebar"
              title="Minimise sidebar"
              onClick={() => setSettings({ sideCollapsed: true })}
              className="grid size-8 place-items-center rounded-[8px] text-fg3 transition-colors hover:bg-raised hover:text-fg"
            >
              <PanelRightClose size={18} strokeWidth={1.5} />
            </button>
          </header>
          <div
            className="grid shrink-0 grid-cols-4 gap-1 border-b border-line p-2"
            role="tablist"
            aria-label="Sidebar"
          >
            {(
              [
                ["chat", "Chat", MessageSquare],
                ["characters", "Characters", Users],
                ["sheet", "Zheet", ScrollText],
                ["settings", "Settings", SettingsIcon],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={side === id}
                onClick={() => setSide(id)}
                className={`flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-[8px] px-1 text-[13px] transition-colors ${side === id ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:text-fg"}`}
              >
                <Icon size={16} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          {/* Chat stays mounted so a half-typed message survives switching tabs. */}
          <div className={side === "chat" ? "contents" : "hidden"}>
            <Chat campaignId={campaignId} hidden={rolls.hidden} />
          </div>
          {side === "characters" && (
            <Characters
              campaignId={campaignId}
              isDm={isDm}
              members={campaign.members}
              meId={campaign.me.userId}
              onPlace={stage ? placeCharacter : undefined}
            />
          )}
          {side === "sheet" && (
            <Sheet
              campaignId={campaignId}
              isDm={isDm}
              members={campaign.members}
            />
          )}
          {side === "settings" && (
            <SettingsPanel
              campaign={{ id: campaignId, name: campaign.name, isDm }}
              onDeleted={onLeave}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

function pickStage(
  campaign: Campaign,
  pick: Id<"stages"> | null,
): Stage | undefined {
  const find = (id: Id<"stages"> | null) =>
    campaign.stages.find((s) => s._id === id);
  return (
    (campaign.me.role === "dm" ? find(pick) : undefined) ??
    find(campaign.playerStageId) ??
    campaign.stages[0]
  );
}

function Popover({
  children,
  onClose,
  className = "w-72",
}: {
  children: React.ReactNode;
  onClose: () => void;
  className?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className={`hud absolute top-3 left-3 z-[45] ${className} rounded-[14px] border border-line bg-card p-4 shadow-[0_8px_24px_rgba(0,0,0,0.4)] motion-safe:animate-[rise_200ms_var(--ease-out)]`}
    >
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
      className={`grid size-9 shrink-0 place-items-center rounded-[8px] transition-colors ${active ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`}
    >
      {children}
    </button>
  );
}

// Bottom-left list of who's at the table. The DM clicks a player to reveal a Kick button.
function PlayerPills({
  campaignId,
  members,
  isDm,
  meId,
  online,
}: {
  campaignId: Id<"campaigns">;
  members: Campaign["members"];
  isDm: boolean;
  meId: Id<"users">;
  online: Set<string> | undefined; // undefined while loading: show everyone as online
}) {
  const kick = useMutation(api.campaigns.kick);
  const setColor = useMutation(api.campaigns.setColor);
  const [open, setOpen] = useState<Id<"users"> | null>(null);
  // Clicking my own name goes straight to the picker; the DM picks Colour or Kick for others.
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Phones (or Settings → Compact player list) show one summary pill; tapping it lists everyone.
  const [roster, setRoster] = useState(false);
  const { compactPlayers } = useSettings();
  useEffect(() => {
    if (!open && !roster) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !(e.target as HTMLElement).closest("[data-pill]")
      ) {
        setOpen(null);
        setRoster(false);
      }
    };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
    };
  }, [open, roster]);

  const pill =
    "flex h-8 items-center gap-2 rounded-[8px] border border-line bg-card/90 px-3 text-[13px] backdrop-blur-sm";
  const isAway = (m: (typeof members)[number]) =>
    online !== undefined && !online.has(m.userId);
  const here = members.filter((m) => !isAway(m)).length;
  return (
    <div className="hud absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-col items-start gap-1">
      <ul
        className={`flex flex-wrap gap-1 ${
          compactPlayers
            ? `flex-col items-start ${roster ? "motion-safe:animate-[rise_160ms_var(--ease-out)]" : "hidden"}`
            : `max-md:flex-col max-md:items-start ${roster ? "max-md:motion-safe:animate-[rise_160ms_var(--ease-out)]" : "max-md:hidden"}`
        }`}
      >
        {members.map((m) => {
          const canKick = isDm && m.role !== "dm";
          const mine = m.userId === meId;
          const away = isAway(m);
          const status =
            online === undefined ? undefined : away ? "Offline" : "Online";
          const body = (
            <>
              {/* Solid dot = online; hollow dot and dimmed name = offline. */}
              <span
                className="size-2 rounded-full border-2"
                style={{
                  borderColor: m.color,
                  background: away ? "transparent" : m.color,
                }}
              />
              <span className={away ? "text-fg3" : ""}>{m.name}</span>
              {away && <span className="sr-only">(offline)</span>}
              {m.role === "dm" && (
                <span className="text-[12px] text-fg3">DM</span>
              )}
            </>
          );
          return (
            <li key={m.userId} className="relative" data-pill>
              {canKick || mine ? (
                <button
                  className={`${pill} transition-colors hover:border-line-strong ${open === m.userId ? "border-line-strong" : ""}`}
                  aria-expanded={open === m.userId}
                  title={mine ? "Change your colour" : status}
                  onClick={() => {
                    setError(null);
                    setPicking(mine);
                    setOpen(open === m.userId ? null : m.userId);
                  }}
                >
                  {body}
                </button>
              ) : (
                <span className={pill} title={status}>
                  {body}
                </span>
              )}
              {open === m.userId && (
                <div className="absolute bottom-full left-0 z-30 mb-2 flex flex-col gap-1 rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)] motion-safe:animate-[rise_160ms_var(--ease-out)]">
                  {picking ? (
                    <ColorPicker
                      value={m.color}
                      onCancel={() => setOpen(null)}
                      onSave={(color) =>
                        void setColor({
                          campaignId,
                          userId: m.userId,
                          color,
                        }).then(
                          () => setOpen(null),
                          (e) => setError(errorText(e)),
                        )
                      }
                    />
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="justify-start whitespace-nowrap"
                        onClick={() => setPicking(true)}
                      >
                        <span
                          className="size-3.5 rounded-full border border-line-strong"
                          style={{ background: m.color }}
                        />
                        Change colour
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        className="justify-start whitespace-nowrap"
                        onClick={() =>
                          void kick({ campaignId, userId: m.userId }).then(
                            () => setOpen(null),
                            (e) => setError(errorText(e)),
                          )
                        }
                      >
                        <UserX size={16} strokeWidth={1.5} />
                        Kick {m.name}
                      </Button>
                    </>
                  )}
                  {error && (
                    <p className="px-2 pb-1 text-[12px] text-neg">{error}</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button
        data-pill
        className={`${pill} ${compactPlayers ? "" : "md:hidden"} ${roster ? "border-line-strong" : ""}`}
        aria-expanded={roster}
        aria-label={`Players: ${here} of ${members.length} online`}
        onClick={() => {
          setOpen(null);
          setRoster(!roster);
        }}
      >
        <span className="flex">
          {[...members]
            .sort((a, b) => Number(isAway(a)) - Number(isAway(b)))
            .slice(0, 6)
            .map((m, i) => (
              <span
                key={m.userId}
                className={`size-2.5 rounded-full border-2 ring-2 ring-card ${i ? "-ml-1" : ""}`}
                style={{
                  borderColor: m.color,
                  background: isAway(m) ? "var(--color-card)" : m.color,
                }}
              />
            ))}
        </span>
        <span className="tabular-nums">
          {here}
          <span className="text-fg3">/{members.length}</span>
        </span>
      </button>
    </div>
  );
}

function ZoomButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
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
