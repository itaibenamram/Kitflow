---
flow: kit-in-storybook
title: Ask the UI kit where a part is used and what needs attention, without leaving the story
short: Kit in the storybook
number: 15
preset: delta
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-28), "I'd also make the UI kit more native with the story book, today it opens as a page by itself, really hard to come back to the storybook"
  - Itai (2026-12-28), "there is not incentive to visit the UI kit after its being made for the first time", and "Yes" to showing where each part is used and what needs attention
  - Itai (2026-12-28), "as always --> agentic ... we want agents to want to use it more than users"
  - A trial on Sunup, Relay and Kitflow's own kit; a web kit's parts have no name, only a caption, so the build can't know where one is used. Guessing from shared classes said nobody uses Sunup's toast, and 14 stories do
  - Itai on the data model sketch (2026-12-28), "if I'm in a story - and I press a data model and it sends me back to the data model page, I lost where I was"
  - Kitflow 0.31.7; a kit, story or screen page opened as its own file has no link to the storybook, and kit-build's hand-over points at kit/kit.html
  - Itai (2026-12-28), "don't plan it only for Sunup - this is a tool used to develop any web system/game"
  - The Relay and game example kits; their parts have no heading as Sunup's do, only a caption, and a game part has an id such as panel-frame
  - Sunup's kit; 10 sections and 65 named parts on one page 19,000 pixels long, none of them in the sidebar or in search
depends_on: [flow-storybook-shell, flow-sections-and-search]
stores_data: yes
epic: 9
section: style
issues: [66]
status: in development
prs: [67]
screens_after: { storybook: 4 }
version: 1
---

## Story

As a product owner, I come back to the kit because it answers what I keep asking: where is this part used, what does a change to it touch, and what in the kit needs me. I open it and I'm still in the storybook: its sections are in the sidebar, its parts are in search, and one press takes me back to the story I was reading, where I left it. However I got to a page, there is a way to the storybook. As a coding agent, I ask for a part by name and get its rule, its markup and every step that uses it, so I reuse it and don't draw a new one.

## Screens

Starts from: Storybook › sidebar › the kit

1. **The kit in the sidebar.** Opening the kit unfolds its sections under its row, each with its number of parts. Picking one scrolls there, and the marked section follows as I scroll. Each section has its own address. (K15.1)
2. **Back to the story.** Coming from a story to the kit, the map, checks, decisions or style, the bar starts with "← Buy plans". It returns to the same story at the same scroll; the browser's back does the same. A story opened from a part starts with "← Toast" the same way. (K15.2, K15.3)
3. **A part over the story.** A kit part found in search opens in a panel over the story: the live part and its rule, with "Open in the kit". Esc closes it and nothing under it has moved. (K15.4)
4. **Where a part is used.** The same panel lists every story and step with the part, by section, "Used in 14 stories, 17 steps". A step number opens that story at that step, and "← Toast" returns. On the kit page each part shows its count and opens this panel; search shows the count too. (K15.7, K15.8)
5. **What needs attention.** The kit page starts with a short list: parts no story uses; classes that stories draw and no part explains, most used first; parts that look alike; and parts with no name yet. Under it, the parts whose change reaches the most stories. A kit with nothing to fix says so in one line. (K15.9, K15.10)
6. **A page opened on its own.** The kit, a story or a screen opened as its own file starts its bar with "← Storybook", which opens the storybook on that same page. (K15.5)
7. **Phone.** The kit's sections in the drawer, the part panel over the full screen, the same way back in the bar. (K15.6)
8. **The same answers for an agent.** `node kit/ask.mjs part toast` prints the rule, the markup and the steps that use it. `node kit/ask.mjs attention` prints the list from step 5, each line with what to do. (K15.11, K15.12)

## Data model

- A **Part** has a name, a class that is the part in the markup, a rule, and its place in the kit. It has many **Uses**.
- A **Use** is a story, a step and a part, and says whether it is exact or an estimate. The build works it out; nobody writes it.
- A **Finding** is one line of what needs attention, with the part or class, its kind and the stories it touches.

## How the build knows

- **A part gets a name once**, on its figure in the kit: `data-part="toast"`, the class that is the part. Game kits already name their parts this way. Names are unique and don't change.
- **Where it is used** is every step whose screens hold that class, screens shared between stories included. The next version's plan lets a story place a part by name, which makes the count exact; until then it reads as an estimate.
- **Unused** and **no name yet** follow from that with no judgment.
- **Drawn but not in the kit** is a class from `kit.css` that stories use and no figure shows. A class that always sits on a named part is a variant of it, not a finding.
- **Look-alikes can't be decided by the build.** In the trial, shared markup found 7 pairs on Sunup, some of them the same part shown twice on purpose. So the build only suggests a pair, and the agent looks at both and proposes to merge them or records why they stay apart, once, on the figure (`data-apart`).

## For agents

- `ask.mjs` is the shared command from story 14; this story adds `part <name>` and `attention`.
- Story-build asks for the part before it draws one, and reads `attention` after, so a one-off is caught in the same change.
- When a kit part changes, the agent lists the steps it reaches from `part`, not from a search through the pages.

## Code hygiene

- Changed: `core/assets/build.mjs` (reads `data-part`, works out uses and findings, an address for each part, the link back on a page of its own, the page tells the storybook its scroll and section), `core/assets/storybook.mjs` (the kit's rows, the back button, the part panel, scroll kept per page), kit-build and story-build (hand over the storybook's address, `kit/index.html#kit`, never `kit/kit.html`), `README.md`.
- A part's name is its heading (the figure's own `<h3>`, or the one above it), else its `data-part`, else its part id, else the bold words its caption starts with, else the caption's first words. A figure under Foundations (colors, type, icons) needs no name and no use. A kit's section with no address gets one from its title. No kit has to be rewritten.
- The panel is one component, shared with the data model's table panel (story 13).
- Changed too: `core/assets/parts.mjs` (from story 14; uses, findings and the two commands), `core/assets/ask.mjs`, `core/assets/search.mjs` (a part's number of stories), kit-anatomy.md, and every figure of Kitflow's own kit gets its name.
- Added: `tests/parts.test.mjs` (K15.7, K15.9 to K15.12).
- Tests: `tests/storybook.test.mjs` (K15.1, K15.5), `tests/smoke.test.mjs` (K15.2 to K15.4, K15.6 and K15.8, at 1280 and 390 wide).
- Tests run on the Relay kit (22 parts) and the game example (16 parts), not on Sunup.
- Migration: an existing kit builds as it is. Its parts read "no name yet" until the agent names them, once, in one change. A game kit's page gets the same from the shared storybook, with no work inside kitflow-game.

## Left out

- The component behind a part in the code, and whether the two match. It belongs to the story that ties screens to code.
- Picking a part straight from a story's screen. It comes with that same story, as a layer you turn on.
- Changing a part from a comment and seeing every affected screen before and after. It comes after that.
- Editing a part or a token in the browser.

## Assumed

- Inside the storybook the kit already keeps the sidebar, in our test. The page with no way back is the kit opened as its own file, so both are fixed here.

## Decided

- D-36 A part no story uses never fails the build; it is a line under Needs attention, since a new kit has many before its first stories.
- D-37 A kit page opened by itself shows a link to the storybook and never jumps there; agents and tests open the page alone.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | fbdb371 | ed6c149c a1d0:8359 540b:944b bbbe:fe5d eef7:7cde e5c4:64e8 5a0a:7940 c24b:2645 d27c:5ae3 storybook@4=2033 | step 3: the part panel hid its list behind "Show where" while step 4 and the phone show it; now the same panel in all, and the caption says so · step 4: on the kit page the panel offered "Open in the kit", where you already are; removed there · steps 1, 2, 4 and 6: parts side by side spread their content differently, so the samples didn't line up; now they do · steps 2 and 3: the bar's arrows were squeezed together; they keep their size · step 6: the kit's name and its section links broke onto two lines; now one · step 6: the story's card was narrower than the same card in the storybook; now the same · step 7: lines under Needs attention didn't look pressable and three had no detail; each now has an arrow, its section and 44px · step 7: the part panel covered the phone's status line; it starts under it · step 7: "Open in the kit", the count under a part, Close, menu and search were 20 to 30px targets; now 40 to 44px | none | Steps 2 to 4: with the arrows at full size, the bar over a story cuts a long title to "Plan each buy, …". S1 says to use the short name where space is tight, but the storybook shows the full title there today. Use the short name ("Buy plans") when the title doesn't fit? |
