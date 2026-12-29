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
section: map
issues: [29]
status: shipped
prs: [45]
screens_after: { story: same }
version: 1
---

## Story

As a product owner, I open a story and see what it builds on and what was built on top of it, each by name, with the checks or decisions it leans on. As a coding agent starting a story, I read one file that lists every story and every link, instead of opening thirty briefs. The build catches a link to a story, check or decision that doesn't exist, so the map never points at nothing.

## Screens

Starts from: Storybook › sidebar › Investments module › Follow shares and funds we're watching

1. **Builds on.** Under the story's facts: "Builds on See whether our money is on track", each name a link to that story. On a phone the names wrap and each is a full row's height to tap. (K5.1)
2. **Built on by.** The older story lists the ten stories that build on it, computed from their briefs, never written twice. A link Sunup writes as `flow-x (H8.6, D-53)` shows the cited IDs after the name, each opening its check or decision. (K5.2, K5.3)
3. **Other links in a brief.** `depends_on` stays the one way to say "builds on", written as it is today. A brief can add a `## Connects to` list for the rest: `changes`, `relates` or `conflicts`, the story, and a short why, shown on both stories. (K5.4)
4. **A conflict under Needs you.** An open `conflicts` link is one line under Needs you until a decision is cited on it. (K5.5)
5. **The build holds links to account.** In `## Connects to`, a story, check or decision that doesn't exist, or an unknown type, is a build error that names the brief and the line. In `depends_on` it is a warning, because older briefs name stories that were never written down; a story the checks or decisions registries name counts as known. (K5.6)
6. **map.md for agents.** The build writes `kit/map/map.md`: one line per story (number, name, status, one line of its story) and one line per link with its why. It says at the top that it is generated. (K5.7)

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

- Approved.

## Decided

- D-29 A link to a story that is only for approval, or only a brief, does not warn: planning ahead is the point.

## Changed while building

- Dropped the "no links and no epic" warning: with the tracker on an epic is required anyway, and with it off the build promises that flows need no epic (tracker tests). It could only ever contradict that.
- A story the checks or decisions registries name is known even without a brief or page here, so Relay's `flow-open-room (L1.13)` doesn't warn.

## Changed while drawing

- (after the story review) Step 3 split in two: the story page that shows the `## Connects to` links on its facts line (K5.4), then Home with the conflict under Needs you (K5.5). The terminal and map.md steps are a real run on Sunup.
- (after the story review) A story that names itself is an error under `## Connects to` and a warning in `depends_on`, like every other depends_on mistake.
- (added while drawing) Left out: adding `## Connects to` lists to Sunup's briefs; edge cases: the same story named twice is shown once with its cites joined, and a brief with no `## Connects to` changes nothing; Code hygiene: `scripts/sync-core.mjs`, the kit's facts line part (kit 1.4) and the story screen `story.v2.html`.

- The screens use Sunup's Watchlist story and the story it builds on, See whether our money matches the plan, because the storybook's story screen is drawn from the Watchlist. The cite example (D-53) moved to step 2, where Agents through MCP builds on that story.
- (added while drawing) A long list folds after five names into "N more", three on a phone, which opens the rest in place; ten names otherwise fill a phone screen.
- A conflict is settled by citing a decision on its link (`conflicts flow-x (D-61)`), which is how the build knows it is no longer open.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | 3cd310dd | Phone steps 1 to 3: the facts line sat 4 px from its panel edge; now 16 px, in line with the page card · Phone step 2: the D-53 cite opens a decision but was a 16 px target; it now gets a full row height like the names, and a wrapped name keeps tight lines · Phone steps 2 and 3: the page had lost its "Investments" heading that step 1 shows; added back | none | none |
