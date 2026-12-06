import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";

const MAX_FOG = 500;

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId);
    return await ctx.db
      .query("fog")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_FOG);
  },
});

export const setEnabled = mutation({
  args: { campaignId: v.id("campaigns"), on: v.boolean() },
  handler: async (ctx, { campaignId, on }) => {
    await requireMember(ctx, campaignId, "dm");
    await ctx.db.patch("campaigns", campaignId, { fog: on });
  },
});

// DM reveals or re-fogs a rectangle of grid cells.
export const paint = mutation({
  args: {
    campaignId: v.id("campaigns"),
    reveal: v.boolean(),
    x: v.number(),
    y: v.number(),
    w: v.number(),
    h: v.number(),
  },
  handler: async (ctx, { campaignId, reveal, x, y, w, h }) => {
    await requireMember(ctx, campaignId, "dm");
    const r = [x, y, w, h].map(Math.round);
    if (!r.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000) || r[2] < 1 || r[3] < 1)
      throw new ConvexError("Drag a bigger area");
    const count = (
      await ctx.db
        .query("fog")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX_FOG)
    ).length;
    if (count >= MAX_FOG)
      throw new ConvexError("Too many fog edits. Use Cover all or Reveal all to start fresh");
    await ctx.db.insert("fog", { campaignId, reveal, x: r[0], y: r[1], w: r[2], h: r[3] });
  },
});

// DM starts over: everything fogged, or everything revealed.
export const reset = mutation({
  args: { campaignId: v.id("campaigns"), reveal: v.boolean() },
  handler: async (ctx, { campaignId, reveal }) => {
    await requireMember(ctx, campaignId, "dm");
    const all = await ctx.db
      .query("fog")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_FOG);
    for (const f of all) await ctx.db.delete("fog", f._id);
    // Fog spans ±1000 squares (map images can sit past the board edge); this clears all of it.
    if (reveal)
      await ctx.db.insert("fog", { campaignId, reveal: true, x: -1000, y: -1000, w: 2000, h: 2000 });
  },
});
