import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";

const KEEP = 20;

export const recent = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId);
    return await ctx.db
      .query("pings")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .order("desc")
      .take(KEEP);
  },
});

export const send = mutation({
  args: { campaignId: v.id("campaigns"), x: v.number(), y: v.number() },
  handler: async (ctx, { campaignId, x, y }) => {
    const me = await requireMember(ctx, campaignId);
    if (!Number.isFinite(x) || !Number.isFinite(y))
      throw new ConvexError("Bad spot");
    await ctx.db.insert("pings", {
      campaignId,
      x: Math.round(x),
      y: Math.round(y),
      color: me.color,
    });
    const old = await ctx.db
      .query("pings")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .order("desc")
      .take(KEEP + 10);
    for (const p of old.slice(KEEP)) await ctx.db.delete("pings", p._id);
  },
});
