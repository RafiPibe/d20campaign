# d20campaign

A virtual tabletop for D&D, built on [Convex](https://convex.dev) (free tier) and deployed on Vercel. The DM runs a campaign. Players join with a code and share a live map, tokens, chat, dice, a turn order and spell effects.

Live at [d20campaign.vercel.app](https://d20campaign.vercel.app).

![The table: map, tokens with status markers, turn order and chat](docs/screenshots/01-table.png)

## Features

**Campaigns and roles**

- Sign in with email and password.
- Start a campaign as DM, or join one as a player with its 6-letter code.
- The DM can kick players and change anyone's colour. Players click their own name to pick a colour.
- Online/offline status shows on each player's name at the bottom of the map.

**Map and scenes**

- Scenes are organised in nested folders, and the DM moves the players between them.
- Each scene has its own size, grid lines and grid snap.
- The DM drops pictures onto the board from the desktop, the Images library or other websites. Pictures are compressed in the browser before upload.
- Map images can be locked, cropped, resized and moved between the map, GM and token layers.
- Fog of war on the GM layer. New scenes start fogged.
- Refreshing keeps your map position, zoom and (for the DM) the scene you were on.

**Tokens and characters**

- Characters have folders, pictures, token frames and a list of players who control them. Drag a character onto the map to place its token.
- Token bars show value / max, and each bar can be visible to everyone or GM-only.
- Damage and healing: select one or more tokens, type `12` or `-12` (damage) or `+5` (heal) in the top bar and press Enter. Every bar in use gets its own field; the red bar (bar 3) is HP and has Half, which rounds damage down for a made save. Bars stay between 0 and max.
- Character sheets: the Sheet tab in the right sidebar holds a 5e (2024) sheet with Main, Spells, Gear and Story pages. Each player sees and edits only their own; the DM picks any player's sheet. Modifiers, saves, skills, initiative and spell DC are worked out from the scores, and clicking a bonus rolls it in chat.
- Nameplates can be always shown or GM-only. The DM can move tokens between the token, GM and map layers.
- Status markers: select a token and open the round button for 5e conditions, buff/debuff icons, colour dots and a big red X.

![Status marker picker](docs/screenshots/02-markers.png)

**Turn order**

- Right-click a token and choose Add turn. The DM's first one opens the turn order for everyone, and players then add their own tokens and numbers.
- Highest number goes first. Only the DM sees Next turn, which sends the top entry to the bottom.
- Anyone can drag or minimise the window. Clicking a row finds that token on the map.

**Spell effects**

Fifteen effects in 11 elements (fire, charm, acid, death, holy, blood, frost, slime, smoke, water, magic), seen live by everyone on the scene:

- Aim (drag from caster to target): breath, beam, rocket, missile, splatter
- Hold (follows the cursor while held): burn, glow, sparkle, shield, burst, bubbling
- Click: bomb, explode, nova, pooling

With **Linger** on, an effect stays on the map until someone removes it. Lingering effects can be selected, moved and resized (0.25x to 4x), and Delete removes them.

| Effects panel | Breath of fire, mid-cast |
| --- | --- |
| ![Effects panel](docs/screenshots/03-effects-panel.png) | ![Fire breath on the map](docs/screenshots/04-effects.png) |

**Drawing, text and measuring**

- Draw freehand, lines, rectangles and ellipses in any colour, fill and thickness.
- Text in four fonts, with outline, bold and italic.
- Measure lines (right-click adds turns), squares, circles and cones at 40, 60 or 90 degrees or a custom angle. 1 square is 5 ft, and diagonals count as one square.
- Others see your measurement in your colour unless you set it to Private.
- Hold left-click with the Select tool to ping everyone.
- Undo and redo.

**Chat and dice**

| Command | What it does |
| --- | --- |
| `/r 1d20+5 stealth` | Rolls for everyone |
| `/gr 2d6` | GM roll: only the DM sees the result |
| `/sr 1d20` | Secret roll: only you and the DM see it |
| `/w Name text` | Whispers to that player. Without a matching name, it goes to the DM |
| `/clearchat` | DM only: deletes the campaign's whole chat history |

- Rolls are made on the server.
- New rolls tumble as 3D dice on the map and land on the server's result before the card appears in chat.
- The dice roller on the left rail sends the same rolls in one click.

**Settings**

Settings are saved per browser and grouped into sections:

- personalisation and display: theme, HUD scale, grid strength
- accessibility: reduce motion, high contrast
- graphics: effects on or off, reduced effects
- audio: volume
- text chat: text size, timestamps
- dice: 3D dice, dice colour
- keyboard shortcuts

![Settings](docs/screenshots/05-settings.png)

## Keyboard shortcuts

`Mod` is Cmd on Mac and Ctrl on Windows.

| Keys | Action |
| --- | --- |
| `Mod+V` / `Mod+P` / `Mod+F` / `Mod+T` / `Mod+M` | Select / Pan / Draw / Text / Measure |
| `Space` (hold), right-drag | Pan the map |
| Scroll | Zoom |
| `Shift`+click | Add or remove a token from the selection |
| `Delete` | Remove the selected tokens, drawings and lingering effects |
| `Esc` | Clear the selection, close a window |
| `Shift` while rotating | Snap to 15 degrees |
| Right-click while dragging or measuring | Add a waypoint |

## Run locally

```sh
npm install
npm run dev                  # Convex backend + Vite on http://localhost:5173
node --test tests/*.test.ts  # unit tests
npm run lint                 # typecheck + eslint
```

`npm run dev` asks you to log in to Convex or start a local deployment. To use Convex's free cloud tier, run `npx convex login`, then `npx convex dev` again.

## Deploy

Pushing to `main` deploys the frontend on Vercel. The Convex backend deploys separately, so run this after any change in `convex/`:

```sh
npx convex deploy -y
```

## Who sees what

- Every query checks campaign membership on the server.
- Hidden tokens, GM-only bars and names, GM rolls, secret rolls and whispers are filtered out before data leaves the server.
- The join code is sent only to the DM.

## Credits

- Status marker icons come from [game-icons.net](https://game-icons.net), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The full credit list is in Settings → Credits.
- Spells come from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at [dndbeyond.com/srd](https://www.dndbeyond.com/srd) and licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode). The spell data is served by [Open5e](https://open5e.com).
- The map and portraits in the screenshots were drawn for this README.

Licensed under the Apache License 2.0 (see `LICENSE.txt`).
