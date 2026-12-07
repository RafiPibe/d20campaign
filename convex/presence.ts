import { Presence } from "@convex-dev/presence";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";

// Who is at the table right now. The room is the campaign id.
export const presence = new Presence(components.presence);

export const heartbeat = mutation({
  args: { roomId: v.string(), userId: v.string(), sessionId: v.string(), interval: v.number() },
  // userId from the client is ignored: identity comes from the signed-in member.
  handler: async (ctx, { roomId, sessionId, interval }) => {
    const campaignId = ctx.db.normalizeId("campaigns", roomId);
    if (!campaignId) throw new ConvexError("No such campaign");
    const me = await requireMember(ctx, campaignId);
    return await presence.heartbeat(ctx, campaignId, me.userId, sessionId, interval);
  },
});

// Gated by the room token that only a member's heartbeat hands out.
export const list = query({
  args: { roomToken: v.string() },
  handler: async (ctx, { roomToken }) => await presence.list(ctx, roomToken),
});

// Called from sendBeacon when the tab closes, so it can't check auth; the token is the proof.
export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => await presence.disconnect(ctx, sessionToken),
});
