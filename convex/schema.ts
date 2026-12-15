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
  keep: v.optional(v.union(v.literal("high"), v.literal("low"))), // advantage / disadvantage
});

const point = v.object({ x: v.number(), y: v.number() });
// A measure in progress, as the measuring tool draws it (board pixels).
export const measurementValidator = v.object({
  start: point,
  end: point,
  waypoints: v.array(point),
  opts: v.object({
    measureShape: v.union(
      v.literal("line"),
      v.literal("square"),
      v.literal("circle"),
      v.literal("cone"),
    ),
    measureSnap: v.union(
      v.literal("center"),
      v.literal("corner"),
      v.literal("none"),
    ),
    coneAngle: v.number(),
    coneEnd: v.union(v.literal("flat"), v.literal("rounded")),
  }),
});

// Token bars (HP and the like): up to 3, green / blue / red. Empty max = bar not in use.
export const barValidator = v.object({
  value: v.optional(v.number()),
  max: v.optional(v.number()),
  temp: v.optional(v.number()), // temporary HP, HP bar only: soaks damage first
  show: v.optional(v.boolean()), // drawn above the character's tokens
  gmOnly: v.optional(v.boolean()), // only the DM sees it
});

export const tokenFrameValidator = v.union(
  v.literal("gold"),
  v.literal("silver"),
  v.literal("bronze"),
);

export const layerValidator = v.union(
  v.literal("map"),
  v.literal("gm"),
  v.literal("tokens"),
);

export default defineSchema({
  users: defineTable({ name: v.optional(v.string()) }), // public display name
  campaigns: defineTable({
    name: v.string(),
    joinCode: v.string(),
    gridCells: v.number(), // board width in grid squares
    gridRows: v.optional(v.number()), // board height; unset = grows to cover the map images
    fog: v.optional(v.boolean()), // legacy: moved to stages
    playerStageId: v.optional(v.id("stages")), // the stage every player sees (the bookmark)
    turnsOpen: v.optional(v.boolean()), // turn order window is up for everyone
    currentTurn: v.optional(v.id("turns")), // whose turn it is; unset = the top of the order
  }).index("by_joinCode", ["joinCode"]),
  // Turn order (initiative). Higher value goes first; rows without a value wait at the bottom.
  turns: defineTable({
    campaignId: v.id("campaigns"),
    tokenId: v.optional(v.id("tokens")),
    name: v.string(),
    value: v.optional(v.number()),
    userId: v.id("users"), // who added it: they and the DM may change or remove it
  }).index("by_campaignId", ["campaignId"]),
  // Scenes in a campaign. Everything on the board belongs to one; the DM can view any,
  // players only the campaign's playerStageId.
  stages: defineTable({
    campaignId: v.id("campaigns"),
    name: v.string(),
    folder: v.optional(v.string()), // grouping in the DM's stage browser
    gridCells: v.number(), // board width in grid squares
    gridRows: v.optional(v.number()), // board height; unset = grows to cover the map images
    fog: v.optional(v.boolean()), // fog of war on: players see only revealed areas
    gridLines: v.optional(v.boolean()), // grid drawn over the map; unset = on
    gridSnap: v.optional(v.boolean()), // tokens move in whole squares; unset = on, off = free moving
  }).index("by_campaignId", ["campaignId"]),
  // The DM's uploaded map pictures, reusable on any stage. Owns the stored file.
  library: defineTable({
    campaignId: v.id("campaigns"),
    storageId: v.id("_storage"),
    name: v.string(),
    folder: v.optional(v.string()),
    w: v.number(), // natural size in board px, used when placing
    h: v.number(),
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_storageId", ["storageId"]),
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
  // A character sheet, a flat map of form fields. One per player per campaign (only that
  // player and the DM see it); sheets without a userId are the DM's NPC and enemy sheets.
  sheets: defineTable({
    campaignId: v.id("campaigns"),
    userId: v.optional(v.id("users")),
    data: v.record(v.string(), v.union(v.string(), v.boolean())),
  }).index("by_campaignId_and_userId", ["campaignId", "userId"]),
  tokens: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.optional(v.id("stages")), // optional only until old rows are migrated
    name: v.string(),
    color: v.string(),
    x: v.number(), // grid cells
    y: v.number(),
    ownerId: v.optional(v.id("users")),
    hidden: v.boolean(),
    layer: v.optional(layerValidator), // unset = derived from hidden ("gm" if hidden, else "tokens")
    size: v.optional(v.number()), // width/height in grid squares, default 1; only the DM changes it
    rotation: v.optional(v.number()), // degrees, 0..359; whoever controls the token can turn it
    flipX: v.optional(v.boolean()), // mirrored horizontally; whoever controls the token can flip it
    flipY: v.optional(v.boolean()), // mirrored vertically; whoever controls the token can flip it
    characterId: v.optional(v.id("characters")), // dropped from the character list: picture, name, controllers come from it
    markers: v.optional(v.array(v.string())), // status markers: condition ids (src/markers.ts) and colour ids
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"]),
  // The DM's character list. Controllers are the players allowed to move its tokens.
  characters: defineTable({
    campaignId: v.id("campaigns"),
    name: v.string(),
    folder: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
    frame: v.optional(tokenFrameValidator),
    showName: v.optional(v.boolean()), // name label always visible under its tokens
    nameGmOnly: v.optional(v.boolean()), // name label only for the DM (default true for new characters)
    bars: v.optional(v.array(barValidator)),
    sheetId: v.optional(v.id("sheets")), // linked sheet: the red (HP) bar reads and writes its HP
    controllers: v.array(v.id("users")),
  }).index("by_campaignId", ["campaignId"]),
  // Pictures the DM places, moves and resizes (map layer by default, GM layer, or token layer). Position and size in board pixels.
  images: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.optional(v.id("stages")), // optional only until old rows are migrated
    storageId: v.id("_storage"),
    x: v.number(),
    y: v.number(),
    w: v.number(),
    h: v.number(),
    locked: v.optional(v.boolean()), // can't be moved or resized until unlocked
    layer: v.optional(layerValidator), // unset = map layer; "gm" = DM only; "tokens" = above grid, below tokens
    crop: v.optional(
      v.object({ x: v.number(), y: v.number(), w: v.number(), h: v.number() }),
    ), // visible part, fractions 0..1
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"])
    .index("by_storageId", ["storageId"]),
  // Scribbles on the map. Anyone draws; the DM deletes any, players only their own.
  drawings: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.optional(v.id("stages")), // optional only until old rows are migrated
    userId: v.id("users"),
    kind: v.union(
      v.literal("free"),
      v.literal("line"),
      v.literal("rect"),
      v.literal("ellipse"),
      v.literal("text"),
    ),
    points: v.array(v.number()), // flat [x0, y0, x1, y1, ...] in board pixels; text: its top-left
    color: v.string(),
    fill: v.optional(v.string()), // text: outline colour
    width: v.number(), // text: font size in board pixels
    text: v.optional(v.string()),
    font: v.optional(v.string()), // text: id from FONTS in src/TextTool.tsx
    bold: v.optional(v.boolean()),
    italic: v.optional(v.boolean()),
    hidden: v.optional(v.boolean()), // on the GM layer: only the DM sees it
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"]),
  // Fog of war edits, applied oldest first over a fully fogged board. Rects in grid cells.
  fog: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.optional(v.id("stages")), // optional only until old rows are migrated
    reveal: v.boolean(), // true clears fog, false paints it back
    points: v.optional(v.array(v.number())), // outline [x0, y0, ...] in board px; unset = the cell rect below
    kind: v.optional(v.literal("ellipse")), // points are then the two corners of its box
    x: v.number(),
    y: v.number(),
    w: v.number(),
    h: v.number(),
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"]),
  // Undo/redo: each entry is one action's before/after snapshots. gm = done by the DM.
  history: defineTable({
    campaignId: v.id("campaigns"),
    userId: v.id("users"),
    gm: v.boolean(),
    undone: v.boolean(),
    changes: v.array(
      v.object({
        table: v.union(
          v.literal("tokens"),
          v.literal("drawings"),
          v.literal("images"),
          v.literal("fog"),
        ),
        id: v.string(),
        before: v.union(v.any(), v.null()),
        after: v.union(v.any(), v.null()),
      }),
    ),
  })
    .index("by_campaignId_and_gm_and_undone", ["campaignId", "gm", "undone"])
    .index("by_campaignId_and_userId_and_undone", [
      "campaignId",
      "userId",
      "undone",
    ]),
  // What each person is measuring right now, one row per person per stage, so others see it.
  measures: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.id("stages"),
    userId: v.id("users"),
    color: v.string(),
    m: measurementValidator,
  }).index("by_stageId_and_userId", ["stageId", "userId"]),
  // Pings everyone sees briefly; only the newest few are kept.
  pings: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.optional(v.id("stages")), // optional only until old rows are migrated
    x: v.number(), // board pixels
    y: v.number(),
    color: v.string(),
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"]),
  // Spell effects (breath, beam, rocket, burn, glow): played once on every screen, like pings.
  effects: defineTable({
    campaignId: v.id("campaigns"),
    stageId: v.id("stages"),
    userId: v.id("users"),
    kind: v.string(), // id from EFFECT_KINDS in convex/effectTypes.ts
    element: v.string(), // id from ELEMENTS there
    points: v.array(v.number()), // board px: [x, y] for held effects, [x0, y0, x1, y1] for aimed ones
    ended: v.optional(v.boolean()), // held effects: set when the mouse is let go
    nonce: v.optional(v.string()), // made by the casting window, so only that window skips its echo
    linger: v.optional(v.boolean()), // stays (one-shot kinds repeat) until someone removes it
    scale: v.optional(v.number()), // lingering effects: resized from 1
  })
    .index("by_campaignId", ["campaignId"])
    .index("by_stageId", ["stageId"])
    .index("by_stageId_and_linger", ["stageId", "linger"]),
  messages: defineTable({
    campaignId: v.id("campaigns"),
    userId: v.id("users"),
    name: v.string(),
    color: v.string(),
    text: v.string(),
    roll: v.optional(rollValidator),
    toDm: v.boolean(), // whisper, secret roll, or GM roll: only the author and the DM see it
    gmOnly: v.optional(v.boolean()), // GM roll: the roller sees that they rolled, only the DM sees the result
    selfOnly: v.optional(v.boolean()), // secret roll: only the roller and the DM see it (older rows have toDm: false)
    toUserId: v.optional(v.id("users")), // whisper to one player: only sender and recipient see it
    toName: v.optional(v.string()),
  }).index("by_campaignId", ["campaignId"]),
});
