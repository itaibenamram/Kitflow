---
flow: data-model-page
title: Explore the real schema, on its own page and inside the story that uses it
short: Data model
number: 13
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, contract, edge cases]
sources:
  - Itai (2026-12-28), "I should also have the system's/game's data model/schema as an explorable component. this makes the kit show the complete flow"
  - Itai (2026-12-28), "Currently, the agent needs to do a lot of verifications to ensure that the implementation is as the kit approved... but why?"
  - Itai's screenshot of a data model block an agent built by hand inside one story (a workflow picker, a table list, one table's keys, links and fields)
  - Itai on the first sketch (2026-12-28), "if I'm in a story - and I press a data model and it sends me back to the data model page, I lost where I was" and "the goal is to be technical here. see the schema, the type, the field name, etc."
  - Itai's second screenshot, the same block for another workflow, "we don't need to copy 1:1"; tables on the left, one table's keys, links and typed fields on the right, all inside the story
  - Sunup's migrations, run in order by a throwaway script; 64 tables with 470 columns, and from number 0022 on most migrations name the story they belong to
  - Itai on the second sketch (2026-12-28), "it's just not visually compelling ... there are 0 visual indications here, no color, it's very dead"
  - An independent review by Fable (2026-12-28), which also put the shared model first
  - Sunup's 27 stories with a data model, read by a throwaway script; 94 things drawn 152 times. 25 things are drawn in more than one story, and 23 of those are described differently from story to story
  - The same stories against Sunup's code; of 61 code names the stories give, 13 are nowhere in the code, 5 of them in stories marked shipped
depends_on: [flow-map-page, flow-connected-stories, flow-visual-story-page, flow-verified-checks]
stores_data: yes
epic: 62
issues: [63]
status: for approval
version: 1
---

## Story

As a product owner who reads schemas, I open a story, pick one of its screens and see the tables behind it: every column with its type, whether it can be null, its keys, its default and its rules. I follow a foreign key without leaving the story. On the Data model page I explore the whole schema the same way, and see which stories created or changed each table. As a coding agent, I plan a new table with the same fields, and once it is in the code the storybook shows the real one and what came out differently.

## Screens

Starts from: Storybook › a story › Data model

1. **Inside a story.** The story's Data model is a picture of what it did to the data: new tables with their columns, changed tables with the added columns in green, and used ones as small tiles, "5 new, 3 changed, 8 used as is". Lines are foreign keys; a dashed line is a link only the story draws. A table opens in a panel over the story: name, one line about it, file and line, then Columns with name, type, null, key, default and rule. (K13.1, K13.2)
2. **One screen and its columns.** Picking a step shows that screen with a numbered mark on each field, and a line from it to its column in the table beside it. Pointing at a field or a column lights up the pair. The step's checks stay with it. (K13.3)
3. **Following a key.** Pressing a foreign key opens that table in the same panel, with one press back to the table before. The story never moves. (K13.4)
4. **The whole schema.** "Data model" in the sidebar is a map: every table in its area, each area with its own color and icon, each table with one small bar per column. Pointing at a table lights up what it links to. Search finds a table or a column. Relations, stories and the SQL are tabs on the table. Coming from a story, "Back to Buy plans" returns to the same scroll, step and table; the browser's back does the same. (K13.5, K13.6)
5. **What a story did to the schema.** A table names the stories that created it, changed it or use it, "adds currency, price_native, fx_rate". Tables that no story mentions have their own filter. (K13.7)
6. **Before there is code.** A planned table has the same columns, types and keys, marked planned. Once the code has it, the real one takes its place and any difference shows on the column, "planned bigint, built integer". (K13.8)
7. **Phone.** One column of cards. The numbers tie a field to its column, with no lines, and a table opens as a sheet from the bottom. Each column is a row with its type at the end and its key and rule under it. (K13.9)

## Data model

- A **Table** has a name, an area, one line about it, and the file and line it comes from. A JSON record kept in a column counts as one, and says which column holds it.
- A **Column** has a name, a type, null or not, a key (primary, foreign, unique), a default, a rule, and a note from the code's own comment.
- A **Change** ties a table to the story that created or changed it, and lists the columns it added.
- A **Step** of a story names the tables behind its screen, and the columns it reads or fills in.

## Code hygiene

- Added: `core/assets/model.mjs` (checks the schema file, compares planned with built, renders the map, the story picture and the table panel), `core/references/schema-reader.md` with one worked reader for SQL migrations, `tests/model.test.mjs` (K13.1 to K13.8), a schema for the Relay example.
- Changed: `core/assets/build.mjs`, `core/assets/storybook.mjs` (the page, the sidebar row, back to where you were), `core/assets/story-page.mjs` (the block inside a story), `core/assets/erd.mjs` (a diagram's thing can name its table), `core/assets/validate.mjs`, `scripts/sync-core.mjs` (the new kit script), `story-anatomy.md`, story-interview, story-build and story-revise (name the tables, never redraw them), kit-build (writes the reader), `agents/story-reviewer.md`, `README.md`.
- Tests: `tests/smoke.test.mjs` opens a story and the page at 1280 and 390 wide, follows a key and comes back (K13.4, K13.6, K13.9).
- Migration: none. A kit with no schema file keeps its stories as they are. No new package in Kitflow, no server; the page opens offline.

## Modules

- **The look:** color says which area a table belongs to, the same on the map, in a story and on a screen's marks. It never stands alone: areas have a name and an icon, types a small mark, screen fields a number. Text stays in the kit's ink colors. Lines are measured from the page, so they follow any layout. Motion is off when the reader asks for less.
- **Key decisions:** the code owns the schema, so types and keys are read, never retyped. Kitflow doesn't learn every framework. The agent writes one small reader for the project (`kit/schema.mjs`), whether that is SQL migrations, Prisma, Drizzle or a Godot resource, and it writes one common file. The table panel is one component, the same in a story and on the page.
- **Contract:** the reader writes `kit/map/schema.json` (tables, columns, keys, rules, indexes, source line) with a fingerprint of the files it read; the build says when those files changed since. Planned tables are written in `kit/src/model/<area>.md`, one line a column, `price_native real null`. A step names what is behind it with `data-tables="investment_entries(date, units), step_plans"`. The build never connects to a database.
- **Which story changed what:** taken from the story's own list of tables, and from migrations that name a story.
- **What it leads to:** the same for the code behind a screen, so a step also opens its component's file; and comments that stick to a column or a screen instead of a spot on the page. Each is its own story.
- **Edge cases:** a table rebuilt under a temporary name (shown once, under its real name); a renamed column (planned and built both shown until the story is revised); a table over 40 columns (the panel scrolls, the story doesn't); a product with no database (saved files and JSON records are tables too); no reader yet (planned tables only, and the page says so).

## Left out

- Editing the schema in the browser.
- Writing migrations, types or app code from the model. The agent still writes them, from an approved plan that names exact columns.
- Rows from a real database.

## Assumed

- The picture of real tables takes the place of the hand-drawn diagram once a story names its tables; older stories keep their diagram.
- The page is on once a kit has a schema file or a planned table; there is no new setting.

## Open

- Who picks the areas and their colors? Proposed: the reader groups tables into areas, at most eight, and the kit hands out the colors in a fixed order, so an area never changes color.
- Should a shipped story fail the build when a planned column isn't in the code? Proposed: only under `proof: require`; otherwise the difference shows on the column.
- Who says which tables are behind a screen? Proposed: the agent, when it draws the step; the build checks that each table and column exists, planned or built.
