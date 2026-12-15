import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { isAdmin, requireMember, requireUser } from "./access";
import { displayName } from "./users";
import { internal } from "./_generated/api";

// Player colors, assigned in join order.
const COLORS = [
  "#d9a35b",
  "#6fa8c7",
  "#c76f6f",
  "#7fb07a",
  "#b48ac7",
  "#c7a96f",
  "#6fc7b5",
  "#c78a6f",
];

const username = async (ctx: MutationCtx, userId: Id<"users">) =>
  (await displayName(ctx, userId)) ?? "Adventurer";

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    if (await isAdmin(ctx, userId)) {
      const all = await ctx.db.query("campaigns").order("desc").take(200);
      return await Promise.all(
        all.map(async (c) => {
          const members = await ctx.db
            .query("members")
            .withIndex("by_campaignId_and_userId", (q) =>
              q.eq("campaignId", c._id),
            )
            .take(50);
          return {
            _id: c._id,
            name: c.name,
            role: "dm" as const,
            dmName: members.find((m) => m.role === "dm")?.name ?? null,
            memberCount: members.length,
          };
        }),
      );
    }
    const memberships = await ctx.db
      .query("members")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(100);
    const rows = await Promise.all(
      memberships.map(async (m) => {
        const c = await ctx.db.get("campaigns", m.campaignId);
        return (
          c && {
            _id: c._id,
            name: c.name,
            role: m.role,
            dmName: null,
            memberCount: null,
          }
        );
      }),
    );
    return rows.filter((r) => r !== null);
  },
});

export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const userId = await requireUser(ctx);
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) throw new ConvexError("Name the campaign");
    // shortcut: 6 random chars, collision is ~1 in 10^9; check-and-retry if it ever matters
    const joinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
    const campaignId = await ctx.db.insert("campaigns", {
      name: trimmed,
      joinCode,
      gridCells: 30,
    });
    const stageId = await ctx.db.insert("stages", {
      campaignId,
      name: "Scene 1",
      gridCells: 30,
      fog: true, // new scenes start fogged; the DM reveals as players explore
    });
    await ctx.db.patch("campaigns", campaignId, { playerStageId: stageId });
    await ctx.db.insert("members", {
      campaignId,
      userId,
      role: "dm",
      name: await username(ctx, userId),
      color: COLORS[0],
    });
    return campaignId;
  },
});

export const join = mutation({
  args: { joinCode: v.string() },
  handler: async (ctx, { joinCode }) => {
    const userId = await requireUser(ctx);
    const campaign = await ctx.db
      .query("campaigns")
      .withIndex("by_joinCode", (q) =>
        q.eq("joinCode", joinCode.trim().toUpperCase()),
      )
      .unique();
    if (!campaign) throw new ConvexError("No campaign with that code");
    const existing = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaign._id).eq("userId", userId),
      )
      .unique();
    if (existing) return campaign._id;
    const count = (
      await ctx.db
        .query("members")
        .withIndex("by_campaignId_and_userId", (q) =>
          q.eq("campaignId", campaign._id),
        )
        .take(COLORS.length)
    ).length;
    await ctx.db.insert("members", {
      campaignId: campaign._id,
      userId,
      role: "player",
      name: await username(ctx, userId),
      color: COLORS[count % COLORS.length],
    });
    return campaign._id;
  },
});

export const get = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const campaign = (await ctx.db.get("campaigns", campaignId))!;
    const members = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(50);
    // Players only learn about the stage they're on.
    const stages =
      me.role === "dm"
        ? await ctx.db
            .query("stages")
            .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
            .take(50)
        : campaign.playerStageId
          ? [(await ctx.db.get("stages", campaign.playerStageId))!].filter(
              Boolean,
            )
          : [];
    return {
      name: campaign.name,
      playerStageId: campaign.playerStageId ?? null,
      stages: await Promise.all(
        stages.map(async (s) => {
          // Thumbnail for the stage browser: the stage's first map picture (DM only).
          const first =
            me.role === "dm"
              ? await ctx.db
                  .query("images")
                  .withIndex("by_stageId", (q) => q.eq("stageId", s._id))
                  .first()
              : null;
          return {
            _id: s._id,
            name: s.name,
            folder: s.folder ?? null,
            thumb: first ? await ctx.storage.getUrl(first.storageId) : null,
            gridCells: s.gridCells,
            gridRows: s.gridRows ?? null,
            fog: s.fog ?? false,
            gridLines: s.gridLines ?? true,
            gridSnap: s.gridSnap ?? true,
          };
        }),
      ),
      joinCode: me.role === "dm" ? campaign.joinCode : null,
      me: {
        userId: me.userId,
        role: me.role,
        name: me.name,
        isAdmin: me.isAdmin,
      },
      members: members.map((m) => ({
        userId: m.userId,
        name: m.name,
        role: m.role,
        color: m.color,
      })),
    };
  },
});

export const rename = mutation({
  args: { campaignId: v.id("campaigns"), name: v.string() },
  handler: async (ctx, { campaignId, name }) => {
    await requireMember(ctx, campaignId, "dm");
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) throw new ConvexError("Name the campaign");
    const campaign = await ctx.db.get("campaigns", campaignId);
    if (!campaign) throw new ConvexError("This campaign is gone");
    await ctx.db.patch("campaigns", campaignId, { name: trimmed });
  },
});

// DM only. The campaign and its memberships go at once, so it vanishes for everyone;
// the rest is cleared in batches by purge so a long chat can't overflow one transaction.
export const remove = mutation({
  args: { campaignId: v.id("campaigns"), confirmName: v.string() },
  handler: async (ctx, { campaignId, confirmName }) => {
    await requireMember(ctx, campaignId, "dm");
    const campaign = (await ctx.db.get("campaigns", campaignId))!;
    if (confirmName.trim() !== campaign.name)
      throw new ConvexError("Type the campaign's name exactly to delete it");
    const members = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(500);
    for (const m of members) await ctx.db.delete("members", m._id);
    await ctx.db.delete("campaigns", campaignId);
    await ctx.scheduler.runAfter(0, internal.campaigns.purge, { campaignId });
  },
});

const BATCH = 200;

export const purge = internalMutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    let left = false;
    for (const table of [
      "messages",
      "tokens",
      "images",
      "characters",
      "drawings",
      "fog",
      "pings",
      "effects",
      "turns",
      "stages",
      "library",
    ] as const) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
        .take(BATCH);
      for (const row of rows) {
        // Files belong to the library; placed images only point at them.
        if (table === "library" && "storageId" in row)
          await ctx.storage.delete(row.storageId);
        if ("imageId" in row && row.imageId)
          await ctx.storage.delete(row.imageId);
        await ctx.db.delete(table, row._id);
      }
      if (rows.length === BATCH) left = true;
    }
    const sheets = await ctx.db
      .query("sheets")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(BATCH);
    for (const s of sheets) await ctx.db.delete("sheets", s._id);
    if (sheets.length === BATCH) left = true;
    const steps = await ctx.db
      .query("history")
      .withIndex("by_campaignId_and_gm_and_undone", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(BATCH);
    for (const h of steps) await ctx.db.delete("history", h._id);
    if (steps.length === BATCH) left = true;
    if (left)
      await ctx.scheduler.runAfter(0, internal.campaigns.purge, { campaignId });
  },
});

// DM only. Removes a player from the campaign and from every character they controlled.
// shortcut: they can rejoin with the join code; add a ban list if that becomes a problem.
// Your own colour, or (DM) anyone's. Used for your name, pings, measures and new tokens.
export const setColor = mutation({
  args: {
    campaignId: v.id("campaigns"),
    userId: v.id("users"),
    color: v.string(),
  },
  handler: async (ctx, { campaignId, userId, color }) => {
    const me = await requireMember(ctx, campaignId);
    if (userId !== me.userId && me.role !== "dm")
      throw new ConvexError("You can only change your own colour");
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new ConvexError("Pick a colour");
    const member = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", userId),
      )
      .unique();
    if (!member) throw new ConvexError("That player already left");
    await ctx.db.patch("members", member._id, { color: color.toLowerCase() });
  },
});

export const kick = mutation({
  args: { campaignId: v.id("campaigns"), userId: v.id("users") },
  handler: async (ctx, { campaignId, userId }) => {
    const me = await requireMember(ctx, campaignId, "dm");
    if (userId === me.userId) throw new ConvexError("You can't kick yourself");
    if (await isAdmin(ctx, userId))
      throw new ConvexError("You can't kick an admin");
    const member = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", userId),
      )
      .unique();
    if (!member) throw new ConvexError("That player already left");
    await ctx.db.delete("members", member._id);
    const characters = await ctx.db
      .query("characters")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(200);
    for (const c of characters)
      if (c.controllers.includes(userId))
        await ctx.db.patch("characters", c._id, {
          controllers: c.controllers.filter((id) => id !== userId),
        });
  },
});
