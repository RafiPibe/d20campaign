import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { requireMember, requireUser } from "./access";

// Player colors, assigned in join order.
const COLORS = ["#d9a35b", "#6fa8c7", "#c76f6f", "#7fb07a", "#b48ac7", "#c7a96f", "#6fc7b5", "#c78a6f"];

async function username(ctx: MutationCtx, userId: Id<"users">) {
  return (
    (await ctx.runQuery(components.authUsername.public.getUsername, { userId })) ?? "Adventurer"
  );
}

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const memberships = await ctx.db
      .query("members")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(100);
    const rows = await Promise.all(
      memberships.map(async (m) => {
        const c = await ctx.db.get("campaigns", m.campaignId);
        return c && { _id: c._id, name: c.name, role: m.role };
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
    const campaignId = await ctx.db.insert("campaigns", { name: trimmed, joinCode, gridCells: 30 });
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
      .withIndex("by_joinCode", (q) => q.eq("joinCode", joinCode.trim().toUpperCase()))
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
        .withIndex("by_campaignId_and_userId", (q) => q.eq("campaignId", campaign._id))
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
      .withIndex("by_campaignId_and_userId", (q) => q.eq("campaignId", campaignId))
      .take(50);
    return {
      name: campaign.name,
      gridCells: campaign.gridCells,
      joinCode: me.role === "dm" ? campaign.joinCode : null,
      mapUrl: campaign.mapId ? await ctx.storage.getUrl(campaign.mapId) : null,
      me: { userId: me.userId, role: me.role, name: me.name },
      members: members.map((m) => ({ userId: m.userId, name: m.name, role: m.role, color: m.color })),
    };
  },
});

export const generateMapUploadUrl = mutation({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    return await ctx.storage.generateUploadUrl();
  },
});

export const setMap = mutation({
  args: { campaignId: v.id("campaigns"), mapId: v.id("_storage"), gridCells: v.number() },
  handler: async (ctx, { campaignId, mapId, gridCells }) => {
    await requireMember(ctx, campaignId, "dm");
    const meta = await ctx.db.system.get("_storage", mapId);
    if (!meta?.contentType?.startsWith("image/")) throw new ConvexError("Map must be an image");
    if (meta.size > 10 * 1024 * 1024) throw new ConvexError("Map must be under 10 MB");
    const old = (await ctx.db.get("campaigns", campaignId))!.mapId;
    await ctx.db.patch("campaigns", campaignId, {
      mapId,
      gridCells: Math.min(100, Math.max(5, Math.round(gridCells))),
    });
    if (old) await ctx.storage.delete(old); // free tier has 1 GB of file storage
  },
});
