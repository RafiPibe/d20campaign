import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import type { TokenFrame } from "./TokenFrame";

// Shared by the table shell and the board: grid size, campaign shape, tools and layers.
export const CELL = 70; // px per grid square at zoom 1

export type Campaign = NonNullable<ReturnType<typeof useCampaign>>;

export const useCampaign = (campaignId: Id<"campaigns">) =>
  useQuery(api.campaigns.get, { campaignId });

export type Stage = Campaign["stages"][number];

// Board size in squares. Without an explicit height it grows to cover the lowest image.
export function boardSize(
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
export function zoomAt(
  v: { x: number; y: number; s: number },
  f: number,
  px = 200,
  py = 200,
) {
  const s = Math.min(3, Math.max(0.02, v.s * f));
  return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s };
}

export type Box = { x: number; y: number; w: number; h: number };
export type Token = Doc<"tokens"> & {
  layer: Layer;
  controllers: Id<"users">[];
  frame?: TokenFrame;
  imageUrl: string | null;
};
export type Tool =
  "select" | "pan" | "measure" | "draw" | "text" | "fx" | "fog";
export type Layer = "map" | "gm" | "tokens";
export type Selection =
  | { kind: "tokens"; ids: Id<"tokens">[]; drawings?: Id<"drawings">[] }
  | { kind: "image"; id: Id<"images"> }
  | null;
