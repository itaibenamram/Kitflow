# Where the schema is

Kitflow reads the project's schema from its code, writes it to `kit/map/schema.json`, and never connects to a database. For SQL files and Drizzle, one line in `kit/kit.brief.md` is all it takes:

```yaml
schema: { sql: db/migrations }            # a folder of migrations, or one file with the whole schema
schema: { drizzle: drizzle.config.ts }    # the project's Drizzle config
```

| Line | What the build does |
|---|---|
| `sql` | Reads the `.sql` files in name order (`V2` before `V10`), PostgreSQL, MySQL or SQLite, and ends with today's tables. Down migrations are left out. Tools that keep SQL migrations, Prisma Migrate among them, work with this line |
| `drizzle` | Runs the project's own `drizzle-kit export`, which prints today's schema as SQL, and reads that. No database is contacted, but the project's packages must be installed. Migration files aren't needed. The build watches the schema files and what they import. An address variable the config insists on gets a stand-in; another variable has to be set |
| `off` | Nothing to read; the build stops suggesting a line |

- The path is from the project's root, the folder the kit is in.
- **It stays true by itself.** `node kit/build.mjs` reads again whenever the files changed: the `.sql` files, or for Drizzle the config, the schema's files and what they import. When a read fails, the build says why and keeps the last good one. `validate.mjs`, for CI, writes nothing: it warns that the committed copy is behind.
- **Nothing is guessed.** A statement that changes a table and can't be read is printed as `not read` by every build, with its file and line.
- **A table's rules come with it:** keys and links of several columns, uniqueness (also among some rows only), checks, row-level security and its policies, triggers, and rights taken from a role. A trigger's body isn't read, only when it fires and what it runs. A plain index is no rule. Not read, and not listed either: rights given by `ALTER DEFAULT PRIVILEGES`, what `ON DELETE` does on a link of one column, and triggers inside a `mysqldump` file's `/*! … */` comments.
- **A comment right above a table names its story:** `-- story: check-out-on-one-page (J4.3)`, or `// story: …` in a Drizzle file. At the top of a SQL file, with an empty line under it, it counts for the whole file. A comment at the end of a column's line becomes its note.

Next, write the names the owner reads (Plain names and areas, below).

## An unusual project

Anything else gets one small script, `kit/schema.mjs`, and it wins over the line. The build runs it the same way: when the files it reads, or the script, changed. Write one for a document store, a save file, two sources, or links that no key declares. It can start from the ready-made reader:

```js
// kit/schema.mjs: the SQL files, and one link no key declares.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sources, writeSchema } from "./model.mjs";
import { readSql } from "./read-sql.mjs";

const kitDir = dirname(fileURLToPath(import.meta.url));
const from = [["db/migrations", ".sql"]];
const { tables, missed } = readSql(sources(kitDir, ...from[0]));
for (const m of missed) console.log(`${m.at}: not read: ${m.what}`);
writeSchema(kitDir, { from, tables, missed, links: [{ from: "products", to: "import_errors", how: "is read from the old file", why: "src/import.ts:12" }] });
```

`readDrizzle(kitDir, "drizzle.config.ts")` from `./read-drizzle.mjs` gives `{ from, tables, missed }` in the same way.

## What it writes

`writeSchema(kitDir, { from, areas, tables, links, missed })` from `kit/model.mjs` writes the file and notes what was read.

| Part | What it holds |
|---|---|
| `from` | `[[folder, ...endings]]`, the files that hold the schema, from the project's root. Also the way to read them: `sources(kitDir, folder, ...endings)` gives `[{ file, text }]` in name order |
| `tables` | `{ name, area, at, sql, columns, rules, by }`. `at` is `file:line`. A collection, a part of a save file, or a JSON record kept in a column counts as a table (`orders.meta`, `inventory[]`) |
| `columns` | `{ name, type, null, key, ref, default, rule, note }`. `key` is `primary` or `unique`; `ref` is `table.column`; `note` is the code's own comment |
| `by` | the stories that made or changed the table: `{ story, check, did: "created" or "changed", columns, at }`. `story` is a slug or a number, or null when the code doesn't say |
| `links` | links no key declares: `{ from, to, how, why }`, `from` drives `to`. `why` is the proof, a place in the code. A link without it stops the build |
| `areas` | optional: `{ id, name, about, icon }`. Better kept in `kit/src/model/<area>.md`, where the owner reads them |

Rules for a script:

- **Read what is there.** No made-up column, type or link. When something can't be read, leave it out and say so on the console.
- **End with today's schema.** No table that was dropped, and one that was rebuilt appears once.
- **Areas** come from what the project already has: a database schema, a folder or a name's first word. At most twelve.
- **Stories:** most projects name the story, check or decision in a comment or a file name. Read that; it answers where a table started.
- **Keep it short.** If the tool can print its own schema (`sqlite3 .schema`, for one), save that print in the repo and use the `sql` line. The build sees changes in the print, not in the source it came from, so make the print again when that changes.

## A document store, with no foreign keys

The types say what a document holds. The links are declared here, each with the line of code that joins the two.

```js
// kit/schema.mjs: reads the documents' types in src/db/types.ts.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sources, writeSchema } from "./model.mjs";

const kitDir = dirname(fileURLToPath(import.meta.url));
const from = [["src/db", ".ts"]];
const LINKS = [
  // [drives, is driven, how, the code that proves it]
  ["users", "notes", "writes", "insertNote("],
  ["notes", "shares", "is shared by", "shareNote("],
];
const files = sources(kitDir, ...from[0]);
const lineOf = (words) => {
  for (const { file, text } of files) { const i = text.indexOf(words); if (i >= 0) return `${file}:${text.slice(0, i).split("\n").length}`; }
  return "";
};

const tables = files.flatMap(({ file, text }) => [...text.matchAll(/\/\*\* collection: (\w+) \*\/\s*export type \w+ = \{([\s\S]*?)\n\};/g)].map((m) => ({
  name: m[1],
  kind: "collection",
  area: "notes",
  at: `${file}:${text.slice(0, m.index).split("\n").length}`,
  sql: m[0],
  columns: [...m[2].matchAll(/^\s*(\w+)(\?)?:\s*([^;]+);(?:\s*\/\/\s*(.*))?$/gm)].map((c) => ({ name: c[1], type: c[3].trim(), null: !!c[2], key: c[1] === "_id" ? "primary" : "", note: c[4] ?? "" })),
})));

writeSchema(kitDir, { from, tables, links: LINKS.map(([a, b, how, words]) => ({ from: a, to: b, how, why: lineOf(words) })) });
```

## A game's save file

A save is the game's data model: each part of it is a table, and a list is written with `[]`.

```js
// kit/schema.mjs: reads the @export variables of the save's resources in game/save/*.gd.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sources, writeSchema } from "./model.mjs";

const kitDir = dirname(fileURLToPath(import.meta.url));
const from = [["game/save", ".gd"]];
const parts = sources(kitDir, ...from[0]).map(({ file, text }) => ({ file, text, cls: text.match(/^class_name (\w+)/m)?.[1] ?? "" }));
const nameOf = (cls) => cls.replace(/^Save/, "").replace(/(?<=[a-z])(?=[A-Z])/g, "_").toLowerCase();
const links = [];

const tables = parts.filter((p) => p.cls).map(({ file, text, cls }) => ({
  name: nameOf(cls),
  area: "save",
  at: `${file}:1`,
  columns: [...text.matchAll(/^@export var (\w+)\s*:\s*([\w[\]]+)(?:\s*=\s*([^#\n]+))?(?:#\s*(.*))?$/gm)].map((m) => {
    const held = parts.find((p) => p.cls && m[2].includes(p.cls));
    if (held) links.push({ from: nameOf(cls), to: nameOf(held.cls), how: m[2].startsWith("Array") ? "holds many" : "holds one", why: `${file}:${text.slice(0, m.index).split("\n").length}` });
    return { name: m[1], type: m[2], null: null, default: m[3]?.trim() ?? "", note: m[4] ?? "" };
  }),
}));

writeSchema(kitDir, { from, tables, links });
```

## Plain names and areas

After the first read, propose the words the owner reads, in `kit/src/model/<area>.md`, one file for each area. Nothing here repeats the schema. The owner checks them once; from then on the build lists tables that came without a name.

```md
---
area: Orders
icon: copy
about: What someone bought, and what they sent back.
---

## order_items · Order items
One product in one order, with the price that was paid.
- quantity "How many"

## return_items · Returned items
What comes back in a return, and how many of it.
New in: send-something-back (J12.2)
- id uuid pk
- return_id uuid not null > returns
- order_item_id uuid not null > order_items
- quantity integer not null "How many" : above 0
- reason text not null "Why" : one of fit, damaged, changed mind, other
```

- `## real_name · Plain name`, then one line about it. `- column "Plain name"` renames a column where its own name made readable isn't enough.
- `New in: <story> (<check>)` or `Changed in: <story> (<check>)` starts what a story plans: one column a line, `name type`, then any of `pk`, `unique`, `null`, `not null`, `> table`, `default x`, `"Plain name"` and `: rule`. When the code has the table, the build puts built beside planned.
- `Planned: <why>` instead of `New in:` starts a table no story brings, such as one that comes with a move to another database: `Planned: comes with the move to Postgres`. Its columns and rules are written and compared the same way. Use it only when no story needs the table; a table a story needs is `New in:` that story.
- `Rule: unique (shop_id, slug) where deleted_at is null` says a rule about the whole table. Under `New in:`, `Changed in:` or `Planned:` it is planned, and once the table is built the build lists a `unique`, `primary key`, `foreign key (a, b) > table (a, b)` or `check` the code lacks. Any other words are kept as written, for a rule no key holds: `Rule: Never changes once it is signed`, `Rule: Only the billing module writes here`. The build can't check those.
- `Driven by: orders (hold), products (sell)` declares a link no key shows.
- `icon` is a name from `kit/icons.svg`. Color is given in turn; `color: 3` keeps one (1 to 8).
