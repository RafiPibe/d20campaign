/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as campaigns from "../campaigns.js";
import type * as characters from "../characters.js";
import type * as dice from "../dice.js";
import type * as drawings from "../drawings.js";
import type * as effectTypes from "../effectTypes.js";
import type * as effects from "../effects.js";
import type * as fog from "../fog.js";
import type * as history from "../history.js";
import type * as images from "../images.js";
import type * as library from "../library.js";
import type * as measures from "../measures.js";
import type * as messages from "../messages.js";
import type * as migrations from "../migrations.js";
import type * as pings from "../pings.js";
import type * as presence from "../presence.js";
import type * as rest from "../rest.js";
import type * as sheetRolls from "../sheetRolls.js";
import type * as sheets from "../sheets.js";
import type * as stages from "../stages.js";
import type * as tokens from "../tokens.js";
import type * as turnOrder from "../turnOrder.js";
import type * as turns from "../turns.js";
import type * as users from "../users.js";
import type * as whisper from "../whisper.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  admin: typeof admin;
  auth: typeof auth;
  campaigns: typeof campaigns;
  characters: typeof characters;
  dice: typeof dice;
  drawings: typeof drawings;
  effectTypes: typeof effectTypes;
  effects: typeof effects;
  fog: typeof fog;
  history: typeof history;
  images: typeof images;
  library: typeof library;
  measures: typeof measures;
  messages: typeof messages;
  migrations: typeof migrations;
  pings: typeof pings;
  presence: typeof presence;
  rest: typeof rest;
  sheetRolls: typeof sheetRolls;
  sheets: typeof sheets;
  stages: typeof stages;
  tokens: typeof tokens;
  turnOrder: typeof turnOrder;
  turns: typeof turns;
  users: typeof users;
  whisper: typeof whisper;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
};
