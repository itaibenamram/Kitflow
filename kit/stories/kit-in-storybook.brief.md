---
flow: kit-in-storybook
title: Use the UI kit inside the storybook, and always find the way back
short: Kit in the storybook
number: 15
preset: delta
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-28), "I'd also make the UI kit more native with the story book, today it opens as a page by itself, really hard to come back to the storybook"
  - Itai on the data model sketch (2026-12-28), "if I'm in a story - and I press a data model and it sends me back to the data model page, I lost where I was"
  - Kitflow 0.31.7; a kit, story or screen page opened as its own file has no link to the storybook, and kit-build's hand-over points at kit/kit.html
  - Itai (2026-12-28), "don't plan it only for Sunup - this is a tool used to develop any web system/game"
  - The Relay and game example kits; their parts have no heading as Sunup's do, only a caption, and a game part has an id such as panel-frame
  - Sunup's kit; 10 sections and 65 named parts on one page 19,000 pixels long, none of them in the sidebar or in search
depends_on: [flow-storybook-shell, flow-sections-and-search]
stores_data: no
epic: 9
issues: [66]
status: for approval
version: 1
---

## Story

As a product owner, I open the kit and I'm still in the storybook: its sections are in the sidebar, its parts are in search, and one press takes me back to the story I was reading, where I left it. However I got to a page, there is a way to the storybook.

## Screens

Starts from: Storybook › sidebar › the kit

1. **The kit in the sidebar.** Opening the kit unfolds its sections under its row, each with its number of parts. Picking one scrolls there, and the marked section follows as I scroll. Each section has its own address. (K15.1)
2. **Back to the story.** Coming from a story to the kit, the map, checks, decisions or style, the bar starts with "← Buy plans". It returns to the same story at the same scroll; the browser's back does the same. (K15.2, K15.3)
3. **A part over the story.** A kit part found in search opens in a panel over the story: the live part and its rule, with "Open in the kit". Esc closes it and nothing under it has moved. (K15.4)
4. **A page opened on its own.** The kit, a story or a screen opened as its own file starts its bar with "← Storybook", which opens the storybook on that same page. (K15.5)
5. **Phone.** The kit's sections in the drawer, the part panel over the full screen, the same way back in the bar. (K15.6)

## Code hygiene

- Changed: `core/assets/build.mjs` (an address for each part, the link back on a page of its own, the page tells the storybook its scroll and section), `core/assets/storybook.mjs` (the kit's rows, the back button, the part panel, scroll kept per page), kit-build and story-build (hand over the storybook's address, `kit/index.html#kit`, never `kit/kit.html`), `README.md`.
- A part's name is its heading, else its part id, else the bold words of its caption, else the caption's first words. A kit's section with no address gets one from its title. No kit has to be rewritten.
- The panel is one component, shared with the data model's table panel (story 13).
- Tests: `tests/storybook.test.mjs` (K15.1, K15.5), `tests/smoke.test.mjs` (K15.2 to K15.4 and K15.6, at 1280 and 390 wide).
- Tests run on the Relay kit (22 parts) and the game example (48 parts), not on Sunup.
- Migration: none; the next build adds it all to an existing kit. A game kit's page gets the same from the shared storybook, with no work inside kitflow-game.

## Left out

- "Used in 12 stories" on each part. It belongs to the next story, which ties screens to their parts and code.
- Editing a part or a token in the browser.

## Assumed

- Inside the storybook the kit already keeps the sidebar, in our test. The page with no way back is the kit opened as its own file, so both are fixed here.

## Open

- Should `kit.html` opened on its own jump straight into the storybook instead of showing a link? Proposed: no, a link; agents and tests open the page alone.
