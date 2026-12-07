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
  if (role && member.role !== role)
    throw new ConvexError("Only the DM can do that");
  return member;
}

// Loads a stage and whether the caller may use it: the DM any stage, players only the
// campaign's player stage. Null if the stage is gone (queries then just return nothing).
export async function stageAccess(
  ctx: QueryCtx,
  stageId: Id<"stages">,
  role?: "dm",
) {
  const stage = await ctx.db.get("stages", stageId);
  if (!stage) return null;
  const me = await requireMember(ctx, stage.campaignId, role);
  const campaign = await ctx.db.get("campaigns", stage.campaignId);
  return {
    stage,
    me,
    open: me.role === "dm" || campaign?.playerStageId === stageId,
  };
}

// For writes: the stage must exist and be open to the caller.
export async function requireStage(
  ctx: QueryCtx,
  stageId: Id<"stages">,
  role?: "dm",
) {
  const a = await stageAccess(ctx, stageId, role);
  if (!a) throw new ConvexError("That scene is gone");
  if (!a.open) throw new ConvexError("That scene isn't open to players");
  return a;
}
