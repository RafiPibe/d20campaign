import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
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
  Lock,
  LockOpen,
  Crop as CropIcon,
  MessageSquare,
  Users,
  Settings as SettingsIcon,
  Settings2,
  PanelRightClose,
  PanelRightOpen,
  UserX,
  MousePointer2,
  Hand,
  Ruler,
  Brush,
  Map as MapIcon,
  Shield,
  CornerUpLeft,
  Magnet,
  CloudFog,
  FolderOpen,
  Type,
  WandSparkles,
  ListOrdered,
  ScrollText,
  BookOpen,
  Package,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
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
import { CHARACTER_DRAG, CharacterSheet, Characters } from "./Characters";
import { BAR_COLORS } from "./color";
import { TokenDisc, type TokenFrame } from "./TokenFrame";
import { MarkerBadges, MarkerPicker } from "./Markers";
import { SettingsPanel } from "./SettingsPanel";
import { setSettings, useSettings } from "./settings";
import { cropEdge, FULL, type Crop, type Edge } from "./crop";
import {
  snapCrop,
  snapMove,
  snapResize,
  type SnapContext,
  type SnapGuides,
} from "./snap";
import { cumulativeSquares, FT_PER_SQ } from "./measure";
import { MeasureOverlay, MeasurePanel, type Measurement } from "./MeasureTool";
import { snapPoint } from "./shapes";
import { DrawPanel } from "./DrawTool";
import { ColorPicker } from "./ColorPicker";
import { TextEntry, TextPanel, TextShape } from "./TextTool";
import { TurnOrder } from "./TurnOrder";
import { EffectsLayer, EffectsPanel, LingerEditor } from "./Effects";
import {
  active as liveFx,
  castHere,
  type Fx,
  place as placeHere,
  play as playFx,
  setAim,
} from "./fx";
import { ELEMENTS, isHold, modeOf, ring } from "../convex/effectTypes";
import {
  LIBRARY_DRAG,
  StageBrowser,
  useUploadPicture,
  type BrowserTab,
} from "./Stages";
import { FogEditor, FogPanel } from "./FogTool";
import { BoardMenu, PingRings, usePings, type MenuSpot } from "./BoardMenu";
import { bounds, drawPath, textBox, thin, type DrawKind } from "./draw";
import { fogPath, rectPoints, type FogKind } from "./fogShape";

const CELL = 70; // px per grid square at zoom 1

type Campaign = NonNullable<ReturnType<typeof useCampaign>>;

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
const useCampaign = (campaignId: Id<"campaigns">) =>
  useQuery(api.campaigns.get, { campaignId });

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
      className="grid h-dvh grid-cols-[calc(48px*var(--hud))_1fr] grid-rows-[1fr_auto] overflow-hidden md:grid-cols-[calc(48px*var(--hud))_1fr_var(--side)] md:grid-rows-1"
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
        <div className="my-2 h-px w-6 bg-line" />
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
        <div className="my-2 h-px w-6 bg-line" />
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
          <div className="mt-auto flex flex-col items-center gap-1 pt-2">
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
                    "GM layer: tokens and drawings only you can see",
                  ],
                  ["map", "Map", MapIcon, "Images: move, resize, lock, crop"],
                ] as const
              ).map(([id, label, Icon, hint]) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={layer === id}
                  title={hint}
                  onClick={() => switchLayer(id)}
                  className={`flex w-9 flex-col items-center justify-center gap-0.5 rounded-[8px] py-1.5 transition-colors ${layer === id ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`}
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

      <div className="relative min-h-0" ref={mapArea}>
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
        <div className="hud absolute top-3 right-3 flex flex-col overflow-hidden rounded-[10px] border border-line bg-card/90 backdrop-blur-sm">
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

      <aside
        className={`hud relative col-span-2 flex min-h-0 flex-col border-t border-line bg-deep md:col-span-1 md:h-auto md:border-t-0 md:border-l ${sideCollapsed ? "h-12" : "h-[45dvh]"}`}
      >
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
            className="flex h-12 w-full items-center justify-center gap-2 text-[13px] text-fg2 transition-colors hover:bg-raised hover:text-fg md:h-14"
          >
            <PanelRightOpen size={18} strokeWidth={1.5} />
            <span className="md:hidden">Show chat</span>
          </button>
        )}
        <div className={sideCollapsed ? "hidden" : "contents"}>
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
            <h1 className="flex-1 truncate font-medium">{campaign.name}</h1>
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

type Stage = Campaign["stages"][number];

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

// A picture dragged in from another site. Most sites allow it; some block reading their files.
async function fetchPicture(url: string) {
  const blob = await fetch(url)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error())))
    .catch(() => {
      throw new Error(
        "That site won't share the picture. Save it, then drop the file",
      );
    });
  if (!blob.type.startsWith("image/"))
    throw new Error("That link isn't a picture");
  const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() ?? "");
  return new File([blob], name || "Picture", { type: blob.type });
}

// Board size in squares. Without an explicit height it grows to cover the lowest image.
function boardSize(
  stage: Stage,
  images: { y: number; h: number }[] | undefined,
) {
  const cols = stage.gridCells;
  const rows =
    stage.gridRows ??
    Math.max(cols, ...(images ?? []).map((i) => Math.ceil((i.y + i.h) / CELL)));
  return { cols, rows };
}

// Zoom around the board's top-left visible area; wheel zoom handles cursor-anchored zoom.
function zoomAt(
  v: { x: number; y: number; s: number },
  f: number,
  px = 200,
  py = 200,
) {
  const s = Math.min(3, Math.max(0.02, v.s * f));
  return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s };
}

// Pointer drag in board pixels (screen movement divided by zoom). One write on release.
function dragBoard(
  e: React.PointerEvent,
  scale: number,
  onMove: (dx: number, dy: number) => void,
  onEnd: (dx: number, dy: number) => void,
) {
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
type Token = Doc<"tokens"> & {
  controllers: Id<"users">[];
  frame?: TokenFrame;
  imageUrl: string | null;
};
type Tool = "select" | "pan" | "measure" | "draw" | "text" | "fx" | "fog";
type Layer = "map" | "gm" | "tokens";
type Selection =
  | { kind: "tokens"; ids: Id<"tokens">[]; drawings?: Id<"drawings">[] }
  | { kind: "image"; id: Id<"images"> }
  | null;

function Board({
  campaignId,
  stage,
  campaign,
  view,
  setView,
  tool,
  layer,
  onSwitchLayer,
  onReady,
  find,
}: {
  campaignId: Id<"campaigns">;
  stage: Stage;
  campaign: Campaign;
  view: { x: number; y: number; s: number };
  setView: React.Dispatch<
    React.SetStateAction<{ x: number; y: number; s: number }>
  >;
  tool: Tool;
  layer: Layer;
  onSwitchLayer: (layer: Layer) => void;
  onReady: () => void;
  find: { id: Id<"tokens">; at: number } | null;
}) {
  const stageId = stage._id;
  const tokens = useQuery(api.tokens.list, { stageId });
  const images = useQuery(api.images.list, { stageId });
  // A token picked in the turn order that's off screen: centre the map on it.
  const found = find && tokens?.find((t) => t._id === find.id);
  useEffect(() => {
    if (!found) return;
    const r = ref.current!.getBoundingClientRect();
    const half = ((found.size ?? 1) * CELL) / 2;
    const cx = (found.x * CELL + half) * view.s + view.x;
    const cy = (found.y * CELL + half) * view.s + view.y;
    if (cx > 0 && cy > 0 && cx < r.width && cy < r.height) return;
    setView((v) => ({
      ...v,
      x: r.width / 2 - (found.x * CELL + half) * v.s,
      y: r.height / 2 - (found.y * CELL + half) * v.s,
    }));
    // Only when a new pick arrives, not on every pan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find?.at, !!found]);
  // Tell the stage veil once the board's data is in and its map pictures are decoded,
  // so the fade reveals a finished map. Gives up waiting after 5 s.
  const announced = useRef(false);
  useEffect(() => {
    if (announced.current || !images || !tokens) return;
    announced.current = true;
    const decoded = images
      .filter((i) => i.url)
      .map((i) => {
        const pic = new Image();
        pic.src = i.url!;
        return pic.decode().catch(() => {});
      });
    void Promise.race([
      Promise.all(decoded),
      new Promise((r) => setTimeout(r, 5000)),
    ]).then(onReady);
  }, [images, tokens, onReady]);
  const move = useMutation(api.tokens.move).withOptimisticUpdate(
    (store, { tokenId, x, y }) => {
      const list = store.getQuery(api.tokens.list, { stageId });
      if (list)
        store.setQuery(
          api.tokens.list,
          { stageId },
          list.map((t) =>
            t._id === tokenId
              ? { ...t, x: Math.round(x), y: Math.round(y) }
              : t,
          ),
        );
    },
  );
  const resize = useMutation(api.tokens.resize).withOptimisticUpdate(
    (store, { tokenId, size }) => {
      const list = store.getQuery(api.tokens.list, { stageId });
      if (list)
        store.setQuery(
          api.tokens.list,
          { stageId },
          list.map((t) => (t._id === tokenId ? { ...t, size } : t)),
        );
    },
  );
  const updateImage = useMutation(api.images.update).withOptimisticUpdate(
    (store, { imageId, ...box }) => {
      const list = store.getQuery(api.images.list, { stageId });
      if (list)
        store.setQuery(
          api.images.list,
          { stageId },
          list.map((i) => (i._id === imageId ? { ...i, ...box } : i)),
        );
    },
  );
  const moveMany = useMutation(api.tokens.moveMany).withOptimisticUpdate(
    (store, { moves }) => {
      const list = store.getQuery(api.tokens.list, { stageId });
      if (!list) return;
      const to = new Map(moves.map((m) => [m.tokenId, m]));
      store.setQuery(
        api.tokens.list,
        { stageId },
        list.map((t) => {
          const m = to.get(t._id);
          return m ? { ...t, x: Math.round(m.x), y: Math.round(m.y) } : t;
        }),
      );
    },
  );
  const addToken = useMutation(api.tokens.add);
  const addImage = useMutation(api.images.add);
  const uploadPicture = useUploadPicture(campaignId);
  const ref = useRef<HTMLDivElement>(null);
  // Live drag preview; the server only hears about the drop.
  const [drag, setDrag] = useState<{
    ids: string[];
    dx: number;
    dy: number;
    grow: number;
    snap?: boolean; // drawings jump in whole squares when they move with tokens
  } | null>(null);
  // Selection box while dragging on empty map, in board pixels.
  const [marquee, setMarquee] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);
  const space = useRef(false);
  const settings = useSettings();
  // Measure tool: the shape being drawn, and the last one if Fade is set to Linger.
  const [measuring, setMeasuring] = useState<Measurement | null>(null);
  // Other people's live measures on this stage, and sharing mine (unless set to private).
  const sharedMeasures = useQuery(api.measures.list, { stageId });
  const shareMeasure = useMutation(api.measures.set);
  const clearMeasure = useMutation(api.measures.clear);
  useEffect(
    () => () => void clearMeasure({ stageId }).catch(() => {}),
    [clearMeasure, stageId],
  );
  const drawings = useQuery(api.drawings.list, { stageId });
  const fog = useQuery(api.fog.list, { stageId });
  // Fog is drawn only over the part of the board on screen. A board-wide fog mask gets
  // multiplied by the zoom; past the browser's size limit the mask fails and the fog
  // covers everything, so zoomed-in players lost the whole map.
  const [screen, setScreen] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current!;
    const measure = () => setScreen({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const onScreen = {
    x: Math.floor((-view.x - 50) / view.s),
    y: Math.floor((-view.y - 50) / view.s),
    width: Math.ceil((screen.w + 100) / view.s),
    height: Math.ceil((screen.h + 100) / view.s),
  };
  const clipToScreen = (x: number, y: number, w: number, h: number) => {
    const x0 = Math.max(x, onScreen.x);
    const y0 = Math.max(y, onScreen.y);
    return {
      x: x0,
      y: y0,
      width: Math.max(0, Math.min(x + w, onScreen.x + onScreen.width) - x0),
      height: Math.max(0, Math.min(y + h, onScreen.y + onScreen.height) - y0),
    };
  };
  const paintFog = useMutation(api.fog.paint).withOptimisticUpdate(
    (store, args) => {
      const list = store.getQuery(api.fog.list, { stageId });
      if (list)
        store.setQuery(api.fog.list, { stageId }, [
          ...list,
          {
            ...args,
            campaignId,
            x: 0,
            y: 0,
            w: 0,
            h: 0,
            _id: crypto.randomUUID() as Id<"fog">,
            _creationTime: 0,
          },
        ]);
    },
  );
  const updateFog = useMutation(api.fog.update).withOptimisticUpdate(
    (store, { fogId, points }) => {
      const list = store.getQuery(api.fog.list, { stageId });
      if (list)
        store.setQuery(
          api.fog.list,
          { stageId },
          list.map((f) => (f._id === fogId ? { ...f, points } : f)),
        );
    },
  );
  const removeFog = useMutation(api.fog.remove).withOptimisticUpdate(
    (store, { fogId }) => {
      const list = store.getQuery(api.fog.list, { stageId });
      if (list)
        store.setQuery(
          api.fog.list,
          { stageId },
          list.filter((f) => f._id !== fogId),
        );
    },
  );
  // Fog shape being drawn, the selected one, and a live reshape preview. Board pixels.
  const [fogLine, setFogLine] = useState<{
    kind: FogKind;
    points: number[];
  } | null>(null);
  const [fogSel, setFogSel] = useState<Id<"fog"> | null>(null);
  const [fogEdit, setFogEdit] = useState<{
    id: Id<"fog">;
    points: number[];
  } | null>(null);
  // Areas from the first, grid-rectangle fog get corner points so they can be edited too
  // (except Reveal all's board-wide rect, which would swallow every click).
  const fogShapes = fog?.map((f) =>
    fogEdit?.id === f._id
      ? { ...f, points: fogEdit.points }
      : f.points || f.w >= 2000
        ? f
        : {
            ...f,
            points: rectPoints(
              f.x * CELL,
              f.y * CELL,
              (f.x + f.w) * CELL,
              (f.y + f.h) * CELL,
            ),
          },
  );
  const addDrawing = useMutation(api.drawings.add);
  const castFx = useMutation(api.effects.cast);
  const endFx = useMutation(api.effects.end);
  const moveFx = useMutation(api.effects.move);
  const removeFx = useMutation(api.effects.remove);
  // Selected lingering effects: part of the selection, alongside tokens and drawings.
  const [fxSel, setFxSel] = useState<Id<"effects">[]>([]);
  const fxRows = useQuery(api.effects.recent, { stageId });
  const placeFx = useMutation(api.effects.place);
  // Selected effects ride along with a group drag: live on this screen, saved on drop.
  const shiftFx = (
    ids: Id<"effects">[],
    dx: number,
    dy: number,
    save: boolean,
  ) => {
    for (const id of ids) {
      const row = fxRows?.find((x) => x._id === id);
      if (!row) continue;
      const fx = liveFx.find((f) => f.rowId === id);
      const pts = row.points.map((p, i) => p + (i % 2 ? dy : dx));
      const scale = row.scale ?? 1;
      if (fx) {
        fx.busy = true; // ignore the server's old spot until the new one lands
        placeHere(fx, pts, scale);
      }
      const done = () => fx && (fx.busy = false);
      if (!save) continue;
      if (!dx && !dy) done();
      else
        void placeFx({ effectId: id, points: pts, scale })
          .catch((err) => console.warn("Effect not moved", err))
          .finally(done);
    }
  };
  const removeDrawing = useMutation(api.drawings.remove);
  const setDrawingsHidden = useMutation(api.drawings.setHidden);
  const moveDrawings = useMutation(api.drawings.move).withOptimisticUpdate(
    (store, { drawingIds, dx, dy }) => {
      const list = store.getQuery(api.drawings.list, { stageId });
      if (list)
        store.setQuery(
          api.drawings.list,
          { stageId },
          list.map((d) =>
            drawingIds.includes(d._id)
              ? { ...d, points: d.points.map((n, i) => n + (i % 2 ? dy : dx)) }
              : d,
          ),
        );
    },
  );
  // The stroke being drawn right now (only on this screen until the pen lifts).
  const [ink, setInk] = useState<{ kind: DrawKind; points: number[] } | null>(
    null,
  );
  // Text being typed: where it goes and what's written so far. The ref lets Enter,
  // blur and the next click all finish it without placing it twice.
  const [typing, setTyping] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);
  const typingRef = useRef(typing);
  const setTypingBoth = (t: typeof typing) => {
    typingRef.current = t;
    setTyping(t);
  };
  const [lingering, setLingering] = useState<Measurement | null>(null);
  // Hand cursor only while it means something: Hand tool, Space held, or mid-pan.
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const [menu, setMenu] = useState<MenuSpot | null>(null);
  const [sheetFor, setSheetFor] = useState<Id<"characters"> | null>(null);
  const sheetChars = useQuery(
    api.characters.list,
    sheetFor ? { campaignId } : "skip",
  );
  const sheetChar = sheetChars?.find((c) => c._id === sheetFor);
  const pings = usePings(stageId);
  // Measuring line for the token being dragged; right-click mid-drag adds waypoints (in grid cells).
  const [ruler, setRuler] = useState<{
    tokenId: Id<"tokens">;
    start: { x: number; y: number };
    size: number;
    waypoints: { x: number; y: number }[];
  } | null>(null);
  const [preview, setPreview] = useState<{
    id: Id<"images">;
    box: Box;
    crop: Crop;
    guides?: SnapGuides;
  } | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [cropping, setCropping] = useState(false);
  // Switching layers drops the selection so nothing off-layer stays selected.
  const [prevLayer, setPrevLayer] = useState(layer);
  if (prevLayer !== layer) {
    setPrevLayer(layer);
    setSelected(null);
    setFxSel([]);
    setCropping(false);
  }
  const { showNames } = useSettings();
  const { gridLines: grid, gridSnap } = stage;
  const isDm = campaign.me.role === "dm";
  // Only things on the active layer respond to clicks; the rest are scenery.
  const onLayer = (hidden: boolean | undefined) =>
    layer === "gm" ? !!hidden : layer === "tokens" ? !hidden : false;
  const meId = campaign.me.userId;
  const removeToken = useMutation(api.tokens.remove);
  const toggleMarker = useMutation(api.tokens.toggleMarker);
  const clearMarkers = useMutation(api.tokens.clearMarkers);
  const canControl = (t: Token) =>
    isDm || t.ownerId === meId || t.controllers.includes(meId);
  const selectedIds = selected?.kind === "tokens" ? selected.ids : [];
  // Per bar: the selected tokens whose character uses it and I may change it.
  // A GM-only bar reaches players as {} and never matches.
  const barIds = [0, 1, 2].map((i) =>
    (tokens ?? [])
      .filter((t) => {
        const b = t.bars[i];
        return (
          selectedIds.includes(t._id) &&
          canControl(t) &&
          b &&
          "max" in b &&
          b.max
        );
      })
      .map((t) => t._id),
  );
  const selectedDrawings =
    selected?.kind === "tokens" ? (selected.drawings ?? []) : [];
  const canDeleteDrawing = (d: { userId: Id<"users"> }) =>
    isDm || d.userId === meId;
  // One selection holds tokens and drawings together.
  const select = (
    ids: Id<"tokens">[],
    drawingIds: Id<"drawings">[],
    fx: Id<"effects">[] = [],
  ) => {
    setFxSel(fx);
    setSelected(
      ids.length || drawingIds.length
        ? { kind: "tokens", ids, drawings: drawingIds }
        : null,
    );
  };

  // Keys: Backspace/Delete removes the selected tokens, Escape clears the selection,
  // holding Space turns a drag into panning. Ignored while typing.
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      return (
        el.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
      );
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.key === " ") {
        space.current = true;
        if (!e.repeat) setSpaceHeld(true);
        e.preventDefault();
      } else if (e.key === "Escape") {
        setSelected(null);
        setFogSel(null);
        setFxSel([]);
      } else if ((e.key === "Delete" || e.key === "Backspace") && fogSel) {
        e.preventDefault();
        void removeFog({ fogId: fogSel });
        setFogSel(null);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        (selected?.kind === "tokens" || fxSel.length)
      ) {
        const sel = selected?.kind === "tokens" ? selected : null;
        const doomed = (tokens ?? []).filter(
          (t) => sel?.ids.includes(t._id) && canControl(t),
        );
        const scribbles = sel?.drawings ?? [];
        if (!doomed.length && !scribbles.length && !fxSel.length) return;
        e.preventDefault();
        for (const t of doomed) void removeToken({ tokenId: t._id });
        for (const id of scribbles) void removeDrawing({ drawingId: id });
        for (const id of fxSel) void removeFx({ effectId: id });
        setSelected(null);
        setFxSel([]);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " ") {
        space.current = false;
        setSpaceHeld(false);
      }
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
    };
  });

  // Native listener: React's onWheel is passive and can't stop page zoom.
  useEffect(() => {
    const el = ref.current!;
    const onWheel = (e: WheelEvent) => {
      // Scrollable panels on the board (status markers) scroll instead of zooming.
      if ((e.target as Element).closest("[data-wheel-scroll]")) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((v) =>
        zoomAt(
          v,
          Math.exp(-e.deltaY * 0.0015),
          e.clientX - r.left,
          e.clientY - r.top,
        ),
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setView]);

  const setBoardSize = useMutation(api.stages.setSize);
  // Live preview while the DM drags the board's corner.
  const [sizing, setSizing] = useState<{ cols: number; rows: number } | null>(
    null,
  );
  const size = sizing ?? boardSize(stage, images);
  const width = size.cols * CELL;
  const height = size.rows * CELL;
  const resizeBoard = (e: React.PointerEvent) => {
    const start = boardSize(stage, images);
    const next = (dx: number, dy: number) => ({
      cols: Math.min(200, Math.max(5, Math.round(start.cols + dx / CELL))),
      rows: Math.min(200, Math.max(5, Math.round(start.rows + dy / CELL))),
    });
    dragBoard(
      e,
      view.s,
      (dx, dy) => setSizing(next(dx, dy)),
      (dx, dy) => {
        const n = next(dx, dy);
        if (n.cols !== start.cols || n.rows !== start.rows)
          void setBoardSize({ stageId, ...n }).finally(() => setSizing(null));
        else setSizing(null);
      },
    );
  };

  const toBoard = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: (clientX - r.left - view.x) / view.s,
      y: (clientY - r.top - view.y) / view.s,
    };
  };

  // Select tool: holding the left button still on the map for a moment pings everyone there.
  const sendPing = useMutation(api.pings.send);
  const holdToPing = (e: React.PointerEvent) => {
    const [sx, sy] = [e.clientX, e.clientY];
    const at = toBoard(sx, sy);
    const stop = () => {
      clearTimeout(timer);
      removeEventListener("pointermove", moved);
      removeEventListener("pointerup", stop);
    };
    const moved = (m: PointerEvent) =>
      Math.hypot(m.clientX - sx, m.clientY - sy) > 6 && stop();
    const timer = setTimeout(() => {
      stop();
      void sendPing({ stageId, x: at.x, y: at.y });
    }, 600);
    addEventListener("pointermove", moved);
    addEventListener("pointerup", stop);
  };

  const boardDown = (e: React.PointerEvent) => {
    setCropping(false);
    setFogSel(null); // a fog shape's own pointerdown stops this, so only empty-space clicks deselect
    // Same for a lingering effect's ring; Shift+drag on the map keeps them to add more.
    if (!(tool === "select" && (e.shiftKey || e.ctrlKey || e.metaKey)))
      setFxSel([]);
    const pan =
      e.button === 1 || e.button === 2 || space.current || tool === "pan";
    if (pan) return panStart(e);
    if (e.button !== 0) return;
    if (tool === "measure") return measureStart(e);
    if (tool === "draw") return drawStart(e);
    if (tool === "text") return textStart(e);
    if (tool === "fx") return fxStart(e);
    if (tool === "fog") return fogStart(e);
    holdToPing(e);
    // On the Map layer, clicking empty space deselects and dragging pans (no dead marquee).
    if (layer === "map") {
      setSelected(null);
      return panStart(e);
    }
    // Windows-style selection box: tokens it touches get selected; Shift adds to the selection.
    const adding = e.shiftKey || e.ctrlKey || e.metaKey;
    const keep = adding ? selectedIds : [];
    const keepDrawings = adding ? selectedDrawings : [];
    const keepFx = adding ? fxSel : [];
    if (!adding) setSelected(null);
    const a = toBoard(e.clientX, e.clientY);
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let box = { x0: a.x, y0: a.y, x1: a.x, y1: a.y };
    const move = (m: PointerEvent) => {
      const b = toBoard(m.clientX, m.clientY);
      setMarquee((box = { ...box, x1: b.x, y1: b.y }));
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      setMarquee(null);
      const [l, r] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
      const [t, b] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
      if (r - l < 4 && b - t < 4) return; // a plain click just clears the selection
      const hit = (tokens ?? [])
        .filter((tk) => {
          const sz = (tk.size ?? 1) * CELL;
          return (
            canControl(tk) &&
            onLayer(tk.hidden) &&
            tk.x * CELL < r &&
            tk.x * CELL + sz > l &&
            tk.y * CELL < b &&
            tk.y * CELL + sz > t
          );
        })
        .map((tk) => tk._id);
      const hitDrawings = (drawings ?? [])
        .filter((d) => {
          const bx =
            d.kind === "text" && d.text
              ? textBox({ ...d, text: d.text }, d.points[0], d.points[1])
              : bounds(d.points, d.width);
          return (
            canDeleteDrawing(d) &&
            onLayer(d.hidden) &&
            bx.l < r &&
            bx.r > l &&
            bx.t < b &&
            bx.b > t
          );
        })
        .map((d) => d._id);
      const hitFx = (fxRows ?? [])
        .filter((x) => {
          if (!x.linger || !(isDm || x.userId === meId)) return false;
          const c = ring(x.kind, x.points, x.scale ?? 1);
          return (
            c.x - c.r < r && c.x + c.r > l && c.y - c.r < b && c.y + c.r > t
          );
        })
        .map((x) => x._id);
      select(
        [...new Set([...keep, ...hit])],
        [...new Set([...keepDrawings, ...hitDrawings])],
        [...new Set([...keepFx, ...hitFx])],
      );
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
  };

  // Fog: draw a freehand, rectangle or ellipse shape; it's revealed or hidden on release.
  const fogStart = (e: React.PointerEvent) => {
    setFogSel(null);
    const shape = settings.fogShape;
    const kind: FogKind = shape === "ellipse" ? "ellipse" : undefined;
    const a = toBoard(e.clientX, e.clientY);
    let pts = [a.x, a.y];
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const b = toBoard(m.clientX, m.clientY);
      pts =
        shape === "free"
          ? [...pts, b.x, b.y]
          : shape === "rect"
            ? rectPoints(a.x, a.y, b.x, b.y)
            : [a.x, a.y, b.x, b.y];
      setFogLine({ kind, points: pts });
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      setFogLine(null);
      // Freehand keeps a point every ~12 screen px, so there are few enough to edit by hand.
      const points = shape === "free" ? thin(pts, 12 / view.s) : pts;
      const box = bounds(points, 0);
      const big = Math.min(box.r - box.l, box.b - box.t) * view.s >= 6;
      if (big && points.length >= (kind ? 4 : 6))
        void paintFog({ stageId, reveal: !settings.fogHide, points, kind });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
  };

  const drawStart = (e: React.PointerEvent) => {
    const kind = settings.drawKind;
    const a = toBoard(e.clientX, e.clientY);
    let pts = [a.x, a.y];
    setInk({ kind, points: pts });
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const b = toBoard(m.clientX, m.clientY);
      // Freehand keeps the whole path; shapes only need where the drag started and is now.
      pts = kind === "free" ? [...pts, b.x, b.y] : [a.x, a.y, b.x, b.y];
      setInk({ kind, points: pts });
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      setInk(null);
      const points = kind === "free" ? thin(pts, 3 / view.s) : pts;
      if (kind !== "free" && points.length < 4) return; // a click with a shape tool draws nothing
      void addDrawing({
        stageId,
        hidden: layer === "gm",
        kind,
        points,
        color: settings.drawColor,
        fill:
          kind === "rect" || kind === "ellipse"
            ? settings.drawFill || undefined
            : undefined,
        width: settings.drawWidth,
      });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
  };

  const finishText = () => {
    const t = typingRef.current;
    setTypingBoth(null);
    if (!t?.text.trim()) return;
    void addDrawing({
      stageId,
      hidden: layer === "gm",
      kind: "text",
      points: [t.x, t.y],
      text: t.text,
      color: settings.textColor,
      fill: settings.textOutline || undefined,
      width: settings.textSize,
      font: settings.textFont,
      bold: settings.textBold,
      italic: settings.textItalic,
    });
  };
  // Click the map to start writing; clicking again while writing places the text instead.
  const textStart = (e: React.PointerEvent) => {
    e.preventDefault(); // no mouse-down focus change, so the new text box keeps focus
    if (typingRef.current) return finishText();
    const a = toBoard(e.clientX, e.clientY);
    setTypingBoth({ x: a.x, y: a.y - settings.textSize * 0.6, text: "" });
  };

  // Effects: held kinds play while the button is down; aimed kinds drag from caster to target.
  const fxStart = (e: React.PointerEvent) => {
    const kind = settings.fxKind;
    const element = settings.fxElement;
    const linger = settings.fxLinger;
    const el = ELEMENTS.find((x) => x.id === element) ?? ELEMENTS[0];
    const a = toBoard(e.clientX, e.clientY);
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let b = a;
    // Send to everyone; my own window already plays it, so it skips the echo by nonce.
    // A lingering effect is moved and removed by its row, so it needs to know which row is its own.
    const cast = (points: number[], fx: Fx) => {
      const nonce = crypto.randomUUID();
      castHere.add(nonce);
      const sent = castFx({ stageId, kind, element, points, nonce, linger });
      sent.catch((err) => console.warn("Effect not sent to the table", err));
      if (linger) void sent.then((rowId) => (fx.rowId = rowId)).catch(() => {});
      return sent;
    };
    const fire = (points: number[]) =>
      void cast(points, playFx(kind, element, points, undefined, linger)).catch(
        () => {},
      );
    if (modeOf(kind) === "click") return fire([a.x, a.y]);
    const fx = isHold(kind)
      ? playFx(kind, element, [a.x, a.y], undefined, linger)
      : null;
    if (fx) fx.busy = true; // my cursor drives it until I let go
    const id = fx ? cast([a.x, a.y], fx) : null;
    if (!fx) setAim({ from: [a.x, a.y], to: [a.x, a.y], el });
    let sent = 0;
    const move = (m: PointerEvent) => {
      b = toBoard(m.clientX, m.clientY);
      if (!fx) return setAim({ from: [a.x, a.y], to: [b.x, b.y], el });
      fx.pts = [b.x, b.y]; // held: follows my cursor straight away
      // Others get ~7 updates a second, not one per mouse event.
      if (performance.now() - sent < 150) return;
      sent = performance.now();
      const at = b;
      void id!.then((effectId) => moveFx({ effectId, ...at })).catch(() => {});
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      if (fx) {
        // Last position first, so others stop where I let go. A lingering one stays put there.
        if (!linger) fx.ended = true;
        // Stay busy until the last spot is saved, so a late earlier spot doesn't pull it back.
        void id!
          .then((effectId) =>
            moveFx({ effectId, ...b }).then(
              () => linger || endFx({ effectId }),
            ),
          )
          .catch(() => {})
          .finally(() => (fx.busy = false));
        return;
      }
      setAim(null);
      if (Math.hypot(b.x - a.x, b.y - a.y) < CELL / 2) return; // a click without a drag aims at nothing
      fire([a.x, a.y, b.x, b.y]);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
  };

  const measureStart = (e: React.PointerEvent) => {
    const snap = (cx: number, cy: number) =>
      snapPoint(toBoard(cx, cy), settings.measureSnap, CELL);
    const start = snap(e.clientX, e.clientY);
    const { measureShape, measureSnap, coneAngle, coneEnd } = settings;
    let cur: Measurement = {
      start,
      end: start,
      waypoints: [],
      opts: { measureShape, measureSnap, coneAngle, coneEnd },
    };
    setLingering(null);
    setMeasuring(cur);
    // Send the measure to others at most every 80 ms while dragging.
    const share = !settings.measurePrivate;
    let sentAt = 0;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (!share) return;
      clearTimeout(pending);
      const go = () => {
        sentAt = performance.now();
        void shareMeasure({ stageId, m: cur }).catch(() => {});
      };
      const wait = 80 - (performance.now() - sentAt);
      if (wait <= 0) go();
      else pending = setTimeout(go, wait);
    };
    if (!share) void clearMeasure({ stageId }).catch(() => {}); // drop a lingering shared one
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      setMeasuring((cur = { ...cur, end: snap(m.clientX, m.clientY) }));
      send();
    };
    // Right-click while dragging a line adds a turn (it arrives as mousedown, not pointerdown).
    const turn = (m: MouseEvent) => {
      if (m.button !== 2) return;
      m.preventDefault();
      const last = cur.waypoints[cur.waypoints.length - 1] ?? cur.start;
      if (
        settings.measureShape === "line" &&
        (last.x !== cur.end.x || last.y !== cur.end.y)
      )
        setMeasuring(
          (cur = { ...cur, waypoints: [...cur.waypoints, cur.end] }),
        );
      send();
    };
    const noMenu = (m: Event) => m.preventDefault();
    addEventListener("mousedown", turn, true);
    addEventListener("contextmenu", noMenu, true);
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      removeEventListener("mousedown", turn, true);
      setTimeout(() => removeEventListener("contextmenu", noMenu, true), 0);
      setMeasuring(null);
      clearTimeout(pending);
      const moved = cur.end.x !== cur.start.x || cur.end.y !== cur.start.y;
      const linger = settings.measureFade === "linger" && moved;
      if (linger) setLingering(cur);
      // Others keep seeing it only if it lingers for me too.
      if (share)
        void (
          linger ? shareMeasure({ stageId, m: cur }) : clearMeasure({ stageId })
        ).catch(() => {});
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
  };

  const panStart = (e: React.PointerEvent) => {
    setPanning(true);
    const sx = e.clientX - view.x;
    const sy = e.clientY - view.y;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const onMove = (m: PointerEvent) =>
      setView((v) => ({ ...v, x: m.clientX - sx, y: m.clientY - sy }));
    const onUp = (u: PointerEvent) => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      setPanning(false);
      // A right-click that didn't drag opens the board menu instead of panning.
      if (
        e.button === 2 &&
        Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) < 4
      ) {
        const r = ref.current!.getBoundingClientRect();
        const b = toBoard(u.clientX, u.clientY);
        // Topmost token under the click, on the layer I'm working on.
        const hit = [...(tokens ?? [])].reverse().find((t) => {
          const sz = (t.size ?? 1) * CELL;
          return (
            onLayer(t.hidden) &&
            b.x >= t.x * CELL &&
            b.x < t.x * CELL + sz &&
            b.y >= t.y * CELL &&
            b.y < t.y * CELL + sz
          );
        });
        setMenu({
          left: u.clientX - r.left,
          top: u.clientY - r.top,
          x: b.x,
          y: b.y,
          tokenId: hit && canControl(hit) ? hit._id : undefined,
        });
      }
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
  };

  // Pressing a drawing selects it (Shift toggles); dragging moves everything selected with it.
  const drawingDown = (e: React.PointerEvent, id: Id<"drawings">) => {
    if (e.button !== 0 || space.current) return;
    e.stopPropagation();
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      select(
        selectedIds,
        selectedDrawings.includes(id)
          ? selectedDrawings.filter((x) => x !== id)
          : [...selectedDrawings, id],
        fxSel,
      );
      return;
    }
    const inSelection = selectedDrawings.includes(id);
    if (!inSelection) select([], [id]);
    groupDrag(
      e,
      inSelection
        ? (tokens ?? []).filter(
            (x) => selectedIds.includes(x._id) && canControl(x),
          )
        : [],
      inSelection ? selectedDrawings : [id],
      inSelection ? fxSel : [],
    );
  };

  // Drag drawings and lingering effects, plus any tokens selected with them.
  const groupDrag = (
    e: React.PointerEvent,
    group: Token[],
    groupDrawings: Id<"drawings">[],
    groupFx: Id<"effects">[],
  ) => {
    const snap = group.length > 0 && gridSnap; // keep drawings lined up with the tokens they move with
    dragBoard(
      e,
      view.s,
      (dx, dy) => {
        setDrag({
          ids: [...group.map((g) => g._id), ...groupDrawings, ...groupFx],
          dx,
          dy,
          grow: 0,
          snap,
        });
        shiftFx(groupFx, dx, dy, false);
      },
      (dx, dy) => {
        setDrag(null);
        const sx = snap ? Math.round(dx / CELL) : dx / CELL;
        const sy = snap ? Math.round(dy / CELL) : dy / CELL;
        const [ox, oy] = snap ? [sx * CELL, sy * CELL] : [dx, dy];
        shiftFx(groupFx, ox, oy, true);
        if (!ox && !oy) return;
        if (groupDrawings.length)
          void moveDrawings({ drawingIds: groupDrawings, dx: ox, dy: oy });
        if (group.length)
          void moveMany({
            moves: group.map((g) => ({
              tokenId: g._id,
              x: g.x + sx,
              y: g.y + sy,
            })),
          });
      },
    );
  };

  const tokenDown = (e: React.PointerEvent, t: Token) => {
    if (
      e.button !== 0 ||
      space.current ||
      tool !== "select" ||
      !onLayer(t.hidden)
    )
      return; // let the board pan or measure
    e.stopPropagation();
    // Shift/Ctrl/Cmd-click adds or removes one token, like a file manager.
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      if (!canControl(t)) return;
      const ids = selectedIds.includes(t._id)
        ? selectedIds.filter((id) => id !== t._id)
        : [...selectedIds, t._id];
      select(ids, selectedDrawings, fxSel);
      return;
    }
    // Dragging a token that's part of a selection moves the whole group.
    const inSelection = selectedIds.includes(t._id);
    const groupIds = inSelection ? selectedIds : [t._id];
    const groupDrawings = inSelection ? selectedDrawings : [];
    const groupFx = inSelection ? fxSel : [];
    if (!inSelection) select([t._id], []);
    const group = (tokens ?? []).filter(
      (x) => groupIds.includes(x._id) && canControl(x),
    );
    if (!group.length) return;
    setRuler({
      tokenId: t._id,
      start: { x: t.x, y: t.y },
      size: t.size ?? 1,
      waypoints: [],
    });
    let last = { dx: 0, dy: 0 };
    // A second button pressed while dragging arrives as mousedown, not pointerdown.
    const waypoint = (m: MouseEvent) => {
      if (m.button !== 2) return;
      m.preventDefault();
      const p = {
        x: t.x + Math.round(last.dx / CELL),
        y: t.y + Math.round(last.dy / CELL),
      };
      setRuler((r) => {
        if (!r) return r;
        const prev = r.waypoints[r.waypoints.length - 1] ?? r.start;
        return prev.x === p.x && prev.y === p.y
          ? r
          : { ...r, waypoints: [...r.waypoints, p] };
      });
    };
    const noMenu = (m: Event) => m.preventDefault();
    addEventListener("mousedown", waypoint, true);
    addEventListener("contextmenu", noMenu, true);
    dragBoard(
      e,
      view.s,
      (dx, dy) => {
        last = { dx, dy };
        setDrag({
          ids: [...group.map((g) => g._id), ...groupDrawings, ...groupFx],
          dx,
          dy,
          grow: 0,
          snap: gridSnap,
        });
        shiftFx(groupFx, dx, dy, false);
      },
      (dx, dy) => {
        removeEventListener("mousedown", waypoint, true);
        // The menu event follows the right button's release; drop the blocker a tick later.
        setTimeout(() => removeEventListener("contextmenu", noMenu, true), 0);
        setRuler(null);
        setDrag(null);
        const sx = gridSnap ? Math.round(dx / CELL) : dx / CELL;
        const sy = gridSnap ? Math.round(dy / CELL) : dy / CELL;
        shiftFx(groupFx, sx * CELL, sy * CELL, true);
        if (!sx && !sy) return;
        if (groupDrawings.length)
          void moveDrawings({
            drawingIds: groupDrawings,
            dx: sx * CELL,
            dy: sy * CELL,
          });
        // One write per drop, not per mouse move: keeps the free tier's 1M calls/month far away.
        if (group.length === 1)
          void move({ tokenId: t._id, x: t.x + sx, y: t.y + sy });
        else
          void moveMany({
            moves: group.map((g) => ({
              tokenId: g._id,
              x: g.x + sx,
              y: g.y + sy,
            })),
          });
      },
    );
  };

  // DM only: drag the corner handle, size snaps to whole squares.
  const rotateToken = useMutation(api.tokens.rotate).withOptimisticUpdate(
    (store, { tokenId, rotation }) => {
      const list = store.getQuery(api.tokens.list, { stageId });
      if (list)
        store.setQuery(
          api.tokens.list,
          { stageId },
          list.map((t) => (t._id === tokenId ? { ...t, rotation } : t)),
        );
    },
  );
  const [turn, setTurn] = useState<{ id: Id<"tokens">; deg: number } | null>(
    null,
  );
  // Rotate handle: the angle follows the pointer around the token's centre; Shift snaps to 15°.
  const tokenRotate = (e: React.PointerEvent, t: Token) => {
    const r = (
      e.currentTarget.parentElement as HTMLElement
    ).getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
    const start = t.rotation ?? 0;
    const deg = (dx: number, dy: number, snap: boolean) => {
      const a = Math.atan2(
        e.clientY + dy * view.s - cy,
        e.clientX + dx * view.s - cx,
      );
      const d = start + ((a - a0) * 180) / Math.PI;
      return (
        (((snap ? Math.round(d / 15) * 15 : Math.round(d)) % 360) + 360) % 360
      );
    };
    let shift = e.shiftKey;
    const onKey = (k: KeyboardEvent) => (shift = k.shiftKey);
    addEventListener("keydown", onKey);
    addEventListener("keyup", onKey);
    dragBoard(
      e,
      view.s,
      (dx, dy) => setTurn({ id: t._id, deg: deg(dx, dy, shift) }),
      (dx, dy) => {
        removeEventListener("keydown", onKey);
        removeEventListener("keyup", onKey);
        setTurn(null);
        const rotation = deg(dx, dy, shift);
        if (rotation !== (t.rotation ?? 0))
          void rotateToken({ tokenId: t._id, rotation });
      },
    );
  };

  const tokenResize = (e: React.PointerEvent, t: Token) =>
    dragBoard(
      e,
      view.s,
      (dx, dy) =>
        setDrag({ ids: [t._id], dx: 0, dy: 0, grow: Math.max(dx, dy) }),
      (dx, dy) => {
        setDrag(null);
        const size = Math.min(
          10,
          Math.max(1, Math.round((t.size ?? 1) + Math.max(dx, dy) / CELL)),
        );
        if (size !== (t.size ?? 1)) void resize({ tokenId: t._id, size });
      },
    );

  type Img = Box & { _id: Id<"images">; crop?: Crop };
  const boxOf = (i: Img): Box => ({ x: i.x, y: i.y, w: i.w, h: i.h });
  const snapCtx = (id: Id<"images">): SnapContext => ({
    cell: CELL,
    boardW: width,
    boardH: height,
    scale: view.s,
    others: (images ?? []).filter((o) => o._id !== id).map(boxOf),
  });
  // Drag a preview of the image, then write box and crop once on release. Hold Alt to bypass snap.
  const imageDrag = (
    e: React.PointerEvent,
    i: Img,
    next: (
      dx: number,
      dy: number,
      snap: boolean,
    ) => { box: Box; crop: Crop; guides?: SnapGuides },
  ) => {
    if (e.button !== 0) return;
    let alt = e.altKey;
    let last = { dx: 0, dy: 0 };
    const snapOn = () => settings.imageSnap && !alt;
    const onKey = (k: KeyboardEvent) => {
      if (k.altKey === alt) return;
      alt = k.altKey;
      setPreview({ id: i._id, ...next(last.dx, last.dy, snapOn()) });
    };
    addEventListener("keydown", onKey);
    addEventListener("keyup", onKey);
    dragBoard(
      e,
      view.s,
      (dx, dy) => {
        last = { dx, dy };
        setPreview({ id: i._id, ...next(dx, dy, snapOn()) });
      },
      (dx, dy) => {
        removeEventListener("keydown", onKey);
        removeEventListener("keyup", onKey);
        setPreview(null);
        if (dx || dy) {
          const res = next(dx, dy, snapOn());
          void updateImage({
            imageId: i._id,
            ...res.box,
            crop: res.crop,
          });
        }
      },
    );
  };
  const imageDown = (e: React.PointerEvent, i: Img) => {
    if (e.button !== 0 || space.current || tool !== "select") return; // let the board pan or measure
    setSelected({ kind: "image", id: i._id });
    imageDrag(e, i, (dx, dy, snap) => {
      const raw = { ...boxOf(i), x: i.x + dx, y: i.y + dy };
      return snap
        ? { ...snapMove(raw, snapCtx(i._id)), crop: i.crop ?? FULL }
        : { box: raw, crop: i.crop ?? FULL };
    });
  };
  // Corner handle keeps the picture's shape.
  const imageResize = (e: React.PointerEvent, i: Img) =>
    imageDrag(e, i, (dx, _dy, snap) => {
      if (snap)
        return {
          ...snapResize(boxOf(i), dx, snapCtx(i._id)),
          crop: i.crop ?? FULL,
        };
      const w = Math.max(16, i.w + dx);
      return {
        box: { ...boxOf(i), w, h: (w * i.h) / i.w },
        crop: i.crop ?? FULL,
      };
    });
  // Edge handles trim the picture without stretching it.
  const imageCrop = (e: React.PointerEvent, i: Img, edge: Edge) =>
    imageDrag(e, i, (dx, dy, snap) => {
      const delta = edge === "left" || edge === "right" ? dx : dy;
      return snap
        ? snapCrop(boxOf(i), i.crop ?? FULL, edge, delta, snapCtx(i._id))
        : cropEdge(boxOf(i), i.crop ?? FULL, edge, delta);
    });

  // A locked image passes drags through to panning; a quick second press selects it.
  // (Not onDoubleClick: the pan's pointer capture sends the click to the board instead.)
  const lastPress = useRef<{ id: string; at: number } | null>(null);
  const lockedDown = (e: React.PointerEvent, id: Id<"images">) => {
    if (e.button !== 0 || space.current || tool !== "select") return;
    const now = e.timeStamp;
    if (lastPress.current?.id === id && now - lastPress.current.at < 400) {
      e.stopPropagation();
      setSelected({ kind: "image", id });
      lastPress.current = null;
    } else lastPress.current = { id, at: now };
  };

  // DM drops pictures onto the map: library cards, files from the desktop, images from other sites.
  const dropTypes = (t: readonly string[]) =>
    t.includes(CHARACTER_DRAG) ||
    (isDm &&
      (t.includes(LIBRARY_DRAG) ||
        t.includes("Files") ||
        t.includes("text/uri-list")));
  const placeAt = (
    p: { id: Id<"library">; w: number; h: number },
    bx: number,
    by: number,
  ) => {
    const w = Math.min(p.w, width);
    const h = (w * p.h) / p.w;
    const full = w >= width;
    const at = (n: number) => Math.max(0, Math.round(n / CELL) * CELL);
    return addImage({
      stageId,
      libraryId: p.id,
      x: full ? 0 : at(bx - w / 2),
      y: at(by - h / 2),
      w,
      h,
    });
  };
  const dropPictures = async (dt: DataTransfer, bx: number, by: number) => {
    const card = dt.getData(LIBRARY_DRAG);
    if (card) return void (await placeAt(JSON.parse(card), bx, by));
    let files = [...dt.files].filter((f) => f.type.startsWith("image/"));
    const url = dt.getData("text/uri-list").split("\n")[0]?.trim();
    if (!files.length && url) files = [await fetchPicture(url)];
    if (!files.length) throw new Error("Drop a picture file");
    for (const [n, f] of files.entries())
      await placeAt(await uploadPicture(f), bx + n * CELL, by + n * CELL);
  };

  // Characters dragged in from the sidebar become tokens where they're dropped.
  const onDrop = (e: React.DragEvent) => {
    if (!dropTypes(e.dataTransfer.types)) return;
    e.preventDefault();
    const r = ref.current!.getBoundingClientRect();
    const bx = (e.clientX - r.left - view.x) / view.s;
    const by = (e.clientY - r.top - view.y) / view.s;
    const characterId = e.dataTransfer.getData(
      CHARACTER_DRAG,
    ) as Id<"characters">;
    if (!characterId) {
      if (layer !== "map") onSwitchLayer("map");
      void dropPictures(e.dataTransfer, bx, by).catch((err) =>
        alert(errorText(err)),
      );
      return;
    }
    if (layer === "map") onSwitchLayer("tokens");
    const x = Math.floor(bx / CELL);
    const y = Math.floor(by / CELL);
    void addToken({
      stageId,
      name: "",
      characterId,
      x,
      y,
      hidden: layer === "gm",
    });
  };

  const handle =
    "absolute -right-2 -bottom-2 size-4 cursor-nwse-resize rounded-[4px] border-2 border-deep bg-accent";

  const renderDrawing = (d: Doc<"drawings">) => {
    if (d.kind === "text") return renderText(d);
    const path = drawPath(d.kind, d.points);
    const mineToDelete = canDeleteDrawing(d);
    const isSel = selectedDrawings.includes(d._id);
    const moving = drag?.ids.includes(d._id) ? drag : null;
    const off = moving
      ? moving.snap
        ? [
            Math.round(moving.dx / CELL) * CELL,
            Math.round(moving.dy / CELL) * CELL,
          ]
        : [moving.dx, moving.dy]
      : null;
    return (
      <g
        key={d._id}
        transform={off ? `translate(${off[0]} ${off[1]})` : undefined}
        opacity={d.hidden ? 0.5 : undefined}
      >
        {isSel && (
          <path
            d={path}
            fill="none"
            stroke="#3b82f6"
            strokeOpacity={0.6}
            strokeWidth={d.width + 8 / view.s}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        <path
          d={path}
          fill={d.fill ?? "none"}
          stroke={d.color}
          strokeWidth={d.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {mineToDelete && tool === "select" && onLayer(d.hidden) && (
          <path
            d={path}
            fill={d.fill ? "transparent" : "none"}
            stroke="transparent"
            strokeWidth={Math.max(d.width, 14 / view.s)}
            className="pointer-events-auto cursor-pointer"
            style={{
              pointerEvents: d.fill ? "visiblePainted" : "stroke",
            }}
            onPointerDown={(e) => drawingDown(e, d._id)}
          />
        )}
      </g>
    );
  };

  const renderText = (d: Doc<"drawings">) => {
    if (!d.text) return null;
    const t = { ...d, text: d.text };
    const [x, y] = d.points;
    const box = textBox(t, x, y);
    const moving = drag?.ids.includes(d._id) ? drag : null;
    const off = moving
      ? moving.snap
        ? [
            Math.round(moving.dx / CELL) * CELL,
            Math.round(moving.dy / CELL) * CELL,
          ]
        : [moving.dx, moving.dy]
      : null;
    const pad = 4 / view.s;
    return (
      <g
        key={d._id}
        transform={off ? `translate(${off[0]} ${off[1]})` : undefined}
        opacity={d.hidden ? 0.5 : undefined}
      >
        {selectedDrawings.includes(d._id) && (
          <rect
            x={box.l - pad}
            y={box.t - pad}
            width={box.r - box.l + pad * 2}
            height={box.b - box.t + pad * 2}
            fill="none"
            stroke="#3b82f6"
            strokeWidth={2 / view.s}
            rx={4 / view.s}
          />
        )}
        <TextShape t={t} x={x} y={y} />
        {canDeleteDrawing(d) && tool === "select" && onLayer(d.hidden) && (
          <rect
            x={box.l}
            y={box.t}
            width={box.r - box.l}
            height={box.b - box.t}
            fill="transparent"
            className="pointer-events-auto cursor-pointer"
            onPointerDown={(e) => drawingDown(e, d._id)}
          />
        )}
      </g>
    );
  };

  const renderInk = (gm: boolean) =>
    ink && (layer === "gm") === gm ? (
      <path
        d={drawPath(ink.kind, ink.points)}
        fill={
          (ink.kind === "rect" || ink.kind === "ellipse") && settings.drawFill
            ? settings.drawFill
            : "none"
        }
        stroke={settings.drawColor}
        strokeWidth={settings.drawWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={gm ? 0.5 : undefined}
      />
    ) : null;

  return (
    <div
      ref={ref}
      className={`absolute inset-0 touch-none overflow-hidden bg-page select-none ${panning ? "cursor-grabbing" : tool === "pan" || spaceHeld ? "cursor-grab" : tool === "measure" || tool === "draw" || tool === "fog" || tool === "fx" ? "cursor-crosshair" : tool === "text" ? "cursor-text" : "cursor-default"}`}
      onPointerDown={boardDown}
      onContextMenu={(e) => e.preventDefault()}
      // Middle-click would start the browser's auto-scroll instead of panning.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onDragOver={(e) => dropTypes(e.dataTransfer.types) && e.preventDefault()}
      onDrop={onDrop}
    >
      <EffectsLayer stageId={stageId} meId={meId} view={view} />
      {menu && (
        <BoardMenu
          campaignId={campaignId}
          stageId={stageId}
          isDm={isDm}
          spot={menu}
          onCharacterSettings={(() => {
            const id = tokens?.find((t) => t._id === menu.tokenId)?.characterId;
            return isDm && id ? () => setSheetFor(id) : undefined;
          })()}
          onClose={() => setMenu(null)}
        />
      )}
      {sheetChar && (
        <CharacterSheet
          c={sheetChar}
          members={campaign.members}
          onClose={() => setSheetFor(null)}
        />
      )}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width,
          height,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
        }}
      >
        <div className="absolute inset-0 bg-card" />
        {isDm && (
          <div
            className="absolute z-30 flex -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize items-center gap-2"
            style={{ left: width, top: height, scale: 1 / view.s }}
            onPointerDown={resizeBoard}
            title="Drag to resize the play area"
          >
            <span className="size-4 rounded-[4px] border-2 border-deep bg-accent" />
            {sizing && (
              <span className="rounded-[6px] bg-deep/90 px-2 py-0.5 text-[12px] whitespace-nowrap text-fg tabular-nums">
                {sizing.cols} × {sizing.rows}
              </span>
            )}
          </div>
        )}
        {images?.map((i) => {
          const live = preview?.id === i._id ? preview : null;
          const b = live?.box ?? i;
          const c = live?.crop ?? i.crop ?? FULL;
          const isSel = selected?.kind === "image" && selected.id === i._id;
          const mapLayer = isDm && layer === "map";
          const editable = mapLayer && !i.locked;
          // Locked images let drags pan the map; double-click selects them to unlock.
          return (
            <div
              key={i._id}
              onPointerDown={
                editable
                  ? (e) => imageDown(e, i)
                  : mapLayer
                    ? (e) => lockedDown(e, i._id)
                    : undefined
              }
              className={`absolute ${editable ? "cursor-move" : mapLayer ? "" : "pointer-events-none"} ${isSel ? "outline-2 outline-accent" : ""}`}
              style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
            >
              <div className="absolute inset-0 overflow-hidden">
                {i.url && (
                  <img
                    src={i.url}
                    alt=""
                    draggable={false}
                    className="absolute max-w-none select-none"
                    style={{
                      width: b.w / c.w,
                      height: b.h / c.h,
                      left: (-c.x * b.w) / c.w,
                      top: (-c.y * b.h) / c.h,
                    }}
                  />
                )}
              </div>
              {isSel && editable && !cropping && (
                <div
                  className={handle}
                  style={{ scale: 1 / view.s }}
                  onPointerDown={(e) => imageResize(e, i)}
                />
              )}
              {isSel &&
                editable &&
                cropping &&
                (["left", "right", "top", "bottom"] as const).map((edge) => (
                  <div
                    key={edge}
                    onPointerDown={(e) => imageCrop(e, i, edge)}
                    className={`absolute rounded-full border-2 border-deep bg-accent ${edge === "left" || edge === "right" ? "top-1/2 h-10 w-3 -translate-y-1/2 cursor-ew-resize" : "left-1/2 h-3 w-10 -translate-x-1/2 cursor-ns-resize"} ${edge === "left" ? "-left-1.5" : edge === "right" ? "-right-1.5" : edge === "top" ? "-top-1.5" : "-bottom-1.5"}`}
                    style={{ scale: 1 / view.s }}
                  />
                ))}
            </div>
          );
        })}
        <div
          className={`pointer-events-none absolute inset-0 ${grid ? "" : "hidden"}`}
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px)",
            backgroundSize: `${CELL}px ${CELL}px`,
          }}
        />
        {/* Drawings sit over the grid and under their layer's tokens: GM layer below token layer. */}
        <svg className="pointer-events-none absolute inset-0 z-[4] size-full overflow-visible">
          {drawings?.filter((d) => d.hidden).map(renderDrawing)}
          {renderInk(true)}
        </svg>
        <svg className="pointer-events-none absolute inset-0 z-[8] size-full overflow-visible">
          {drawings?.filter((d) => !d.hidden).map(renderDrawing)}
          {renderInk(false)}
        </svg>
        {typing && (
          <TextEntry
            x={typing.x}
            y={typing.y}
            value={typing.text}
            onChange={(text) => setTypingBoth({ ...typing, text })}
            onDone={finishText}
            onCancel={() => setTypingBoth(null)}
          />
        )}
        <PingRings pings={pings} scale={view.s} />
        {/* Fog of war: opaque for players, dimmed for the DM. Above tokens; a token being dragged (z-20) shows through. */}
        {/* The DM also sees it while using the fog tool, to prepare before switching it on. */}
        {(stage.fog || (isDm && tool === "fog")) && fog && (
          <svg
            className="pointer-events-none absolute inset-0 z-[19] size-full overflow-visible"
            aria-hidden
          >
            <defs>
              <mask id="fog-mask" maskUnits="userSpaceOnUse" {...onScreen}>
                {/* Clear by default: only Hide shapes (and Cover all) add fog. */}
                <rect {...onScreen} fill="black" />
                {fogShapes!.map((f) =>
                  f.points ? (
                    <path
                      key={f._id}
                      d={fogPath(f.kind, f.points)}
                      fill={f.reveal ? "black" : "white"}
                    />
                  ) : (
                    <rect
                      key={f._id}
                      {...clipToScreen(
                        f.x * CELL,
                        f.y * CELL,
                        f.w * CELL,
                        f.h * CELL,
                      )}
                      fill={f.reveal ? "black" : "white"}
                    />
                  ),
                )}
                {fogLine && (
                  <path
                    d={fogPath(fogLine.kind, fogLine.points)}
                    fill={settings.fogHide ? "white" : "black"}
                  />
                )}
              </mask>
            </defs>
            <rect
              {...onScreen}
              fill="#12110f" // dark in both themes: fog should read as darkness, never a light wash
              opacity={isDm ? 0.55 : 1}
              mask="url(#fog-mask)"
            />
          </svg>
        )}
        {fogLine && (
          <svg
            className="pointer-events-none absolute inset-0 z-[19] size-full overflow-visible"
            aria-hidden
          >
            <path
              d={fogPath(fogLine.kind, fogLine.points)}
              fill="none"
              stroke={
                settings.fogHide ? "var(--color-fg3)" : "var(--color-accent)"
              }
              strokeWidth={2 / view.s}
              strokeDasharray={`${6 / view.s} ${4 / view.s}`}
            />
          </svg>
        )}
        {/* Fog shapes are editable with the Fog tool, or with Select on the GM layer while fog is on. */}
        {isDm &&
          fogShapes &&
          (tool === "fog" ||
            (tool === "select" && layer === "gm" && stage.fog)) && (
            <FogEditor
              byEdge={tool === "fog"}
              shapes={fogShapes}
              selected={fogSel}
              scale={view.s}
              onSelect={setFogSel}
              toBoard={toBoard}
              onPreview={setFogEdit}
              onCommit={(fogId, points) => void updateFog({ fogId, points })}
            />
          )}
        {/* Lingering effects are picked with the Select tool, like tokens. */}
        {tool === "select" && layer !== "map" && (
          <LingerEditor
            stageId={stageId}
            meId={meId}
            isDm={isDm}
            zoom={view.s}
            selected={fxSel}
            grouped={
              fxSel.length + selectedIds.length + selectedDrawings.length > 1
            }
            drag={drag}
            onSelect={(id, toggle) =>
              toggle
                ? select(
                    selectedIds,
                    selectedDrawings,
                    fxSel.includes(id)
                      ? fxSel.filter((x) => x !== id)
                      : [...fxSel, id],
                  )
                : select([], [], [id])
            }
            onGroupDrag={(e) =>
              groupDrag(
                e,
                (tokens ?? []).filter(
                  (x) => selectedIds.includes(x._id) && canControl(x),
                ),
                selectedDrawings,
                fxSel,
              )
            }
          />
        )}
        {tokens?.map((t) => {
          const d = drag?.ids.includes(t._id) ? drag : null;
          const mine = canControl(t);
          const isSel = selectedIds.includes(t._id);
          const px = Math.max(CELL, (t.size ?? 1) * CELL + (d?.grow ?? 0));
          return (
            <div
              key={t._id}
              data-frame={t.frame}
              onPointerDown={(e) => tokenDown(e, t)}
              className={`group absolute grid place-items-center p-1 ${onLayer(t.hidden) ? "" : "pointer-events-none"} ${mine ? "cursor-move" : "cursor-default"} ${d ? "z-20" : isSel ? "z-[15]" : t.hidden ? "z-[5]" : "z-10"}`}
              style={{
                width: px,
                height: px,
                transform: `translate(${t.x * CELL + (d?.dx ?? 0)}px, ${t.y * CELL + (d?.dy ?? 0)}px)`,
                transition: d
                  ? "none"
                  : "transform 200ms var(--ease-out), width 200ms var(--ease-out), height 200ms var(--ease-out)",
                opacity: t.hidden ? 0.5 : 1,
              }}
            >
              <TokenDisc
                frame={t.frame}
                imageUrl={t.imageUrl}
                label={initials(t.name)}
                fallbackColor={t.color}
                size={px}
                fontSize={px * 0.3}
                rotation={turn?.id === t._id ? turn.deg : (t.rotation ?? 0)}
                selected={isSel}
                className="size-full"
              />
              <MarkerBadges markers={t.markers ?? []} px={px} />
              {/* Token bars from the character: shown ones with a max, stacked above the token. */}
              <div className="pointer-events-none absolute bottom-full mb-1 flex w-full flex-col gap-[3px] px-1">
                {t.bars.map((b, i) =>
                  "show" in b && b.show && b.max ? (
                    <div
                      key={i}
                      className="relative h-[15px] overflow-hidden rounded-full bg-deep/85 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                    >
                      {/* Temp HP grows the bar past max: a pale piece right after the fill. */}
                      <div className="flex h-full">
                        {[
                          [
                            Math.max(0, Math.min(b.max, b.value ?? 0)),
                            BAR_COLORS[i],
                          ],
                          [b.temp ?? 0, "#f3d9a4"],
                        ].map(([n, color], k) => (
                          <div
                            key={k}
                            className="h-full transition-[width] duration-200 first:rounded-l-full last:rounded-r-full"
                            style={{
                              width: `${((n as number) / (b.max! + (b.temp ?? 0))) * 100}%`,
                              background: color as string,
                            }}
                          />
                        ))}
                      </div>
                      <span className="absolute inset-0 grid place-items-center text-[11px] leading-none font-semibold text-white tabular-nums [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
                        {b.value ?? 0} / {b.max}
                        {b.temp ? ` +${b.temp}` : ""}
                      </span>
                    </div>
                  ) : null,
                )}
              </div>
              {find?.id === t._id && (
                // Picked in the turn order: rings out from the token a few times.
                <span
                  key={find.at}
                  data-motion
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-1/2 rounded-full opacity-0"
                  style={{
                    width: px * 2.2,
                    height: px * 2.2,
                    translate: "-50% -50%",
                    border: `${5 / view.s}px solid #efe9de`,
                    boxShadow: `0 0 0 ${2 / view.s}px rgb(0 0 0 / 0.45), inset 0 0 0 ${2 / view.s}px rgb(0 0 0 / 0.45)`,
                    animation: "ping-ring 1.2s var(--ease-out) 3 both",
                  }}
                />
              )}
              {!t.hideName && (
                <span
                  className={`pointer-events-none absolute top-full mt-1 rounded-[6px] bg-deep/90 px-2 py-0.5 text-[16px] whitespace-nowrap transition-opacity ${isSel || d || t.showName || showNames ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                >
                  {t.name}
                  {(t.hidden || t.nameGmOnly) && (
                    <span className="text-fg3"> · GM</span>
                  )}
                </span>
              )}
              {mine && isSel && selectedIds.length === 1 && (
                <div
                  title="Drag to rotate (Shift snaps to 15°)"
                  className="absolute -top-1 -right-1 size-3.5 cursor-grab rounded-full border-2 border-deep bg-[#3b82f6] active:cursor-grabbing"
                  style={{ scale: 1 / view.s }}
                  onPointerDown={(e) => tokenRotate(e, t)}
                />
              )}
              {mine && isSel && selectedIds.length === 1 && !d && (
                <MarkerPicker
                  markers={t.markers ?? []}
                  scale={view.s}
                  onToggle={(marker) =>
                    void toggleMarker({ tokenId: t._id, marker })
                  }
                  onClear={() => void clearMarkers({ tokenId: t._id })}
                />
              )}
              {isDm && isSel && selectedIds.length === 1 && (
                <div
                  className={handle}
                  style={{ scale: 1 / view.s }}
                  onPointerDown={(e) => tokenResize(e, t)}
                />
              )}
            </div>
          );
        })}
        {ruler &&
          drag?.ids.includes(ruler.tokenId) &&
          (() => {
            const sz = ruler.size * CELL;
            const center = (c: { x: number; y: number }) => ({
              x: c.x * CELL + sz / 2,
              y: c.y * CELL + sz / 2,
            });
            const end = {
              x: ruler.start.x + Math.round(drag.dx / CELL),
              y: ruler.start.y + Math.round(drag.dy / CELL),
            };
            const cum = cumulativeSquares([
              ruler.start,
              ...ruler.waypoints,
              end,
            ]);
            const live = {
              x: ruler.start.x * CELL + drag.dx + sz / 2,
              y: ruler.start.y * CELL + drag.dy + sz / 2,
            };
            const total = cum[cum.length - 1];
            // Arrow ends at the token's edge, so the head isn't hidden under the token.
            const from = center(
              ruler.waypoints[ruler.waypoints.length - 1] ?? ruler.start,
            );
            const len = Math.hypot(live.x - from.x, live.y - from.y);
            const ux = len ? (live.x - from.x) / len : 0;
            const uy = len ? (live.y - from.y) / len : 0;
            const tip =
              len > sz / 2
                ? { x: live.x - (ux * sz) / 2, y: live.y - (uy * sz) / 2 }
                : live;
            const head = 16 / view.s; // constant size on screen at any zoom
            const arrow = [
              tip,
              {
                x: tip.x - ux * head - uy * head * 0.55,
                y: tip.y - uy * head + ux * head * 0.55,
              },
              {
                x: tip.x - ux * head + uy * head * 0.55,
                y: tip.y - uy * head - ux * head * 0.55,
              },
            ];
            const line = [
              ...[ruler.start, ...ruler.waypoints].map(center),
              { x: tip.x - ux * head * 0.6, y: tip.y - uy * head * 0.6 },
            ];
            return (
              <div className="pointer-events-none absolute inset-0 z-30">
                <svg className="absolute inset-0 size-full overflow-visible">
                  <polyline
                    points={line.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Tail dot where the move started; the arrowhead marks where it ends. */}
                  <circle
                    cx={line[0].x}
                    cy={line[0].y}
                    r={6 / view.s}
                    fill="var(--color-accent)"
                  />
                  {len > 1 && (
                    <polygon
                      points={arrow.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="var(--color-accent)"
                    />
                  )}
                </svg>
                {ruler.waypoints.map((w, i) => {
                  const c = center(w);
                  return (
                    <span
                      key={i}
                      className="absolute grid h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-accent bg-deep px-1 text-[11px] font-medium text-fg tabular-nums"
                      style={{ left: c.x, top: c.y, scale: 1 / view.s }}
                    >
                      {cum[i + 1] * FT_PER_SQ}
                    </span>
                  );
                })}
                <div
                  className="absolute flex origin-bottom -translate-x-1/2 -translate-y-full flex-col items-center rounded-[8px] border border-line bg-deep/95 px-2 py-1 leading-none"
                  style={{
                    left: live.x,
                    top: live.y - sz / 2 - 6 / view.s,
                    scale: 1 / view.s,
                  }}
                >
                  <span className="text-[15px] font-semibold tabular-nums">
                    {total * FT_PER_SQ} ft
                  </span>
                  <span className="mt-0.5 text-[11px] text-fg2 tabular-nums">
                    {total} sq
                  </span>
                </div>
              </div>
            );
          })()}
        {sharedMeasures
          ?.filter((r) => r.userId !== campaign.me.userId)
          .map((r) => (
            <MeasureOverlay
              key={r._id}
              m={r.m}
              s={view.s}
              cell={CELL}
              color={r.color}
            />
          ))}
        {(measuring ?? lingering) && (
          <MeasureOverlay
            m={(measuring ?? lingering)!}
            s={view.s}
            cell={CELL}
          />
        )}
        {marquee && (
          <div
            className="pointer-events-none absolute z-30 rounded-[2px]"
            style={{
              left: Math.min(marquee.x0, marquee.x1),
              top: Math.min(marquee.y0, marquee.y1),
              width: Math.abs(marquee.x1 - marquee.x0),
              height: Math.abs(marquee.y1 - marquee.y0),
              border: `${1 / view.s}px solid rgb(59 130 246)`,
              background: "rgb(59 130 246 / 0.15)",
            }}
          />
        )}
        {preview?.guides && (
          <div className="pointer-events-none absolute inset-0 z-30">
            {preview.guides.x !== undefined && (
              <div
                className="absolute top-0 bg-accent"
                style={{
                  left: preview.guides.x,
                  width: 1.5 / view.s,
                  height,
                }}
              />
            )}
            {preview.guides.y !== undefined && (
              <div
                className="absolute left-0 bg-accent"
                style={{
                  top: preview.guides.y,
                  height: 1.5 / view.s,
                  width,
                }}
              />
            )}
            {preview.guides.origin && (
              <div
                className="absolute top-0 left-0 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-deep bg-accent"
                style={{ scale: 1 / view.s }}
              />
            )}
          </div>
        )}
      </div>
      {selectedIds.length === 1 && !selectedDrawings.length && tokens && (
        <TokenActions
          token={tokens.find((t) => t._id === selectedIds[0])}
          isDm={isDm}
          meId={meId}
          campaign={campaign}
          barIds={barIds}
          onDone={() => setSelected(null)}
        />
      )}
      {selectedIds.length + selectedDrawings.length > 1 && tokens && (
        <GroupActions
          tokens={tokens.filter(
            (t) => selectedIds.includes(t._id) && canControl(t),
          )}
          drawingIds={selectedDrawings}
          onGm={layer === "gm"}
          isDm={isDm}
          barIds={barIds}
          onDone={() => setSelected(null)}
        />
      )}
      {selectedDrawings.length === 1 &&
        !selectedIds.length &&
        (() => {
          const d = drawings?.find((x) => x._id === selectedDrawings[0]);
          if (!d) return null;
          return (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
              <div
                className="hud pointer-events-auto flex items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span className="px-3 text-[13px] text-fg2">
                  Drawing by{" "}
                  {campaign.members.find((m) => m.userId === d.userId)?.name ??
                    "someone"}
                </span>
                {isDm && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void setDrawingsHidden({
                        drawingIds: selectedDrawings,
                        hidden: !d.hidden,
                      });
                      setSelected(null);
                    }}
                  >
                    {d.hidden ? (
                      <Eye size={16} strokeWidth={1.5} />
                    ) : (
                      <EyeOff size={16} strokeWidth={1.5} />
                    )}
                    {d.hidden ? "Move to token layer" : "Move to GM layer"}
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    void removeDrawing({ drawingId: selectedDrawings[0] });
                    setSelected(null);
                  }}
                >
                  <Trash2 size={16} strokeWidth={1.5} />
                  Delete
                </Button>
              </div>
            </div>
          );
        })()}
      {selected?.kind === "image" && isDm && images && (
        <ImageActions
          image={images.find((i) => i._id === selected.id)}
          cropping={cropping}
          setCropping={setCropping}
          onSnapTopLeft={() => {
            const img = images.find((i) => i._id === selected.id);
            if (img && !img.locked && (img.x !== 0 || img.y !== 0))
              void updateImage({
                imageId: img._id,
                x: 0,
                y: 0,
                w: img.w,
                h: img.h,
                crop: img.crop,
              });
          }}
          onDone={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function ImageActions({
  image,
  cropping,
  setCropping,
  onSnapTopLeft,
  onDone,
}: {
  image: { _id: Id<"images">; locked?: boolean } | undefined;
  cropping: boolean;
  setCropping: (on: boolean) => void;
  onSnapTopLeft: () => void;
  onDone: () => void;
}) {
  const remove = useMutation(api.images.remove);
  const setLocked = useMutation(api.images.setLocked);
  const { imageSnap } = useSettings();
  if (!image) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
      <div
        className="hud pointer-events-auto flex items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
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

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function GroupActions({
  tokens,
  drawingIds,
  onGm,
  isDm,
  barIds,
  onDone,
}: {
  tokens: Token[];
  drawingIds: Id<"drawings">[];
  onGm: boolean;
  isDm: boolean;
  barIds: Id<"tokens">[][];
  onDone: () => void;
}) {
  const remove = useMutation(api.tokens.remove);
  const removeDrawing = useMutation(api.drawings.remove);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const setHidden = useMutation(api.tokens.setHidden);
  const setDrawingsHidden = useMutation(api.drawings.setHidden);
  // Everything in one selection shares a layer (selection never crosses layers).
  const allHidden = tokens.length ? tokens.every((t) => t.hidden) : !!onGm;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center">
      <div
        className="hud pointer-events-auto flex items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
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
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              for (const t of tokens)
                void setHidden({ tokenId: t._id, hidden: !allHidden });
              if (drawingIds.length)
                void setDrawingsHidden({ drawingIds, hidden: !allHidden });
              onDone();
            }}
          >
            {allHidden ? (
              <Eye size={16} strokeWidth={1.5} />
            ) : (
              <EyeOff size={16} strokeWidth={1.5} />
            )}
            {allHidden ? "Move to token layer" : "Move to GM layer"}
          </Button>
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
function BarInput({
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

function TokenActions({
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
  const setHidden = useMutation(api.tokens.setHidden);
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
        className="hud pointer-events-auto flex items-center gap-1 rounded-[12px] border border-line bg-card/95 p-1 backdrop-blur-sm"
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
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void setHidden({ tokenId: token._id, hidden: !token.hidden });
              onDone();
            }}
          >
            {token.hidden ? (
              <Eye size={16} strokeWidth={1.5} />
            ) : (
              <EyeOff size={16} strokeWidth={1.5} />
            )}
            {token.hidden ? "Move to token layer" : "Move to GM layer"}
          </Button>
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
      className={`hud absolute top-3 left-3 z-30 ${className} rounded-[14px] border border-line bg-card p-4 shadow-[0_8px_24px_rgba(0,0,0,0.4)] motion-safe:animate-[rise_200ms_var(--ease-out)]`}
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
      className={`grid size-9 place-items-center rounded-[8px] transition-colors ${active ? "bg-raised text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-fg3 hover:bg-raised hover:text-fg"}`}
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
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !(e.target as HTMLElement).closest("[data-pill]")
      )
        setOpen(null);
    };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
    };
  }, [open]);

  return (
    <ul className="hud absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1">
      {members.map((m) => {
        const canKick = isDm && m.role !== "dm";
        const mine = m.userId === meId;
        const away = online !== undefined && !online.has(m.userId);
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
        const pill =
          "flex h-8 items-center gap-2 rounded-[8px] border border-line bg-card/90 px-3 text-[13px] backdrop-blur-sm";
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
