---
name: story-build
description: Use in a Godot game (project.godot, or engine: godot in kit/kit.brief.md) when a Kitflow story brief (kit/stories/<slug>.brief.md, preset mechanic or screen-flow) is approved and the flow page is not written yet, or when kit/src/flow-*.html fails node kit/build.mjs. Use instead of kitflow:story-build in a Godot project.
---

# Game story build

## Overview

Draw the approved story brief as `kit/src/flow-<slug>.html`. The build checks the page and writes the markdown twin `kit/stories/<slug>.md`. The brief is the contract: same steps, same checks, same open questions. The page contract for each preset is in [story-anatomy.md](story-anatomy.md).

## Steps

1. **Read** the story brief, [story-anatomy.md](story-anatomy.md), the worked example (`examples/game-inventory/kit/src/flow-inventory-rules.html` for a mechanic, `flow-equip-sword.html` for a screen flow), the game's rules file, and the kit's parts (`kit/shots/manifest.json`).
2. **Register the checks** in `kit/stories/checks.md` with status `not started`.
3. **Write the page.**
   - **Mechanic:** the rule in `<p class="story">`, then the Values, States, steps, Edge cases, Checks (`table.needs`) and Code hygiene, in that order. Every Values row's Lives in is `path:CONSTANT` from the game folder; the build opens the file and looks for the constant. A step shows what the player sees with kit part names in a `.surface.pad`; it draws nothing new.
   - **Screen flow:** each step shows the PC frame and the phone frame side by side from kit screenshots, and names the input on each (see story-anatomy.md).
   - `kit:status` is `for approval`, `kit:version` is `1`. Step 1 gets `data-from`.
4. **Build.** Keep `kit/*.mjs` at the plugin's version (copy `build.mjs`, `validate.mjs`, `storybook.mjs`, `erd.mjs`, `screens.mjs` and `kit-render.mjs` from the plugin's `assets/` when `KITFLOW_VERSION` in `kit/storybook.mjs` is older). Run `node kit/build.mjs` until it says `valid`. Never edit the twin.
5. **Review.** Send a fresh reviewer the prompt in `../../agents/story-reviewer.md`, with the kit folder and the slug. Fix each `[must]` and rebuild.
6. **Hand over** the page, the twin, the storybook link (`kit/index.html#flow-<slug>`), the open questions, and **"Approve, or tell me what to change."** Feedback goes to **kitflow-game:story-revise**.

## When the game is built from a story

- Starting the code: `in development` with `prs: [<n>]` in the brief.
- **Mechanic checks are proven by headless GDScript tests.** Name each test in the Evidence cell as `tests/inventory_test.gd › stacks merge up to 20` and run **kitflow-game:verify**, which runs it with Godot and records the result.
- **Screen-flow checks** are proven by a screenshot of the built game screen (not the kit) or a scripted UI test (`.gd` evidence).
- If the game has to differ from the story, reopen the story (**kitflow-game:story-revise**) before shipping something the story doesn't say.
