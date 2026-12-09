import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireMember } from "./access";
import type { Id } from "./_generated/dataModel";

const MAX_FIELDS = 900; // a document object holds at most 1024 entries
const MAX_TEXT = 5000;

// The sheet's owner must be a player here; only they and the DM get through.
async function access(
  ctx: QueryCtx,
  campaignId: Id<"campaigns">,
  userId: Id<"users"> | undefined,
) {
  const me = await requireMember(ctx, campaignId);
  const target = userId ?? me.userId;
  if (me.role !== "dm" && target !== me.userId)
    throw new ConvexError("That sheet belongs to another player");
  const sheet = await ctx.db
    .query("sheets")
    .withIndex("by_campaignId_and_userId", (q) =>
      q.eq("campaignId", campaignId).eq("userId", target),
    )
    .unique();
  return { target, sheet };
}

export const get = query({
  args: { campaignId: v.id("campaigns"), userId: v.optional(v.id("users")) },
  handler: async (ctx, { campaignId, userId }) => {
    const { sheet } = await access(ctx, campaignId, userId);
    return sheet?.data ?? {};
  },
});

// One field at a time, so the DM and the player can edit different fields at once.
export const set = mutation({
  args: {
    campaignId: v.id("campaigns"),
    userId: v.optional(v.id("users")),
    key: v.string(),
    value: v.union(v.string(), v.boolean()),
  },
  handler: async (ctx, { campaignId, userId, key, value }) => {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(key))
      throw new ConvexError("Bad field");
    if (typeof value === "string") value = value.slice(0, MAX_TEXT);
    const { target, sheet } = await access(ctx, campaignId, userId);
    const owner = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", target),
      )
      .unique();
    if (!owner) throw new ConvexError("That player isn't in this campaign");
    // Empty fields are dropped to keep the document small.
    const { [key]: _old, ...rest } = sheet?.data ?? {};
    const data =
      value === "" || value === false ? rest : { ...rest, [key]: value };
    if (Object.keys(data).length > MAX_FIELDS)
      throw new ConvexError("This sheet is full");
    if (sheet) await ctx.db.patch("sheets", sheet._id, { data });
    else await ctx.db.insert("sheets", { campaignId, userId: target, data });
  },
});

// Wipes the sheet: the player their own, the DM anyone's.
export const remove = mutation({
  args: { campaignId: v.id("campaigns"), userId: v.optional(v.id("users")) },
  handler: async (ctx, { campaignId, userId }) => {
    const { sheet } = await access(ctx, campaignId, userId);
    if (sheet) await ctx.db.delete("sheets", sheet._id);
  },
});

// DM's player picker: each player's character name, keyed by user id.
export const names = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    const sheets = await ctx.db
      .query("sheets")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(100);
    return Object.fromEntries(
      sheets.map((s) => [
        s.userId,
        typeof s.data.name === "string" ? s.data.name : "",
      ]),
    );
  },
});
