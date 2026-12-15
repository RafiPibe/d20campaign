import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { isAdmin, requireUser } from "./access";

// Convex Auth calls this on sign-up. The public name is set right after (setName),
// so other players never see the login email.
export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => await ctx.db.insert("users", {}),
});

// Picked name first, else the login name (old accounts made before names existed).
export async function displayName(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get("users", userId);
  return (
    user?.name ??
    (await ctx.runQuery(components.authUsername.public.getUsername, {
      userId,
    })) ??
    null
  );
}

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const name = await displayName(ctx, userId);
    // Old accounts used an email as the username; ask them for a real name.
    return {
      name,
      needsName: !name || name.includes("@"),
      isAdmin: isAdmin(userId),
    };
  },
});

// Operator helper (internal only): resolve a login email to its immutable userId
// so admin access can be configured via `npx convex env set ADMIN_USER_IDS <userId>`.
export const findByEmail = internalQuery({
  args: { email: v.string() },
  returns: v.union(
    v.object({
      userId: v.id("users"),
      name: v.union(v.string(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx, { email }) => {
    const login = email.trim().toLowerCase();
    const rawId = await ctx.runQuery(
      components.authUsername.public.getUserIdByUsername,
      { username: login },
    );
    if (!rawId) return null;
    const userId = ctx.db.normalizeId("users", rawId);
    if (!userId) return null;
    const user = await ctx.db.get("users", userId);
    if (!user) return null;
    return { userId, name: user.name ?? null };
  },
});

export const setName = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const name = args.name.trim();
    if (name.length < 2 || name.length > 24)
      throw new ConvexError("Use 2 to 24 characters");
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

// Admin only (internal, run with `npx convex run --prod users:deleteAccount '{"email":"..."}'`).
// Deleting rows in the dashboard leaves the login behind, so its email stays "taken".
export const deleteAccount = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const login = email.trim().toLowerCase();
    const userId = await ctx.runQuery(
      components.authUsername.public.getUserIdByUsername,
      {
        username: login,
      },
    );
    if (!userId) throw new ConvexError(`No login for ${login}`);
    const id = userId as Id<"users">;
    if (isAdmin(id))
      throw new ConvexError(
        "Remove this user from ADMIN_USER_IDS before deleting their account",
      );
    const sessions = await ctx.runQuery(components.auth.public.listSessions, {
      userId,
    });
    await ctx.runMutation(components.auth.public.revokeSessions, {
      sessionIds: sessions.map((s) => s.sessionId),
    });
    await ctx.runMutation(components.authUsername.public.deleteUsername, {
      userId,
    });
    // shortcut: campaigns they DM keep running without a DM; fine while there are few users
    const memberships = await ctx.db
      .query("members")
      .withIndex("by_userId", (q) => q.eq("userId", id))
      .take(100);
    for (const m of memberships) await ctx.db.delete("members", m._id);
    if (await ctx.db.get("users", id)) await ctx.db.delete("users", id);
    return { removed: login, campaignsLeft: memberships.length };
  },
});
