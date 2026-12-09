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

// Only the fields given, so the DM and the player can edit different fields at once.
// Several go together when a spell from the list fills a whole card.
export const set = mutation({
  args: {
    campaignId: v.id("campaigns"),
    userId: v.optional(v.id("users")),
    values: v.record(v.string(), v.union(v.string(), v.boolean())),
  },
  handler: async (ctx, { campaignId, userId, values }) => {
    const entries = Object.entries(values);
    if (entries.length > 40) throw new ConvexError("Too many fields at once");
    for (const [key] of entries)
      if (!/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(key))
        throw new ConvexError("Bad field");
    const { target, sheet } = await access(ctx, campaignId, userId);
    const owner = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", target),
      )
      .unique();
    if (!owner) throw new ConvexError("That player isn't in this campaign");
    const data = { ...sheet?.data };
    for (const [key, value] of entries) {
      // Empty fields are dropped to keep the document small.
      if (value === "" || value === false) delete data[key];
      else
        data[key] =
          typeof value === "string" ? value.slice(0, MAX_TEXT) : value;
    }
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
