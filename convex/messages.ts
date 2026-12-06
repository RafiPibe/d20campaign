import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";
import { roll } from "./dice";
import { matchRecipient } from "./whisper";

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const recent = await ctx.db
      .query("messages")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .order("desc")
      .take(150);
    // Whispers and hidden rolls are filtered here, on the server, never in the UI.
    return recent
      .filter((m) =>
        m.toUserId
          ? m.userId === me.userId || m.toUserId === me.userId
          : m.selfOnly
            ? m.userId === me.userId
            : !m.toDm || me.role === "dm" || m.userId === me.userId,
      )
      .map((m) =>
        // A player's GM roll: they learn that they rolled, never the number.
        m.gmOnly && me.role !== "dm" ? { ...m, roll: undefined, text: `Rolled ${m.roll?.expr ?? ""} for the DM` } : m,
      )
      .reverse();
  },
});

// Chat commands:
//   /r 1d20+5   roll for everyone          /gr 1d20   GM roll, only the DM sees the result
//   /sr 1d20    secret roll, only you see it
//   /w Name text   whisper to that player (only you two see it)   /w text   whisper to the DM
export const send = mutation({
  args: { campaignId: v.id("campaigns"), body: v.string() },
  handler: async (ctx, { campaignId, body }) => {
    const me = await requireMember(ctx, campaignId);
    const input = body.trim().slice(0, 1000);
    if (!input) return;
    const [, cmd, rest = ""] = input.match(/^\/(r|roll|gr|gmroll|sr|w)\b\s*(.*)$/is) ?? [];
    const base = { campaignId, userId: me.userId, name: me.name, color: me.color };

    if (cmd === undefined) {
      await ctx.db.insert("messages", { ...base, text: input, toDm: false });
    } else if (cmd.toLowerCase() === "w") {
      if (!rest) throw new ConvexError("Write something to whisper");
      const members = await ctx.db
        .query("members")
        .withIndex("by_campaignId_and_userId", (q) => q.eq("campaignId", campaignId))
        .take(50);
      const hit = matchRecipient(rest, members);
      if (!hit) {
        await ctx.db.insert("messages", { ...base, text: rest, toDm: true });
      } else if (hit.member.role === "dm") {
        await ctx.db.insert("messages", { ...base, text: hit.text, toDm: true });
      } else {
        await ctx.db.insert("messages", {
          ...base,
          text: hit.text,
          toDm: false,
          toUserId: hit.member.userId,
          toName: hit.member.name,
        });
      }
    } else {
      // Label after the dice is optional: "/r 1d20+3 stealth"
      const [, expr, label = ""] = rest.match(/^([\dd+\-\s]+?)(?:\s+([^\d+\-\s].*))?$/i) ?? [];
      const result = expr ? roll(expr) : null;
      if (!result) throw new ConvexError(`Can't roll "${rest}". Try /r 1d20+3`);
      const c = cmd.toLowerCase();
      await ctx.db.insert("messages", {
        ...base,
        text: label,
        roll: result,
        ...(c === "gr" || c === "gmroll"
          ? { toDm: true, gmOnly: true }
          : c === "sr"
            ? { toDm: false, selfOnly: true }
            : { toDm: false }),
      });
    }
  },
});
