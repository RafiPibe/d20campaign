import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember, requireStage, stageAccess } from "./access";
import { EFFECT_KINDS, ELEMENTS, modeOf } from "./effectTypes";

const KEEP = 20;

export const recent = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    return await ctx.db
      .query("effects")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .order("desc")
      .take(KEEP);
  },
});

// Anyone at the table can cast. Aimed effects are fire-and-forget; held ones stay until `end`.
export const cast = mutation({
  args: {
    stageId: v.id("stages"),
    kind: v.string(),
    element: v.string(),
    points: v.array(v.number()),
    nonce: v.optional(v.string()),
  },
  handler: async (ctx, { stageId, kind, element, points, nonce }) => {
    const { stage, me } = await requireStage(ctx, stageId);
    if (!EFFECT_KINDS.some((k) => k.id === kind))
      throw new ConvexError("Unknown effect");
    if (!ELEMENTS.some((e) => e.id === element))
      throw new ConvexError("Unknown element");
    if (
      points.length !== (modeOf(kind) === "aim" ? 4 : 2) ||
      !points.every(Number.isFinite)
    )
      throw new ConvexError("Bad spot");
    if (nonce !== undefined && nonce.length > 64)
      throw new ConvexError("Bad nonce");
    const id = await ctx.db.insert("effects", {
      nonce,
      campaignId: stage.campaignId,
      stageId,
      userId: me.userId,
      kind,
      element,
      points: points.map(Math.round),
    });
    const old = await ctx.db
      .query("effects")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .order("desc")
      .take(KEEP + 10);
    for (const e of old.slice(KEEP)) await ctx.db.delete("effects", e._id);
    return id;
  },
});

// Held effects follow the caster's cursor. The caster sends a few updates a second.
export const move = mutation({
  args: { effectId: v.id("effects"), x: v.number(), y: v.number() },
  handler: async (ctx, { effectId, x, y }) => {
    const e = await ctx.db.get("effects", effectId);
    if (!e || e.ended) return;
    const me = await requireMember(ctx, e.campaignId);
    if (e.userId !== me.userId) throw new ConvexError("Not your effect");
    if (!Number.isFinite(x) || !Number.isFinite(y) || e.points.length !== 2)
      throw new ConvexError("Bad spot");
    await ctx.db.patch("effects", effectId, {
      points: [Math.round(x), Math.round(y)],
    });
  },
});

export const end = mutation({
  args: { effectId: v.id("effects") },
  handler: async (ctx, { effectId }) => {
    const e = await ctx.db.get("effects", effectId);
    if (!e) return; // already pruned
    const me = await requireMember(ctx, e.campaignId);
    if (e.userId !== me.userId) throw new ConvexError("Not your effect");
    await ctx.db.patch("effects", effectId, { ended: true });
  },
});
