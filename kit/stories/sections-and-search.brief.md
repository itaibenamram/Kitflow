---
flow: sections-and-search
title: Find any story by the part of the product it belongs to, or by any word in it
short: Sections and search
number: 14
preset: delta
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-28), "another feature I need in kitflow story books - sections. stories grouped by sections + search over stories. align this with our data model planning, visualizations, and improvement from story to implementation"
  - Itai's screenshot of the storybook of a product he is planning; stories sit under product areas (Access & administration, Requirements, Review & delivery) with short names, a number and an icon each
  - Sunup's storybook (2026-12-28), 36 stories in 3 epics, 21 of them in one epic
  - Today's search on the same 36 stories; "watchlist", "tax" and "vesting" find no story, though Sunup has one about each, because only names are read and the words must match as typed
  - The data model story (13, issue 63), agreed with its thread on 2026-12-28; one search box, colors belong to data areas, a result never moves the reader off a story
depends_on: [flow-storybook-shell, flow-map-page]
stores_data: yes
epic: 9
issues: [65]
status: for approval
version: 1
---

## Story

As a product owner, I see my stories under the parts of the product I think in, such as Spending or Cards & accounts, with how far each part has come. When I don't remember where a story is, I type any words from it and get the story, the step that says them, and everything else that matches. As a coding agent, I read one section and know which stories touch the part I'm about to change.

## Screens

Starts from: Storybook › sidebar

1. **Sections in the sidebar.** Stories sit under their section, in the order the owner gave the sections. A story shows its short name, its icon and its number as a small tag; the strip still says its status. A section's head has its count and a thin bar of how many stories are approved or shipped, being built, or waiting. Opening a story unfolds its section. (K14.1, K14.2)
2. **Home by section.** Each section is a group with its icon, one line about what it's for, the same bar larger, and the counts in words, "2 shipped · 2 being built · 1 approved". "Group by" switches to epics and back. "Being built" lists only what is being built, so the sections come up sooner. (K14.3, K14.4)
3. **Where a story belongs.** The bar over a story starts with its section, a link to that section on Home. The map's lanes are sections too. The epic stays on the story page and as a filter. (K14.5)
4. **Search by any words.** `/` or ⌘K, as today. Words can be in any order and match the start of a word. A story is found by its name, section, story text, or any step, and the result shows the line that matched, "Step 5 · Example Co is $48.12 on the watchlist". Names come first, then sections, then text. (K14.6, K14.7)
5. **Narrow it down.** Chips under the box give the count for each kind (stories, checks, decisions, rules, kit parts, and tables and fields once the data model is in) and keep to one. Before typing, the stories opened last are on top. No result says so, and offers to search everything. (K14.8)
6. **Phone.** The same sections in the drawer, the same search from the bar's icon, results in one column with the matched line under the name. (K14.9)

## Data model

- A **Section** has a short id, a title, one line on what it's for, an icon and its place in the list. It has many **Stories**.
- A **Story** belongs to one Section and at most one **Epic**. It gains an optional icon.
- A **Search entry** has a kind, a name, a second name, where it belongs, its text and what opens it. Stories, checks, decisions, rules, kit parts, tables and fields all become entries.

## Code hygiene

- Added: `stories/sections.md` in a kit that uses sections (`| Section | Title | What it's for | Icon |`), `tests/sections.test.mjs`.
- Changed: `core/assets/validate.mjs` (`readSections()`, the `section:` and `icon:` fields), `core/assets/storybook.mjs` (sidebar, home, crumb, search), `core/assets/map.mjs` (lanes), story-interview (asks for the section, proposes one), story-anatomy, `README.md`, and the same skill files in kitflow-game.
- Kit: new parts for the section head with its bar, the story row with an icon, and the search result with its matched line.
- Tests: `tests/sections.test.mjs` (K14.1 to K14.5, K14.8), `tests/smoke.test.mjs` types real queries at 1280 and 390 wide (K14.6, K14.7, K14.9).
- Migration: none. A kit with no `sections.md` groups by epic as today, and gets the better search at once. For an existing kit the agent proposes the sections and each story's place in one change, for the owner to correct.

## How it fits the next version

- **Data model (13):** a section is a part of the product, an area is a part of the data. A story sits in one section and can touch several areas, so they are two lists. Color means a data area; a section has an icon and no color.
- **Screens and code (next):** a section lists its stories, a story lists its screens, a screen lists its data and code, so a section answers "what do I touch to change Spending?".
- **Status (after that):** the bar on a section is its first piece. "What to build next" sorts inside a section.

## Left out

- Sections inside sections. More than a dozen sections is the sign to merge some.
- A story in two sections. Its connections already say what else it touches.
- Dragging stories between sections in the browser; the storybook stays read-only.
- Forgiving typos.

## Open

- Who decides the sections? Proposed: the agent proposes them from the stories, once, and you correct the list; after that a new story picks one of them at its interview.
- Should a story without a section fail the build? Proposed: no; it shows under "Not yet placed" and the build warns.
- Should "Being built" on Home stop listing shipped stories? Proposed: yes; on Sunup it goes from 21 lines to 7, and shipped stories stay in their section.
