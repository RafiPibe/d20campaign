import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import password from "@convex-dev/auth/components/password/convex.config.js";
import username from "@convex-dev/auth/components/username/convex.config.js";
import presence from "@convex-dev/presence/convex.config.js";

const app = defineApp({
  env: {
    ADMIN_USER_IDS: v.optional(v.string()),
  },
});

app.use(auth);
app.use(password);
app.use(username);
app.use(presence); // who is online at each table

export default app;
