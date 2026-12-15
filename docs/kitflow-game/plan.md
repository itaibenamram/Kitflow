# Kitflow-game plan

Approved by Itai on 2026-12-15. Tracked in the "Kitflow-game v1" milestone; the epic issue links every piece.

## Goal

Kitflow-game is a second plugin in this repo that plans game UI and game mechanics the way Kitflow plans app screens: a short interview, a brief the owner approves, then a kit and stories with checks. Its first real project is the XPedition Quest inventory (Godot 4, 2.5D pixel action RPG, PC and phone), built in parallel with combat.

- **Kept from Kitflow:** interview with a recommended answer per question, approval gate, stories with numbered checks, decisions (D-n), proof that a check was tested, the storybook.
- **New for games:** game parts (HUD, inventory, equipment), PC and phone input, whole-number scaling, a mechanic story type, and a kit that lives in the engine.
- **Out of scope for v1:** gamepad, engines other than Godot, sound design, localisation.

## Repo shape

One repo, one marketplace, two plugins that share a core. A fix to stories, checks or proof lands once and reaches both.

| Part | Holds | Used by |
| --- | --- | --- |
| `core/` | storybook, `validate.mjs`, checks and decisions files, proof and verify, story-revise, the brief and approval gate | web and game |
| `plugins/kitflow/` (today's plugin) | web interview, `kit.css`, HTML parts, drift audit, web story types | web apps |
| `plugins/kitflow-game/` | game interview, Godot Theme kit, game parts, screenshot capture, mechanic story type | games |
| `examples/` | Relay (web) and a small game example | tests and docs |

- `marketplace.json` lists both plugins, so a game project installs `kitflow-game@kitflow` only.
- Moving shared code into `core/` comes first and must not change any web output: today's tests are the guard.

## The game kit

The kit is a Godot Theme plus one kit scene, not an HTML page. The storybook shows screenshots of that scene with each part's rule beside it, so what the owner approves is what the game draws.

- **Source of truth:** `ui/kit/theme.tres` (colours, font, panel frames as 9-slice textures, sizes) and `ui/kit/kit.tscn`, a scene that lays out every part with real items and numbers.
- **Screenshots:** a script opens `kit.tscn` and saves one PNG per part per frame. Godot's `--headless` mode draws nothing, so capture runs with a real renderer (on a PC, or a virtual display such as xvfb in CI).
- **Frames:** PC 1920×1080 and phone landscape about 2400×1080 (20:9). Both come from one base size scaled by a whole number.
- **Scaling rule:** the world stays at the base size; the phone shows extra width at the sides instead of stretching. HUD parts anchor to screen edges and stay inside the phone's safe area (notch, rounded corners).
- **Touch size:** any part tapped on phone is at least 44 screen points, checked by the build.
- **Drift check:** like Kitflow's "no raw colours" rule, the build flags `Color("#…")` literals and theme overrides in UI scripts and scenes.

## Game interview

Same rhythm as Kitflow: rounds of at most three questions, a recommended answer first, and anything the repo already says is stated instead of asked.

| Round | Asks | Brief key |
| --- | --- | --- |
| 1 Game | genre and camera, the core loop in one line, the nouns (items, slots, skills, foes) | `one_liner`, `building_blocks` |
| 2 Screens | engine, base size and scale, platforms, orientation | `engine`, `base`, `frames`, `orientation` |
| 3 Input | mouse and keyboard, touch layout (thumb stick, skill buttons), gamepad later or now | `input` |
| 4 Look | font, panel style (wood, stone, flat), what the highlight colour means, rarity tiers | `brand`, `accent_means`, `tiers` |
| 5 Feel | motion for UI (none, state, juicy), sound hooks, how much the HUD hides during a fight | `motion`, `hud_density` |
| 6 Coverage | which part families v1 needs | `include` |

Platform values are `pc`, `phone`, `pc+phone` and `console-later`; the web values (`saas-console` and the rest) are not offered.

## Game parts

Parts come in families the brief switches on. The inventory story needs Base, Items and Inventory; the rest wait until a story asks for them.

| Family | Parts | Each part's rule covers |
| --- | --- | --- |
| Base | panel frame, button, label, pixel font sizes, icon slot, rarity tiers, tooltip | sizes in base pixels, tier colours never the only signal |
| Items | item icon, stack count, item tooltip (name, tier, stats, compare to worn), loot on the ground | what shows on hover (PC) and on long-press (phone) |
| Inventory | bag grid, equipment slots on the hero, drag and drop, sort, full bag, drop and destroy confirm | one way to move an item on each input, what happens when it can't fit |
| HUD | HP and resource bars, skill bar with cooldown, buffs, damage numbers, target frame, mini-map | where it anchors, what dims during a fight |
| Touch | thumb stick, skill buttons, quick slots | 44-point targets, thumb reach on 20:9 |
| Menus | pause, settings, hero card | back and close on every input |

## Story types

Two story types; most game features need one of each: the mechanic says what the rules are, the screen flow says what the player sees.

| Type | What the page shows | How its checks are proven |
| --- | --- | --- |
| Screen flow | the steps a player takes, each drawn from kit screenshots, on PC and phone side by side | a screenshot of the built screen, or a scripted UI test |
| Mechanic | the rules as states and numbers (a table of values, e.g. stack size 20, bag 6×4), what the player sees and feels at each step, edge cases | a headless GDScript test on the game logic |

A mechanic story links each number to where it lives in the game's rules folder (for XPedition Quest, `scripts/rules/`), so tuning a value never means editing the story.

## Build order

Each step is its own pull request.

1. **Split the core:** move the storybook, checks, proof and story-revise into `core/`. Web output must not change.
2. **Game plugin skeleton:** game interview, brief shape and the mechanic story type, with no kit yet.
3. **Interview XPedition Quest:** write and approve the game brief, then the inventory mechanic story (in the game repo).
4. **Godot kit:** `theme.tres`, `kit.tscn` with the Base, Items and Inventory families, and the screenshot script.
5. **Inventory screen flow** from the kit, then the inventory built in Godot with its headless tests.
6. **Touch and HUD families**, when combat is ready for a real HUD.

## Open questions

- Does the UI draw at the world's base size (chunky, matches the sprites) or at a higher size for sharper text?
- Which base size for XPedition Quest: stay at 960×540, or move to 640×360 so 1080p and phones scale by 3?
- Should the storybook also live in the game repo, or only in Kitflow's examples?
- Is a GitHub tracker on for game stories (milestone and issues in the game repo)?
