import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember } from "./access";
import { barValidator, tokenFrameValidator } from "./schema";
import { linkedBars, writeHp } from "./sheets";
import type { Doc, Id } from "./_generated/dataModel";

// What a viewer may see of a character's nameplate and bars: GM-only ones never reach players.
export function forViewer(c: Doc<"characters"> | null, isDm: boolean) {
  return {
    nameGmOnly: c?.nameGmOnly ?? false,
    hideName: !isDm && !!c?.nameGmOnly,
    bars: (c?.bars ?? []).map((b) => (isDm || !b.gmOnly ? b : {})),
  };
}

const MAX = 200;

const num = (n: number | undefined) =>
  n !== undefined && Number.isFinite(n)
    ? Math.round(Math.max(-99999, Math.min(99999, n)))
    : undefined;
const cleanBar = (b: Infer<typeof barValidator>) => ({
  value: num(b.value),
  max: num(b.max),
  temp: num(b.temp) && Math.max(0, num(b.temp)!),
  show: b.show,
  gmOnly: b.gmOnly,
});

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const all = await ctx.db
      .query("characters")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX);
    // Players only see the characters they control.
    const mine =
      me.role === "dm"
        ? all
        : all.filter((c) => c.controllers.includes(me.userId));
    return await Promise.all(
      mine.map(async (raw) => {
        const c = (await linkedBars(ctx, raw))!;
        return {
          ...c,
          ...forViewer(c, me.role === "dm"),
          frame: c.frame ?? ("bronze" as const),
          imageUrl: c.imageId ? await ctx.storage.getUrl(c.imageId) : null,
        };
      }),
    );
  },
});

export const create = mutation({
  args: {
    campaignId: v.id("campaigns"),
    name: v.string(),
    folder: v.optional(v.string()),
    frame: v.optional(tokenFrameValidator),
  },
  handler: async (ctx, { campaignId, name, folder, frame }) => {
    await requireMember(ctx, campaignId, "dm");
    const count = (
      await ctx.db
        .query("characters")
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(MAX)
    ).length;
    if (count >= MAX)
      throw new ConvexError(`A campaign can hold ${MAX} characters`);
    return await ctx.db.insert("characters", {
      campaignId,
      name: name.trim().slice(0, 40) || "New character",
      folder: folder?.trim().slice(0, 40) || undefined,
      frame: frame ?? "bronze",
      nameGmOnly: true,
      controllers: [],
    });
  },
});

async function loadForDm(ctx: MutationCtx, characterId: Id<"characters">) {
  const c = await ctx.db.get("characters", characterId);
  if (!c) throw new ConvexError("Character is gone");
  await requireMember(ctx, c.campaignId, "dm");
  return c;
}

export const update = mutation({
  args: {
    characterId: v.id("characters"),
    name: v.optional(v.string()),
    folder: v.optional(v.string()), // "" moves it out of any folder
    frame: v.optional(tokenFrameValidator),
    showName: v.optional(v.boolean()),
    nameGmOnly: v.optional(v.boolean()),
    bars: v.optional(v.array(barValidator)),
    controllers: v.optional(v.array(v.id("users"))),
    sheetId: v.optional(v.union(v.id("sheets"), v.null())), // null unlinks
  },
  handler: async (
    ctx,
    {
      characterId,
      name,
      folder,
      frame,
      showName,
      nameGmOnly,
      bars,
      controllers,
      sheetId,
    },
  ) => {
    const c = await loadForDm(ctx, characterId);
    if (sheetId) {
      const sheet = await ctx.db.get("sheets", sheetId);
      if (sheet?.campaignId !== c.campaignId)
        throw new ConvexError("That sheet isn't in this campaign");
    }
    const cleaned = bars?.slice(0, 3).map(cleanBar);
    // A linked character's HP lives on its sheet: the red bar's numbers go there.
    const linked = sheetId === undefined ? c.sheetId : (sheetId ?? undefined);
    if (cleaned?.[2] && linked) await writeHp(ctx, linked, cleaned[2]);
    if (controllers) {
      for (const userId of controllers) {
        const member = await ctx.db
          .query("members")
          .withIndex("by_campaignId_and_userId", (q) =>
            q.eq("campaignId", c.campaignId).eq("userId", userId),
          )
          .unique();
        if (!member)
          throw new ConvexError("That player isn't in this campaign");
      }
    }
    await ctx.db.patch("characters", characterId, {
      ...(name !== undefined && { name: name.trim().slice(0, 40) || c.name }),
      ...(folder !== undefined && {
        folder: folder.trim().slice(0, 40) || undefined,
      }),
      ...(frame !== undefined && { frame }),
      ...(showName !== undefined && { showName }),
      ...(nameGmOnly !== undefined && { nameGmOnly }),
      ...(cleaned && { bars: cleaned }),
      ...(controllers && { controllers: [...new Set(controllers)] }),
      ...(sheetId !== undefined && { sheetId: sheetId ?? undefined }),
    });
  },
});

export const generateUploadUrl = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    return await ctx.storage.generateUploadUrl();
  },
});

export const setImage = mutation({
  args: { characterId: v.id("characters"), storageId: v.id("_storage") },
  handler: async (ctx, { characterId, storageId }) => {
    const c = await loadForDm(ctx, characterId);
    const meta = await ctx.db.system.get("_storage", storageId);
    if (
      !meta?.contentType?.startsWith("image/") ||
      meta.size > 5 * 1024 * 1024
    ) {
      await ctx.storage.delete(storageId);
      throw new ConvexError("Use an image under 5 MB");
    }
    await ctx.db.patch("characters", characterId, { imageId: storageId });
    if (c.imageId) await ctx.storage.delete(c.imageId);
  },
});

export const remove = mutation({
  args: { characterId: v.id("characters") },
  handler: async (ctx, { characterId }) => {
    const c = await loadForDm(ctx, characterId);
    const tokens = await ctx.db
      .query("tokens")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", c.campaignId))
      .take(500);
    for (const t of tokens)
      if (t.characterId === characterId) await ctx.db.delete("tokens", t._id);
    await ctx.db.delete("characters", characterId);
    if (c.imageId) await ctx.storage.delete(c.imageId);
  },
});
