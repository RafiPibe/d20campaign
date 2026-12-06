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
    const visible = me.role === "dm" ? tokens : tokens.filter((t) => !t.hidden);
    // Character tokens take their live name, picture and controllers from the character.
    return await Promise.all(
      visible.map(async (t) => {
        const c = t.characterId
          ? await ctx.db.get("characters", t.characterId)
          : null;
        return {
          ...t,
          name: c?.name ?? t.name,
          controllers: c?.controllers ?? [],
          frame: c ? (c.frame ?? ("bronze" as const)) : undefined,
          imageUrl: c?.imageId ? await ctx.storage.getUrl(c.imageId) : null,
        };
      }),
    );
  },
});

export const add = mutation({
  args: {
    campaignId: v.id("campaigns"),
    name: v.string(),
    x: v.number(),
    y: v.number(),
    ownerId: v.optional(v.id("users")),
    characterId: v.optional(v.id("characters")),
    hidden: v.optional(v.boolean()), // placed on the GM layer (DM only)
  },
  handler: async (ctx, args) => {
    const me = await requireMember(ctx, args.campaignId);
    const character = args.characterId
      ? await ctx.db.get("characters", args.characterId)
      : null;
    if (args.characterId && character?.campaignId !== args.campaignId)
      throw new ConvexError("That character isn't in this campaign");
    // Free-form tokens are the DM's tool; players only place characters assigned to them.
    if (!character && me.role !== "dm")
      throw new ConvexError("Only the DM can add tokens");
    // Players may place only characters the DM assigned to them, and get one token each:
    // dragging the character in again moves that token. The DM can place copies (a pack of goblins).
    if (character && me.role !== "dm") {
      if (!character.controllers.includes(me.userId))
        throw new ConvexError("That character isn't yours");
      const existing = (
        await ctx.db
          .query("tokens")
          .withIndex("by_campaignId", (q) =>
            q.eq("campaignId", args.campaignId),
          )
          .take(500)
      ).find((t) => t.characterId === character._id && !t.hidden);
      if (existing) {
        await ctx.db.patch("tokens", existing._id, {
          x: Math.max(0, Math.round(args.x)),
          y: Math.max(0, Math.round(args.y)),
        });
        return existing._id;
      }
    }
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
    if (ownerId && !owner)
      throw new ConvexError("That player isn't in this campaign");
    const firstController = character?.controllers[0]
      ? await ctx.db
          .query("members")
          .withIndex("by_campaignId_and_userId", (q) =>
            q
              .eq("campaignId", args.campaignId)
              .eq("userId", character.controllers[0]),
          )
          .unique()
      : null;
    const name =
      character?.name ??
      (args.name.trim().slice(0, 40) || owner?.name || "Token");
    const hidden = me.role === "dm" && !!args.hidden;
    // Step right until the square is free, so new tokens never hide each other.
    // Check only the target layer so hidden GM tokens don't push visible tokens aside.
    const taken = new Set(
      (
        await ctx.db
          .query("tokens")
          .withIndex("by_campaignId", (q) =>
            q.eq("campaignId", args.campaignId),
          )
          .take(500)
      )
        .filter((t) => t.hidden === hidden)
        .map((t) => `${t.x},${t.y}`),
    );
    let x = Math.max(0, Math.round(args.x));
    const y = Math.max(0, Math.round(args.y));
    while (taken.has(`${x},${y}`)) x++;
    return await ctx.db.insert("tokens", {
      campaignId: args.campaignId,
      name,
      color: owner?.color ?? firstController?.color ?? "#8a847a",
      x,
      y,
      ownerId,
      hidden,
      ...(character && { characterId: character._id }),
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
  const me = await requireMember(
    ctx,
    token.campaignId,
    dmOnly ? "dm" : undefined,
  );
  const character = token.characterId
    ? await ctx.db.get("characters", token.characterId)
    : null;
  const controls =
    token.ownerId === me.userId || !!character?.controllers.includes(me.userId);
  if (me.role !== "dm" && (token.hidden || !controls))
    throw new ConvexError("Not your token");
  return token;
}

export const move = mutation({
  args: { tokenId: v.id("tokens"), x: v.number(), y: v.number() },
  handler: async (ctx, { tokenId, x, y }) => {
    await loadOwned(ctx, tokenId);
    await ctx.db.patch("tokens", tokenId, {
      x: Math.round(x),
      y: Math.round(y),
    });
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
    await ctx.db.patch("tokens", tokenId, {
      size: Math.min(10, Math.max(1, Math.round(size))),
    });
  },
});

// Group drag: one write for every selected token, each checked like a single move.
export const moveMany = mutation({
  args: {
    moves: v.array(
      v.object({ tokenId: v.id("tokens"), x: v.number(), y: v.number() }),
    ),
  },
  handler: async (ctx, { moves }) => {
    if (moves.length > 100)
      throw new ConvexError("Move at most 100 tokens at once");
    for (const { tokenId, x, y } of moves) {
      await loadOwned(ctx, tokenId);
      await ctx.db.patch("tokens", tokenId, {
        x: Math.round(x),
        y: Math.round(y),
      });
    }
  },
});

export const rotate = mutation({
  args: { tokenId: v.id("tokens"), rotation: v.number() },
  handler: async (ctx, { tokenId, rotation }) => {
    await loadOwned(ctx, tokenId);
    if (!Number.isFinite(rotation)) throw new ConvexError("Bad angle");
    await ctx.db.patch("tokens", tokenId, {
      rotation: ((Math.round(rotation) % 360) + 360) % 360,
    });
  },
});
