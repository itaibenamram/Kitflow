# Kitflow for three.js plan

Approved by Itai on 2026-12-20, with the recommended answers. Tracked in the "Kitflow three.js v1" milestone; each step in "Build order" is an issue there.

## Goal

Kitflow-game plans game UI and game mechanics for Godot. This plan makes it plan them for three.js games too: the same interview, brief, approval gate, game parts, mechanic and screen-flow stories, checks and proof, with a kit that lives in the three.js game instead of in Godot.

- **Kept from Kitflow-game:** the game interview and its rounds, the game brief, whole-number scaling, PC and phone frames, the 44-point touch rule, part families, both story types, the drift audit, the storybook.
- **New for three.js:** a kit made of design tokens plus a kit page that mounts the game's real UI over a real three.js canvas; screenshots with headless Chromium (Playwright) instead of Godot under xvfb; mechanic checks proven by Node tests (`node:test` or Vitest) on the game's rules; a drift audit that reads `.ts`, `.js`, `.css` and `.html`.
- **Out of scope for v1:** React Three Fiber as a first-class target (it works through the DOM overlay, but no R3F-specific parts), WebXR, in-canvas UI libraries (three-mesh-ui, troika) as the main UI layer, gamepad, sound.

## One game plugin, two engines (recommended)

Most of Kitflow-game doesn't care about the engine: the interview, the brief, the families, the scaling rule, mechanic stories and the storybook. Only five pieces do. So three.js becomes a second **engine adapter** inside `plugins/kitflow-game/`, chosen by the brief's `engine:` key, rather than a third plugin.

| Option | Gain | Cost |
| --- | --- | --- |
| **Engine adapter in kitflow-game** (recommended) | One game interview, one set of game rules; a fix to scaling or mechanic stories reaches both engines | The Godot code moves into `assets/engines/godot/`; one-time move guarded by today's tests |
| A third plugin, `kitflow-three` | Godot code untouched | Interview, families, scaling and mechanic rules copied or pushed into `core/`, which then holds game-only code the web plugin never uses |

```mermaid
flowchart LR
  brief["kit.brief.md<br/>engine: godot | three"] --> adapter{"engine adapter"}
  adapter --> godot["engines/godot/<br/>scan · kit-gen · capture · drift · test runner"]
  adapter --> three["engines/three/<br/>scan · kit-gen · capture · drift · test runner"]
  godot --> shots["kit/shots/*.png + manifest.json"]
  three --> shots
  shots --> render["kit-render.mjs → kit.html"]
  godot --> proof["checks.md Verified cells"]
  three --> proof
  render --> storybook["index.html storybook"]
  proof --> storybook
```

The seam is one small module per engine with the same five exports, so `kit-render.mjs`, `capture.mjs`, `drift.mjs` and `verify` call the adapter and never name an engine:

| Export | Godot today | three.js |
| --- | --- | --- |
| `scan(gameDir)` | `godot-scan.mjs` reads `project.godot` | reads `package.json` (three, vite, @react-three/fiber), `index.html` viewport meta, the renderer setup (`setPixelRatio`, canvas size), CSS custom properties, fonts |
| `generate(kitDir, brief)` | `theme.tres`, `tokens.gd`, `kit.tscn`, part scripts | `ui/kit/tokens.css` + `tokens.js` (same values, one run), `ui/kit/kit.html` + `kit.ts` (a small world and every part), `parts/*.ts` |
| `capture(kitDir)` | Godot under xvfb, `capture.gd` | Playwright opens `kit.html` per frame, stops the render loop, draws one frame, saves one PNG per part (`data-kit-part` boxes) |
| `parts(kitDir)` | `metadata/kit_part` on `.tscn` nodes | `data-kit-part`, `data-kit-rule` attributes in `kit.html` |
| `runTest(evidence)` | `.gd` tests, GUT or `test_runner.gd` | `.test.ts` / `.test.mjs` with `node --test` or Vitest (`verify: { three: "<template>" }` overrides) |

## The three.js kit

Most three.js games draw their HUD and menus as HTML and CSS over the canvas, and that is the v1 default (`ui_layer: dom`). The kit follows the game's choice rather than imposing one.

- **Source of truth:** `ui/kit/tokens.css` (custom properties: palette, font, sizes, tiers) and `ui/kit/tokens.js` (the same values as numbers and `THREE.Color`s, for anything drawn in the canvas such as loot rings and damage numbers). Both are written from the brief in one run, so they never drift.
- **Kit page:** `ui/kit/kit.html` loads the game's own UI modules and a tiny three.js world (ground, hero, a few items) so parts are seen over real pixels. Every part carries `data-kit-part` and `data-kit-rule`.
- **Screenshots:** Playwright in headless Chromium. WebGL runs on the software renderer there, so capture works in a cloud session and in CI with no display and no GPU. The render loop is paused and one frame drawn per shot, so two runs with no change give the same bytes.
- **Scaling:** `render: pixel` sets the renderer to the base size and scales the canvas by a whole number with `image-rendering: pixelated`; `render: smooth` renders at the device pixel ratio. HUD parts anchor to edges and respect `env(safe-area-inset-*)` on phones.
- **Touch size:** the build measures each tappable part's box in the phone frame and fails under 44 points, like Godot.
- **Drift check:** flags hex and `rgb()` literals and `new THREE.Color(0x…)` in UI code, inline `style` colours, fonts not from the kit, fixed `top/left` pixels on HUD parts that ignore the safe area, and tap targets under 44 points.

## Brief changes

The game brief gains an engine value and two keys; everything else is shared.

| Key | Values | Note |
| --- | --- | --- |
| `engine` | `godot` \| `three` | new value `three` |
| `engine_version` | e.g. `"0.187"` | three.js version from `package.json` |
| `ui_layer` | `dom` \| `canvas` \| `both` | three.js only; v1 builds `dom` parts, `canvas` parts are limited to world-space items (loot, damage numbers) |
| `render` | `pixel` \| `smooth` | three.js only; Godot reads this from `project.godot` |
| `game_dir` | path to `package.json` | same key, different marker file |

## Code hygiene

- **No engine names outside adapters.** `kit-render.mjs`, `capture.mjs`, `drift.mjs` and core `validate.mjs` ask the adapter; a test greps for `godot` / `three` outside `engines/` and fails.
- **Move first, then add.** Step 1 only moves Godot code behind the adapter; the Godot example's build, shots and test fixtures must not change (sha-256 fixtures, like `tests/web-output.test.mjs`).
- **core/ stays engine-free.** The `verifyGodot` code in `core/assets/validate.mjs` moves to a runner table the adapter fills, so the web plugin carries no game runner code.
- **Same file names in `kit/`.** A three.js kit folder carries the same scripts as a Godot one (`build.mjs`, `kit-render.mjs`, `capture.mjs`, `drift.mjs`); `sync-core.mjs` copies the adapter in.
- **Playwright is optional.** Capture says how to install it when missing and leaves shots as they are; the build never needs it.

## Build order

Each step is its own pull request unless Itai prefers one PR, as for Godot.

1. **Engine adapter seam:** move Godot code into `assets/engines/godot/`, add the adapter interface and the engine-names test. No output changes.
2. **three.js brief and interview:** `engine: three`, the new keys, `three-scan.mjs`, question bank lines for UI layer and render mode.
3. **three.js kit:** `tokens.css`, `tokens.js`, `kit.html` + `kit.ts` with Base, Items and Inventory parts, and the Playwright capture.
4. **Example game:** `examples/three-inventory/`, a small Vite + three.js game with the same inventory rules as `examples/game-inventory`, so one mechanic story is proven on both engines.
5. **Proof and drift:** Node test runner in verify, the three.js drift rules, CI job.
6. **A real three.js project**, when there is one to try it on.

## Decided

Itai approved the recommended answer to each open question on 2026-12-20.

- **Engine adapter** inside kitflow-game, not a third plugin.
- **No real project yet:** `examples/three-inventory` is the v1 test bed; step 6 waits for a real three.js game.
- **UI layer:** v1 builds `dom` parts; `canvas` covers only world-space items (loot rings, damage numbers).
- **React Three Fiber:** treated as plain three.js with its UI over the canvas; no R3F-specific parts in v1.
- **Pull requests:** one per build step.
