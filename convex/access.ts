import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

export async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Sign in first");
  return userId;
}

// Every campaign-scoped function goes through this, so non-members see nothing.
export async function requireMember(
  ctx: QueryCtx,
  campaignId: Id<"campaigns">,
  role?: "dm",
) {
  const userId = await requireUser(ctx);
  const member = await ctx.db
    .query("members")
    .withIndex("by_campaignId_and_userId", (q) =>
      q.eq("campaignId", campaignId).eq("userId", userId),
    )
    .unique();
  if (!member) throw new ConvexError("You're not in this campaign");
  if (role && member.role !== role) throw new ConvexError("Only the DM can do that");
  return member;
}
