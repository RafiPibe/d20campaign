import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireStage, stageAccess } from "./access";

const KEEP = 20;

export const recent = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    return await ctx.db
      .query("pings")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .order("desc")
      .take(KEEP);
  },
});

export const send = mutation({
  args: { stageId: v.id("stages"), x: v.number(), y: v.number() },
  handler: async (ctx, { stageId, x, y }) => {
    const { stage, me } = await requireStage(ctx, stageId);
    if (!Number.isFinite(x) || !Number.isFinite(y))
      throw new ConvexError("Bad spot");
    await ctx.db.insert("pings", {
      campaignId: stage.campaignId,
      stageId,
      x: Math.round(x),
      y: Math.round(y),
      color: me.color,
    });
    const old = await ctx.db
      .query("pings")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .order("desc")
      .take(KEEP + 10);
    for (const p of old.slice(KEEP)) await ctx.db.delete("pings", p._id);
  },
});
