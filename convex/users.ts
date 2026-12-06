import { ConvexError, v } from "convex/values";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireUser } from "./access";

// Convex Auth calls these on sign-up. The public name is picked later (setName),
// so a Google account never shows its email to other players.
export const createUser = internalMutation({
  args: { method: v.object({ name: v.literal("usernamePassword"), profile: v.object({}) }) },
  returns: v.id("users"),
  handler: async (ctx) => await ctx.db.insert("users", {}),
});

export const createUserGoogle = internalMutation({
  args: { method: v.object({ name: v.literal("google"), profile: vGoogleProfile }) },
  returns: v.id("users"),
  handler: async (ctx) => await ctx.db.insert("users", {}),
});

// Picked name first, else the login username (password accounts).
export async function displayName(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  return (
    user?.name ??
    (await ctx.runQuery(components.authUsername.public.getUsername, { userId })) ??
    null
  );
}

export const me = query({
  args: {},
  handler: async (ctx) => {
    const name = await displayName(ctx, await requireUser(ctx));
    // Old accounts used an email as the username; ask them for a real name.
    return { name, needsName: !name || name.includes("@") };
  },
});

export const setName = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const name = args.name.trim();
    if (name.length < 2 || name.length > 24) throw new ConvexError("Use 2 to 24 characters");
    if (name.includes("@")) throw new ConvexError("Pick a name, not an email");
    await ctx.db.patch("users", userId, { name });
    // Keep the name shown in existing campaigns in sync.
    const memberships = await ctx.db
      .query("members")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(100);
    for (const m of memberships) await ctx.db.patch("members", m._id, { name });
  },
});
