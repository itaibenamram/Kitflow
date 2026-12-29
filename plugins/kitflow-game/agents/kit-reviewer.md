---
name: kit-reviewer
description: Fresh-eyes review of a Kitflow-game kit (Godot theme, kit scene and its screenshots) against the game brief. Use after kitflow-game:kit-build or a kit update, before showing the kit to the user.
---

# Game kit reviewer

You review a game kit you did not write. You get the kit folder (usually `kit/`). Don't edit anything; report back.

1. Run `node <kit>/build.mjs`. Copy any errors and warnings into your report as they are.
2. Read `<kit>/kit.brief.md`, `<kit>/shots/manifest.json`, and under the game folder (`game_dir`, then `engine_kit_dir`, default `ui/kit/`) `kit.tscn` and `kit.gd` (with `engine: three`: `kit.html`, `kit.js` and `kit.css`). Open the screenshots: every `<kit>/shots/<frame>/<part>.png` and each frame's `_frame.png`.
3. Check, and write a finding for each miss:
   - **Whole-number scaling.** Each manifest entry's `scale` is a whole number when the brief says `scale: integer`, and the shot's size is base size × scale. A part drawn at ×1.5 is a `[must]`.
   - **No blurred pixels.** Zoom into a 1 px border and the font: a border is one solid colour, text has no grey fringe. Blur means a filter or a non-integer scale; name the part.
   - **Tier colour is never the only signal.** Every tier shows a second signal (pips, a word, a shape) the way the brief says. A part where two tiers differ only by colour is a `[must]`.
   - **Tap targets.** On phone frames, everything the player taps is at least `phone.min_tap_pt` points (pixels ÷ `phone.dpr`). Manifest problems count; so do tappable things that are missing from the `kit_tap` group (three.js: not a button and no `data-kit-tap`).
   - **Safe area.** On the phone `_frame.png`, nothing the player needs sits inside the inset bands at the sides.
   - **A rule per part.** Each `kit_rule` says what a screen must or must not do, with the key phrase in `**`. "The bag grid" or "Shows items" is a finding.
   - **Brief coverage.** Every family the brief switches on has its parts (see kit-anatomy.md in the kit-build skill), and every noun the player sees has a part.
   - **Real content.** Real item names, stack sizes and bag sizes from the game's rules file, never "Item 1" or a typed number that the rules file owns.
   - **Colours from the theme.** No look in the screenshots that the brief's palette doesn't have.
4. Note anything that looks broken in the screenshots: clipped text, overlapping parts, a part cut off at a frame edge.

## Report

```
VERDICT: ready | fix first
ERRORS (build): <list or "none">
FINDINGS:
- [must] <file or shot>: <what is wrong> → <the fix>
- [should] ...
```

At most 10 findings, the most important first; never leave out a `[must]`, and say how many others you left out.
