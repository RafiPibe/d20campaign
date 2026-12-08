import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember } from "./access";

const MAX_BYTES = 10 * 1024 * 1024; // the browser compresses first; this is the hard cap
const MAX_PICTURES = 300;

// A stored picture is deleted once neither the library nor any stage uses it.
export async function dropFileIfUnused(
  ctx: MutationCtx,
  storageId: Id<"_storage">,
) {
  const inLibrary = await ctx.db
    .query("library")
    .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
    .first();
  const onStage = await ctx.db
    .query("images")
    .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
    .first();
  if (!inLibrary && !onStage) await ctx.storage.delete(storageId);
}

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    const pics = await ctx.db
      .query("library")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_PICTURES);
    return await Promise.all(
      pics.map(async (p) => ({
        ...p,
        url: await ctx.storage.getUrl(p.storageId),
      })),
    );
  },
});

// After uploading a file: check it and keep it in the library.
export const add = mutation({
  args: {
    campaignId: v.id("campaigns"),
    storageId: v.id("_storage"),
    name: v.string(),
    folder: v.optional(v.string()),
    w: v.number(),
    h: v.number(),
  },
  handler: async (ctx, { campaignId, storageId, name, folder, w, h }) => {
    await requireMember(ctx, campaignId, "dm");
    const meta = await ctx.db.system.get("_storage", storageId);
    const bad =
      !meta?.contentType?.startsWith("image/") || meta.size > MAX_BYTES;
    const count = (
      await ctx.db
        .query("library")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX_PICTURES)
    ).length;
    if (bad || count >= MAX_PICTURES) {
      await ctx.storage.delete(storageId); // don't leave junk in the 1 GB free storage
      throw new ConvexError(
        bad
          ? "Use an image under 10 MB"
          : `The library holds ${MAX_PICTURES} pictures`,
      );
    }
    const size = (n: number) =>
      Math.round(Math.min(100_000, Math.max(8, Number.isFinite(n) ? n : 8)));
    return await ctx.db.insert("library", {
      campaignId,
      storageId,
      name: name.trim().slice(0, 60) || "Map image",
      folder: folder?.trim().slice(0, 200) || undefined,
      w: size(w),
      h: size(h),
    });
  },
});

// Rename a picture or move it to a folder ("" = no folder).
export const update = mutation({
  args: {
    libraryId: v.id("library"),
    name: v.optional(v.string()),
    folder: v.optional(v.string()),
  },
  handler: async (ctx, { libraryId, name, folder }) => {
    const pic = await ctx.db.get("library", libraryId);
    if (!pic) throw new ConvexError("That picture is gone");
    await requireMember(ctx, pic.campaignId, "dm");
    await ctx.db.patch("library", libraryId, {
      ...(name !== undefined && { name: name.trim().slice(0, 60) || pic.name }),
      ...(folder !== undefined && {
        folder: folder.trim().slice(0, 200) || undefined,
      }),
    });
  },
});

// Removes it from the library. Copies already placed on stages stay until removed there.
export const remove = mutation({
  args: { libraryId: v.id("library") },
  handler: async (ctx, { libraryId }) => {
    const pic = await ctx.db.get("library", libraryId);
    if (!pic) return;
    await requireMember(ctx, pic.campaignId, "dm");
    await ctx.db.delete("library", libraryId);
    await dropFileIfUnused(ctx, pic.storageId);
  },
});
