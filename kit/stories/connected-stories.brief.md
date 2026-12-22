---
flow: connected-stories
title: See which stories each story builds on, and which build on it
short: Connected stories
number: 5
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, data and contract, edge cases, file layout and gates]
sources:
  - Itai (2026-12-20): "stories that build upon each other, gets connected"
  - Plan PR 26, docs/context-map/plan.md, step 1
  - assets/storybook.mjs fill(): "Depends on" never shows, because briefs write flow-x and the lookup uses x
  - Sunup: 34 of 35 briefs have depends_on, 12 cite checks or decisions, e.g. flow-household-members (H8.6, H8.7, H8.9)
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 28
issues: [29]
status: for approval
version: 1
---

## Story

As a product owner, I open a story and see what it builds on and what was built on top of it, each by name, with the checks or decisions it leans on. As a coding agent starting a story, I read one file that lists every story and every link, instead of opening thirty briefs. The build catches a link to a story, check or decision that doesn't exist, so the map never points at nothing.

## Screens

Starts from: Storybook › a story (Sunup › Sort a movement yourself)

1. **Connections line.** Under the story's facts: "Builds on Follow every shekel · Category settings · Household members · Agents through MCP", each a link to that story. On a phone the names wrap and each is tall enough to tap. A story Sunup lists as `flow-x (H8.6, D-53)` shows the cited IDs as chips that open the check or decision. (K5.1, K5.2)
2. **Built on by.** The same line on the older story lists the stories that build on it, computed from their briefs, never written twice. (K5.3)
3. **Other links in a brief.** `depends_on` stays the one way to say "builds on", written as it is today. A brief can add a `## Connects to` list for the rest: `changes`, `relates` or `conflicts`, the story, and a short why. An open `conflicts` link is one line under Needs you until a decision settles it. (K5.4, K5.5)
4. **The build holds links to account.** In `## Connects to`, a story, check or decision that doesn't exist, or an unknown type, is a build error that names the brief and the line. In `depends_on` it is a warning, because older briefs name stories that were never written down (this repo's Relay example does). A story with no links and no epic is a warning. (K5.6)
5. **map.md for agents.** The build writes `kit/map/map.md`: one line per story (number, name, status, one line of its story) and one line per link with its why. It says at the top that it is generated. (K5.7)

## Data model

- A **Story** has many **Links**; each Link is written once, in the brief it starts from.
- A **Link** has a type (`depends_on`, shown as "Builds on"; `changes`; `relates`; `conflicts`), a target story, an optional why, and zero or more cited checks or decisions.
- "Built on by" is the reverse of a Link, computed by the build.

## Code hygiene

- Added: `core/assets/map.mjs` (parse links from briefs, resolve them, reverse them, write `map.md`), `tests/map.test.mjs` (K5.1-K5.7; a fixture with Sunup's six depends_on shapes).
- Changed: `core/assets/storybook.mjs` (Connections line replaces the dead "Depends on", Needs you conflict line), `core/assets/validate.mjs` (calls `map.mjs` for the checks), `core/assets/build.mjs` (writes `map/map.md`), story-interview skills (web and game: the `## Connects to` list), story-revise (keeps links across versions), `README.md`. Synced into both plugins by `scripts/sync-core.mjs`.
- `map.mjs` names no engine; the engine-names test from the three.js plan covers it.
- Migration: none. Every existing `depends_on` reads as is; the web-output fixture changes only by the Connections line.

## Modules

- **Key decisions:** links live only in the brief they start from; the reverse is computed. `depends_on` is the only word for "builds on": two words for one idea would be used at random. The other links are a list in the body, which the owner can read on the brief's page and which needs no change to the frontmatter parser (it reads one line per key).
- **Contract:** a line under `## Connects to` is `- <type> <flow-slug> [(<ID>, <ID>)][: why]`. `depends_on` is split on the commas outside brackets.
- **Edge cases:** a cited name that isn't an ID, like `(Reader role)`, is kept as the why, not an error; a story that depends on itself is an error; a link to a brief with no screens yet is fine.

## Left out

- The map page (story 6), cards and ideas (story 8).
- The agent that proposes links (story 7).

## Open

- Should a link to a story that is only "for approval" warn? Proposed: no, planning ahead is the point.
