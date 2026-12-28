---
name: kit-interview
description: Use when the project is a Godot game (it has project.godot) or a three.js game (package.json depends on three and the product is a game, not a website with a 3D scene), or kit/kit.brief.md says engine: godot or three, and the user wants a UI kit, game UI kit, HUD or inventory style guide, or types /kit with no kit/kit.brief.md yet. Also use when a game brief is missing answers (base size, input, tiers, touch). Use instead of kitflow:kit-interview in a Godot or three.js project.
---

# Game kit interview

## Overview

The interview produces one file: `kit/kit.brief.md`, a **game brief** (it says `engine: godot` or `engine: three`). Every later step (the engine kit, screenshots, the drift audit, every mechanic and screen-flow story) reads that file, so an answer that lives only in chat is lost. **Nothing is built until the user approves the brief.** The rules of the gate are in `../../references/approval-gate.md`.

The user is a game owner, not a UI designer. Find out everything you can from the repo first, then ask the rest in short rounds where you already recommend an answer.

## Steps

**A brief that is only missing answers:** keep everything it says and ask only for what is missing, in the rounds of step 2. Add the answers, set `status: for approval`, and go on from the playback in step 3. When the kit is already built, **kitflow-game:kit-build** then runs in update mode.

1. **Look first.** Run `node <plugin root>/assets/scan.mjs <game folder>` (the plugin root is two folders above this skill). Its first line names the engine (`engine: godot` or `engine: three`). For three.js the second line says whether it looks like a game. When it says "No sign of a game", ask one question before round 1: "Is this a game, or a website or app that shows a 3D scene?" For a website or app, stop and use **kitflow:kit-interview** (the web plugin; not installed? Say how to add it, `/plugin install kitflow@kitflow`, and stop); write no game brief. For Godot it reads `project.godot` (`window/size/viewport_width` and `_height`, `window/stretch/mode`, `scale_mode`, `aspect`, `window/handheld/orientation`, `gui/theme/custom`, `gui/theme/custom_font`), finds Theme resources, fonts and UI scripts, and lists raw `Color(...)` in UI code as drift. For three.js it reads `package.json` (three's version, the bundler, React Three Fiber, UI libraries), the renderer setup (`setSize`, `setPixelRatio`, `antialias`, a pixelated canvas), `index.html`'s viewport (`viewport-fit=cover`), CSS custom properties, fonts and UI files, and lists typed colours in UI code as drift. It prints the "From the repo" lines you open rounds 2 and 4 with. Also read the README and the game's rules or design notes for the genre, the loop and the nouns. When it finds no engine, stop and say Kitflow-game knows Godot and three.js games (a web app takes kitflow:kit-interview).
2. **Ask in rounds.** Use [question-bank.md](question-bank.md). Each round is **one message with at most 3 questions on one topic**. Every question has 2–4 options (a multi-select may have up to 6), **the recommended option first and marked "(Recommended)"**, and the answer you found in the repo when there is one. Skip any question the repo or the user already answered; instead open the round with the scan's line, e.g. "From the repo: 960×540, whole-number scaling."
   - Use the harness's question tool: see `../../references/` (`cursor-tools.md`, `claude-code-tools.md`, `codex-tools.md`).
   - Round 1, about the game, is the only open-ended round.
3. **Write the brief.** Create `kit/kit.brief.md` in the exact shape below and run `node <plugin root>/assets/validate.mjs --brief kit/kit.brief.md`; fix every error. Then show the user a short playback: platforms and frames with their whole-number scale, base size and UI scale, input per platform, the design idea in two sentences with its numbers, the palette and where it came from, the accent and what it means, tiers and their second signal, which part families are in. End with **"Approve, or tell me what to change."**
4. **Gate.** Change the file and replay it until the user approves. Then set `status: approved` in the brief, so a later session knows, and use **kitflow-game:kit-build**. Don't build anything in this skill.

## Brief shape

```markdown
---
product: <name>
status: for approval              # approved once the user says so; kit-build reads it
one_liner: <genre, camera and the core loop in one line>
engine: godot | three             # from the scan
engine_version: "4.x"             # Godot: project.godot's features; three.js: "0.187" from package.json
ui_layer: dom | canvas | both     # three.js only: where the UI is drawn; v1 builds parts as HTML over the canvas (dom)
render: pixel | smooth            # three.js only: pixel = base-size render scaled by whole numbers, pixelated; smooth = device pixel ratio
starting_point: fresh | existing
platform: pc | phone | pc+phone | console-later
base: 960x540                     # the game's base render size (project.godot viewport; three.js: the renderer's size)
scale: integer                    # integer | fractional
ui_scale: base | native           # UI drawn at base size (chunky, matches the sprites) or at screen size (sharp text)
frames: [1920x1080, 2400x1080]    # derived: PC and phone landscape, each base x a whole number (wider is fine)
orientation: landscape | portrait | both
phone: { dpr: 2.625, safe_inset: 48, min_tap_pt: 44 }   # optional; these are the defaults
input: { pc: mouse+keyboard, phone: touch, gamepad: later }
brand: { font: <file>, panel: flat, accent: <color name> }   # panel: wood | stone | custom also needs panel_art: <9-slice PNG, from the game folder> (and panel_slice, default 4)
palette: { sheet: 14121a, panel: 1f1c27, slot: 2a2633, edge: 4b4459, ink: efe6d2, mute: 9c94a6, accent: e8b04a, good: 7cc46e, bad: d0563f, common: b9b3a8, uncommon: 72c06a, rare: 5d9fe0, epic: b57ae6, legendary: ee9a3a }   # all nine, plus one per tier; hex without #
sizes: { font: 8, title: 16, border: 1, pad: 4, gap: 4, icon: 16, slot: 24, touch: 58, pip: 2 }   # optional, in base pixels; these are the defaults
accent_means: <one meaning>
tiers: [common, uncommon, rare, epic, legendary]   # rarity, lowest first; each gets a colour AND a second signal
motion: none | state | juicy
hud_density: <what the HUD hides during a fight>
building_blocks: [<the nouns the game is made of: items, slots, skills, foes>]
include: { base: true, items: <bool>, inventory: <bool>, hud: <bool>, touch: <bool>, menus: <bool>, drift_audit: <bool> }
stories: { check_prefix: <letter>, decision_prefix: D-, approver: <role> }
kit_dir: kit
engine_kit_dir: ui/kit            # where the Theme and kit scene live in the game
game_dir: ..                      # the game folder (project.godot or package.json), from the kit folder
tracker: off                      # or { kind: github, repo: owner/name }
proof: show                       # off | show (default) | require
---
## Product        (3–4 sentences: genre, camera, the loop, what makes it different)
## Design idea    (the look in 3–5 sentences, with numbers: font px at base size, panel border px, slot size, touch size in points)
## House rules    (5–8 bullets, each a rule a screen or a script can break)
## Story conventions
```

Colour values go only in `palette`, as hex without `#` (the brief's parser reads ` #` as a comment); everywhere else use names (`lantern gold`). Take the palette from the repo's theme, or propose one that fits the design idea; the values above are an example, not a default. A full example is `../../examples/game-inventory/kit/kit.brief.md`.

## What the build checks in the brief

`kit/validate.mjs` holds a game brief to these rules (a brief without `engine:` goes through the web rules unchanged):

- Every key in the shape above is present, except the optional ones (`ui_layer` and `render` only for `engine: three`); `engine` (an engine Kitflow-game has an adapter for), `platform`, `scale`, `ui_scale`, `orientation`, `motion`, `starting_point`, `ui_layer` and `render` take only the listed values. `ui_layer: canvas` or `both` warns that v1 draws kit parts as HTML over the canvas.
- With `scale: integer`, every frame is the base times a whole number. In landscape the height decides and the frame may be wider (a 20:9 phone shows more world at the sides); in portrait the width decides. `frames: [1366x768]` on a 960×540 base fails and names the frame. With `scale: fractional` it only warns.
- `pc+phone` needs two frames and both `input.pc` and `input.phone`.
- `include.base` is always true; `inventory` needs `items`; only the six families and `drift_audit` are allowed.
- `palette` has all nine colours and one per tier.
- At least two `tiers`; `brand.font` and `brand.panel`, with `brand.panel_art` unless the panel is `flat`; one capital `check_prefix`.

## Quick reference

| Situation | Do |
|---|---|
| Pixel art, base size under 1280 wide | Recommend `ui_scale: base` and `scale: integer`, and say the UI will be as chunky as the sprites |
| `pc+phone` | Round 3 must settle the touch layout; frames are PC 1920×1080 and phone 2400×1080 unless the user names devices |
| Phone in the platforms | Say the touch rule in the playback: 44 pt is 58 base pixels at ×2 on a 2400×1080 phone, so tapped parts are drawn bigger on phone |
| UI code has raw colours | List the drift in the playback and recommend `drift_audit: true` |
| Gamepad asked for | v1 is mouse, keyboard and touch; write `gamepad: later` and say so |
| User says "your call" | Pick, and write the choice into the brief so it's visible |

## Common mistakes

- **Web questions.** No SaaS console, density or light/dark theme: a game has its own look, platforms and input.
- **Fractional frames.** A 1366×768 laptop frame on a 960×540 base blurs pixel art. Pick frames that are whole-number scales.
- **Tiers by colour only.** Every tier needs a second signal (pips, a frame shape, an icon); put it in the design idea.
- **Asking what `project.godot` or `package.json` says.** State it and move on.
- **Building before approval**, or asking new questions in the approval message.
