---
name: kit-build
description: Use in a Godot or three.js game (engine: godot or three in kit/kit.brief.md, project.godot, or a package.json that depends on three when the product is a game, not a website with a 3D scene) when the game brief is approved and the kit (ui/kit/kit.tscn, or ui/kit/kit.html for three.js) does not exist yet, when the user asks to add or change game kit parts, or when node kit/build.mjs reports kit scene errors. Use instead of kitflow:kit-build in a Godot or three.js project.
---

# Game kit build

## Overview

A game never runs HTML, so its kit lives in the engine: **one Godot `Theme`** (`theme.tres`), the same values as constants for code (`tokens.gd`), and **a kit scene** (`kit.tscn` + `kit.gd`) that lays out every part with real items and numbers. Each part node carries its rule. `node kit/capture.mjs` photographs the scene on every frame in the brief, and `node kit/build.mjs` turns those screenshots and rules into the kit page the owner approves. What the owner approves is what the game draws.

The page contract (families, part ids, metadata, what each part shows) is in [kit-anatomy.md](kit-anatomy.md).

## Steps

**Only fixing a build error?** Make the smallest edit that fixes it, keep the version, build, report and stop.

**First, the approval.** A `kit/kit.brief.md` that says `status: for approval` hasn't been approved: go back to **kitflow-game:kit-interview** step 3 and build nothing. One with no `status` counts as approved only when the kit is already built (it is from before this rule); otherwise go back and ask too.

1. **Copy the scripts** into `kit_dir` (default `kit/`). The plugin root is two folders above this skill.
   ```bash
   P=<plugin root>; mkdir -p kit/src kit/stories
   cp "$P/assets/build.mjs" "$P/assets/validate.mjs" "$P/assets/storybook.mjs" "$P/assets/erd.mjs" "$P/assets/screens.mjs" "$P/assets/map.mjs" "$P/assets/story-page.mjs" "$P/assets/pages.mjs" "$P/assets/parts.mjs" "$P/assets/search.mjs" "$P/assets/model.mjs" "$P/assets/model-page.mjs" "$P/assets/look.mjs" "$P/assets/kit-tokens.mjs" "$P/assets/read-sql.mjs" "$P/assets/read-drizzle.mjs" "$P/assets/work.mjs" "$P/assets/ask.mjs" kit/
   cp "$P/assets/kit-render.mjs" "$P/assets/capture.mjs" "$P/assets/drift.mjs" "$P/assets/engine.mjs" kit/
   E=godot; mkdir -p kit/engines/$E   # the brief's engine: godot or three
   cp "$P/assets/engines/$E/engine.mjs" "$P/assets/engines/$E/drift.mjs" kit/engines/$E/
   cat "$P/assets/kit.base.css" "$P/assets/game.css" > kit/kit.css
   cp "$P/assets/icons.base.svg" kit/icons.svg
   ```
   `kit-render.mjs` next to `build.mjs` tells the build this is a game kit: there is no `src/kit.html`. `kit/engines/<engine>/` is the engine adapter the kit page, capture, the drift audit and verify call.
2. **Write the Godot kit from the brief:** `node "$P/assets/kit-gen.mjs" kit`. It writes, under `game_dir`/`engine_kit_dir` (default `ui/kit/`):
   - `theme.tres` and `tokens.gd`, always, from the same brief values (palette, sizes, tiers, `brand.font`, `brand.panel`), so the two never drift. Never edit them by hand: change the brief and run kit-gen again.
   - `parts/*.gd` and `capture.gd`, always (the plugin's, like `build.mjs`).
   - `kit.tscn` and `kit.gd`, only when missing, with the families the brief's `include` turns on. After the first run they belong to the game.
   - **Panel frames:** with `brand.panel: flat` the theme draws flat placeholder boxes. Any other value needs `brand.panel_art` (the artist's 9-slice PNG, with `brand.panel_slice`, default 4): code never draws a frame the art should own.
3. **Fill the kit scene** following [kit-anatomy.md](kit-anatomy.md): one node per part, in the families the brief's `include` turns on (v1: `base`, `items`, `inventory`). Each part gets `kit_part`, `kit_family`, `kit_rule` (a rule, key phrase in `**`) and `kit_new`. Show the brief's own nouns and numbers: real item names, real stack sizes, the real bag size from the game's rules file (`InventoryRules.BAG_COLUMNS`, not a typed 6). Tap targets go in the group `kit_tap`.
   - **`hud`, `touch` or `menus` is on:** there are no ready parts, so write one part for each thing the brief names: a script in `parts/` under a new name (kit-gen refreshes only its own files there), a node in a new family block, and the same four `kit_` values. Nothing named? Ask the user which parts, or switch the family off in the brief.
   - **The game has no catalog or rules file yet** (a new game): `kit.gd` calls `Catalog` and `InventoryRules`, which don't exist, so it won't load. Point those calls at a sample you write in `<engine_kit_dir>/sample.gd` from the brief's nouns: items with `id`, `name`, `tier`, `slot`, `stats` and `icon`, a bag (`bag`, `worn`), the column count and the slot names. Start it with `# Sample data until the game has its own`, and say so at the hand-over. Never write the game's rules to fill the kit.
   - Parts are presentational: a part script takes plain data (`show_bag(bag, columns)`) and has no game logic.
   - No `Color(...)`, `Color.RED`, `theme_override_*` or `add_theme_*_override` in `kit.tscn` or `kit.gd`. kit-gen writes only the variations kit-anatomy.md lists. For another look (an HP bar), make `<engine_kit_dir>/theme_extra.tres`, a Theme with that type variation and colours from the brief's palette, set it as the part's own `theme`, and say so at the hand-over; everything else still comes from `theme.tres`.
4. **Import:** `godot --headless --path <game> --import`. It must finish with no `ERROR` lines. An error in the kit's files: fix it. One in the game's own files, or one you can't fix: stop, show it to the user, and don't call the kit finished.
5. **Capture:** `node kit/capture.mjs`. Godot's headless mode draws nothing, so it needs a renderer: on a desktop it opens a window for a moment; on a server or in CI it runs itself under `xvfb-run` when `DISPLAY` is unset. It prints one line per frame, e.g. `2400x1080: 16 parts, 0 problems`. Problems (touch size, safe area, scale) make it exit 1 and fail the build: fix each one in the scene or the brief and capture again. Capture again after any change to the kit too; the build refuses screenshots of an older one.
   **A tool is missing** (Godot, `xvfb-run` on a machine with no display, or for three.js Playwright or `three`): install it if you can. If you can't, stop here. Keep the files you wrote, tell the user what is missing and which commands are left (import, capture, build), and don't call the kit finished or draw a screen flow from it: the build fails without screenshots.
6. **Start the rulebook** if the kit has none (the build notes `no STYLE.md yet`). Copy `../../references/style-template.md` to `kit/STYLE.md` and turn each house rule from the brief into one numbered rule under the group it fits (Words, Layout, Look, Phone and feedback), citing `*(kit interview, <date>)*`. Empty groups stay as headings. The brief keeps its house rules as the interview's record; from now on the owner's UI comments become rules in `STYLE.md`, not in the brief. `style: <path>` in the brief points elsewhere, relative to the kit folder (`style: ../STYLE.md` for a file at the repo root).
7. **Build:** `node kit/build.mjs` until it prints `valid`. **Can't reach `valid`?** When Node is missing, an error can't be fixed without changing what the user approved, or the same error is still there after three tries, stop: keep the files, tell the user the error and what it needs, and don't call the work finished. Kit scene errors name the file and line.
8. **If `include.drift_audit` is true**, use **kitflow-game:kit-drift-audit** now, so the review sees the finished kit with its Drift section.
9. **Review:** send a fresh reviewer the prompt in `../../agents/kit-reviewer.md` with the kit folder, once (how to start one, and what to do when you can't: `../../references/`). Fix each `[must]`, capture and rebuild.
10. **Hand over** only when the build prints `valid` after the last fix; name any `[must]` that is still open. `kit/kit.html` is the kit page and `kit/index.html` the storybook (opens offline). List the families in one line, the frames captured, the drift counts and top three fixes if the audit ran, and what comes next: `/story <what the player does>`.

**three.js** (`engine: three`): the steps are the same with these files. Step 2 writes `theme.css`, `tokens.js` and `parts/*.js` (always) and `kit.html`, `kit.css`, `kit.js` (when missing) under `engine_kit_dir`. Step 3 fills `kit.js`'s `sample()` with imports of the game's catalog and rules; parts are elements with `data-kit-*` attributes (three.js section of [kit-anatomy.md](kit-anatomy.md)), and the game's own HUD imports the same `parts/*.js`. Step 4 is `npm install` in the game (three must be in `node_modules`). Step 5 needs Playwright where it runs (`npm install --no-save playwright@1.63.0 && npx playwright install chromium`): capture serves the game folder, opens `kit.html` in headless Chromium at the base size with the device scale set to the whole number, and needs no GPU or display.

**Update mode** (the kit exists): run `node "$P/assets/kit-gen.mjs" kit --version 1.1` (1.1 for added parts, 2.0 when an existing rule changes), add or change parts in `kit.tscn`, set `kit_new = true` on new parts, then steps 4 to 10 (step 6 only if there is no `STYLE.md` yet). Copy the kit scripts again from the plugin first when `KITFLOW_VERSION` in `kit/storybook.mjs` is older.

## Quick reference

| Brief | Kit |
|---|---|
| `scale: integer` | the project uses `scale_mode="integer"`; every shot is a whole multiple of base |
| `ui_scale: base` | UI drawn at base pixels and scaled with the world; font without antialiasing |
| `frames` with a phone | phone shots at the phone frame, slots at `sizes.touch`, safe inset kept clear |
| `include.inventory: false` | no inventory part in the scene (the build fails if one is there) |
| `brand.panel: flat` | flat theme boxes allowed; otherwise `brand.panel_art` is required |

## Common mistakes

- **Colours in code.** `modulate = Color(1, 0, 0)` on a "danger" label. Use the theme's type variation (`LabelBad`), or add one as step 3 says.
- **Rules that describe.** "The bag grid." State what a screen must do: "**The bag is 6 × 4**, filled left to right; the count shows used of total."
- **Game logic in a part.** A bag grid that sorts or merges stacks. That belongs to the mechanic and its tests; the part only draws what it is given.
- **Typed numbers that the rules file owns.** The scene reads `InventoryRules` constants so the kit can't drift from the game.
- **Editing `theme.tres` by hand.** The next kit-gen run overwrites it. Change the brief.
- **Setting the theme project-wide** (`gui/theme/custom`). The project theme loads before a fresh clone's first import has seen the font, so import reports errors. Each screen's root Control sets `theme = theme.tres`, as `kit.tscn` does.
