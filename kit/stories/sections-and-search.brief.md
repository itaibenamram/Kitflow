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
  - Itai (2026-12-28), "don't plan it only for Sunup - this is a tool used to develop any web system/game"
  - Itai (2026-12-28), "as always --> agentic. This needs to be agent natives. Meaning we want agents to want to use it more than users. So outputs by scripts, tools, reusable stuff"
  - A trial with 180 stories in 14 sections; a search takes under 30 ms, but the sidebar with every section open is 6,500 pixels long
  - The data model story (13, issue 63), agreed with its thread on 2026-12-28; one search box, colors belong to data areas, a result never moves the reader off a story
depends_on: [flow-storybook-shell, flow-map-page]
stores_data: yes
epic: 9
section: shell
issues: [65]
status: in development
prs: [67]
screens_after: { storybook: 4 }
version: 1
---

## Story

As a product owner, I see my stories under the parts of the product I think in, such as Spending or Cards & accounts, with how far each part has come. When I don't remember where a story is, I type any words from it and get the story, the step that says them, and everything else that matches. As a coding agent, I ask one command instead of opening pages: the stories of a section, or every place that says a word, in a few lines.

## Screens

Starts from: Storybook › sidebar

1. **Sections in the sidebar.** Stories sit under their section, in the order the owner gave the sections. A story shows its short name, its icon and its number as a small tag; the strip still says its status. A section's head has its count and a thin bar of how many stories are approved or shipped, being built, or waiting. Opening a story unfolds its section. Past 30 stories, sections start folded, except the open story's and any with a story waiting on the owner. (K14.1, K14.2)
2. **Home by section.** Each section is a group with its icon, one line about what it's for, the same bar larger, and the counts in words, "2 shipped · 1 approved · 2 being built". "Group by" switches to epics and back. "Being built" lists only what is being built, so the sections come up sooner. (K14.3, K14.4)
3. **Where a story belongs.** The bar over a story starts with its section, a link to that section on Home. The map's lanes are sections too. The epic stays on the story page and as a filter. (K14.5)
4. **Search by any words.** `/` or ⌘K, as today. Words can be in any order and match the start of a word. A story is found by its name, section, story text, or any step, and the result shows the line that matched, "Step 5 · Example Co is $48.12 on the watchlist". Names come first, then sections, then text. (K14.6, K14.7)
5. **Narrow it down.** Chips under the box give the count for each kind (stories, checks, decisions, rules, kit parts, and tables and fields once the data model is in) and keep to one. Before typing, the stories opened last are on top, without the one you are in. No result says so, and offers to search everything. (K14.8)
6. **Phone.** The same sections in the drawer, the same search from the bar's icon, results in one column with the matched line under the name. (K14.9)

7. **The same answers for an agent.** `node kit/ask.mjs section spending` prints the section's stories, each with its status and file. `node kit/ask.mjs find "buy watchlist"` prints the hits of the search box in the same order, one a line, with the kind, the name, where it is and the line that matched. (K14.10, K14.11)

## Data model

- A **Section** has a short id, a title, one line on what it's for, an icon and its place in the list. It has many **Stories**.
- A **Story** belongs to one Section and at most one **Epic**. It gains an optional icon.
- A **Search entry** has a kind, a name, a second name, where it belongs, its text and what opens it. Stories, checks, decisions, rules, kit parts, tables and fields all become entries.

## Code hygiene

- Added: `core/assets/search.mjs` (entries, matching and order, used by the page and the command), `core/assets/ask.mjs` (only sends each verb to the file that owns it), `core/assets/pages.mjs` (reads the pages and briefs, for the build and the command), `core/assets/parts.mjs` (the kit's parts by name), `stories/sections.md` in a kit that uses sections (`| Section | Title | What it's for | Icon |`), `tests/sections.test.mjs`.
- Changed: `core/assets/validate.mjs` (`readSections()`, the `section:` and `icon:` fields), `core/assets/storybook.mjs` (sidebar, home, crumb, search), `core/assets/map.mjs` (lanes), `core/assets/build.mjs` (reads the pages through one function the command uses too), `scripts/sync-core.mjs` (copies the new files), story-interview (asks for the section, proposes one), story-anatomy, `README.md`.
- Kit: new parts for the section head with its bar, the story row with an icon, and the search result with its matched line.
- Tests: `tests/sections.test.mjs` (K14.1 to K14.5, K14.8, K14.10, K14.11), `tests/smoke.test.mjs` types real queries at 1280 and 390 wide (K14.6, K14.7, K14.9). They run on the Relay example (2 stories, no sections) and on a made-up kit of 180 stories, not on Sunup.
- Games: the storybook is shared, so a game kit can use `sections.md` and gets the search. Kitflow-game's own instructions stay as they are while it is frozen.
- Migration: none. A kit with no `sections.md` groups by epic as today, and gets the better search at once. For an existing kit the agent proposes the sections and each story's place in one change, for the owner to correct.

## For agents

- The command and the search box use the same functions, so they can't give different answers.
- `kit/ask.mjs` is one entry point for the whole storybook, shared with the data model story and the plan for the next version. This story adds `find <words> [--kind part]` and `section <name>`. Whichever story is built first adds the file.
- It only reads. The first line is the answer, about 60 lines at most, then how many were left out (`--all` shows them). `--json` gives the same content to a tool. An unknown name lists the closest ones and exits 1.
- The story interview runs `find` before it writes a brief, so a new story meets the ones that already say the same.

## Any size of product

- **A few stories:** no sections, no bars and no "Group by"; the list looks as it does today. The interview brings up sections only past a dozen stories, or when the kit already has them.
- **Dozens:** sections open, as drawn with Sunup's 36.
- **A hundred and more:** sections start folded, Home's groups too, and search is the main way in.
- **No epics or tracker:** sections work alone; "Group by" shows only when a kit has both.
- Section names, icons and order always come from the project. Kitflow ships none.

## How it fits the next version

- **Data model (13):** a section is a part of the product, an area is a part of the data. A story sits in one section and can touch several areas, so they are two lists. Color means a data area; a section has an icon and no color.
- **Screens and code (next):** a section lists its stories, a story lists its screens, a screen lists its data and code, so a section answers "what do I touch to change Spending?".
- **Status (after that):** the bar on a section is its first piece. "What to build next" sorts inside a section.

## Left out

- Sections inside sections. More than a dozen sections is the sign to merge some.
- A story in two sections. Its connections already say what else it touches.
- Dragging stories between sections in the browser; the storybook stays read-only.
- Forgiving typos.

## Decided

- D-33 The agent proposes the sections once, from the stories, and the owner corrects the list; after that a new story picks one of them at its interview.
- D-34 A story without a section never fails the build: it shows under "Not yet placed" and the build warns.
- D-35 "Being built" on home lists only stories in development; shipped ones stay in their section.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | fbdb371 | 6d5e113e eec0:1b5a 0b4c:5345 cc1d:8f96 e1af:eece 2f7c:0d6a c24b:97ab 2f2b:1132 storybook@2=227c | S5 step 2 phone: home had filters and groups but no sort; Sort now sits under Group by · step 2 desktop: the section bars started at a different place on every row; they now line up, and the counts read in the bar's order (shipped, approved, being built, for you) · step 2 phone: the date cut story names to half; names now show whole, with the date beside the status · steps 1 to 5 desktop: "Household & everywhere" was cut in the sidebar; the bar is shorter so it fits, and every section's full name shows on hover · step 1: the third screen said 37 stories but Map said 36; now 37 · steps 4 to 6: chips follow the order in the box, the brief and the kit (stories, checks, decisions, rules, kit parts) · steps 4 and 5 desktop: the section over the story was plain text, in step 3 a link; now a link in all · step 6: results had lost the section that step 4 shows; added · phone steps 2 to 6: filters, Group by, Search everything, Cancel and the section link were 15 to 34px targets; now 40 to 44px | none | Step 5: before you type, the first result is the story you already have open, so Enter goes nowhere new. Start the list with the one opened before it? |
| 1 | 2026-12-29 | fbdb371 | 99423171 eec0:1b5a 0b4c:5345 cc1d:8f96 e1af:eece 2f7c:dd82 c24b:97ab 2f2b:1132 storybook@2=227c | Step 5 only: nothing to fix; both "last opened" lists now start with the story opened before this one, so Enter goes somewhere new | none | none |
