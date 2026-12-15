import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireMember, type Actor } from "./access";
import { turnOrder } from "./turnOrder";
import { roll } from "./dice";
import { sheetRolls } from "./sheetRolls";

const MAX_TURNS = 100;

const rowsOf = (ctx: MutationCtx, campaignId: Id<"campaigns">) =>
  ctx.db
    .query("turns")
    .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
    .take(MAX_TURNS);

// The turn order as everyone sees it: current turn on top. Rows for GM-layer tokens stay with the DM.
export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const campaign = (await ctx.db.get("campaigns", campaignId))!;
    if (!campaign.turnsOpen) return null;
    const rows = await ctx.db
      .query("turns")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(MAX_TURNS);
    const visible = [];
    const look = new Map<
      string,
      {
        imageUrl: string | null;
        frame?: Doc<"characters">["frame"];
        color: string;
      }
    >();
    for (const r of rows) {
      const token = r.tokenId ? await ctx.db.get("tokens", r.tokenId) : null;
      if (me.role !== "dm" && token?.hidden) continue;
      visible.push(r);
      // Portrait for the row, drawn like the token on the map.
      const c = token?.characterId
        ? await ctx.db.get("characters", token.characterId)
        : null;
      look.set(r._id, {
        imageUrl: c?.imageId ? await ctx.storage.getUrl(c.imageId) : null,
        frame: c ? (c.frame ?? "bronze") : undefined,
        color: token?.color ?? "#8a847a",
      });
    }
    // Ordered over every row, so a hidden current turn doesn't reshuffle what players see.
    const ordered = turnOrder(rows, campaign.currentTurn);
    const current = ordered[0]?._id ?? null;
    return {
      current,
      rows: turnOrder(visible, current ?? undefined).map((r) => ({
        _id: r._id,
        name: r.name,
        value: r.value ?? null,
        tokenId: r.tokenId ?? null,
        ...look.get(r._id)!,
        canEdit: me.role === "dm" || r.userId === me.userId,
      })),
    };
  },
});

// Right-click a token, Add turn. The DM's first one opens the turn order for everyone;
// players can join once it's open, with tokens they control.
export const add = mutation({
  args: { tokenId: v.id("tokens") },
  handler: async (ctx, { tokenId }) => {
    const token = await ctx.db.get("tokens", tokenId);
    if (!token) throw new ConvexError("Token is gone");
    const me = await requireMember(ctx, token.campaignId);
    const campaign = (await ctx.db.get("campaigns", token.campaignId))!;
    const character = token.characterId
      ? await ctx.db.get("characters", token.characterId)
      : null;
    if (me.role !== "dm") {
      const controls =
        token.ownerId === me.userId ||
        !!character?.controllers.includes(me.userId);
      if (token.hidden || token.layer === "map" || !controls)
        throw new ConvexError("Not your token");
      if (!campaign.turnsOpen)
        throw new ConvexError("The DM hasn't started the turn order");
    }
    const rows = await rowsOf(ctx, token.campaignId);
    const existing = rows.find((r) => r.tokenId === tokenId);
    if (!campaign.turnsOpen)
      await ctx.db.patch("campaigns", campaign._id, { turnsOpen: true });
    if (existing) return existing._id;
    if (rows.length >= MAX_TURNS)
      throw new ConvexError(`The turn order holds ${MAX_TURNS} entries`);
    const name = character?.name ?? token.name;
    // A character linked to a sheet rolls its initiative right away.
    return await ctx.db.insert("turns", {
      campaignId: token.campaignId,
      tokenId,
      name,
      value: character?.sheetId
        ? await rollInitiative(
            ctx,
            me,
            name,
            await linkedSheet(ctx, token),
            token.hidden,
          )
        : undefined,
      userId: me.userId,
    });
  },
});

// The sheet a token rolls initiative from: its character's linked sheet.
async function linkedSheet(ctx: MutationCtx, token: Doc<"tokens"> | null) {
  const character = token?.characterId
    ? await ctx.db.get("characters", token.characterId)
    : null;
  const sheet = character?.sheetId
    ? await ctx.db.get("sheets", character.sheetId)
    : null;
  return sheet?.data ?? null;
}

// Rolls initiative and posts it in chat: 1d20 + the sheet's modifier, or a plain 1d20.
async function rollInitiative(
  ctx: MutationCtx,
  me: Actor,
  name: string,
  data: Doc<"sheets">["data"] | null,
  hidden: boolean, // a GM-layer token's roll stays with the DM
) {
  const expr = (data && sheetRolls(data, "initiative")?.[0]?.expr) || "1d20";
  const rolled = roll(expr)!;
  await ctx.db.insert("messages", {
    campaignId: me.campaignId,
    userId: me.userId,
    name: me.name,
    color: me.color,
    text: `${name} initiative`,
    roll: rolled,
    toDm: hidden,
  });
  return rolled.total;
}

// Roll initiative button: every row I may change that has no number yet. Linked characters
// add their sheet's initiative; a player's unlinked rows use their own sheet; the rest roll 1d20.
// A player with no row yet joins: with a token they control on the players' scene if there is
// one, else by name only.
export const rollAll = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const campaign = (await ctx.db.get("campaigns", campaignId))!;
    const isDm = me.role === "dm";
    if (!isDm && !campaign.turnsOpen)
      throw new ConvexError("The DM hasn't started the turn order");
    const mySheet = isDm
      ? null
      : ((
          await ctx.db
            .query("sheets")
            .withIndex("by_campaignId_and_userId", (q) =>
              q.eq("campaignId", campaignId).eq("userId", me.userId),
            )
            .unique()
        )?.data ?? null);
    const rows = await rowsOf(ctx, campaignId);
    const mine = rows.filter((r) => isDm || r.userId === me.userId);
    for (const r of mine) {
      if (r.value !== undefined) continue;
      const token = r.tokenId ? await ctx.db.get("tokens", r.tokenId) : null;
      const data = (await linkedSheet(ctx, token)) ?? mySheet;
      const value = await rollInitiative(
        ctx,
        me,
        r.name,
        data,
        !!token?.hidden,
      );
      await ctx.db.patch("turns", r._id, { value });
    }
    if (isDm || mine.length) return;
    if (rows.length >= MAX_TURNS)
      throw new ConvexError(`The turn order holds ${MAX_TURNS} entries`);
    let token: Doc<"tokens"> | null = null;
    let character: Doc<"characters"> | null = null;
    if (campaign.playerStageId) {
      const onStage = await ctx.db
        .query("tokens")
        .withIndex("by_stageId", (q) => q.eq("stageId", campaign.playerStageId))
        .take(500);
      for (const t of onStage) {
        if (t.hidden || t.layer === "map" || rows.some((r) => r.tokenId === t._id))
          continue;
        const c = t.characterId
          ? await ctx.db.get("characters", t.characterId)
          : null;
        if (t.ownerId === me.userId || c?.controllers.includes(me.userId)) {
          token = t;
          character = c;
          break;
        }
      }
    }
    const sheetName = typeof mySheet?.name === "string" ? mySheet.name : "";
    const name = character?.name ?? token?.name ?? (sheetName || me.name);
    const data = (await linkedSheet(ctx, token)) ?? mySheet;
    await ctx.db.insert("turns", {
      campaignId,
      tokenId: token?._id,
      name,
      value: await rollInitiative(ctx, me, name, data, false),
      userId: me.userId,
    });
  },
});

async function loadTurn(ctx: MutationCtx, turnId: Id<"turns">) {
  const turn = await ctx.db.get("turns", turnId);
  if (!turn) throw new ConvexError("That turn is gone");
  const me = await requireMember(ctx, turn.campaignId);
  if (me.role !== "dm" && turn.userId !== me.userId)
    throw new ConvexError("Only the DM or whoever added it can change that");
  return turn;
}

export const setValue = mutation({
  args: { turnId: v.id("turns"), value: v.union(v.number(), v.null()) },
  handler: async (ctx, { turnId, value }) => {
    await loadTurn(ctx, turnId);
    if (value !== null && !Number.isFinite(value))
      throw new ConvexError("Enter a number");
    await ctx.db.patch("turns", turnId, {
      value:
        value === null
          ? undefined
          : Math.min(999, Math.max(-99, Math.round(value))),
    });
  },
});

export const remove = mutation({
  args: { turnId: v.id("turns") },
  handler: async (ctx, { turnId }) => {
    const turn = await loadTurn(ctx, turnId);
    const campaign = (await ctx.db.get("campaigns", turn.campaignId))!;
    // Removing whoever's up hands the turn to the next in line.
    if (campaign.currentTurn === turnId) {
      const order = turnOrder(
        await rowsOf(ctx, turn.campaignId),
        campaign.currentTurn,
      );
      await ctx.db.patch("campaigns", campaign._id, {
        currentTurn: order[1]?._id,
      });
    }
    await ctx.db.delete("turns", turnId);
  },
});

// DM: the one on top goes to the bottom, the next one comes up.
export const next = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    const campaign = (await ctx.db.get("campaigns", campaignId))!;
    const order = turnOrder(
      await rowsOf(ctx, campaignId),
      campaign.currentTurn,
    );
    if (order.length < 2) return;
    await ctx.db.patch("campaigns", campaignId, { currentTurn: order[1]._id });
  },
});

// DM: show or hide the turn order window for everyone. Hiding keeps the order; End clears it.
export const setOpen = mutation({
  args: { campaignId: v.id("campaigns"), open: v.boolean() },
  handler: async (ctx, { campaignId, open }) => {
    await requireMember(ctx, campaignId, "dm");
    await ctx.db.patch("campaigns", campaignId, { turnsOpen: open });
  },
});

// DM: end the encounter. Clears the order and closes the window for everyone.
export const end = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    for (const r of await rowsOf(ctx, campaignId))
      await ctx.db.delete("turns", r._id);
    await ctx.db.patch("campaigns", campaignId, {
      turnsOpen: false,
      currentTurn: undefined,
    });
  },
});
