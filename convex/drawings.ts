import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireMember, requireStage, stageAccess } from "./access";
import { recorder } from "./history";

const MAX_DRAWINGS = 500;
const MAX_COORDS = 4000;
const HEX = /^#[0-9a-f]{6}$/i;
const FONTS = ["sans", "serif", "cinzel", "mono"]; // keep in step with src/TextTool.tsx

export const list = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    const me = a.me;
    const all = await ctx.db
      .query("drawings")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(MAX_DRAWINGS);
    // GM-layer drawings never leave the server for players.
    return me.role === "dm" ? all : all.filter((d) => !d.hidden);
  },
});

export const add = mutation({
  args: {
    stageId: v.id("stages"),
    kind: v.union(
      v.literal("free"),
      v.literal("line"),
      v.literal("rect"),
      v.literal("ellipse"),
      v.literal("text"),
    ),
    points: v.array(v.number()),
    color: v.string(),
    fill: v.optional(v.string()),
    width: v.number(),
    hidden: v.optional(v.boolean()),
    text: v.optional(v.string()),
    font: v.optional(v.string()),
    bold: v.optional(v.boolean()),
    italic: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { stageId, kind, points, color, fill, width, hidden, ...type },
  ) => {
    const { stage, me } = await requireStage(ctx, stageId);
    const campaignId = stage.campaignId;
    if (
      points.length < 2 ||
      points.length % 2 ||
      points.length > MAX_COORDS ||
      !points.every(Number.isFinite)
    )
      throw new ConvexError("That drawing is too long");
    if (!HEX.test(color) || (fill !== undefined && !HEX.test(fill)))
      throw new ConvexError("Pick a colour");
    const isText = kind === "text";
    const text = type.text?.trim();
    if (isText && (!text || text.length > 1000 || points.length !== 2))
      throw new ConvexError("Text must be 1 to 1000 characters");
    if (isText && type.font !== undefined && !FONTS.includes(type.font))
      throw new ConvexError("Unknown font");
    const count = (
      await ctx.db
        .query("drawings")
        .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
        .take(MAX_DRAWINGS)
    ).length;
    if (count >= MAX_DRAWINGS)
      throw new ConvexError(
        `The map holds ${MAX_DRAWINGS} drawings. Clear some first`,
      );
    const id = await ctx.db.insert("drawings", {
      campaignId,
      stageId,
      userId: me.userId,
      kind,
      points: points.map((n) => Math.round(n * 10) / 10),
      color,
      fill,
      width: Math.min(isText ? 200 : 50, Math.max(1, width)),
      ...(isText && {
        text,
        font: type.font,
        bold: type.bold || undefined,
        italic: type.italic || undefined,
      }),
      hidden: me.role === "dm" && hidden ? true : undefined, // only the DM draws on the GM layer
    });
    const rec = recorder(ctx);
    rec.created("drawings", id);
    await rec.commit(campaignId, me);
    return id;
  },
});

export const remove = mutation({
  args: { drawingId: v.id("drawings") },
  handler: async (ctx, { drawingId }) => {
    const d = await ctx.db.get("drawings", drawingId);
    if (!d) return;
    const me = await requireMember(ctx, d.campaignId);
    if (me.role !== "dm" && (d.hidden || d.userId !== me.userId))
      throw new ConvexError("You can only delete your own drawings");
    const rec = recorder(ctx);
    await rec.touch("drawings", drawingId);
    await ctx.db.delete("drawings", drawingId);
    await rec.commit(d.campaignId, me);
  },
});

// DM clears every drawing; a player clears only their own.
export const clear = mutation({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const { stage, me } = await requireStage(ctx, stageId);
    const campaignId = stage.campaignId;
    const all = await ctx.db
      .query("drawings")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(MAX_DRAWINGS);
    const rec = recorder(ctx);
    for (const d of all)
      if (me.role === "dm" || (!d.hidden && d.userId === me.userId)) {
        await rec.touch("drawings", d._id);
        await ctx.db.delete("drawings", d._id);
      }
    await rec.commit(campaignId, me);
  },
});

// Move several drawings by the same offset (group drags). DM moves any, players their own.
export const move = mutation({
  args: {
    drawingIds: v.array(v.id("drawings")),
    dx: v.number(),
    dy: v.number(),
  },
  handler: async (ctx, { drawingIds, dx, dy }) => {
    if (drawingIds.length > 200)
      throw new ConvexError("Move at most 200 drawings at once");
    if (!Number.isFinite(dx) || !Number.isFinite(dy))
      throw new ConvexError("Bad offset");
    const rec = recorder(ctx);
    let who: { campaignId: Id<"campaigns">; me: Doc<"members"> } | null = null;
    for (const id of drawingIds) {
      const d = await ctx.db.get("drawings", id);
      if (!d) continue;
      const me = await requireMember(ctx, d.campaignId);
      who = { campaignId: d.campaignId, me };
      await rec.touch("drawings", id);
      if (me.role !== "dm" && (d.hidden || d.userId !== me.userId))
        throw new ConvexError("You can only move your own drawings");
      const points = d.points.map(
        (n, i) => Math.round((n + (i % 2 ? dy : dx)) * 10) / 10,
      );
      await ctx.db.patch("drawings", id, { points });
    }
    if (who) await rec.commit(who.campaignId, who.me);
  },
});

// DM moves drawings between the token layer and the GM layer.
export const setHidden = mutation({
  args: { drawingIds: v.array(v.id("drawings")), hidden: v.boolean() },
  handler: async (ctx, { drawingIds, hidden }) => {
    const rec = recorder(ctx);
    let who: { campaignId: Id<"campaigns">; me: Doc<"members"> } | null = null;
    for (const id of drawingIds.slice(0, 200)) {
      const d = await ctx.db.get("drawings", id);
      if (!d) continue;
      who = {
        campaignId: d.campaignId,
        me: await requireMember(ctx, d.campaignId, "dm"),
      };
      await rec.touch("drawings", id);
      await ctx.db.patch("drawings", id, { hidden });
    }
    if (who) await rec.commit(who.campaignId, who.me);
  },
});
