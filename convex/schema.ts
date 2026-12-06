import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const rollValidator = v.object({
  expr: v.string(),
  dice: v.array(
    v.object({
      sides: v.number(),
      results: v.array(v.number()),
      sign: v.union(v.literal(1), v.literal(-1)),
    }),
  ),
  modifier: v.number(),
  total: v.number(),
});

export default defineSchema({
  users: defineTable({ name: v.optional(v.string()) }), // public display name
  campaigns: defineTable({
    name: v.string(),
    joinCode: v.string(),
    mapId: v.optional(v.id("_storage")),
    gridCells: v.number(), // map width in grid squares
  }).index("by_joinCode", ["joinCode"]),
  // Role lives here, not on the user: the same account can DM one game and play in another.
  members: defineTable({
    campaignId: v.id("campaigns"),
    userId: v.id("users"),
    role: v.union(v.literal("dm"), v.literal("player")),
    name: v.string(),
    color: v.string(),
  })
    .index("by_campaignId_and_userId", ["campaignId", "userId"])
    .index("by_userId", ["userId"]),
  tokens: defineTable({
    campaignId: v.id("campaigns"),
    name: v.string(),
    color: v.string(),
    x: v.number(), // grid cells
    y: v.number(),
    ownerId: v.optional(v.id("users")),
    hidden: v.boolean(),
  }).index("by_campaignId", ["campaignId"]),
  messages: defineTable({
    campaignId: v.id("campaigns"),
    userId: v.id("users"),
    name: v.string(),
    color: v.string(),
    text: v.string(),
    roll: v.optional(rollValidator),
    toDm: v.boolean(), // whisper or secret roll: only the author and the DM see it
  }).index("by_campaignId", ["campaignId"]),
});
