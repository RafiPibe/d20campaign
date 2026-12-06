import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const tokens = await ctx.db
      .query("tokens")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(500);
    // Hidden tokens never leave the server for players.
    return me.role === "dm" ? tokens : tokens.filter((t) => !t.hidden);
  },
});

export const add = mutation({
  args: {
    campaignId: v.id("campaigns"),
    name: v.string(),
    x: v.number(),
    y: v.number(),
    ownerId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const me = await requireMember(ctx, args.campaignId);
    // Players can only place their own token; the DM can place anything for anyone.
    const ownerId = me.role === "dm" ? args.ownerId : me.userId;
    const owner = ownerId
      ? await ctx.db
          .query("members")
          .withIndex("by_campaignId_and_userId", (q) =>
            q.eq("campaignId", args.campaignId).eq("userId", ownerId),
          )
          .unique()
      : null;
    if (ownerId && !owner) throw new ConvexError("That player isn't in this campaign");
    const name = args.name.trim().slice(0, 40) || owner?.name || "Token";
    // Step right until the square is free, so new tokens never hide each other.
    const taken = new Set(
      (
        await ctx.db
          .query("tokens")
          .withIndex("by_campaignId", (q) => q.eq("campaignId", args.campaignId))
          .take(500)
      ).map((t) => `${t.x},${t.y}`),
    );
    let x = Math.max(0, Math.round(args.x));
    const y = Math.max(0, Math.round(args.y));
    while (taken.has(`${x},${y}`)) x++;
    return await ctx.db.insert("tokens", {
      campaignId: args.campaignId,
      name,
      color: owner?.color ?? "#8a847a",
      x,
      y,
      ownerId,
      hidden: false,
    });
  },
});

async function loadOwned(
  ctx: Parameters<typeof requireMember>[0],
  tokenId: import("./_generated/dataModel").Id<"tokens">,
  dmOnly = false,
) {
  const token = await ctx.db.get("tokens", tokenId);
  if (!token) throw new ConvexError("Token is gone");
  const me = await requireMember(ctx, token.campaignId, dmOnly ? "dm" : undefined);
  if (me.role !== "dm" && token.ownerId !== me.userId) throw new ConvexError("Not your token");
  return token;
}

export const move = mutation({
  args: { tokenId: v.id("tokens"), x: v.number(), y: v.number() },
  handler: async (ctx, { tokenId, x, y }) => {
    await loadOwned(ctx, tokenId);
    await ctx.db.patch("tokens", tokenId, { x: Math.round(x), y: Math.round(y) });
  },
});

export const setHidden = mutation({
  args: { tokenId: v.id("tokens"), hidden: v.boolean() },
  handler: async (ctx, { tokenId, hidden }) => {
    await loadOwned(ctx, tokenId, true);
    await ctx.db.patch("tokens", tokenId, { hidden });
  },
});

export const remove = mutation({
  args: { tokenId: v.id("tokens") },
  handler: async (ctx, { tokenId }) => {
    await loadOwned(ctx, tokenId);
    await ctx.db.delete("tokens", tokenId);
  },
});

export const resize = mutation({
  args: { tokenId: v.id("tokens"), size: v.number() },
  handler: async (ctx, { tokenId, size }) => {
    await loadOwned(ctx, tokenId, true); // DM only
    await ctx.db.patch("tokens", tokenId, { size: Math.min(10, Math.max(1, Math.round(size))) });
  },
});
