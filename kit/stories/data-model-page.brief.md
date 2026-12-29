---
flow: data-model-page
title: See what each piece of data is for, what drives it and what depends on it
short: Data model
number: 13
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, contract, moving old stories, edge cases]
sources:
  - Itai (2026-12-28), "I should also have the system's/game's data model/schema as an explorable component. this makes the kit show the complete flow"
  - Itai (2026-12-28), "Currently, the agent needs to do a lot of verifications to ensure that the implementation is as the kit approved... but why?"
  - Itai's screenshot of a data model block an agent built by hand inside one story (a workflow picker, a table list, one table's keys, links and fields)
  - Itai on the first sketch (2026-12-28), "if I'm in a story - and I press a data model and it sends me back to the data model page, I lost where I was" and "the goal is to be technical here. see the schema, the type, the field name, etc."
  - Itai's second screenshot, the same block for another workflow, "we don't need to copy 1:1"; tables on the left, one table's keys, links and typed fields on the right, all inside the story
  - Sunup's migrations, run in order by a throwaway script; 64 tables with 470 columns, and from number 0022 on most migrations name the story they belong to
  - Itai on the second sketch (2026-12-28), "it's just not visually compelling ... there are 0 visual indications here, no color, it's very dead"
  - Itai on the third sketch (2026-12-28), "how would it support 85 tables? 130 tables?", "even a none data person, understands the data. and that a data person - can deep dive into the data" and "flickers a lot when I move between fields"
  - Itai on the same sketch, "missed the point of the data model - hiearchy", "what drives what? what depends on what? what originated where? Why do I need this specific data model? what depends on it? ... storybooks knows all of it"
  - Sunup's keys, story diagrams and code, read by a throwaway script; 60 links between tables, each backed by a foreign key, a story or shared code. 49 of 69 tables lead back to the story that created them
  - An independent review by Fable (2026-12-28), which also put the shared model first
  - Sunup's 27 stories with a data model, read by a throwaway script; 94 things drawn 152 times. 25 things are drawn in more than one story, and 23 of those are described differently from story to story
  - The same stories against Sunup's code; of 61 code names the stories give, 13 are nowhere in the code, 5 of them in stories marked shipped
  - A trial in Sunup's own storybook (2026-12-28), all 36 stories built with the data model inside; 22 got their data picture, 14 name no table and stayed as they were. It showed that lines from fields to a table don't fit real screens, that a closed row near the bottom of a story is never seen, and that a page must not carry the whole model
  - Itai (2026-12-28), "add it to the brief in pr64. then draw the real story and screens for me to approve", on the list of use cases
  - Itai (2026-12-28), on leaving the rename and remove simulation and the schema picture in a PR for later, "I agree with your recommendation. don't plan it only for Sunup - this is a tool used to develop any web system/game"
  - Itai (2026-12-29), on the trial in Sunup, "it had some inconsistencies - but the idea is correct. I approve it. review rounds by opus 5.6"
  - Itai (2026-12-28) on the drawing, "I love the highlights of which data derives which components, we just need to ensure its toggleable" and "This needs to be agent natives. Meaning we want agents to want to use it more than users. So outputs by scripts, tools, reusable stuff"
depends_on: [flow-map-page, flow-connected-stories, flow-visual-story-page, flow-verified-checks]
stores_data: yes
epic: 62
issues: [63]
status: in development
prs: [64]
section: pages
icon: copy
screens_after: { storybook: 5, story: 4 }
version: 1
---

## Story

As a product owner, I see what the product knows, what drives what, and why each piece of data is there, in plain words and without reading a schema. For any table I see where it started, what drives it, and which tables, stories and screens depend on it, before I ask to change it. One switch shows the same thing as columns, types, keys, rules and SQL, and I never lose my place in the story. As a coding agent, I ask one short question and get what my story needs, see what a change would touch, draw fields already tied to their columns, and check my work against the plan.

## Screens

Starts from: Storybook › a story

The product drawn is made up: an online shop with 84 tables, and its story "Send something back and get the money".

1. **What data drives this story.** Right under the story's screens, never in a closed row: the tables it uses, read from left to right, each marked new, changed or used as is, with the counts. Your approval comes right after it. (K13.1)
2. **One screen and its fields.** Each step lists the fields its screen shows or fills in, beside the phone, and says which are only shown. A number on the row is the number on the screen, and pointing at one lights the other. The Data switch beside the screen numbers, always in view, or N, takes the marks off, so the screen is exactly the product's. (K13.3)
3. **Why a table is here.** A table opens in a panel over the story: where it started (the story, and the check that asked for it), what drives it, what depends on it (tables, stories and screens, listed). This is also the answer to "what breaks if I change it". Every name opens in the same panel, with one press back. (K13.4, K13.7)
4. **The whole product.** "Data model" in the sidebar starts with areas, not tables: a few cards in plain words, top down, with arrows to the areas they feed. The last row lists the tables no story explains. (K13.5)
5. **Inside an area.** Its tables read the same way, with the tables outside it that drive them. Pointing at a table follows its lines to the start and to the end. (K13.2)
6. **Find a table or a field.** The storybook's one search finds it by its plain or its real name and opens it over the page you are on. Going to another story and back returns to the same scroll, step and open table. (K13.6)
7. **Technical.** The same panel with columns, types, null, keys, defaults, rules, the SQL, where the code makes it, and what proves each link. A planned table shows its planned columns; once the code has it, built stands beside planned and any difference is marked; the simple view says that there is one. The switch is remembered and keeps your place. (K13.8, K13.13)
8. **An agent asks before it builds.** Not a screen: the commands that print one story's tables, and everything that depends on one table. (K13.10, K13.14, K13.16)
9. **An agent draws from the data, and checks it.** Not a screen: a step's fields as kit parts already tied to their columns, and the build, which checks plan against code and moves old stories over. A store with no foreign keys, a game with a save file and a product with no code get the same page. (K13.15, K13.11, K13.12)

Every screen has its phone version: one column in the same order, a table opens as a sheet from the bottom. (K13.9)

## Checks

- K13.1 a story shows the tables it uses right under its screens and above the approval, left to right by what drives what, each marked new, changed or used as is, with the three counts
- K13.2 pointing at a table lights its lines back to the start and on to the end, and moving between tables never blinks
- K13.3 a step lists the fields its screen shows or fills in, says which, and each row has the same number as its mark on the screen; one switch, or N, takes the marks off every screen and is remembered
- K13.4 a table opens in a panel over the page without moving it, and says where it started, what drives it and what depends on it; every name opens in the same panel, with one press back
- K13.5 the data model page starts with at most twelve areas, placed by what feeds what; an area with more than 30 tables shows the linked ones and folds the rest
- K13.6 the storybook's search finds a table or a field by its plain or real name and opens it over the current page; going to another story and back returns to the same scroll and the same open table
- K13.7 a table says which stories created, changed and use it, and the data model page lists the tables no story explains
- K13.8 a planned table shows planned columns and types; once built, planned and built types stand side by side and a column that came out different is marked
- K13.9 at 390px wide there is one column, a table opens as a sheet, every control is 44px tall and nothing scrolls sideways
- K13.10 `ask.mjs data` prints a story's tables with their columns, what is planned or changed and the names one link away, and nothing else
- K13.11 an old story gets its data picture with no change to its source; one where no table is found is built exactly as before, and the build lists both
- K13.12 the same page is drawn from a SQL schema, from a store with no foreign keys and from a game's save file; a product with none of them shows planned tables only
- K13.13 one switch turns every table on the page from plain words to columns, types, keys and rules, is remembered, and keeps the place
- K13.14 `ask.mjs table` prints everything that depends on a table: tables, stories and screens, the same lists as the panel
- K13.15 `ask.mjs fields` prints a step's fields as kit markup already tied to their columns, and the step's numbers and list come from it with nothing marked by hand
- K13.16 every answer only reads, puts the result first, stops at about 60 lines and says how many are left out, has the same content with `--json`, and answers an unknown name with the closest ones and exit 1

## Data model

- A **Table** has its real name, a plain name, an area, one line about it, and the file and line it comes from. A collection, a save file's section or a JSON record kept in a column counts as one.
- A **Column** has a name, a type, null or not, a key (primary, foreign, unique), a default, a rule, and a note from the code's own comment.
- A **Link** says that one table drives another, with its proof: a foreign key, a reference the reader declares, a story's diagram, or code that touches both. A link without proof stops the build.
- An **Area** has a plain name, one sentence and an icon. Its place on the page comes from the links, never from the writer.
- A **Change** ties a table to the story that created or changed it, and lists the columns it added.
- A **Step** of a story names the tables behind its screen, and the columns it reads or fills in.

## Code hygiene

- Added: `core/assets/model.mjs` (reads the schema file, finds a story's tables, compares planned with built), `core/assets/model-page.mjs` (draws the chain, the panel and the page), `core/references/schema-reader.md` (how an agent writes the project's reader, with three worked ones: SQL migrations, a store with no foreign keys, a save file), `tests/model.test.mjs`, `tests/made-up-shop.mjs` (a made-up shop that runs the reference's own readers; the Relay example has no code to read, so it keeps its hand-drawn diagram).
- Changed: `core/assets/build.mjs`, `core/assets/ask.mjs` (three more verbs), `core/assets/search.mjs` (tables and fields), `core/assets/storybook.mjs` (the page, the sidebar row, search entries, back to where you were), `core/assets/story-page.mjs` (the block under the strip, the list in each step), `core/assets/validate.mjs`, `scripts/sync-core.mjs`, `story-anatomy.md`, the story skills (run the commands in place of reading migrations, name the tables, never redraw them), kit-build (writes the reader), `agents/story-reviewer.md`, `README.md`.
- Kept as it is: `core/assets/erd.mjs`. A story with a hand-drawn diagram keeps it until its tables are found.
- Tests: `tests/model.test.mjs` (K13.1, K13.3 to K13.5, K13.7, K13.8, K13.10 to K13.16) and `tests/smoke.test.mjs` at 1280 and 390 wide (K13.2, K13.6, K13.9).
- Migration: none. No new package, no server; the pages open offline.

## Modules

- **Why the storybook can answer this:** stories already name their tables, migrations cite the check or decision they were written for, and the code shows who reads and writes. The build joins the three.
- **Any product:** Kitflow doesn't learn databases. The agent writes one small reader for the project, `kit/schema.mjs`, and it writes one common file, whether the source is SQL migrations, Prisma, Drizzle, a document store or a Godot save. Where there are no foreign keys, the reader declares the references. Nothing connects to a live database.
- **Any size:** pages grow with areas, not tables. Areas come from the reader (schemas, folders or name prefixes), at most twelve, and a long area folds the tables nothing depends on.
- **The look:** color says which area a table belongs to and nothing else, and the area's icon always stands with it. Text stays in the kit's ink. No motion when the reader asks for less.
- **Page weight:** a story page carries only its own tables. The rest is one file next to the pages, `kit/data-model.js`, that every page shares. In the trial each page carried everything and Buy plans went from 314 to 577 KB.
- **Contract:** the reader writes `kit/map/schema.json` (tables, columns, keys, rules, references, source line) with a fingerprint of the files it read; the build runs the reader again when those files or the reader changed, and keeps the last good read when it fails. `validate.mjs`, for CI, only warns. Planned tables are written in `kit/src/model/<area>.md`, one line a column, `quantity integer not null`. A step names what is behind it with `data-tables`, and a field on a screen with `data-col="return_items.quantity"`.
- **Search:** the page has no search box of its own. It hands the storybook's search a list of entries, each with a real name, a plain name, a kind (table or field), an area, and the table to open. A story's own tables come first while you read it.
- **Agents first:** the pages and the commands read one model, so they can't disagree. `node kit/ask.mjs data <story>`, `table <name>` and `fields <story> <step>`; checking stays in the build. It only reads. The result comes first, about 60 lines at most (`--all` shows the rest), the last line names the next useful command when there is one, and `--json` gives the same content. Each module brings its own verbs and `ask.mjs` only hands on to them. In the trial, Buy plans' 16 tables print as 7 KB, where Sunup's migrations are 97 KB.
- **Drawing from the data:** A step's line in the brief says which columns it shows and fills in, each with its label and an example value, and `fields` turns that into kit parts with `data-col` already on them. The agent places them; the numbers and the list follow. Marks were the biggest part done by hand in the trial (86 of them for one story).
- **Moving old stories:** the build does the first part alone: it finds a story's tables from migrations that name the story and from real table names in its text. An agent does the second part when a story is next changed: adds the tables the build missed and marks the fields on its screens. The owner checks the areas and plain names once per product. A story nobody touches keeps its page and its hand-drawn diagram; nothing fails. In the trial 21 stories got their picture with no edit, and the build found 56 of 105 tables that could be checked by hand.
- **Edge cases:** a table rebuilt under a temporary name (shown once, under its real name); a renamed column (planned and built both shown until the story is revised); a table over 40 columns (the panel scrolls, the page doesn't); two tables that drive each other (drawn once, with an arrow at both ends); no reader yet (planned tables only, and the page says so).

## Left out

- Later: trying a rename or a removal and seeing what it would hit; the schema change of a pull request as a picture with the story that asked for it.
- Later: which files of code read or write a table. The approved drawing had them; left out of this version on 2026-12-29 as the coordinator's pick, not Itai's decision, because finding them is unreliable across languages. A later story can bring them back.
- Later: how data moves and who writes it; private fields and who can see them; a column's history; cleaning up tables with no story and no use.
- Lines from a field on a screen to its column. Real screens are too tall for them; the numbers do the job.
- Made-up example rows. Someone would have to keep them true.
- Running queries, showing real rows, editing the schema in the browser, and writing migrations from the model.

## Assumed

- The picture of real tables takes the place of the hand-drawn diagram once a story's tables are found.
- The page is on once a kit has a schema file or a planned table; there is no new setting.
- A table with no plain name shows its real name made readable, `order_items` as "Order items".

## Decided

- D-38: One command for all of Kitflow, `node kit/ask.mjs` and a verb; each module brings its own
- D-39: The agent proposes plain names, one-line sentences and areas once, the owner checks them once, and the build lists tables added since with no name
- D-40: A planned column that isn't in the code, or came out different, never fails the build; it shows on the column and in the build's list
- D-41: Games get only the written example of a save file's reader, since the game bundle is frozen

## Open

None.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-28 | fbdb371 | a58f39ec 0ec7:7f53 054d:4bbe 8b24:e1ae be99:ef54 d7a7:8ff6 7c00:24d2 bc62:c152 9999:ac3e e047:fe77 storybook@3=a5c2 | Steps 1, 3, 6, 7, 8: each table says used as is, new or changed, and a key names the area colors · Steps 1, 2, 5, 6: "new", "planned" and "created here" are in ink, not the accent that looked like Payments · Steps 1, 5, 6 phone: tables step in by what drives what · Phone: counts on one line under the title and switch · S4 top bar: status and "12 of 31" wrapped · Step 6 phone: tables shone through the dimmed page, and the way back was hidden · Steps 3, 5, 7, 8: lists were cut off · Steps 7, 8: real names in mono, plain names in text · Step 2: the lit field fills its outline · Step 5: "Discounts used" was cut, now "Discounts" | none | none |
| 1 | 2026-12-28 | fbdb371 | edbfcf12 0ec7:7f53 054d:faf7 8b24:e1ae be99:ef54 d7a7:8ff6 7c00:24d2 bc62:f9c7 5c93:40fa 28d5:8ff8 storybook@3=a5c2 | Step 8: `data` lists the columns of all nine tables (four were names only) and ends on the table this story changes · Step 8: `table` names each linked column, who created or changed it, and all 7 files · Step 8: the long answer, the wrong name and `--json` are shown · Step 9: old stories are 30, not 31, and named in each group · Step 9: a store with no foreign keys is shown · Step 9: `fields` says how many are shown and filled in · Step 2 phone: the last line was cut off | none | Step 9: `fields` prints labels and sample values, but a step's line in the brief holds only columns. Write them on that line too? · Step 2: the switch sits below the screen, so on a phone the marks and the switch are rarely in view together. Keep it there? |
| 1 | 2026-12-29 | fbdb371 | ee034a97 0ec7:16fb 054d:59fc 8b24:4e5f be99:ef54 d7a7:8ff6 7c00:24d2 bc62:cb50 5c93:89fe 28d5:8ff8 storybook@3=a5c2 | S6 steps 1, 2 (and 5, 6 through the same class): new, planned and changed were black badges, now bold words as on the built page · Step 1 phone: each table says what drives it and its role on one line, and the color key comes after the tables, as built · Step 3: "added a column" in the Simple view is now "added 1 field" · Step 7: the notice and a heading were both "In the code"; the notice now says that 2 columns came out different · Dark: area colors were nearly grey, now readable as colors · Small text on a tinted table was under 4.5:1 · story@4: phone switch is 44px tall, a starting point says so, the pager has arrows and Open on its own · storybook@5: same Kitflow version as story@4 | none | Simple view of a built table: should it also say that something came out different from what you approved? |
