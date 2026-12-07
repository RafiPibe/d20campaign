import { internalMutation } from "./_generated/server";

// One-time: give each campaign made before stages a "Stage 1" holding its whole board,
// make it the players' stage, and put its map pictures in the library.
// Run with: npx convex run migrations:toStages (safe to run again).
export const toStages = internalMutation({
  args: {},
  handler: async (ctx) => {
    let moved = 0;
    for (const c of await ctx.db.query("campaigns").take(500)) {
      if (c.playerStageId) continue;
      const stageId = await ctx.db.insert("stages", {
        campaignId: c._id,
        name: "Stage 1",
        gridCells: c.gridCells,
        gridRows: c.gridRows,
        fog: c.fog,
      });
      await ctx.db.patch("campaigns", c._id, { playerStageId: stageId });
      for (const table of [
        "tokens",
        "drawings",
        "images",
        "fog",
        "pings",
      ] as const) {
        const rows = await ctx.db
          .query(table)
          .withIndex("by_campaignId", (q) => q.eq("campaignId", c._id))
          .take(2000);
        for (const r of rows) {
          if (r.stageId) continue;
          await ctx.db.patch(table, r._id, { stageId });
          moved++;
          if (table === "images" && "storageId" in r) {
            const known = await ctx.db
              .query("library")
              .withIndex("by_storageId", (q) => q.eq("storageId", r.storageId))
              .first();
            if (!known)
              await ctx.db.insert("library", {
                campaignId: c._id,
                storageId: r.storageId,
                name: "Map image",
                w: r.w,
                h: r.h,
              });
          }
        }
      }
    }
    return { moved };
  },
});
