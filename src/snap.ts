import { cropEdge, type Box, type Crop, type Edge } from "./crop";

export type SnapGuides = { x?: number; y?: number; origin?: boolean };

export type SnapContext = {
  cell: number;
  boardW: number;
  boardH: number;
  scale: number;
  others: readonly Box[];
};

type Candidate = { pos: number; guide: number; dist: number; rank: number };

function tolerances(ctx: SnapContext) {
  const s = Math.max(0.02, ctx.scale);
  return {
    origin: Math.min(ctx.cell * 1.5, 22 / s),
    board: Math.min(ctx.cell * 0.9, 14 / s),
    other: Math.min(ctx.cell * 0.4, 10 / s),
    grid: Math.min(ctx.cell * 0.32, 10 / s),
  };
}

function bestCandidate(candidates: Candidate[]): Candidate | null {
  let best: Candidate | null = null;
  for (const c of candidates) {
    if (
      !best ||
      c.dist < best.dist - 1e-6 ||
      (Math.abs(c.dist - best.dist) <= 1e-6 && c.rank < best.rank)
    ) {
      best = c;
    }
  }
  return best;
}

function snapMoveAxis(
  pos: number,
  size: number,
  boardSize: number,
  otherLines: readonly number[],
  ctx: SnapContext,
): { pos: number; guide?: number; isOrigin: boolean } {
  const tol = tolerances(ctx);
  if (Math.abs(pos) <= tol.origin) {
    return { pos: 0, guide: 0, isOrigin: true };
  }

  const candidates: Candidate[] = [];
  const endDist = Math.abs(pos + size - boardSize);
  if (endDist <= tol.board) {
    candidates.push({
      pos: boardSize - size,
      guide: boardSize,
      dist: endDist,
      rank: 1,
    });
  }

  for (const line of otherLines) {
    const startDist = Math.abs(pos - line);
    if (startDist <= tol.other) {
      candidates.push({ pos: line, guide: line, dist: startDist, rank: 2 });
    }
    const edgeDist = Math.abs(pos + size - line);
    if (edgeDist <= tol.other) {
      candidates.push({
        pos: line - size,
        guide: line,
        dist: edgeDist,
        rank: 2,
      });
    }
  }

  const grid = Math.round(pos / ctx.cell) * ctx.cell;
  const gridDist = Math.abs(pos - grid);
  if (gridDist <= tol.grid) {
    candidates.push({ pos: grid, guide: grid, dist: gridDist, rank: 3 });
  }

  const best = bestCandidate(candidates);
  return best
    ? { pos: best.pos, guide: best.guide, isOrigin: false }
    : { pos, isOrigin: false };
}

function edgeSnapCandidates(
  rawEdge: number,
  minEdge: number,
  boardEdge: number | null,
  otherLines: readonly number[],
  ctx: SnapContext,
): Candidate[] {
  const tol = tolerances(ctx);
  const candidates: Candidate[] = [];
  const push = (target: number, limit: number, rank: number) => {
    if (target < minEdge) return;
    const dist = Math.abs(rawEdge - target);
    if (dist <= limit)
      candidates.push({ pos: target, guide: target, dist, rank });
  };

  if (boardEdge !== null) push(boardEdge, tol.board, 1);
  for (const line of otherLines) push(line, tol.other, 2);
  push(Math.round(rawEdge / ctx.cell) * ctx.cell, tol.grid, 3);
  return candidates;
}

function alignedLine(
  val: number,
  boardEdge: number,
  otherLines: readonly number[],
  cell: number,
): number | undefined {
  if (Math.abs(val - boardEdge) < 0.5) return boardEdge;
  for (const line of otherLines) {
    if (Math.abs(val - line) < 0.5) return line;
  }
  const grid = Math.round(val / cell) * cell;
  if (Math.abs(val - grid) < 0.5) return grid;
  return undefined;
}

/**
 * Snap a dragged image box to the board top-left origin first, then board edges,
 * neighboring images, and grid lines.
 */
export function snapMove(
  box: Box,
  ctx: SnapContext,
): { box: Box; guides: SnapGuides } {
  const otherXs = ctx.others.flatMap((o) => [o.x, o.x + o.w]);
  const otherYs = ctx.others.flatMap((o) => [o.y, o.y + o.h]);
  const sx = snapMoveAxis(box.x, box.w, ctx.boardW, otherXs, ctx);
  const sy = snapMoveAxis(box.y, box.h, ctx.boardH, otherYs, ctx);

  const guides: SnapGuides = {};
  if (sx.guide !== undefined) guides.x = sx.guide;
  if (sy.guide !== undefined) guides.y = sy.guide;
  if (sx.isOrigin && sy.isOrigin) guides.origin = true;

  return {
    box: { ...box, x: sx.pos, y: sy.pos },
    guides,
  };
}

/**
 * Snap an aspect-ratio-preserving corner resize to board edges, other images, or grid lines.
 */
export function snapResize(
  box: Box,
  dx: number,
  ctx: SnapContext,
): { box: Box; guides: SnapGuides } {
  const ratio = box.h / box.w;
  const rawW = Math.max(16, box.w + dx);
  const rawH = rawW * ratio;
  const otherXs = ctx.others.flatMap((o) => [o.x, o.x + o.w]);
  const otherYs = ctx.others.flatMap((o) => [o.y, o.y + o.h]);

  const bx = bestCandidate(
    edgeSnapCandidates(box.x + rawW, box.x + 16, ctx.boardW, otherXs, ctx),
  );
  const by = bestCandidate(
    edgeSnapCandidates(
      box.y + rawH,
      box.y + 16 * ratio,
      ctx.boardH,
      otherYs,
      ctx,
    ),
  );

  let w = rawW;
  let h = rawH;
  if (
    bx &&
    (!by ||
      bx.dist < by.dist - 1e-6 ||
      (Math.abs(bx.dist - by.dist) <= 1e-6 && bx.rank <= by.rank))
  ) {
    w = bx.pos - box.x;
    h = w * ratio;
  } else if (by) {
    h = by.pos - box.y;
    w = h / ratio;
  }

  const guides: SnapGuides = {};
  const gx = alignedLine(box.x + w, ctx.boardW, otherXs, ctx.cell);
  const gy = alignedLine(box.y + h, ctx.boardH, otherYs, ctx.cell);
  if (gx !== undefined) guides.x = gx;
  if (gy !== undefined) guides.y = gy;

  return { box: { ...box, w, h }, guides };
}

/**
 * Snap an edge crop drag to board edges (including top/left origin), other images, or grid lines.
 */
export function snapCrop(
  box: Box,
  crop: Crop,
  edge: Edge,
  delta: number,
  ctx: SnapContext,
): { box: Box; crop: Crop; guides: SnapGuides } {
  const tol = tolerances(ctx);
  const isX = edge === "left" || edge === "right";
  const isStart = edge === "left" || edge === "top";
  const rawEdge =
    edge === "left"
      ? box.x + delta
      : edge === "right"
        ? box.x + box.w + delta
        : edge === "top"
          ? box.y + delta
          : box.y + box.h + delta;

  const otherLines = ctx.others.flatMap((o) =>
    isX ? [o.x, o.x + o.w] : [o.y, o.y + o.h],
  );
  const boardEdge = isStart ? 0 : isX ? ctx.boardW : ctx.boardH;

  let target: number | undefined;
  if (isStart && Math.abs(rawEdge) <= tol.origin) {
    target = 0;
  } else {
    const minEdge = isStart ? -Infinity : (isX ? box.x : box.y) + 8;
    const best = bestCandidate(
      edgeSnapCandidates(
        rawEdge,
        minEdge,
        isStart ? null : boardEdge,
        otherLines,
        ctx,
      ),
    );
    if (best) target = best.pos;
  }

  const snappedDelta =
    target !== undefined ? delta + (target - rawEdge) : delta;
  const res = cropEdge(box, crop, edge, snappedDelta);
  const actual =
    edge === "left"
      ? res.box.x
      : edge === "right"
        ? res.box.x + res.box.w
        : edge === "top"
          ? res.box.y
          : res.box.y + res.box.h;

  const guides: SnapGuides = {};
  if (target !== undefined && Math.abs(actual - target) < 0.5) {
    if (isX) guides.x = target;
    else guides.y = target;
  }
  return { ...res, guides };
}
