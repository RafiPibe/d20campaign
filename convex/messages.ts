import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { requireMember } from "./access";
import {
  abilityRoll,
  hpRoll,
  roll,
  splitAdvantage,
  withAdvantage,
  type Roll,
} from "./dice";
import { matchRecipient } from "./whisper";
import { sheetRolls } from "./sheetRolls";
import { applyRest } from "./sheets";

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
        m.gmOnly && me.role !== "dm"
          ? {
              ...m,
              roll: undefined,
              text: `Rolled ${m.roll?.expr ?? ""} for the DM`,
            }
          : m,
      )
      .reverse();
  },
});

// Chat commands:
//   /r 1d20+5   roll for everyone          /gr 1d20   GM roll, only the DM sees the result
//   /sr 1d20    secret roll, only you see it   /hpr fighter+2   HP roll with that class's hit die
//   /asr     ability score: 4d6, lowest die dropped
//   /shortrest 2   spend 2 hit dice on my sheet   /longrest   full HP, hit dice and slots back
//   /w Name text   whisper to that player (only you two see it)   /w text   whisper to the DM
export const send = mutation({
  args: { campaignId: v.id("campaigns"), body: v.string() },
  handler: async (ctx, { campaignId, body }) => {
    const me = await requireMember(ctx, campaignId);
    const input = body.trim().slice(0, 1000);
    if (!input) return;
    const [, cmd, rest = ""] =
      input.match(
        /^\/(r|roll|gr|gmroll|sr|hpr|asr|w|shortrest|longrest)\b\s*(.*)$/is,
      ) ?? [];
    const base = {
      campaignId,
      userId: me.userId,
      name: me.name,
      color: me.color,
    };

    if (input.toLowerCase() === "/clearchat") {
      if (me.role !== "dm")
        throw new ConvexError("Only the DM can clear the chat");
      // Delete for real (frees the database), in batches; then leave one note.
      await ctx.scheduler.runAfter(0, internal.messages.clearBatch, {
        campaignId,
        note: { userId: me.userId, name: me.name, color: me.color },
      });
      return;
    }

    if (cmd === undefined) {
      await ctx.db.insert("messages", { ...base, text: input, toDm: false });
    } else if (cmd.toLowerCase() === "w") {
      if (!rest) throw new ConvexError("Write something to whisper");
      const members = await ctx.db
        .query("members")
        .withIndex("by_campaignId_and_userId", (q) =>
          q.eq("campaignId", campaignId),
        )
        .take(50);
      const hit = matchRecipient(rest, members);
      if (!hit) {
        await ctx.db.insert("messages", { ...base, text: rest, toDm: true });
      } else if (hit.member.role === "dm") {
        await ctx.db.insert("messages", {
          ...base,
          text: hit.text,
          toDm: true,
        });
      } else {
        await ctx.db.insert("messages", {
          ...base,
          text: hit.text,
          toDm: false,
          toUserId: hit.member.userId,
          toName: hit.member.name,
        });
      }
    } else if (/^(short|long)rest$/i.test(cmd)) {
      // "/shortrest 2" spends two hit dice ("/shortrest" one); "/longrest". On my own sheet.
      const long = cmd.toLowerCase() === "longrest";
      const dice = rest.trim() ? Number(rest.trim()) : undefined;
      const sheet = await ctx.db
        .query("sheets")
        .withIndex("by_campaignId_and_userId", (q) =>
          q.eq("campaignId", campaignId).eq("userId", me.userId),
        )
        .unique();
      await applyRest(ctx, me, sheet, long ? "long" : "short", dice);
    } else if (cmd.toLowerCase() === "asr") {
      await ctx.db.insert("messages", {
        ...base,
        text: "Ability score",
        roll: abilityRoll(),
        toDm: false,
      });
    } else if (cmd.toLowerCase() === "hpr") {
      const hp = hpRoll(rest);
      if (!hp)
        throw new ConvexError(
          `Can't roll HP for "${rest}". Try /hpr fighter or /hpr wizard+1`,
        );
      await ctx.db.insert("messages", {
        ...base,
        text: hp.label,
        roll: hp.roll,
        toDm: false,
      });
    } else {
      // "adv" / "dis" at the end rolls the d20 twice: "/r stealth adv", "/r 1d20+3 dis".
      const { text: what, keep } = splitAdvantage(rest);
      // Label after the dice is optional: "/r 1d20+3 stealth"
      const [, expr, label = ""] =
        what.match(/^([\dd+\-\s]+?)(?:\s+([^\d+\-\s].*))?$/i) ?? [];
      const result = expr ? roll(expr) : null;
      // Not dice: maybe a weapon or spell on my sheet ("/r Flail").
      const rolls: { roll: Roll; label: string }[] = [];
      let damage: { cmd: string; expr: string; label: string } | null = null;
      if (result) rolls.push({ roll: result, label });
      else {
        const sheet = await ctx.db
          .query("sheets")
          .withIndex("by_campaignId_and_userId", (q) =>
            q.eq("campaignId", campaignId).eq("userId", me.userId),
          )
          .unique();
        for (const p of (sheet && sheetRolls(sheet.data, what)) ?? []) {
          // A weapon's damage waits: chat offers it after the attack lands.
          if (p.later) damage = { cmd, expr: p.expr, label: p.label };
          else {
            const r = roll(p.expr);
            if (r) rolls.push({ roll: r, label: p.label });
          }
        }
      }
      if (!rolls.length)
        throw new ConvexError(
          `Can't roll "${rest}". Try /r 1d20+3, or a skill, weapon or spell from your sheet`,
        );
      if (keep) for (const r of rolls) r.roll = withAdvantage(r.roll, keep);
      const c = cmd.toLowerCase();
      for (const r of rolls)
        await ctx.db.insert("messages", {
          ...base,
          text: r.label,
          roll: r.roll,
          ...(c === "gr" || c === "gmroll"
            ? { toDm: true, gmOnly: true }
            : c === "sr"
              ? { toDm: false, selfOnly: true }
              : { toDm: false }),
        });
      return { damage };
    }
  },
});

const CLEAR_BATCH = 500;

export const clearBatch = internalMutation({
  args: {
    campaignId: v.id("campaigns"),
    note: v.object({
      userId: v.id("users"),
      name: v.string(),
      color: v.string(),
    }),
  },
  handler: async (ctx, { campaignId, note }) => {
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(CLEAR_BATCH);
    for (const m of rows) await ctx.db.delete("messages", m._id);
    if (rows.length === CLEAR_BATCH) {
      await ctx.scheduler.runAfter(0, internal.messages.clearBatch, {
        campaignId,
        note,
      });
    } else {
      await ctx.db.insert("messages", {
        campaignId,
        ...note,
        text: "Cleared the chat",
        toDm: false,
      });
    }
  },
});
