# d20campaign

A virtual tabletop for D&D on Convex (free tier): accounts, campaigns with DM and player roles, a shared grid map with live tokens, and chat with server-side dice.

## Run

```sh
npm install
npm run dev          # Convex backend + Vite on http://localhost:5173
node --test tests/*.ts   # dice parser tests
```

`npm run dev` asks you to log in to Convex or start a local deployment. To put it on Convex's free cloud tier, run `npx convex login`, then `npx convex dev` again.

## Chat commands

- `/r 1d20+5 stealth` rolls for everyone
- `/gr 2d6` rolls in secret, so only you and the DM see it
- `/w text` whispers to the DM

## Who sees what

Every query checks campaign membership on the server. Hidden tokens, secret rolls and whispers are filtered out before data leaves the server, and the join code is only sent to the DM.
