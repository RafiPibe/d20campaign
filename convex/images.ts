import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireMember } from "./access";
import { recorder } from "./history";

const MAX_BYTES = 10 * 1024 * 1024; // the browser compresses first; this is the hard cap
const MAX_IMAGES = 50;
const LIMIT = 100_000; // board pixels; keeps x/y/w/h sane

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId);
    const images = await ctx.db
      .query("images")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_IMAGES);
    return await Promise.all(images.map(async (i) => ({ ...i, url: await ctx.storage.getUrl(i.storageId) })));
  },
});

export const generateUploadUrl = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    return await ctx.storage.generateUploadUrl();
  },
});

const box = { x: v.number(), y: v.number(), w: v.number(), h: v.number() };
const clampBox = (b: { x: number; y: number; w: number; h: number }) => {
  const c = (n: number, lo: number) => Math.round(Math.min(LIMIT, Math.max(lo, n)));
  return { x: c(b.x, -LIMIT), y: c(b.y, -LIMIT), w: c(b.w, 8), h: c(b.h, 8) };
};

export const add = mutation({
  args: { campaignId: v.id("campaigns"), storageId: v.id("_storage"), ...box },
  handler: async (ctx, { campaignId, storageId, ...rest }) => {
    await requireMember(ctx, campaignId, "dm");
    const meta = await ctx.db.system.get("_storage", storageId);
    const bad = !meta?.contentType?.startsWith("image/") || meta.size > MAX_BYTES;
    const count = (
      await ctx.db
        .query("images")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX_IMAGES)
    ).length;
    if (bad || count >= MAX_IMAGES) {
      await ctx.storage.delete(storageId); // don't leave junk in the 1 GB free storage
      throw new ConvexError(bad ? "Use an image under 10 MB" : `A map can hold ${MAX_IMAGES} images`);
    }
    return await ctx.db.insert("images", { campaignId, storageId, ...clampBox(rest) });
  },
});

async function loadForDm(ctx: MutationCtx, imageId: Id<"images">) {
  const image = await ctx.db.get("images", imageId);
  if (!image) throw new ConvexError("Image is gone");
  const me = await requireMember(ctx, image.campaignId, "dm");
  return Object.assign(image, { me });
}

const cropArg = v.object({ x: v.number(), y: v.number(), w: v.number(), h: v.number() });

export const update = mutation({
  args: { imageId: v.id("images"), ...box, crop: v.optional(cropArg) },
  handler: async (ctx, { imageId, crop, ...rest }) => {
    const image = await loadForDm(ctx, imageId);
    if (image.locked) throw new ConvexError("Unlock the image first");
    const c01 = (n: number) => Math.min(1, Math.max(0, n));
    const rec = recorder(ctx);
    await rec.touch("images", imageId);
    await ctx.db.patch("images", imageId, {
      ...clampBox(rest),
      ...(crop && {
        crop: { x: c01(crop.x), y: c01(crop.y), w: Math.max(0.02, c01(crop.w)), h: Math.max(0.02, c01(crop.h)) },
      }),
    });
    await rec.commit(image.campaignId, image.me);
  },
});

export const setLocked = mutation({
  args: { imageId: v.id("images"), locked: v.boolean() },
  handler: async (ctx, { imageId, locked }) => {
    const image = await loadForDm(ctx, imageId);
    const rec = recorder(ctx);
    await rec.touch("images", imageId);
    await ctx.db.patch("images", imageId, { locked });
    await rec.commit(image.campaignId, image.me);
  },
});

export const remove = mutation({
  args: { imageId: v.id("images") },
  handler: async (ctx, { imageId }) => {
    const image = await loadForDm(ctx, imageId);
    await ctx.db.delete("images", imageId);
    await ctx.storage.delete(image.storageId);
  },
});
