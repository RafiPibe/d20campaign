import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireStage, stageAccess } from "./access";
import { measurementValidator } from "./schema";

// Everyone's live measures on a stage (the caller filters out their own).
export const list = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    return await ctx.db
      .query("measures")
      .withIndex("by_stageId_and_userId", (q) => q.eq("stageId", stageId))
      .take(50);
  },
});

// Share (or update) what I'm measuring.
export const set = mutation({
  args: { stageId: v.id("stages"), m: measurementValidator },
  handler: async (ctx, { stageId, m }) => {
    const { stage, me } = await requireStage(ctx, stageId);
    const pts = [m.start, m.end, ...m.waypoints];
    if (
      m.waypoints.length > 50 ||
      !pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    )
      throw new ConvexError("Bad measure");
    const mine = await ctx.db
      .query("measures")
      .withIndex("by_stageId_and_userId", (q) =>
        q.eq("stageId", stageId).eq("userId", me.userId),
      )
      .unique();
    if (mine) await ctx.db.patch("measures", mine._id, { m, color: me.color });
    else
      await ctx.db.insert("measures", {
        campaignId: stage.campaignId,
        stageId,
        userId: me.userId,
        color: me.color,
        m,
      });
  },
});

// Stop sharing my measure.
export const clear = mutation({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a) return;
    const mine = await ctx.db
      .query("measures")
      .withIndex("by_stageId_and_userId", (q) =>
        q.eq("stageId", stageId).eq("userId", a.me.userId),
      )
      .unique();
    if (mine) await ctx.db.delete("measures", mine._id);
  },
});
