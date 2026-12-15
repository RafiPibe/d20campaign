import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "./ui";
import {
  clampCrop,
  coverScale,
  MAX_ZOOM,
  sourceRect,
  zoomCrop,
  type CropRect,
} from "./tokenCrop";

const STAGE = 280;
const DIAMETER = 240;

/** Interactive circular crop dialog for character token pictures. */
export function TokenCropModal({
  url,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  url: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (rect: CropRect) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [bad, setBad] = useState(false);
  const [view, setView] = useState({ zoom: 1, ox: 0, oy: 0 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Stop Escape from bubbling to CharacterSheet underneath.
      e.stopPropagation();
      if (!busy) onCancel();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [busy, onCancel]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !nat) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (busy) return;
      setView((v) =>
        zoomCrop(
          nat.w,
          nat.h,
          DIAMETER,
          v,
          v.zoom * Math.exp(-e.deltaY * 0.002),
        ),
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [nat, busy]);

  const setZoom = (next: number) => {
    if (!nat || busy) return;
    setView((v) => zoomCrop(nat.w, nat.h, DIAMETER, v, next));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !nat || busy) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const start = view;
    const sx = e.clientX;
    const sy = e.clientY;
    const move = (m: PointerEvent) => {
      setView(
        clampCrop(
          nat.w,
          nat.h,
          DIAMETER,
          start.zoom,
          start.ox + m.clientX - sx,
          start.oy + m.clientY - sy,
        ),
      );
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const scale = nat ? coverScale(nat.w, nat.h, DIAMETER) * view.zoom : 1;
  const dispW = nat ? nat.w * scale : 0;
  const dispH = nat ? nat.h * scale : 0;
  const left = STAGE / 2 - dispW / 2 + view.ox;
  const top = STAGE / 2 - dispH / 2 + view.oy;
  const resettable = view.zoom !== 1 || view.ox !== 0 || view.oy !== 0;

  return createPortal(
    <div
      className="hud fixed inset-0 z-[60] grid place-items-center bg-deep/70 p-4"
      onPointerDown={(e) => {
        // Keep portal events from reaching the board behind CharacterSheet.
        e.stopPropagation();
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Crop token picture"
        className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
      >
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-medium">Crop token picture</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onCancel}
            className="grid size-8 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg disabled:opacity-40"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </header>

        <div className="flex flex-col gap-3 p-4">
          <div
            ref={stageRef}
            onPointerDown={onPointerDown}
            className={`relative mx-auto size-[280px] touch-none overflow-hidden rounded-[12px] border border-line bg-deep select-none ${nat && !busy ? "cursor-grab active:cursor-grabbing" : ""}`}
          >
            <img
              src={url}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w > 0 && h > 0) setNat({ w, h });
                else setBad(true);
              }}
              onError={() => setBad(true)}
              className={`pointer-events-none absolute max-w-none select-none ${nat ? "" : "opacity-0"}`}
              style={
                nat
                  ? { left, top, width: dispW, height: dispH }
                  : undefined
              }
            />
            {!nat && (
              <p className="absolute inset-0 grid place-items-center px-4 text-center text-[13px] text-fg3">
                {bad ? (
                  <span className="text-neg">Couldn&apos;t read that picture</span>
                ) : (
                  "Loading picture"
                )}
              </p>
            )}
            <svg
              viewBox="0 0 280 280"
              className="pointer-events-none absolute inset-0 size-full"
              aria-hidden
            >
              <path
                d="M0 0 H280 V280 H0 Z M140 20 a120 120 0 1 0 0 240 a120 120 0 1 0 0 -240 Z"
                fillRule="evenodd"
                fill="rgb(18 17 15 / 0.68)"
              />
              <circle
                cx={140}
                cy={140}
                r={120}
                fill="none"
                stroke="rgb(255 255 255 / 0.55)"
                strokeWidth={1.5}
              />
            </svg>
          </div>

          <p className="text-center text-[12px] text-fg3">
            Drag to position, scroll or slide to zoom
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={!nat || busy || view.zoom <= 1}
              onClick={() => setZoom(view.zoom - 0.25)}
              className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-line bg-raised text-fg2 hover:border-line-strong hover:text-fg disabled:opacity-40"
            >
              <ZoomOut size={15} strokeWidth={1.5} />
            </button>
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              disabled={!nat || busy}
              value={view.zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="min-w-0 flex-1 accent-[var(--color-accent)]"
            />
            <button
              type="button"
              aria-label="Zoom in"
              disabled={!nat || busy || view.zoom >= MAX_ZOOM}
              onClick={() => setZoom(view.zoom + 0.25)}
              className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-line bg-raised text-fg2 hover:border-line-strong hover:text-fg disabled:opacity-40"
            >
              <ZoomIn size={15} strokeWidth={1.5} />
            </button>
            <span className="w-10 text-right text-[12px] text-fg2 tabular-nums">
              {view.zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              aria-label="Reset crop"
              title="Reset"
              disabled={!nat || busy || !resettable}
              onClick={() => setView({ zoom: 1, ox: 0, oy: 0 })}
              className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-line bg-raised text-fg2 hover:border-line-strong hover:text-fg disabled:opacity-40"
            >
              <RotateCcw size={14} strokeWidth={1.5} />
            </button>
          </div>

          {error && <p className="text-[13px] text-neg">{error}</p>}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={busy || !nat || bad}
            onClick={() =>
              nat &&
              onConfirm(
                sourceRect(nat.w, nat.h, DIAMETER, view.zoom, view.ox, view.oy),
              )
            }
          >
            {busy ? "Uploading" : "Use picture"}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
