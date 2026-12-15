import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireMember, type Actor } from "./access";

type Table = "tokens" | "drawings" | "images" | "fog";
type Snapshot = Record<string, unknown> | null;
const KEEP = 50; // undo steps kept per person

// Untyped access: one helper serves four tables, and snapshots are whole documents.
const db = (ctx: MutationCtx) => ctx.db as any;
const strip = (d: Snapshot | undefined): Snapshot => {
  if (!d) return null;
  const { _id, _creationTime, ...rest } = d;
  return rest;
};

// Collects before/after snapshots for one action, then saves them as one undo step.
export function recorder(ctx: MutationCtx) {
  const seen = new Map<
    string,
    { table: Table; id: string; before: Snapshot }
  >();
  return {
    // Call before changing (or deleting) a document.
    async touch(table: Table, id: string) {
      if (!seen.has(id))
        seen.set(id, {
          table,
          id,
          before: strip(await db(ctx).get(table, id)),
        });
    },
    // Call after inserting a document.
    created(table: Table, id: string) {
      if (!seen.has(id)) seen.set(id, { table, id, before: null });
    },
    async commit(campaignId: Id<"campaigns">, me: Actor) {
      const changes = [];
      for (const c of seen.values()) {
        const after = strip(await db(ctx).get(c.table, c.id));
        if (JSON.stringify(after) !== JSON.stringify(c.before))
          changes.push({ ...c, after });
      }
      // shortcut: actions too big for one document (clearing hundreds of drawings) aren't undoable.
      if (!changes.length || JSON.stringify(changes).length > 700_000) return;
      const gm = me.role === "dm";
      const mine = (undone: boolean) =>
        gm
          ? ctx.db
              .query("history")
              .withIndex("by_campaignId_and_gm_and_undone", (q) =>
                q
                  .eq("campaignId", campaignId)
                  .eq("gm", true)
                  .eq("undone", undone),
              )
          : ctx.db
              .query("history")
              .withIndex("by_campaignId_and_userId_and_undone", (q) =>
                q
                  .eq("campaignId", campaignId)
                  .eq("userId", me.userId)
                  .eq("undone", undone),
              );
      // A new action ends the redo chain.
      for (const h of await mine(true).take(200))
        await ctx.db.delete("history", h._id);
      await ctx.db.insert("history", {
        campaignId,
        userId: me.userId,
        gm,
        undone: false,
        changes,
      });
      const old = await mine(false)
        .order("desc")
        .take(KEEP + 20);
      for (const h of old.slice(KEEP)) await ctx.db.delete("history", h._id);
    },
  };
}

const scopeArg = v.union(v.literal("mine"), v.literal("players"));

async function pick(
  ctx: MutationCtx,
  campaignId: Id<"campaigns">,
  scope: "mine" | "players",
  undone: boolean,
) {
  const me = await requireMember(
    ctx,
    campaignId,
    scope === "players" ? "dm" : undefined,
  );
  const q =
    scope === "players" || me.role === "dm"
      ? ctx.db
          .query("history")
          .withIndex("by_campaignId_and_gm_and_undone", (q) =>
            q
              .eq("campaignId", campaignId)
              .eq("gm", scope === "mine")
              .eq("undone", undone),
          )
      : ctx.db
          .query("history")
          .withIndex("by_campaignId_and_userId_and_undone", (q) =>
            q
              .eq("campaignId", campaignId)
              .eq("userId", me.userId)
              .eq("undone", undone),
          );
  // Undo takes the newest action; redo takes the oldest undone one (the last thing undone).
  return { me, entry: await q.order(undone ? "asc" : "desc").first() };
}

async function apply(
  ctx: MutationCtx,
  entry: Doc<"history">,
  side: "before" | "after",
  byDm: boolean,
) {
  const list = side === "before" ? [...entry.changes].reverse() : entry.changes;
  for (const c of list) {
    const target = c[side] as Snapshot;
    const current = (await db(ctx).get(c.table, c.id)) as Snapshot;
    // Players never touch GM-layer or map-layer things, even through undo.
    if (
      !byDm &&
      (current?.hidden ||
        target?.hidden ||
        current?.layer === "gm" ||
        target?.layer === "gm" ||
        current?.layer === "map" ||
        target?.layer === "map")
    )
      continue;
    if (!target) {
      if (current) await db(ctx).delete(c.table, c.id);
    } else if (current) {
      await db(ctx).replace(c.table, c.id, target);
    } else {
      // Brought back from deletion under a new id: point every saved step at it.
      const fresh: string = await db(ctx).insert(c.table, target);
      const all = await ctx.db
        .query("history")
        .withIndex("by_campaignId_and_gm_and_undone", (q) =>
          q.eq("campaignId", entry.campaignId),
        )
        .take(1000);
      for (const h of all)
        if (h.changes.some((x) => x.id === c.id))
          await ctx.db.patch("history", h._id, {
            changes: h.changes.map((x) =>
              x.id === c.id ? { ...x, id: fresh } : x,
            ),
          });
    }
  }
}

export const undo = mutation({
  args: { campaignId: v.id("campaigns"), scope: scopeArg },
  handler: async (ctx, { campaignId, scope }) => {
    const { me, entry } = await pick(ctx, campaignId, scope, false);
    if (!entry) return;
    await apply(ctx, entry, "before", me.role === "dm");
    await ctx.db.patch("history", entry._id, { undone: true });
  },
});

export const redo = mutation({
  args: { campaignId: v.id("campaigns"), scope: scopeArg },
  handler: async (ctx, { campaignId, scope }) => {
    const { me, entry } = await pick(ctx, campaignId, scope, true);
    if (!entry) return;
    await apply(ctx, entry, "after", me.role === "dm");
    await ctx.db.patch("history", entry._id, { undone: false });
  },
});

// What the right-click menu can offer right now.
export const status = query({
  args: { campaignId: v.id("campaigns") },
  handler: async (ctx, { campaignId }) => {
    const me = await requireMember(ctx, campaignId);
    const has = async (gmOrUser: boolean | Id<"users">, undone: boolean) =>
      !!(typeof gmOrUser === "boolean"
        ? await ctx.db
            .query("history")
            .withIndex("by_campaignId_and_gm_and_undone", (q) =>
              q
                .eq("campaignId", campaignId)
                .eq("gm", gmOrUser)
                .eq("undone", undone),
            )
            .first()
        : await ctx.db
            .query("history")
            .withIndex("by_campaignId_and_userId_and_undone", (q) =>
              q
                .eq("campaignId", campaignId)
                .eq("userId", gmOrUser)
                .eq("undone", undone),
            )
            .first());
    const dm = me.role === "dm";
    const self = dm ? true : me.userId;
    return {
      undo: await has(self, false),
      redo: await has(self, true),
      undoPlayers: dm && (await has(false, false)),
      redoPlayers: dm && (await has(false, true)),
    };
  },
});
