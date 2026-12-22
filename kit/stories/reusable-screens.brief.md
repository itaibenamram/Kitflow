---
flow: reusable-screens
title: Draw a story from the app's full screens, and write only what changed
short: Reusable screens
number: 9
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, data and contract, edge cases, file layout and gates]
sources:
  - Itai (2026-12-22), "in efficiency of code in creating new screens. Some models are lazy, and do not show the real UI, and cheat by creating parts of it"
  - Itai (2026-12-22) picked "Full, reusable screens" as the first change from the review, https://claude.ai/artifact/Uw2i83qV9ya185sJa6ADCm
  - Kitflow 0.21.0, a copy of examples/relay still built as valid with one label per screen, with no screens, and with a class that isn't in the kit
  - Trial on Sunup's 33 drawn stories (308 frames), base screens alone save 19% of the screen code, pieces alone 48%, both 51%
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 35
issues: [36]
prs: [37]
status: in development
version: 1
---

## Story

As a product owner, I open any step of a story and see the whole screen a person would see, on the phone and on the desktop, never a loose part of it. As a coding agent, I name the screen the step happens on and write only what is different, so the honest screen is also the shortest one to write. A step that shows no screen, or only part of one, says why, or the build fails. Changing a screen later must never change a story that was already approved.

## Screens

Starts from: Storybook › Sunup's Watchlist story

1. **A full screen in every step.** The owner sees the whole app screen in each step. Nothing on the page shows it was put together from a base; it opens offline as today. (K9.1)
2. **Writing a step.** The agent names the base screen and fills only the places that changed; the build puts the full phone and desktop screens together. (K9.2)
3. **Pieces used twice are written once.** A list, chart or form named on first use is placed again by its name, in another step or in the other device's frame. (K9.3)
4. **What the build refuses.** Three errors, each naming the step and the fix: a class the kit doesn't have, a step with no screen, a frame that isn't a full screen. A step that is right to break the rule gives its reason, and the owner reads that reason in the caption. (K9.4, K9.5)
5. **The app's screens in the storybook.** Under Screens, each base screen on phone and desktop, its version, and the stories that use it. (K9.6)
6. **A screen changes.** A changed base screen is a new version. Approved, in development and shipped stories keep the version they were approved with; a story still for approval gets one line saying a newer one exists. (K9.7)
7. **A story ships.** The agent brings the base screens up to date with what shipped, so the next story starts from the app as it is. The build says so until each changed screen is updated or marked "no change to the base". (K9.8)

## Data model

- A **Base screen** has a name, a version and one frame per device (phone, desktop). Each frame has named **Slots**.
- A **Step** uses one version of a Base screen and has zero or more **Fills**, each for one Slot and one or both devices.
- A **Piece** is named markup, written once in a story or a base screen and placed by name.
- A Step without a full screen has a **Reason** instead.

## Code hygiene

- Added: `core/assets/screens.mjs` (read base screens, expand steps, list problems; nothing else expands), `tests/screens.test.mjs` (K9.1-K9.8), `examples/relay/src/screens/room.v1.html` (the worked example).
- Changed: `core/assets/build.mjs` (every page goes through `screens.mjs` once, before models, chips and proof), `core/assets/validate.mjs` (checks the expanded page, so its rules exist once), `core/assets/storybook.mjs` (the Screens list), `examples/relay/src/flow-hand-off.html` (rewritten on the base screen), `scripts/sync-core.mjs` (the new file joins the kit scripts), web story-build, kit-build and `story-anatomy.md`, story-revise (keeps the pinned version), `plugins/kitflow/agents/story-reviewer.md`, `README.md`.
- After PR 34 merges: `core/agents/designer.md` gets one more question for its screenshots, "is this the whole screen a person would see?". The build can't judge a thin screen inside a proper layout; the Designer can.
- Removed: the story-anatomy line that lets a step crop a tall screen with `height`. A frame shows the screen's full height, or gives a reason.
- Migration: none. A page without `<kit-screen>` builds byte for byte as today. Approved and shipped stories drawn before this get one summary line, not one warning each; their next version must pass.
- Tests: the three cheats from the review each fail; a base screen expands to the same HTML as the hand-written page; a changed base leaves an approved story unchanged; pages without base screens match the current fixture. Then one real story, Sunup's Watchlist, rewritten on a branch and compared with the original by screenshot and size.

## Modules

- **Key decisions:** the build expands everything, so the page people open is plain HTML with no new script. One mechanism for full screens and for reuse. Versions are pinned, never "latest".
- **Contract:** a base screen is `kit/src/screens/<name>.v<N>.html` with one `<template data-frame="phone">` and one `<template data-frame="desktop">`; a place that changes is `<kit-slot name="…">`, with what shows by default inside it. A step writes `<kit-screen use="investments@2"><kit-fill slot="over" frame="desktop">…</kit-fill></kit-screen>`. A piece is `<kit-piece name="…">…</kit-piece>` on first use, then `<kit-piece use="…"></kit-piece>`. A reason is `data-no-screen="<why>"` on a step, `data-bare="<why>"` on a frame, and `data-only="phone: <why>"` on a step when a device is left out. *(Changed while building: slots and pieces are tags, not attributes, so they leave no element behind and can sit between table rows.)*
- **Full screen, for the build:** a base screen's frame holds the kit's app layout, named once in `kit.brief.md`: `app_layout: { desktop: side, phone: tabbar }`.
- **Added while building:** a story drawn with base screens is held to the rule after approval too, so nobody can swap in a partial screen later; only pages that use none count as older. `src/screens/approved.json`, written by the build, holds the fingerprint of each screen version a settled story uses, so an edit to one fails. `height-desktop` and `height-phone` on a step may make a frame taller, never crop it.
- **Edge cases:** a slot or piece that doesn't exist (error, lists the names there are), a fill that changes nothing (warning), a piece that contains itself (error), a lock screen or sign-in (`data-bare`), an API-only step (`data-no-screen`), a kit with no base screens yet (the agent draws the first one before the story), a game kit (unchanged; its screen flows are already built from engine shots).

## Left out

- The new story page and its phone layout (next in this epic). It can use the fills to show what changed on a screen.
- Statuses written by the build (also next).
- Reading base screens from the running app's own code or screenshots.
- Converting Sunup's existing stories. They change when they get a new version.

## Assumed

- Agents will use pieces and fills well once the instructions teach them. The Watchlist rewrite shows what is possible: the same built page, with 64.6 thousand characters of screen code down to 10.5, plus 10.8 once for the Watchlist screen.

## Decided

- **D-24** An approved story keeps the version of each screen it was approved with; a changed screen is a new version. *(Itai, 2026-12-22, with the brief)*
- **D-25** A missing or partial screen fails the build for stories not yet approved; older ones get one summary line. *(Itai, 2026-12-22, with the brief)*
- **D-26** When a kit draws both devices, a step that shows only one says why. *(Itai, 2026-12-22, with the brief)*
