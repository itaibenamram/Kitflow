---
product: Lantern Keep (three.js)
status: approved
one_liner: The same small pixel dungeon crawler on three.js, built to show Kitflow-game's three.js kit and stories
engine: three
engine_version: "0.187"
ui_layer: dom
render: pixel
starting_point: fresh
platform: pc+phone
base: 960x540
scale: integer
ui_scale: base
frames: [1920x1080, 2400x1080]
orientation: landscape
phone: { dpr: 2.625, safe_inset: 48, min_tap_pt: 44 }   # 2400x1080 is 914x411 pt; 44 pt = 58 base px at x2
input: { pc: mouse+keyboard, phone: touch, gamepad: later }
brand: { font: assets/fonts/Silkscreen-Regular.ttf, panel: flat, accent: lantern gold }
palette: { sheet: 14121a, panel: 1f1c27, slot: 2a2633, edge: 4b4459, ink: efe6d2, mute: 9c94a6, accent: e8b04a, good: 7cc46e, bad: d0563f, common: b9b3a8, uncommon: 72c06a, rare: 5d9fe0, epic: b57ae6, legendary: ee9a3a }
sizes: { font: 8, title: 16, border: 1, pad: 4, gap: 4, icon: 16, slot: 24, touch: 58 }
accent_means: what you can act on now (the selected slot, the item under your finger, the button that confirms)
tiers: [common, uncommon, rare, epic, legendary]
motion: state
hud_density: the HUD stays out of fights except HP; the bag never opens mid-fight on phone
building_blocks: [hero, items, bag, stacks, equipment slots, gold, loot]
include: { base: true, items: true, inventory: true, hud: false, touch: false, menus: false, drift_audit: true }
stories: { check_prefix: T, decision_prefix: D-, approver: the game owner }
kit_dir: kit
game_dir: ../game
engine_kit_dir: ui/kit
tracker: off
proof: show
---

## Product

Lantern Keep (three.js) is the Godot example game rebuilt on three.js, made only to show how Kitflow-game plans a three.js game's UI and rules with the same story and numbers. The hero walks a few rooms, picks up loot and manages a bag: what stacks, what equips where, and what happens when the bag is full. It runs on PC with mouse and keyboard and on phones held sideways, from one 960×540 world drawn by three.js, with the UI as HTML over the canvas.

## Design idea

Chunky pixel UI drawn at the world's base size and scaled by whole numbers only: ×2 on a 1080p PC screen, ×2 on a 20:9 phone that shows extra world at the sides instead of stretching. One pixel font (Silkscreen, SIL OFL, 8 px at base size, 16 px on screen), flat dark panels with a 1 px light border and 4 px padding, bag slots 24×24 base pixels on PC (48 px on screen, a 16 px icon with 4 px around it) and 58×58 on phone, which is 44 pt on a 2400×1080 phone (2.625 pixels per point). The accent is lantern gold and means "you can act on this now". Rarity tiers each have a colour and a second signal: a corner pip count, 1 for common to 5 for legendary.

## House rules

- Every size is in base pixels and a whole number; nothing is placed at a fractional pixel.
- A tier is never shown by colour alone: the slot also shows its pip count.
- Each action has one way per input: PC uses left-click, right-click and drag; phone uses tap, long-press and drag.
- Anything tapped on phone is at least 44 pt, counting the gap around it.
- The HUD anchors to screen edges and stays inside the phone's safe area.
- Numbers (stack counts, stats) are right-aligned and never wrap.
- UI code reads colours and sizes from the theme (`theme.css`, `tokens.js`), never from typed hex, `rgb()` or `0x` colours.

## Story conventions

Mechanic stories put every number in a Values table that points at `src/rules/`. Screen-flow stories show each step on PC and phone side by side and name the input for both. Checks are `T<story>.<n>`; decisions are `D-n`.
