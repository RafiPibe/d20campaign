import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

const ADMIN_EMAILS = new Set(["faraihanrafia@gmail.com"]);
const ADMIN_COLOR = "#d9a35b";

export type Actor = {
  campaignId: Id<"campaigns">;
  userId: Id<"users">;
  role: "dm" | "player";
  name: string;
  color: string;
  isAdmin: boolean;
};

export async function isAdmin(ctx: QueryCtx, userId: Id<"users">) {
  const login = await ctx.runQuery(
    components.authUsername.public.getUsername,
    { userId },
  );
  return !!login && ADMIN_EMAILS.has(login.trim().toLowerCase());
}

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
): Promise<Actor> {
  const userId = await requireUser(ctx);
  const member = await ctx.db
    .query("members")
    .withIndex("by_campaignId_and_userId", (q) =>
      q.eq("campaignId", campaignId).eq("userId", userId),
    )
    .unique();
  const admin = await isAdmin(ctx, userId);
  if (member) {
    const effectiveRole = admin ? ("dm" as const) : member.role;
    if (role && effectiveRole !== role)
      throw new ConvexError("Only the DM can do that");
    return {
      campaignId: member.campaignId,
      userId: member.userId,
      role: effectiveRole,
      name: member.name,
      color: member.color,
      isAdmin: admin,
    };
  }
  if (!admin) throw new ConvexError("You're not in this campaign");
  const campaign = await ctx.db.get("campaigns", campaignId);
  if (!campaign) throw new ConvexError("This campaign is gone");
  const user = await ctx.db.get("users", userId);
  return {
    campaignId,
    userId,
    role: "dm" as const,
    name: user?.name ?? "Master of Masters",
    color: ADMIN_COLOR,
    isAdmin: true,
  };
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
