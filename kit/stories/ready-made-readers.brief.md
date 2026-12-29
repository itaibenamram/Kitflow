---
flow: ready-made-readers
title: Point Kitflow at your SQL files or Drizzle, and the data model stays true
short: Schema from a setting
number: 16
preset: blueprint
roles: [coding agent, product owner]
modules: [key decisions, contract, edge cases]
sources:
  - Itai (2026-12-29), "Skill wise, plug-in wise, add-ons, how do we provide agents the ability to build it? Maybe an integration with .sql files? Drizzle? Like reading the source sql files via a config? Problem would be schema changes..."
  - A trial on a made-up schema (2026-12-29) with Drizzle 0.31 and the 1.0 beta. The two store migrations in different folders and formats, but both print today's tables as SQL with `drizzle-kit export`, in about a second, with no database address set
  - The same trial; the worked SQL reader from story 13 read the migrations of both versions. It left the type of an enum column blank, and kept a named unique rule as a rule instead of a key
  - Itai (2026-12-29), on this brief, "I approve the merges and brief."
depends_on: [flow-data-model-page (K13.8, K13.12)]
stores_data: no
epic: 62
section: pages
issues: [70]
status: approved
prs: [73]
version: 1
---

## Story

As a coding agent, I write one line in the kit's settings that says where the schema is, and the build reads it from then on. I write no script for a project on SQL files or Drizzle, and nobody has to remember to read again after a change. As a product owner, I open the data model and it matches the code of that build, or it tells me why it can't.

## Screens

None of these steps shows a new screen. The data model page stays as it is.

1. **One line in the settings.** `schema: { sql: db/migrations }` or `schema: { drizzle: drizzle.config.ts }` in `kit/kit.brief.md`. The first build finds the tables and prints how many. When a kit has no line, the build looks for the two and proposes the line. (K16.1, K16.2)
2. **SQL files.** Migrations are read in order, or one file that holds the whole schema. Tables, types, keys, links, rules and enums come out as they are today, and each statement it could not read is listed with its file and line. (K16.3, K16.4)
3. **Drizzle.** The build asks the project's own Drizzle to print today's schema as SQL and reads that with the same reader. A table points to its line in the TypeScript file. No database is contacted. (K16.5, K16.6)
4. **The schema changes.** The build watches the SQL files, or the TypeScript files behind Drizzle. After a change it reads again and lists each column that differs from what the story planned. If it can't read, it says why and the last good version stays. (K16.7, K16.8)
5. **An unusual project.** Its own `kit/schema.mjs` still works and wins over the setting. It can also use the ready-made reader and add to it, such as links that no key declares. (K16.9)

The checks:

- K16.1 with one line in the settings and no script, the build draws the data model from SQL files or from Drizzle
- K16.2 a kit with neither the line nor a reader gets the line proposed when the project has SQL migrations or a Drizzle config, and nothing is read until it is added
- K16.3 the SQL reader gives today's tables from Postgres, MySQL and SQLite files: types, enums, keys, links, defaults and rules
- K16.4 every table statement that can't be read is listed with its file and line, and nothing is guessed
- K16.5 the same Drizzle schema gives the same tables on 0.31 and on 1.0
- K16.6 reading Drizzle works with no database address set, and each table names its line in the TypeScript file
- K16.7 a change in a watched file is read by the next build with no other command, and a column that differs from the plan is listed
- K16.8 when Drizzle isn't installed or its schema has an error, the build says so in one line and keeps the last good read
- K16.9 a project's own `kit/schema.mjs` wins over the setting, and can call the ready-made reader and add links

## Code hygiene

- Added: `core/assets/read-sql.mjs` (the worked SQL reader, now part of Kitflow, with enums, backticks and named keys), `core/assets/read-drizzle.mjs` (runs the project's Drizzle and hands the SQL on), `tests/readers.test.mjs`.
- Changed: `core/assets/model.mjs` (reads the setting, runs the right reader), `core/assets/validate.mjs` (checks the setting), `core/assets/build.mjs` (a failed read says so once), `core/assets/storybook.mjs` (the version), `scripts/sync-core.mjs` (copies the readers into each kit), `tests/made-up-shop.mjs` (uses the line), `core/references/schema-reader.md` (the setting first; a script only for the unusual), kit-build, story-build, kit-anatomy and kit-interview (write the line instead of a script), `README.md`.
- Removed: the long SQL example in `schema-reader.md`. The reader itself takes its place, so an agent reads and copies less.
- Tests: `tests/readers.test.mjs`. Drizzle's two printed outputs are saved as fixtures, so tests need no network.
- Migration: none. A project with its own `kit/schema.mjs` keeps working. No new package.

## Modules

- **Why Drizzle is read through its own tool:** reading the TypeScript as text breaks on helpers and imports, and the saved snapshots changed format in 1.0. The printed SQL is the same idea in both versions, and it needs no migration files.
- **What it costs:** printing runs the project's schema files, so its packages must be installed. Where they aren't, the last good read stays and the build says so.
- **Contract:** both readers write the same `kit/map/schema.json` as before. Pages, search and `ask.mjs` don't change.

## Left out

- A live database. Nothing connects to one.
- Prisma and other tools as settings of their own. A tool that keeps SQL migrations works with `sql:` already; one that doesn't still uses a script.
- Games, which stay as they are.

## Assumed

- The setting lives in `kit/kit.brief.md`, beside the kit's other settings.
- One source for each kit. A project with two uses its own script.
- Which story made a table comes from a comment above it, in the SQL or the TypeScript file, as today.

## Decided

- D-46 The build may run the project's own Drizzle to print the schema. It loads the project's schema files and contacts no database.
