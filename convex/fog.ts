import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";
import { recorder } from "./history";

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

// DM reveals or re-fogs a freehand shape (closed outline in board pixels).
export const paint = mutation({
  args: {
    campaignId: v.id("campaigns"),
    reveal: v.boolean(),
    points: v.array(v.number()),
  },
  handler: async (ctx, { campaignId, reveal, points }) => {
    const me = await requireMember(ctx, campaignId, "dm");
    if (
      points.length < 6 ||
      points.length % 2 ||
      points.length > 4000 ||
      !points.every(Number.isFinite)
    )
      throw new ConvexError("Draw a bigger area");
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);
    const cell = (n: number) => Math.floor(n / 70); // bounding box in grid squares, for reference only
    const count = (
      await ctx.db
        .query("fog")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX_FOG)
    ).length;
    if (count >= MAX_FOG)
      throw new ConvexError(
        "Too many fog edits. Use Cover all or Reveal all to start fresh",
      );
    const x = cell(Math.min(...xs));
    const y = cell(Math.min(...ys));
    const id = await ctx.db.insert("fog", {
      campaignId,
      reveal,
      points: points.map((n) => Math.round(n)),
      x,
      y,
      w: cell(Math.max(...xs)) - x + 1,
      h: cell(Math.max(...ys)) - y + 1,
    });
    const rec = recorder(ctx);
    rec.created("fog", id);
    await rec.commit(campaignId, me);
  },
});

// DM starts over: everything fogged, or everything revealed.
export const reset = mutation({
  args: { campaignId: v.id("campaigns"), reveal: v.boolean() },
  handler: async (ctx, { campaignId, reveal }) => {
    const me = await requireMember(ctx, campaignId, "dm");
    const rec = recorder(ctx);
    const all = await ctx.db
      .query("fog")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_FOG);
    for (const f of all) {
      await rec.touch("fog", f._id);
      await ctx.db.delete("fog", f._id);
    }
    // Fog spans ±1000 squares (map images can sit past the board edge); this clears all of it.
    if (reveal)
      rec.created(
        "fog",
        await ctx.db.insert("fog", {
          campaignId,
          reveal: true,
          x: -1000,
          y: -1000,
          w: 2000,
          h: 2000,
        }),
      );
    await rec.commit(campaignId, me);
  },
});
