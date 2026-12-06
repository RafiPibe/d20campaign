import { ConvexError } from "convex/values";

export function errorText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : "Something went wrong, try again";
}
