import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireMember, requireStage } from "./access";
import { dropFileIfUnused } from "./library";

const MAX_STAGES = 50;
const cleanName = (name: string) => name.trim().slice(0, 40);

export const create = mutation({
  args: {
    campaignId: v.id("campaigns"),
    name: v.string(),
    folder: v.optional(v.string()),
  },
  handler: async (ctx, { campaignId, name, folder }) => {
    await requireMember(ctx, campaignId, "dm");
    const count = (
      await ctx.db
        .query("stages")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX_STAGES)
    ).length;
    if (count >= MAX_STAGES)
      throw new ConvexError(`A campaign holds ${MAX_STAGES} scenes`);
    return await ctx.db.insert("stages", {
      campaignId,
      name: cleanName(name) || `Scene ${count + 1}`,
      folder: folder?.trim().slice(0, 200) || undefined,
      gridCells: 30,
      fog: true, // new scenes start fogged; the DM reveals as players explore
    });
  },
});

// Rename a stage, move it to a folder ("" = no folder), or change its grid.
export const update = mutation({
  args: {
    stageId: v.id("stages"),
    name: v.optional(v.string()),
    folder: v.optional(v.string()),
    gridLines: v.optional(v.boolean()),
    gridSnap: v.optional(v.boolean()),
  },
  handler: async (ctx, { stageId, name, folder, gridLines, gridSnap }) => {
    await requireStage(ctx, stageId, "dm");
    if (name !== undefined && !cleanName(name))
      throw new ConvexError("Name the scene");
    await ctx.db.patch("stages", stageId, {
      ...(name !== undefined && { name: cleanName(name) }),
      ...(folder !== undefined && {
        folder: folder.trim().slice(0, 200) || undefined,
      }),
      ...(gridLines !== undefined && { gridLines }),
      ...(gridSnap !== undefined && { gridSnap }),
    });
  },
});

// Move the players' bookmark: every player now sees this stage.
export const setPlayerStage = mutation({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const { stage } = await requireStage(ctx, stageId, "dm");
    await ctx.db.patch("campaigns", stage.campaignId, {
      playerStageId: stageId,
    });
  },
});

export const setSize = mutation({
  args: { stageId: v.id("stages"), cols: v.number(), rows: v.number() },
  handler: async (ctx, { stageId, cols, rows }) => {
    await requireStage(ctx, stageId, "dm");
    const c = (n: number) => Math.min(200, Math.max(5, Math.round(n)));
    await ctx.db.patch("stages", stageId, {
      gridCells: c(cols),
      gridRows: c(rows),
    });
  },
});

// Deletes a stage and everything on it. Not the players' stage.
export const remove = mutation({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const { stage } = await requireStage(ctx, stageId, "dm");
    const campaign = await ctx.db.get("campaigns", stage.campaignId);
    if (campaign?.playerStageId === stageId)
      throw new ConvexError(
        "Players are on this scene. Move them to another one first",
      );
    for (const table of [
      "tokens",
      "drawings",
      "fog",
      "pings",
      "effects",
    ] as const) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
        .take(1000);
      for (const r of rows) await ctx.db.delete(table, r._id);
    }
    const measures = await ctx.db
      .query("measures")
      .withIndex("by_stageId_and_userId", (q) => q.eq("stageId", stageId))
      .take(100);
    for (const r of measures) await ctx.db.delete("measures", r._id);
    const images = await ctx.db
      .query("images")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(100);
    for (const i of images) {
      await ctx.db.delete("images", i._id);
      await dropFileIfUnused(ctx, i.storageId);
    }
    await ctx.db.delete("stages", stageId);
  },
});
