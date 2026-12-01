---
name: story-build
description: Use when a Kitflow story brief (kit/stories/<slug>.brief.md) is approved and the flow page is not written yet, or when kit/src/flow-*.html fails node kit/build.mjs.
---

# Story build

## Overview

Draw the approved story brief as `kit/src/flow-<slug>.html`, screen by screen, **using only kit parts at the kit's real size**. The build checks the page and writes the markdown twin `kit/stories/<slug>.md` for tickets. The brief is the contract: same screens, same order, same checks, same open questions.

## Steps

1. **Read.**
   - The story brief.
   - [story-anatomy.md](story-anatomy.md), the page contract.
   - The worked example for the preset: `../../examples/relay/src/flow-hand-off.html` (ux) or `flow-local-api.html` (blueprint).
   - `kit/src/kit.html`, to see the parts and their captions.
2. **Register the checks.** Add each check from the brief to `kit/stories/checks.md` with status `not started`. Create the file if it is missing.
3. **Write the page.** One `<section class="step">` per screen in the brief.
   - **Frames as the kit draws them.** Use the frame class for the brief's platform and never override its width. You may set a height to crop a tall screen.
   - **Kit parts only.** A kit part is any class in `kit/kit.css`. If a screen needs something `kit.css` has no class for, add it to the kit first: a rule under "Product components" in `kit.css`, and a captioned figure in `kit/src/kit.html`. Then use it, and mark the kit change as **kitflow:kit-build** update mode says: version 1.0 → 1.1, and a `new` tag on the figure.
   - **Data model as a diagram.** When the flow stores or reads data, add a `data-model` module drawn from `<pre class="model">` (see story-anatomy.md). Never write the model as indented text.
   - **Samples** (a file the feature writes, an API response) go in `<pre class="code">` inside the step. The build copies them into the markdown twin.
   - **Real, consistent content.** The same room, names and numbers on every screen.
   - Brief **Open** items go in `#open`, with the proposed answer when there is one. **Assumed** items go in the step caption where they show.
   - `kit:status` is `for approval`, `kit:version` is `1`.
4. **Build.** If `kit/storybook.mjs` or `kit/erd.mjs` is missing, the kit predates them: first copy `build.mjs`, `validate.mjs`, `storybook.mjs` and `erd.mjs` from the plugin's `assets/` into `kit/`. Run `node kit/build.mjs` and fix every error until it says `valid`. Never edit `kit/stories/<slug>.md`; the build writes it.
5. **Review.** Send a fresh reviewer the prompt in `../../agents/story-reviewer.md`, with the kit folder and the slug. Fix each `[must]` and rebuild.
6. **Hand over.** Give the user:
   - the page `kit/flow-<slug>.html` and the twin `kit/stories/<slug>.md`; the story is also in the storybook, `kit/index.html#flow-<slug>`;
   - the open questions, repeated;
   - **"Approve, or tell me what to change."**

   Feedback goes to **kitflow:story-revise**.

## Quick reference

| Brief says | Page has |
|---|---|
| `preset: blueprint` | `.ops` strip and `section.module`s before the screens |
| `platform: mobile-first` | `<div class="steps row">` with `.frame.phone` |
| `platform: saas-console` | width toggle + `.frame.desktop` |
| 2+ roles | `<ul class="roles">` |
| stores or reads data | `section.module#data-model` with `<pre class="model">` (built into an `.erd` diagram) |

## Common mistakes

- **Drifting from the approved brief:** adding screens or checks while drawing. A new screen or check goes back to the user as a question before you draw it. A new assumption or open question found while drawing goes on the page marked "(added while drawing)", into the brief, and into the hand-over.
- **One-off styling** inside a frame to fake a missing part. Add the part to the kit.
- **A data model as text.** Indented lists or a schema under "Data model" fail the build. Write things and links in `<pre class="model">`.
- **Hand-editing the markdown twin.** Change the page and rebuild.
