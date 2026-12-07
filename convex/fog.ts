import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember, requireStage, stageAccess } from "./access";
import { recorder } from "./history";

const MAX_FOG = 500;

export const list = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    return await ctx.db
      .query("fog")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(MAX_FOG);
  },
});

export const setEnabled = mutation({
  args: { stageId: v.id("stages"), on: v.boolean() },
  handler: async (ctx, { stageId, on }) => {
    await requireStage(ctx, stageId, "dm");
    await ctx.db.patch("stages", stageId, { fog: on });
  },
});

const kindArg = v.optional(v.literal("ellipse")); // unset = polygon (freehand or rectangle)

// Checks a shape and works out its bounding box in grid squares (kept for reference).
function shape(points: number[], kind: "ellipse" | undefined) {
  const ok =
    points.length % 2 === 0 &&
    points.length <= 4000 &&
    points.every(Number.isFinite) &&
    (kind === "ellipse" ? points.length === 4 : points.length >= 6);
  if (!ok) throw new ConvexError("Draw a bigger area");
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  const cell = (n: number) => Math.floor(n / 70);
  const x = cell(Math.min(...xs));
  const y = cell(Math.min(...ys));
  return {
    points: points.map((n) => Math.round(n)),
    x,
    y,
    w: cell(Math.max(...xs)) - x + 1,
    h: cell(Math.max(...ys)) - y + 1,
  };
}

// DM reveals or re-fogs a shape (outline points in board pixels; an ellipse is its two box corners).
export const paint = mutation({
  args: {
    stageId: v.id("stages"),
    reveal: v.boolean(),
    points: v.array(v.number()),
    kind: kindArg,
  },
  handler: async (ctx, { stageId, reveal, points, kind }) => {
    const { stage, me } = await requireStage(ctx, stageId, "dm");
    const campaignId = stage.campaignId;
    const s = shape(points, kind);
    const count = (
      await ctx.db
        .query("fog")
        .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
        .take(MAX_FOG)
    ).length;
    if (count >= MAX_FOG)
      throw new ConvexError(
        "Too many fog edits. Use Cover all or Reveal all to start fresh",
      );
    const id = await ctx.db.insert("fog", {
      campaignId,
      stageId,
      reveal,
      kind,
      ...s,
    });
    const rec = recorder(ctx);
    rec.created("fog", id);
    await rec.commit(campaignId, me);
  },
});

// DM reshapes a fog area: moved points or a resize.
export const update = mutation({
  args: { fogId: v.id("fog"), points: v.array(v.number()) },
  handler: async (ctx, { fogId, points }) => {
    const f = await ctx.db.get("fog", fogId);
    if (!f) throw new ConvexError("That fog area is gone");
    const me = await requireMember(ctx, f.campaignId, "dm");
    const rec = recorder(ctx);
    await rec.touch("fog", fogId);
    await ctx.db.patch("fog", fogId, shape(points, f.kind));
    await rec.commit(f.campaignId, me);
  },
});

// DM deletes one fog area.
export const remove = mutation({
  args: { fogId: v.id("fog") },
  handler: async (ctx, { fogId }) => {
    const f = await ctx.db.get("fog", fogId);
    if (!f) return;
    const me = await requireMember(ctx, f.campaignId, "dm");
    const rec = recorder(ctx);
    await rec.touch("fog", fogId);
    await ctx.db.delete("fog", fogId);
    await rec.commit(f.campaignId, me);
  },
});

// DM starts over: everything fogged, or everything revealed.
export const reset = mutation({
  args: { stageId: v.id("stages"), reveal: v.boolean() },
  handler: async (ctx, { stageId, reveal }) => {
    const { stage, me } = await requireStage(ctx, stageId, "dm");
    const campaignId = stage.campaignId;
    const rec = recorder(ctx);
    const all = await ctx.db
      .query("fog")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(MAX_FOG);
    for (const f of all) {
      await rec.touch("fog", f._id);
      await ctx.db.delete("fog", f._id);
    }
    // The map is clear unless fogged, so "reveal all" just clears; "cover all" adds one
    // area spanning ±1000 squares (map images can sit past the board edge).
    if (!reveal)
      rec.created(
        "fog",
        await ctx.db.insert("fog", {
          campaignId,
          stageId,
          reveal: false,
          x: -1000,
          y: -1000,
          w: 2000,
          h: 2000,
        }),
      );
    await rec.commit(campaignId, me);
  },
});
