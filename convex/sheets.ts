import { ConvexError, v } from "convex/values";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireMember } from "./access";
import type { Doc, Id } from "./_generated/dataModel";

const MAX_FIELDS = 900; // a document object holds at most 1024 entries
const MAX_TEXT = 5000;
const MAX_NPC_SHEETS = 100;

// A sheet by player (userId; none = mine) or by id (sheetId; the DM's NPC sheets).
// Players reach only their own; the DM reaches any sheet in the campaign.
async function access(
  ctx: QueryCtx,
  campaignId: Id<"campaigns">,
  userId: Id<"users"> | undefined,
  sheetId?: Id<"sheets">,
) {
  const me = await requireMember(ctx, campaignId);
  if (sheetId) {
    const sheet = await ctx.db.get("sheets", sheetId);
    if (!sheet || sheet.campaignId !== campaignId)
      throw new ConvexError("That sheet is gone");
    if (me.role !== "dm" && sheet.userId !== me.userId)
      throw new ConvexError("That sheet belongs to someone else");
    return { target: sheet.userId, sheet };
  }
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

const who = {
  campaignId: v.id("campaigns"),
  userId: v.optional(v.id("users")),
  sheetId: v.optional(v.id("sheets")),
};

export const get = query({
  args: who,
  handler: async (ctx, { campaignId, userId, sheetId }) => {
    const { sheet } = await access(ctx, campaignId, userId, sheetId);
    return sheet?.data ?? {};
  },
});

type Data = Doc<"sheets">["data"];

// Writes values into data: empty fields are dropped to keep the document small.
function merge(data: Data, values: Data) {
  const out = { ...data };
  for (const [key, value] of Object.entries(values)) {
    if (value === "" || value === false) delete out[key];
    else
      out[key] = typeof value === "string" ? value.slice(0, MAX_TEXT) : value;
  }
  if (Object.keys(out).length > MAX_FIELDS)
    throw new ConvexError("This sheet is full");
  return out;
}

// Only the fields given, so the DM and the player can edit different fields at once.
// Several go together when a spell from the list fills a whole card.
export const set = mutation({
  args: {
    ...who,
    values: v.record(v.string(), v.union(v.string(), v.boolean())),
  },
  handler: async (ctx, { campaignId, userId, sheetId, values }) => {
    const entries = Object.entries(values);
    if (entries.length > 40) throw new ConvexError("Too many fields at once");
    for (const [key] of entries)
      if (!/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(key))
        throw new ConvexError("Bad field");
    const { target, sheet } = await access(ctx, campaignId, userId, sheetId);
    if (sheet) {
      await ctx.db.patch("sheets", sheet._id, {
        data: merge(sheet.data, values),
      });
      return sheet._id;
    }
    const owner = await ctx.db
      .query("members")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", target!),
      )
      .unique();
    if (!owner) throw new ConvexError("That player isn't in this campaign");
    return await ctx.db.insert("sheets", {
      campaignId,
      userId: target,
      data: merge({}, values),
    });
  },
});

// DM: a new sheet for an NPC or enemy. Returns its id.
export const createNpc = mutation({
  args: { campaignId: v.id("campaigns"), name: v.string() },
  handler: async (ctx, { campaignId, name }) => {
    await requireMember(ctx, campaignId, "dm");
    const npcs = await ctx.db
      .query("sheets")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId).eq("userId", undefined),
      )
      .take(MAX_NPC_SHEETS);
    if (npcs.length >= MAX_NPC_SHEETS)
      throw new ConvexError(`A campaign can hold ${MAX_NPC_SHEETS} NPC sheets`);
    return await ctx.db.insert("sheets", {
      campaignId,
      data: { name: name.trim().slice(0, 60) || "New NPC" },
    });
  },
});

// Wipes the sheet: the player their own, the DM anyone's. NPC sheets go away entirely,
// and characters linked to the sheet are unlinked.
export const remove = mutation({
  args: who,
  handler: async (ctx, { campaignId, userId, sheetId }) => {
    const { sheet } = await access(ctx, campaignId, userId, sheetId);
    if (!sheet) return;
    const characters = await ctx.db
      .query("characters")
      .withIndex("by_campaignId", (q) => q.eq("campaignId", campaignId))
      .take(200);
    for (const c of characters)
      if (c.sheetId === sheet._id)
        await ctx.db.patch("characters", c._id, { sheetId: undefined });
    await ctx.db.delete("sheets", sheet._id);
  },
});

// DM: every sheet in the campaign with its character name, for the sheet and link pickers.
// userId is null on NPC sheets.
export const names = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    await requireMember(ctx, campaignId, "dm");
    const sheets = await ctx.db
      .query("sheets")
      .withIndex("by_campaignId_and_userId", (q) =>
        q.eq("campaignId", campaignId),
      )
      .take(300);
    return sheets.map((s) => ({
      sheetId: s._id,
      userId: s.userId ?? null,
      name: typeof s.data.name === "string" ? s.data.name : "",
    }));
  },
});

// Sheet HP as a token bar. Sheet fields are text; blank or not a number = unset.
const num = (s: string | boolean | undefined) => {
  const n = typeof s === "string" && s.trim() ? Math.round(Number(s)) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
export const hpOf = (data: Data) => ({
  value: num(data.hp),
  max: num(data.hpMax),
  temp: num(data.hpTemp),
});

type Bar = NonNullable<Doc<"characters">["bars"]>[number];

// A linked character's bars with the red one (index 2, HP) taken from its sheet.
export async function linkedBars(
  ctx: QueryCtx,
  c: Doc<"characters"> | null,
): Promise<Doc<"characters"> | null> {
  const sheet = c?.sheetId ? await ctx.db.get("sheets", c.sheetId) : null;
  if (!c || !sheet) return c;
  const bars: Bar[] = [0, 1, 2].map((i) => c.bars?.[i] ?? {});
  bars[2] = { ...bars[2], ...hpOf(sheet.data) };
  return { ...c, bars };
}

// Writes HP from the token side back to the linked sheet.
export async function writeHp(
  ctx: MutationCtx,
  sheetId: Id<"sheets">,
  hp: { value?: number; max?: number; temp?: number },
) {
  const sheet = await ctx.db.get("sheets", sheetId);
  if (!sheet) return false;
  const text = (n: number | undefined) => (n === undefined ? "" : String(n));
  await ctx.db.patch("sheets", sheetId, {
    data: merge(sheet.data, {
      hp: text(hp.value),
      hpMax: text(hp.max),
      hpTemp: hp.temp ? String(hp.temp) : "",
    }),
  });
  return true;
}
