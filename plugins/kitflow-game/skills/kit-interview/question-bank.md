# Question bank (games)

Six rounds, in order. At most 3 questions per round. Drop any question the repo or the user already answered, and open the round with the scan's "From the repo" line instead. Every question after round 1 has 2–4 options (a multi-select up to 6), the recommended option first and marked (Recommended).

## Round 1: Game (open)

Ask in one message:
1. What kind of game is it, and where is the camera? (Example: a 2.5D pixel action RPG seen from above at an angle.)
2. What is the core loop in one line? (Example: clear a room, loot it, gear up, go deeper.)
3. What are the nouns it is made of? (Examples: items, slots, skills, foes, gold. These become `building_blocks`.)

When the README or design notes already describe the game, open with your summary and ask the user to correct it. Propose the nouns too.

## Round 2: Screens

The engine comes from the scan: state it, never ask. Base size, scaling and orientation come from `project.godot` (Godot) or the renderer setup (three.js) when the repo has them; say them in one line ("From the repo: 960×540, whole-number scaling, landscape") and drop those questions.

| Question | Options (recommend from evidence) | Brief key |
|---|---|---|
| Where does it run? | PC and phone (Recommended) · PC only · Phone only · PC now, console later | `platform`: `pc+phone` · `pc` · `phone` · `console-later` |
| What base size and scale? | 960×540, whole numbers: ×2 on 1080p (Recommended) · 640×360, whole numbers: ×3 on 1080p · Keep the repo's size, fractional scaling | `base`, `scale` |
| Draw the UI at base size or at screen size? | Base size: chunky, matches the sprites (Recommended for pixel art) · Screen size: sharp text, smaller pixels | `ui_scale`: `base` · `native` |

**three.js: ask this table instead** (still one message, three questions), skipping what the scan settled:

| Question | Options (recommend from evidence) | Brief key |
|---|---|---|
| Where does it run? | PC and phone (Recommended) · PC only · Phone only · PC now, console later | `platform` |
| What base size, and how is the world drawn? | Pixel: 960×540 scaled by whole numbers, pixelated (Recommended for pixel art) · Pixel: 640×360, ×3 on 1080p · Smooth: full device resolution, antialiased | `base`, `scale`, `render`: `pixel` · `smooth` |
| Where is the UI drawn? | HTML and CSS over the canvas (Recommended: sharp text, real buttons, easy to test) · Inside the 3D scene · Both: HTML panels, plus items in the world | `ui_layer`: `dom` · `canvas` · `both` |

`ui_scale` follows: `base` with `render: pixel` (the UI is as chunky as the world), `native` with `smooth`; state it. Kitflow-game v1 builds kit parts as HTML over the canvas; with `canvas` or `both`, only world-space items (loot rings, damage numbers) are drawn in the scene. Say so when the user picks one. React Three Fiber counts as three.js with React UI over the canvas.

Frames follow the platforms: PC 1920×1080, phone landscape 2400×1080 (20:9). State them for the user to correct; don't ask. Orientation is landscape unless `project.godot` says otherwise.

## Round 3: Input

Mouse and keyboard on PC is a given: state it. Ask the touch questions only when a phone is in the platforms.

| Question | Options | Brief key |
|---|---|---|
| How does the hero move on phone? | Floating thumb stick where the thumb lands (Recommended) · Fixed thumb stick, bottom left · Tap to move | `input.phone`, House rules |
| How are items inspected on phone? | Long-press shows the tooltip, tap selects (Recommended) · Tap shows the tooltip, second tap selects | House rules |
| Gamepad? | Later: not in v1 (Recommended) · Now (not supported by Kitflow-game v1) | `input.gamepad` |

## Round 4: Look

Font: use the repo's font when the scan found one; otherwise propose an open-licence pixel font (Silkscreen, SIL OFL) in this round's opening line. Don't ask.

| Question | Options | Brief key |
|---|---|---|
| What are panels made of? | Flat dark panels with a 1 px border (Recommended until the artist delivers frames) · Wood · Stone · Another frame the artist drew | `brand.panel`: `flat` · `wood` · `stone` · `custom`, `brand.panel_art` |
| What does the highlight colour mean? | What you can act on now: selection, the confirm button (Recommended) · Danger and low HP · Loot and rewards | `accent_means` |
| Rarity tiers? | Five: common, uncommon, rare, epic, legendary (Recommended) · Three: common, rare, epic · Two: common, rare | `tiers` |

Any panel but flat needs the artist's 9-slice PNG: ask for its path and write it as `brand.panel_art`. No file yet? Write `panel: flat`, put the material they want in the design idea, and say the frames change when the art arrives.

A game with no rarity still needs two tiers in the brief, because the kit draws a tier row: write `[common, rare]` and say in the house rules that stories don't use them.

Propose the `palette` (nine colours and one per tier) from the scan's theme colours or the answers here, and show it at the gate. Don't ask for it colour by colour.

Every tier gets a colour and a second signal (pips, a frame shape or an icon). Propose the signal; the user corrects it at the gate.

## Round 5: Feel

| Question | Options | Brief key |
|---|---|---|
| Motion in the UI? | State changes only: hover, pick up, drop (Recommended) · Juicy: bounces and flashes on loot · None | `motion`: `state` · `juicy` · `none` |
| How much does the HUD hide during a fight? | Only HP stays; the rest fades (Recommended) · Everything stays · Everything hides until a key is held | `hud_density` |
| Show where UI code drifts from the kit? (only when `starting_point: existing`) | Yes, add a drift section (Recommended when the scan found raw colours) · No | `include.drift_audit` |

## Round 6: Coverage

| Question | Options | Brief key |
|---|---|---|
| Which part families does v1 need? (multi-select) | Items (Recommended) · Inventory (Recommended) · HUD · Touch controls · Menus | `include.items` · `inventory` · `hud` · `touch` · `menus` (Base is always in) |
| Link stories to issues? | Off: stories stand alone (Recommended unless the game repo tracks work in issues) · On, GitHub · On, GitLab (say the host) | `tracker` |
| Hold checks to proof? | Show: each check shows proven, unproven or failed (Recommended) · Require: also fail the build when a story ships unproven · Off | `proof` |

Kitflow-game has ready parts for Base, Items and Inventory only. When the user picks HUD, Touch controls or Menus, say so and ask in the same reply which parts they need first (an HP bar, a thumb stick, a pause menu). Write the family as `true` and name those parts in `building_blocks`; kit-build then makes them. No parts named: write `false`.

Recommend only the families the first story needs; HUD and Touch wait until the fight screen is stable.

## Derived without asking

- `engine` from the scan's first line. `engine_version` from `project.godot`'s `config/features` (Godot) or three's version in `package.json` (three.js, e.g. `"0.187"`).
- three.js: `render: pixel` when the scan found `antialias: false` or a pixelated canvas; `base` from the renderer's `setSize`.
- `frames` from the platforms; `orientation` from `project.godot`.
- `stories.check_prefix`: the first letter of the game, in capitals. `stories.approver`: "the game owner".
- `engine_kit_dir: ui/kit` unless the repo keeps UI elsewhere.
- House rules: write 5–8 from the answers. Examples:
  - "Every size is in base pixels and a whole number."
  - "A tier is never shown by colour alone."
  - "Each action has one way per input."
  - "Anything tapped on phone is at least 44 pt."
  - "The HUD anchors to screen edges and stays inside the phone's safe area."
  - "UI scripts read colours from the theme, never from Color(...) literals."
