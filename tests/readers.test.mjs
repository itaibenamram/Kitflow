// The ready-made schema readers (story 16): SQL files and Drizzle, set by one line in kit.brief.md.
// drizzle-kit isn't installed for the tests: a stand-in prints what the real one printed for tests/fixtures/drizzle
// (0.31.11 and 1.0.0-beta.22), so nothing here needs the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { project, put, read, reader, run, setting, shop, story } from "./made-up-shop.mjs";
import { readSql } from "../core/assets/read-sql.mjs";

const made = [];
const keep = (dir) => { made.push(dir); return dir; };
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const build = (dir, { ok = true } = {}) => { const b = run(dir, "build.mjs"); assert.equal(b.status, ok ? 0 : 1, b.out); return b.out; };
const schema = (dir) => Object.fromEntries(JSON.parse(read(dir, "kit/map/schema.json")).tables.map((t) => [t.name, t]));
const sql = (...files) => { const r = readSql(files.map((text, i) => (typeof text === "string" ? { file: `db/${i + 1}.sql`, text } : text))); return { ...r, t: Object.fromEntries(r.tables.map((t) => [t.name, t])) }; };
// name type null key ref default rule, one line a column
const cols = (t) => t.columns.map((c) => [c.name, c.type, c.null ? "null" : "not null", c.key && `key ${c.key}`, c.ref && `> ${c.ref}`, c.default && `default ${c.default}`, c.rule && `: ${c.rule}`].filter(Boolean).join(" "));

const printed = (v) => readFileSync(new URL(`./fixtures/drizzle/export-${v}.sql`, import.meta.url), "utf8");
const DRIZZLE = `import { check, index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { stamps } from "../lib/stamps";
export const reason = pgEnum("reason", ["fit", "damaged"]);
// Who buys.
// story: one (J1.1)
export const customers = pgTable("customers", {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
});
// export const orders = pgTable("orders", {});
export const orders = pgTable("orders", {
  id: uuid().primaryKey(),
  customerId: uuid("customer_id").notNull().references(() => customers.id), // who bought
  total: integer().notNull().default(0), // in cents
  why: reason(),
  ...stamps,
}, (t) => [check("positive", sql\`\${t.total} >= 0\`), index("by_customer").on(t.customerId)]);
`;
// A project on Drizzle. print: what the stand-in says, or the script it is.
function drizzle({ print = printed("0.31"), script = 'process.stdout.write(require("node:fs").readFileSync(__dirname + "/printed.sql", "utf8"));' } = {}) {
  const dir = keep(project());
  put(dir, "package.json", "{}");
  put(dir, "drizzle.config.ts", 'import { defineConfig } from "drizzle-kit";\nexport default defineConfig({ dialect: "postgresql", schema: "./src/schema.ts", dbCredentials: { url: process.env.DATABASE_URL! } });\n');
  put(dir, "src/schema.ts", DRIZZLE);
  put(dir, "lib/stamps.ts", 'import { timestamp } from "drizzle-orm/pg-core";\nexport const stamps = { at: timestamp({ withTimezone: true }).defaultNow() };\n');
  put(dir, "node_modules/drizzle-kit/package.json", '{ "bin": { "drizzle-kit": "./bin.cjs" } }');
  put(dir, "node_modules/drizzle-kit/printed.sql", print);
  put(dir, "node_modules/drizzle-kit/bin.cjs", `require("node:fs").appendFileSync(__dirname + "/log", process.argv.slice(2).join(" ") + " " + process.env.DATABASE_URL + "\\n");\n${script}\n`);
  setting(dir, "{ drizzle: drizzle.config.ts }");
  story(dir, "one", { number: 1, title: "One", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" });
  return dir;
}

test("one line in the settings and no script draws the data model, from SQL files or from Drizzle (K16.1)", () => {
  const dir = keep(shop());
  assert.ok(!existsSync(join(dir, "kit/schema.mjs")));
  assert.match(build(dir), /7 tables read from db\/migrations, written to kit\/map\/schema\.json/);
  assert.match(read(dir, "kit/index.html"), /href="#data"/);
  // One file with the whole schema works the same.
  put(dir, "db/all.sql", ["0001_shop.sql", "0002_gift.sql"].map((f) => read(dir, `db/migrations/${f}`)).join("\n"));
  setting(dir, "{ sql: ./db/all.sql }");
  assert.match(build(dir), /how the schema is read changed, so the data model was read again:\n7 tables read from db\/all\.sql/);

  const dz = drizzle();
  assert.match(build(dz), /2 tables read from drizzle\.config\.ts, src\/schema\.ts, lib\/stamps\.ts/);
  assert.match(read(dz, "kit/index.html"), /href="#data"/);
});

test("a kit with neither a line nor a script is told the line to write, and nothing is read until it is there (K16.2)", () => {
  const dir = keep(shop());
  setting(dir, "");
  rmSync(join(dir, "kit/src/model"), { recursive: true });
  const bare = () => run(dir, "build.mjs").out;
  assert.match(bare(), /note {2}this project has a schema: write "schema: \{ sql: db\/migrations \}" in kit\.brief\.md/);
  assert.ok(!existsSync(join(dir, "kit/map/schema.json")));
  put(dir, "app/drizzle.config.ts", "export default {};\n");
  assert.match(bare(), /write "schema: \{ drizzle: app\/drizzle\.config\.ts \}"/);
  setting(dir, "off");
  assert.doesNotMatch(bare(), /this project has a schema/);
  assert.doesNotMatch(build(keep((() => { const p = project(); story(p, "one", { number: 1, title: "One", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" }); return p; })())), /has a schema/, "a project without one hears nothing");

  for (const [line, says] of [["{ mongo: x }", /schema needs one of/], ["{ sql: db/nowhere }", /there is no db\/nowhere in the project/], ["{ sql: ../other }", /must be a path inside the project/], ["db/migrations", /schema needs one of/]]) {
    setting(dir, line);
    const out = bare();
    assert.match(out, says);
    assert.match(out, /ERROR kit\.brief\.md/);
  }
});

test("the SQL reader gives today's tables from PostgreSQL, MySQL and SQLite (K16.3)", () => {
  const pg = sql(`-- story: whole (J1.1)

CREATE SCHEMA auth;
CREATE TYPE mood AS ENUM ('sad', 'ok');
ALTER TYPE mood ADD VALUE 'happy' AFTER 'ok';
CREATE TABLE auth.users (id uuid default gen_random_uuid() constraint users_pk primary key, n numeric(10,2)[] default '{}'::numeric[], i int generated by default as identity, m mood not null default 'ok');
CREATE TABLE IF NOT EXISTS public.orders (id uuid, u uuid references auth.users on delete set null, a int check (a > 0), b int, key text, c varchar(20) collate "C" not null default 'x;y', check (a < b), primary key (id, u));
CREATE TABLE notes (id bigserial primary key, order_id uuid, order_u uuid, other int, foreign key (order_id, order_u) references orders (id, u));
DO $$ BEGIN
 ALTER TABLE "orders" ADD CONSTRAINT "orders_b_un" UNIQUE ("b");
EXCEPTION WHEN duplicate_object THEN null; END $$;
CREATE FUNCTION f() RETURNS trigger AS $body$ BEGIN CREATE TABLE nope (id int); RETURN new; END $body$ LANGUAGE plpgsql;
ALTER TABLE orders DROP CONSTRAINT orders_u_fkey, ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY orders ALTER COLUMN a TYPE bigint USING a::bigint, ALTER a SET NOT NULL;
CREATE UNIQUE INDEX CONCURRENTLY nx ON notes USING btree (other);
ALTER TABLE auth.users ADD COLUMN boss uuid REFERENCES auth.users(id);
ALTER TABLE auth.users RENAME TO people;
COMMENT ON COLUMN public.orders.a IS 'how many';
CREATE TABLE parts (day date) PARTITION BY RANGE (day);
CREATE TABLE parts_1 PARTITION OF parts FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');`);
  assert.deepEqual(pg.missed, []);
  assert.deepEqual(Object.keys(pg.t).sort(), ["auth.people", "notes", "orders", "parts"]);
  assert.deepEqual(cols(pg.t["auth.people"]), ["id uuid not null key primary default gen_random_uuid()", "n numeric(10,2)[] null default '{}'::numeric[]", "i int not null default counts up", "m mood not null default 'ok' : one of sad, ok, happy", "boss uuid null > auth.people.id"]);
  assert.deepEqual(cols(pg.t.orders), ["id uuid not null key primary", "u uuid not null key primary", "a bigint not null : a > 0", "b int null key unique", "key text null", "c varchar(20) not null default 'x;y'"]);
  assert.deepEqual(pg.t.orders.rules, ["check (a < b)", "primary key (id, u)"]);
  assert.equal(pg.t.orders.columns[2].note, "how many");
  assert.deepEqual(cols(pg.t.notes), ["id bigserial not null key primary", "order_id uuid null > orders.id", "order_u uuid null > orders.u", "other int null key unique"]);
  assert.deepEqual([pg.t.parts.by[0].story, pg.t.parts.by[0].check, pg.t.parts.at], ["whole", "J1.1", "db/1.sql:19"]);

  const my = sql(
    { file: "db/V2__more.sql", text: "ALTER TABLE `orders` MODIFY COLUMN `total` decimal(10,2) NOT NULL, ADD COLUMN gift text NULL COMMENT 'it\\'s a gift' AFTER id, ADD CONSTRAINT fk1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;" },
    { file: "db/V10__names.sql", text: "ALTER TABLE orders DROP FOREIGN KEY fk1;\nRENAME TABLE users TO people;\nALTER TABLE orders ADD FOREIGN KEY (user_id) REFERENCES people(id), CHANGE total amount decimal(12,2) default 1;" },
    { file: "db/V1__start.sql", text: "CREATE TABLE IF NOT EXISTS `users` (\n `id` bigint unsigned NOT NULL AUTO_INCREMENT, -- the id\n `email` varchar(20) CHARACTER SET utf8 COLLATE utf8_bin DEFAULT NULL,\n -- when\n `at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n PRIMARY KEY (`id`),\n UNIQUE KEY `uk` (`email`),\n KEY `ix` (`at`)\n) ENGINE=InnoDB COMMENT='People';\nCREATE TABLE orders (id int primary key, user_id bigint, total int, state enum('new','paid') not null default 'new');" },
  );
  assert.deepEqual(my.missed, []);
  assert.deepEqual(cols(my.t.people), ["id bigint unsigned not null key primary default counts up", "email varchar(20) null key unique", "at datetime null default CURRENT_TIMESTAMP"]);
  assert.deepEqual([my.t.people.about, ...my.t.people.columns.map((c) => c.note)], ["People", "the id", "", "when"]);
  assert.deepEqual(cols(my.t.orders), ["id int not null key primary", "user_id bigint null > people.id", "amount decimal(12,2) null default 1", "state enum not null default 'new' : one of new, paid", "gift text null"]);
  assert.equal(my.t.orders.columns.at(-1).note, "it's a gift");

  const lite = sql(
    'CREATE TABLE "User" ("id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, "email" TEXT NOT NULL, name);\nCREATE TABLE "Post" ("id" INTEGER NOT NULL PRIMARY KEY, "authorId" INTEGER NOT NULL, CONSTRAINT "x" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE);\nCREATE UNIQUE INDEX "e" ON "User"("email");\nCREATE TRIGGER t AFTER INSERT ON "User" BEGIN UPDATE "User" SET name=\'a;b\'; DELETE FROM "Post"; END;',
    'PRAGMA foreign_keys=OFF;\nCREATE TABLE "new_Post" ("id" INTEGER NOT NULL PRIMARY KEY, "authorId" INTEGER, "title" TEXT NOT NULL DEFAULT \'\', CONSTRAINT "x" FOREIGN KEY ("authorId") REFERENCES "User" ("id"));\nINSERT INTO "new_Post" ("id") SELECT "id" FROM "Post";\nDROP TABLE "Post";\nALTER TABLE "new_Post" RENAME TO "Post";',
  );
  assert.deepEqual(lite.missed, []);
  assert.deepEqual(cols(lite.t.User), ["id INTEGER not null key primary default counts up", "email TEXT not null key unique", "name null"]);
  assert.deepEqual(cols(lite.t.Post), ["id INTEGER not null key primary", "authorId INTEGER null > User.id", "title TEXT not null default ''"]);

  // The undo half of a migration is no part of today.
  const undo = sql({ file: "db/1.up.sql", text: "CREATE TABLE a (id int);" }, { file: "db/1.down.sql", text: "DROP TABLE a;" }, { file: "db/2.sql", text: "-- +goose Up\nCREATE TABLE b (id int);\n-- +goose Down\nDROP TABLE b;\n" }, { file: "db/3.sql", text: "-- migrate:up\nCREATE TABLE c (id int);\n-- migrate:down\nDROP TABLE c;\n" });
  assert.deepEqual(Object.keys(undo.t), ["a", "b", "c"]);
});

test("a statement that changes a table and can't be read is listed with its file and line, and nothing is guessed (K16.4)", () => {
  const r = sql("CREATE TABLE a (id int);\n\nCREATE TABLE b AS SELECT * FROM a;\nALTER TABLE a FROBNICATE;\nALTER TABLE gone ADD x int;\nDO $$ BEGIN\n  EXECUTE 'CREATE TABLE made (id int)';\nEND $$;\nCREATE VIRTUAL TABLE s USING fts5(x);\nINSERT INTO a VALUES (1);\nCREATE VIEW v AS SELECT 1;");
  assert.deepEqual(r.missed.map((m) => m.at), ["db/1.sql:3", "db/1.sql:4", "db/1.sql:5", "db/1.sql:7", "db/1.sql:9"]);
  assert.match(r.missed[1].what, /alter table a FROBNICATE/);
  assert.deepEqual(Object.keys(r.t), ["a"]);
  const dir = keep(shop());
  put(dir, "db/migrations/0005.sql", "CREATE TABLE b AS SELECT * FROM orders;\n");
  assert.match(build(dir), /db\/migrations\/0005\.sql:1: not read: CREATE TABLE b AS SELECT \* FROM orders \(its columns come from a query\)/);
});

test("the same Drizzle schema gives the same tables on 0.31 and on 1.0 (K16.5)", () => {
  const [a, b] = ["0.31", "1.0"].map((v) => { const dir = drizzle({ print: printed(v) }); build(dir); return schema(dir); });
  const plain = (s) => Object.values(s).map((t) => ({ name: t.name, at: t.at, by: t.by, rules: t.rules, columns: t.columns }));
  assert.notEqual(printed("0.31"), printed("1.0"));
  assert.deepEqual(plain(a), plain(b));
  assert.deepEqual(cols(a.orders), ["id uuid not null key primary", "customer_id uuid not null > customers.id", "total integer not null default 0 : total >= 0", "why reason null : one of fit, damaged", "at timestamp with time zone null default now()"]);
});

test("Drizzle is read with no database address set, and each table names its line in the TypeScript file (K16.6)", () => {
  const dir = drizzle(), had = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try { build(dir); } finally { if (had !== undefined) process.env.DATABASE_URL = had; }
  assert.equal(read(dir, "node_modules/drizzle-kit/log"), "export --config=drizzle.config.ts postgres://nobody@localhost:1/none\n", "it only prints, and an address that leads nowhere stands in");
  const t = schema(dir);
  assert.equal(t.customers.at, "src/schema.ts:7");
  assert.equal(t.orders.at, "src/schema.ts:12", "not the line kept as a comment");
  assert.deepEqual([t.customers.by[0].story, t.customers.by[0].check], ["one", "J1.1"]);
  assert.deepEqual(t.orders.columns.map((c) => c.note), ["", "who bought", "in cents", "", ""]);
});

test("a change in a watched file is read by the next build, and a column that differs from the plan is listed (K16.7)", () => {
  const dir = keep(shop({ built: true }));
  build(dir);
  put(dir, "db/migrations/0004.sql", "ALTER TABLE return_items ALTER COLUMN reason TYPE integer;\n");
  const out = build(dir);
  assert.match(out, /db\/migrations changed, so the data model was read again/);
  assert.match(out, /differs {2}return_items\.reason: planned text, built integer/);

  const dz = drizzle(), log = () => read(dz, "node_modules/drizzle-kit/log").trim().split("\n").length;
  build(dz); build(dz);
  assert.equal(log(), 1, "nothing changed, nothing asked");
  put(dz, "lib/stamps.ts", `${read(dz, "lib/stamps.ts")}// touched\n`);
  put(dz, "node_modules/drizzle-kit/printed.sql", `${printed("0.31")}\nCREATE TABLE "returns" ("id" uuid PRIMARY KEY);\n`);
  assert.match(build(dz), /lib\/stamps\.ts changed, so the data model was read again:\n3 tables/, "a file the schema imports counts too");
  // A schema line worked out by code: every script of the project is watched.
  put(dz, "drizzle.config.ts", "export default { schema: paths() };\n");
  build(dz);
  put(dz, "src/deep/more.ts", "export {};\n");
  assert.match(build(dz), /changed, so the data model was read again/);
  assert.doesNotMatch(build(dz), /read again/, "the kit's own files don't count");
});

test("when Drizzle isn't installed or its schema has an error, the build says so in one line and keeps the last read (K16.8)", () => {
  const dir = drizzle();
  build(dir);
  const last = read(dir, "kit/map/schema.json");
  put(dir, "src/schema.ts", `${DRIZZLE}throw new Error("bad thing");\n`);
  // 0.31 prints the error and still ends well.
  put(dir, "node_modules/drizzle-kit/bin.cjs", 'console.error("Error: bad thing in schema\\n    at <anonymous> (" + process.cwd() + "/src/schema.ts:21:7)\\n    at x (" + __dirname + "/bin.cjs:1:1)");');
  const out = build(dir, { ok: false });
  assert.match(out, /ERROR the data model still shows the last read: drizzle-kit export: bad thing in schema \(src\/schema\.ts:21\)\n/);
  assert.doesNotMatch(out, /changed since the data model was read/, "one line is enough");
  assert.equal(read(dir, "kit/map/schema.json"), last);

  rmSync(join(dir, "node_modules"), { recursive: true });
  assert.match(build(dir), /warn {2}the data model still shows the last read: drizzle-kit isn't installed here/, "a checkout without packages still builds");
  assert.match(run(dir, "validate.mjs").out, /warn.*changed since the data model was read/);
  rmSync(join(dir, "kit/map/schema.json"));
  assert.match(build(dir, { ok: false }), /ERROR the data model was not read: drizzle-kit isn't installed here/);
});

test("a project's own kit/schema.mjs wins over the line, and can start from the ready-made reader (K16.9)", () => {
  const dir = keep(shop());
  put(dir, "src/import.ts", "// reads the old file\n");
  put(dir, "kit/schema.mjs", reader("An unusual project"));
  setting(dir, "{ sql: db/nowhere }");
  build(dir);
  const { tables, links } = JSON.parse(read(dir, "kit/map/schema.json"));
  assert.equal(tables.length, 7);
  assert.deepEqual(links, [{ from: "products", to: "import_errors", how: "is read from the old file", why: "src/import.ts:12" }]);
  assert.match(run(dir, "ask.mjs", "table", "import_errors").stdout, /driven by +products \(is read from the old file\)/);
});
