# The schema reader

Kitflow doesn't know databases. Each project has one small script, `kit/schema.mjs`, that reads the schema from the code and writes `kit/map/schema.json`. An agent writes it once. After that `node kit/build.mjs` runs it by itself whenever the files it reads, or the reader, changed since the last time, so nobody has to remember. When the reader fails, the build says why and keeps the last good read. `validate.mjs`, for CI, only reads: it warns that the committed copy is behind.

The reader never connects to a database and never runs the app. It reads files.

## What it writes

`writeSchema(kitDir, { from, areas, tables, links })` from `kit/model.mjs` writes the file and notes what was read.

| Part | What it holds |
|---|---|
| `from` | `[[folder, ...endings]]`, the files that hold the schema, from the project's root. Also the way to read them: `sources(kitDir, folder, ...endings)` gives `[{ file, text }]` in name order |
| `tables` | `{ name, area, at, sql, columns, rules, by }`. `at` is `file:line`. A collection, a part of a save file, or a JSON record kept in a column counts as a table (`orders.meta`, `inventory[]`) |
| `columns` | `{ name, type, null, key, ref, default, rule, note }`. `key` is `primary` or `unique`; `ref` is `table.column`; `note` is the code's own comment |
| `by` | the stories that made or changed the table: `{ story, check, did: "created" or "changed", columns, at }`. `story` is a slug or a number, or null when the code doesn't say |
| `links` | links no key declares: `{ from, to, how, why }`, `from` drives `to`. `why` is the proof, a place in the code. A link without it stops the build |
| `areas` | optional: `{ id, name, about, icon }`. Better kept in `kit/src/model/<area>.md`, where the owner reads them |

Rules for a reader:

- **Read what is there.** No made-up column, type or link. When something can't be read, leave it out and say so on the console.
- **End with today's schema.** Migrations run in order: an added column joins its table, a dropped table goes, a table rebuilt under a temporary name appears once, under its real name.
- **Areas** come from what the project already has: a database schema, a folder or a name's first word. At most twelve.
- **Stories:** most projects name the story, check or decision in a comment or a file name. Read that; it answers where a table started.
- **Keep it short.** If the tool can print its own schema (`prisma`, `drizzle-kit`, `sqlite3 .schema`), save that print in the repo and read it. The build sees changes in the print, not in the source it came from, so make the print again when that changes.

## SQL migrations

A comment above a statement names the story: `-- story: check-out-on-one-page (J4.3)`. A comment on a column's line becomes its note. Whatever an `ALTER TABLE` says that the reader doesn't know is printed as `not read`; add it.

```js
// kit/schema.mjs: reads db/migrations/*.sql in order.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sources, writeSchema } from "./model.mjs";

const kitDir = dirname(fileURLToPath(import.meta.url));
const from = [["db/migrations", ".sql"]];
const AREA = { customer: "customers", address: "customers", product: "catalog", payment: "payments", refund: "payments", stock: "delivery", parcel: "delivery" };
const areaOf = (name) => AREA[Object.keys(AREA).find((k) => name.startsWith(k))] ?? "orders";
const tables = new Map();
const dropped = new Map(); // who made a table that was dropped, for one that is rebuilt and takes its name back

const NAME = String.raw`(?:"?\w+"?\.)?"?(\w+)"?`; // public.orders is orders
const find = (text, re) => text.match(new RegExp(re.replace("NAME", () => NAME), "i"));

// What stands between the commas, each with its comment. A comment after the comma belongs to the line it is on.
function parts(text) {
  const out = [{ sql: "", note: "" }];
  let depth = 0;
  for (const m of text.matchAll(/--([^\n]*)|'(?:[^']|'')*'|[\s\S]/g)) {
    const now = out.at(-1);
    if (m[1] !== undefined) { const its = now.sql.trim() || /\n/.test(now.sql) || out.length === 1 ? now : out.at(-2); its.note = `${its.note} ${m[1].trim()}`.trim(); continue; }
    if (m[0] === "(") depth++;
    if (m[0] === ")") depth--;
    if (m[0] === "," && !depth) out.push({ sql: "", note: "" }); else now.sql += m[0];
  }
  return out.map((p) => ({ ...p, sql: p.sql.trim() })).filter((p) => p.sql);
}

const RULE = /^(primary|foreign|unique|check|constraint|exclude)\b/i;
function column({ sql, note }) {
  const [, name, rest] = sql.match(/^"?(\w+)"?\s*([\s\S]*)$/);
  const ref = find(rest, String.raw`references\s+NAME\s*(?:\("?(\w+)"?\))?`);
  return {
    name,
    type: rest.match(/^(?!(?:not|null|primary|unique|default|references|check|constraint)\b)[a-z]\w*(?: precision| varying| with(?:out)? time zone)?(?:\s*\([^)]*\))?(?:\[\])?/i)?.[0] ?? "",
    null: !/not null|primary key/i.test(rest),
    key: /primary key/i.test(rest) ? "primary" : /\bunique\b/i.test(rest) ? "unique" : "",
    ref: ref ? `${ref[1]}.${ref[2] ?? "id"}` : "",
    default: rest.match(/default\s+('[^']*'|\w+(?:\(\))?)/i)?.[1] ?? "",
    rule: rest.match(/check\s*\((.+)\)/is)?.[1] ?? "",
    note,
  };
}
// A rule on its own line: a key of one column belongs to that column.
function rule(t, sql) {
  const key = find(sql, String.raw`foreign key\s*\("?(\w+)"?\)\s*references\s+NAME\s*(?:\("?(\w+)"?\))?`);
  const one = sql.match(/primary key\s*\("?(\w+)"?\)/i);
  const c = t.columns.find((x) => x.name === (key ?? one)?.[1]);
  if (c && key) c.ref = `${key[2]}.${key[3] ?? "id"}`;
  else if (c) Object.assign(c, { key: "primary", null: false });
  else t.rules.push(sql);
}

for (const { file, text } of sources(kitDir, ...from[0])) {
  // One statement at a time, with the comments right above it.
  for (const m of text.matchAll(/((?:^--.*\n)*)^[ \t]*((?:create|alter|drop)\s+table(?:'[^']*'|--.*|[^;])*);/gim)) {
    const at = `${file}:${text.slice(0, m.index + m[1].length).split("\n").length}`;
    const said = m[1].match(/story:\s*([\w-]+)(?:\s+\((\S+)\))?/i);
    const by = (did, columns) => ({ story: said?.[1] ?? null, check: said?.[2] ?? "", did, columns, at });
    const sql = m[2];
    const [head, name] = find(sql, String.raw`^\w+\s+table\s+(?:if (?:not )?exists\s+)?(?:only\s+)?NAME`);
    if (/^create/i.test(sql)) {
      const t = { name, area: areaOf(name), at, sql: `${sql};`, columns: [], rules: [], by: [by("created", [])] };
      const lines = parts(sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")")));
      t.columns = lines.filter((l) => !RULE.test(l.sql)).map(column);
      for (const l of lines) if (RULE.test(l.sql)) rule(t, l.sql);
      tables.set(name, t);
      continue;
    }
    const t = tables.get(name);
    if (!t) { console.log(`${at}: ${name} isn't created before this`); continue; }
    if (/^drop/i.test(sql)) { dropped.set(name, t); tables.delete(name); continue; }
    const touched = [];
    let renamed = false;
    for (const { sql: one, note } of parts(sql.slice(head.length))) {
      const c = t.columns.find((x) => x.name === one.match(/^(?:drop|alter|rename)\s+(?:column\s+)?(?:if exists\s+)?"?(\w+)/i)?.[1]);
      const to = one.match(/\bto\s+"?(\w+)"?$/i)?.[1], added = one.match(/^add\s+(?:column\s+)?(?:if not exists\s+)?([\s\S]+)$/i)?.[1];
      if (/^rename to\b/i.test(one)) {
        const old = dropped.get(to), news = t.columns.map((x) => x.name).filter((x) => !old?.columns.some((y) => y.name === x));
        tables.delete(name);
        tables.set(to, { ...t, name: to, area: areaOf(to), by: old ? [...old.by, { ...t.by[0], did: "changed", columns: news }] : t.by });
        renamed = true;
      } else if (added && RULE.test(added)) rule(t, added);
      else if (added) { t.columns.push(column({ sql: added, note })); touched.push(t.columns.at(-1).name); }
      else if (c && /^drop/i.test(one)) t.columns.splice(t.columns.indexOf(c), 1);
      else if (c && /^rename/i.test(one) && to) { c.name = to; touched.push(to); }
      else if (c && /\b(set|drop) not null$/i.test(one)) c.null = /drop not null$/i.test(one);
      else if (c && /\bdrop default$/i.test(one)) c.default = "";
      else if (c && /\bset default\b/i.test(one)) c.default = one.match(/set default\s+([\s\S]+)$/i)[1];
      else if (c && /\btype\b/i.test(one)) c.type = one.match(/\btype\s+([\s\S]+?)(?:\s+using\b[\s\S]*)?$/i)[1];
      else console.log(`${at}: not read: alter table ${name} ${one.split("\n")[0]}`);
    }
    if (!renamed) { t.by.push(by("changed", touched)); t.sql += `\n\n${sql};`; }
  }
}

writeSchema(kitDir, { from, tables: [...tables.values()] });
```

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

After the first run, propose the words the owner reads, in `kit/src/model/<area>.md`, one file for each area. Nothing here repeats the schema. The owner checks them once; from then on the build lists tables that came without a name.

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
- `Driven by: orders (hold), products (sell)` declares a link no key shows.
- `icon` is a name from `kit/icons.svg`. Color is given in turn; `color: 3` keeps one (1 to 8).
