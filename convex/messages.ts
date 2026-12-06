import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMember } from "./access";
import { roll } from "./dice";

export const list = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const recent = await ctx.db
      .query("messages")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .order("desc")
      .take(150);
    // Whispers and secret rolls are filtered here, on the server, never in the UI.
    return recent
      .filter((m) => !m.toDm || me.role === "dm" || m.userId === me.userId)
      .reverse();
  },
});

// Chat commands:
//   /r 1d20+5    roll for everyone      /gr 1d20   secret roll, only you and the DM see it
//   /w text      whisper to the DM
export const send = mutation({
  args: { campaignId: v.id("campaigns"), body: v.string() },
  handler: async (ctx, { campaignId, body }) => {
    const me = await requireMember(ctx, campaignId);
    const input = body.trim().slice(0, 1000);
    if (!input) return;
    const [, cmd, rest = ""] = input.match(/^\/(r|roll|gr|gmroll|w)\b\s*(.*)$/is) ?? [];
    const base = { campaignId, userId: me.userId, name: me.name, color: me.color };

    if (cmd === undefined) {
      await ctx.db.insert("messages", { ...base, text: input, toDm: false });
    } else if (cmd.toLowerCase() === "w") {
      if (!rest) throw new ConvexError("Write something to whisper");
      await ctx.db.insert("messages", { ...base, text: rest, toDm: true });
    } else {
      // Label after the dice is optional: "/r 1d20+3 stealth"
      const [, expr, label = ""] = rest.match(/^([\dd+\-\s]+?)(?:\s+([^\d+\-\s].*))?$/i) ?? [];
      const result = expr ? roll(expr) : null;
      if (!result) throw new ConvexError(`Can't roll "${rest}". Try /r 1d20+3`);
      await ctx.db.insert("messages", {
        ...base,
        text: label,
        roll: result,
        toDm: cmd.toLowerCase().startsWith("g"),
      });
    }
  },
});
