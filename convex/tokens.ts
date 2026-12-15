import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember, requireStage, stageAccess } from "./access";
import { recorder } from "./history";
import { forViewer } from "./characters";
import { hpOf, linkedBars, writeHp } from "./sheets";
import { layerValidator } from "./schema";

const tokenLayer = (t: {
  hidden: boolean;
  layer?: "map" | "gm" | "tokens";
}) => t.layer ?? (t.hidden ? ("gm" as const) : ("tokens" as const));

export const list = query({
  args: { stageId: v.id("stages") },
  handler: async (ctx, { stageId }) => {
    const a = await stageAccess(ctx, stageId);
    if (!a?.open) return [];
    const me = a.me;
    const tokens = await ctx.db
      .query("tokens")
      .withIndex("by_stageId", (q) => q.eq("stageId", stageId))
      .take(500);
    // Hidden tokens never leave the server for players.
    const visible =
      me.role === "dm"
        ? tokens
        : tokens.filter((t) => tokenLayer(t) !== "gm");
    // Character tokens take their live name, picture and controllers from the character.
    return await Promise.all(
      visible.map(async (t) => {
        const c = await linkedBars(
          ctx,
          t.characterId ? await ctx.db.get("characters", t.characterId) : null,
        );
        return {
          ...t,
          layer: tokenLayer(t),
          name: c?.name ?? t.name,
          controllers: c?.controllers ?? [],
          frame: c ? (c.frame ?? ("bronze" as const)) : undefined,
          showName: c?.showName ?? false,
          ...forViewer(c, me.role === "dm"),
          imageUrl: c?.imageId ? await ctx.storage.getUrl(c.imageId) : null,
        };
      }),
    );
  },
});

export const add = mutation({
  args: {
    stageId: v.id("stages"),
    name: v.string(),
    x: v.number(),
    y: v.number(),
    ownerId: v.optional(v.id("users")),
    characterId: v.optional(v.id("characters")),
    hidden: v.optional(v.boolean()), // placed on the GM layer (DM only)
  },
  handler: async (ctx, args) => {
    const { stage, me } = await requireStage(ctx, args.stageId);
    const campaignId = stage.campaignId;
    const character = args.characterId
      ? await ctx.db.get("characters", args.characterId)
      : null;
    if (args.characterId && character?.campaignId !== campaignId)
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
          .withIndex("by_stageId", (q) => q.eq("stageId", args.stageId))
          .take(500)
      ).find(
        (t) => t.characterId === character._id && tokenLayer(t) === "tokens",
      );
      if (existing) {
        const rec = recorder(ctx);
        await rec.touch("tokens", existing._id);
        await ctx.db.patch("tokens", existing._id, {
          x: Math.max(0, Math.round(args.x)),
          y: Math.max(0, Math.round(args.y)),
        });
        await rec.commit(campaignId, me);
        return existing._id;
      }
    }
    // Players can only place their own token; the DM can place anything for anyone.
    const ownerId = me.role === "dm" ? args.ownerId : me.userId;
    const owner = ownerId
      ? await ctx.db
          .query("members")
          .withIndex("by_campaignId_and_userId", (q) =>
            q.eq("campaignId", campaignId).eq("userId", ownerId),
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
              .eq("campaignId", campaignId)
              .eq("userId", character.controllers[0]),
          )
          .unique()
      : null;
    const name =
      character?.name ??
      (args.name.trim().slice(0, 40) || owner?.name || "Token");
    const hidden = me.role === "dm" && !!args.hidden;
    const layer = hidden ? ("gm" as const) : ("tokens" as const);
    // Step right until the square is free, so new tokens never hide each other.
    // Check only the target layer so hidden GM tokens don't push visible tokens aside.
    const taken = new Set(
      (
        await ctx.db
          .query("tokens")
          .withIndex("by_stageId", (q) => q.eq("stageId", args.stageId))
          .take(500)
      )
        .filter((t) => tokenLayer(t) === layer)
        .map((t) => `${t.x},${t.y}`),
    );
    let x = Math.max(0, Math.round(args.x));
    const y = Math.max(0, Math.round(args.y));
    while (taken.has(`${x},${y}`)) x++;
    const id = await ctx.db.insert("tokens", {
      campaignId,
      stageId: args.stageId,
      name,
      color: owner?.color ?? firstController?.color ?? "#8a847a",
      x,
      y,
      ownerId,
      hidden,
      layer,
      ...(character && { characterId: character._id }),
    });
    const rec = recorder(ctx);
    rec.created("tokens", id);
    await rec.commit(campaignId, me);
    return id;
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
  if (me.role !== "dm" && (tokenLayer(token) !== "tokens" || !controls))
    throw new ConvexError("Not your token");
  return { token, me };
}

// Free-moving scenes (grid snap off) store fractions of a square; snapping is the client's call.
const hundredths = (n: number) => Math.round(n * 100) / 100;

export const move = mutation({
  args: { tokenId: v.id("tokens"), x: v.number(), y: v.number() },
  handler: async (ctx, { tokenId, x, y }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, {
      x: hundredths(x),
      y: hundredths(y),
    });
    await rec.commit(token.campaignId, me);
  },
});

export const setHidden = mutation({
  args: { tokenId: v.id("tokens"), hidden: v.boolean() },
  handler: async (ctx, { tokenId, hidden }) => {
    const { token, me } = await loadOwned(ctx, tokenId, true);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, {
      hidden,
      layer: hidden ? "gm" : "tokens",
    });
    await rec.commit(token.campaignId, me);
  },
});

export const setLayer = mutation({
  args: { tokenId: v.id("tokens"), layer: layerValidator },
  handler: async (ctx, { tokenId, layer }) => {
    const { token, me } = await loadOwned(ctx, tokenId, true);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, {
      layer,
      hidden: layer === "gm",
    });
    await rec.commit(token.campaignId, me);
  },
});

export const remove = mutation({
  args: { tokenId: v.id("tokens") },
  handler: async (ctx, { tokenId }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.delete("tokens", tokenId);
    await rec.commit(token.campaignId, me);
  },
});

export const resize = mutation({
  args: { tokenId: v.id("tokens"), size: v.number() },
  handler: async (ctx, { tokenId, size }) => {
    const { token, me } = await loadOwned(ctx, tokenId, true); // DM only
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, {
      size: Math.min(10, Math.max(1, Math.round(size))),
    });
    await rec.commit(token.campaignId, me);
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
    const rec = recorder(ctx);
    let last: Awaited<ReturnType<typeof loadOwned>> | null = null;
    for (const { tokenId, x, y } of moves) {
      last = await loadOwned(ctx, tokenId);
      await rec.touch("tokens", tokenId);
      await ctx.db.patch("tokens", tokenId, {
        x: hundredths(x),
        y: hundredths(y),
      });
    }
    if (last) await rec.commit(last.token.campaignId, last.me);
  },
});

export const rotate = mutation({
  args: { tokenId: v.id("tokens"), rotation: v.number() },
  handler: async (ctx, { tokenId, rotation }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    if (!Number.isFinite(rotation)) throw new ConvexError("Bad angle");
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, {
      rotation: ((Math.round(rotation) % 360) + 360) % 360,
    });
    await rec.commit(token.campaignId, me);
  },
});

export const flip = mutation({
  args: {
    tokenId: v.id("tokens"),
    axis: v.union(v.literal("x"), v.literal("y")),
  },
  handler: async (ctx, { tokenId, axis }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    const field = axis === "x" ? "flipX" : "flipY";
    await ctx.db.patch("tokens", tokenId, { [field]: !token[field] });
    await rec.commit(token.campaignId, me);
  },
});

// Status markers (conditions, colour dots). Toggled server side so quick clicks never undo each other.
export const toggleMarker = mutation({
  args: { tokenId: v.id("tokens"), marker: v.string() },
  handler: async (ctx, { tokenId, marker }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    if (!/^[a-z-]{1,32}$/.test(marker)) throw new ConvexError("Bad marker");
    const markers = token.markers ?? [];
    const next = markers.includes(marker)
      ? markers.filter((m) => m !== marker)
      : [...markers, marker].slice(0, 64);
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, { markers: next });
    await rec.commit(token.campaignId, me);
  },
});

export const clearMarkers = mutation({
  args: { tokenId: v.id("tokens") },
  handler: async (ctx, { tokenId }) => {
    const { token, me } = await loadOwned(ctx, tokenId);
    if (!token.markers?.length) return;
    const rec = recorder(ctx);
    await rec.touch("tokens", tokenId);
    await ctx.db.patch("tokens", tokenId, { markers: [] });
    await rec.commit(token.campaignId, me);
  },
});

// Adds to (or, negative, takes from) one bar of each selected token's character, clamped to
// 0..max. Bar 2 (red) is HP. Several tokens of one character change it once.
export const adjustBar = mutation({
  args: {
    tokenIds: v.array(v.id("tokens")),
    bar: v.number(),
    delta: v.number(),
  },
  handler: async (ctx, { tokenIds, bar, delta }) => {
    if (![0, 1, 2].includes(bar)) throw new ConvexError("Bad bar");
    if (tokenIds.length > 100)
      throw new ConvexError("Change at most 100 tokens at once");
    if (!Number.isFinite(delta)) throw new ConvexError("Bad amount");
    delta = Math.round(Math.max(-99999, Math.min(99999, delta)));
    const done = new Set<string>();
    for (const tokenId of tokenIds) {
      const { token, me } = await loadOwned(ctx, tokenId);
      if (!token.characterId || done.has(token.characterId)) continue;
      done.add(token.characterId);
      const c = await ctx.db.get("characters", token.characterId);
      // A linked character's HP comes from, and goes back to, its sheet.
      const sheet =
        bar === 2 && c?.sheetId ? await ctx.db.get("sheets", c.sheetId) : null;
      const b = sheet
        ? { ...c?.bars?.[2], ...hpOf(sheet.data) }
        : c?.bars?.[bar];
      // No max = bar not in use; players can't change a bar they aren't shown.
      if (!c || !b?.max || (b.gmOnly && me.role !== "dm")) continue;
      // Temp HP soaks damage first; healing never adds to it.
      const soak = delta < 0 ? Math.min(b.temp ?? 0, -delta) : 0;
      const temp = b.temp === undefined ? undefined : b.temp - soak;
      const value = Math.max(0, Math.min(b.max, (b.value ?? 0) + delta + soak));
      if (sheet) {
        await writeHp(ctx, sheet._id, { value, max: b.max, temp });
        continue;
      }
      await ctx.db.patch("characters", c._id, {
        bars: c.bars!.map((x, i) =>
          i === bar ? { ...x, value, temp: temp || undefined } : x,
        ),
      });
    }
  },
});
