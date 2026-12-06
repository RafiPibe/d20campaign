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
- `/gr 2d6` is a GM roll: only the DM sees the result
- `/sr 1d20` is a secret roll: only you see it
- `/clearchat` (DM only) permanently deletes the campaign's whole chat history
- `/w Name text` whispers to that player, and only you two see it. Without a matching name, `/w text` goes to the DM

The DM adds map images from the left rail (compressed in the browser to 4096 px WebP before upload), then drags and resizes them on the grid. The DM can also resize tokens.

Selected map images can be locked (drags then pan the map; a quick double press selects it again) or cropped from their edges.

The right sidebar has three tabs: Chat, Characters (the DM's character list with folders, pictures and who controls each one; drag a character onto the map to place its token; players can place the characters assigned to them, one token each) and Settings (display name, dark/light theme, 3D dice, reduced effects, grid lines; saved per browser; plus Delete campaign for the DM, which asks you to type the campaign's name).

Left rail tools: Select (left-drag draws a selection box), Pan (left-drag pans; middle/right-drag or Space pans in any tool), Draw (freehand, line, rectangle, ellipse in any colour, fill and thickness; the DM deletes any drawing, players only their own) and Measure (line with right-click turns, square and circle drawn from the centre, cone at 40/60/90/custom degrees with flat or rounded end; snap to square centres, corners or none; fade instantly or linger until the next measurement). 1 square = 5 ft, diagonals count as one square.

The dice roller on the left rail sends the same rolls with one click. New rolls tumble as 3D dice on the map (d4 to d20) and land on the server's result before the card appears in chat.

## Who sees what

Every query checks campaign membership on the server. Hidden tokens, GM rolls, secret rolls and whispers are filtered out before data leaves the server, and the join code is only sent to the DM.
