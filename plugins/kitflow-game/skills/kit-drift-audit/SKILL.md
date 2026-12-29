---
name: kit-drift-audit
description: Use in a Godot or three.js game (engine: godot or three in kit/kit.brief.md, project.godot, or a package.json that depends on three when the product is a game, not a website with a 3D scene) when the user wants to know where UI code ignores the kit: raw colours, theme overrides or inline styles, HUDs pinned to fixed positions, small touch targets. Also when kit-build runs it for a brief with include.drift_audit true. It reports and changes no game code. Use instead of kitflow:kit-drift-audit in a Godot or three.js project.
---

# Game kit drift audit

## Overview

Game UI drifts from its kit in a few repeatable ways: colours typed into scripts, theme overrides per node, HUDs pinned to fixed pixel positions that break on a 20:9 phone, a second font, buttons too small for a thumb. `kit/drift.mjs` finds each of them by file and line, reading `.gd`, `.tscn` and `.tres` (Godot) or `.js`, `.ts`, `.jsx`, `.tsx`, `.css`, `.html`, `.vue`, `.svelte` (three.js) as text: no engine needed. With `include.drift_audit: true` in the brief, the kit page gets a **Drift: game vs kit** section: counts per rule, the three fixes to make first, and every finding. **The audit only reports.** The user decides what to fix; change code only when they ask.

## Steps

1. **Make sure `kit/drift.mjs` is there** (kit-build copies it with `kit/engine.mjs` and `kit/engines/<engine>/`; else copy them as in kitflow-game:kit-build step 1). If the game keeps UI outside `scripts/ui`, `scenes/ui` and `ui`, set `drift: { ui: [<folders>] }` in the brief. Only those folders count, and never the kit's own folder (`engine_kit_dir`), so effects scripts (VFX, shaders, particles) may keep their own colours.
   Run from `/kit` with `include.drift_audit: false` in the brief? Set it to `true`, so the kit page gets its Drift section.
2. **Run** `node kit/drift.mjs`. Each line is `impact rule file:line message`; the last line gives the counts. `nothing was checked` means it found no UI files: set `drift.ui` (step 1) and run it again; never report that as no drift. `can't find <folder>` means `drift.ui` names a folder that isn't there: correct it, because that part was not audited.

   | Rule | Finds | Fix |
   |---|---|---|
   | `raw-colour` | `Color("#…")`, `Color(r, g, b)`, `Color.NAME` | a theme type variation from the palette entry the message names |
   | `theme-override` | `theme_override_*` in scenes, `add_theme_*_override` in scripts | a type variation (`theme_type_variation`) |
   | `fixed-position` | a Control placed by `position` or `layout_mode = 0` with no anchor | an anchor preset for the edge it belongs to, offset in base pixels |
   | `font` | a font other than `brand.font`, a `SystemFont`, antialiasing on a pixel font | the theme's font |
   | `touch-size` | a button smaller than `phone.min_tap_pt` at the phone frame's scale | at least the size the message gives, or the theme's touch size |

   For three.js (UI folders default to `src/ui`, `src/hud`, `ui`): `raw-colour` is `"#…"`, `rgb()`/`hsl()`, `0xrrggbb` and CSS colours, also a colour token defined outside `theme.css`; `theme-override` is a colour or font set through `.style` or a `style="…"` attribute; `fixed-position` is a `position: fixed|absolute` rule placed in pixels with no `var(--kit-safe)` or `env(safe-area-inset-*)`, or `.style.left = "12px"` from code; `font` is another `font-family`, `@font-face` or `new FontFace`; `touch-size` is a button, `.btn` or `[data-kit-tap]` rule sized under the phone's minimum.

3. **Sort the findings** the way the web audit does: **drift** (the code contradicts the approved brief), **proposal** (the kit chose something the game never settled), **missing** (the kit has a part the game lacks, e.g. no HUD anchoring at all). Ask the user about proposals only, at most 3 per round, "Kit (Recommended)" or "Keep the game's"; record each answer as a `D-` row in `kit/stories/decisions.md`. A finding the user keeps is a rule change: update the brief and run kit-build in update mode.
4. **Build:** `node kit/build.mjs` until it prints `valid`; if the same error is still there, or has come back, after three tries, report it instead of the counts. The kit page's Drift section updates on every build.
5. **Hand over** the counts per rule, the three fixes to make first (the top of the section), and where the section is (`kit/kit.html#drift`). When kit-build called this skill, give these to its hand-over instead.

## Common mistakes

- **Auditing the whole game.** Colours in VFX scripts are not drift; keep `drift.ui` to the folders that draw UI.
- **Fixing during the audit.** Report, ask, and fix only what the user chooses.
- **Counting the kit's own scene.** The build already holds `ui/kit/` to the kit's rules; the audit skips it.
- **Calling a missing part drift.** A HUD the kit doesn't have yet is backlog for kit-build (a new family), not a finding.
