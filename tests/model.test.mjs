// The data model (story 13): from a schema, plans and stories to the picture in a story, the panel, the page and ask.
// The readers under test are the ones core/references/schema-reader.md shows, run as an agent would copy them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { put, project, read, reader, run, setting, shop, story } from "./made-up-shop.mjs";
import { place } from "../core/assets/model-page.mjs";

const made = [];
const keep = (dir) => { made.push(dir); return dir; };
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

function build(dir, { read: reads = true, ok = true } = {}) {
  if (reads && existsSync(join(dir, "kit/schema.mjs"))) { const s = run(dir, "schema.mjs"); assert.equal(s.status, 0, s.out); }
  const b = run(dir, "build.mjs");
  assert.equal(b.status, ok ? 0 : 1, b.out);
  return b.out;
}
const model = (dir) => { const js = read(dir, "kit/data-model.js"); return JSON.parse(js.slice(js.indexOf("{"), js.lastIndexOf("}") + 1)); };
const ask = (dir, ...a) => { const r = run(dir, "ask.mjs", ...a); return { ...r, lines: r.stdout.trimEnd().split("\n") }; };
const block = (html) => html.match(/<section class="kd kd-story"[\s\S]*?<\/section>/)?.[0] ?? "";

const planned = keep(shop()), plannedOut = build(planned);
const built = keep(shop({ built: true })), builtOut = build(built);
const page = read(planned, "kit/flow-send-something-back.html");
const NEW = "send-something-back";

test("a story shows its tables under the screens and above the approval, from what drives to what is driven (K13.1)", () => {
  const html = block(page);
  assert.ok(html, "the story has its data");
  const strip = page.search(/<\w+ class="sp-strip/);
  assert.ok(strip > 0 && strip < page.indexOf(html) && page.indexOf(html) < page.search(/class="step"/), "between the strip of screens and the full ones");
  assert.ok(page.indexOf(html) < page.indexOf('id="open"'), "it stands above the approval");
  assert.match(html, /<b>3<\/b> new[\s\S]*<b>1<\/b> changed[\s\S]*<b>3<\/b> used as is/);
  const left = Object.fromEntries([...html.matchAll(/data-n="(\w+)"[^>]*style="[^"]*left:([\d.]+)%/g)].map((m) => [m[1], Number(m[2])]));
  assert.ok(left.orders < left.order_items && left.order_items < left.return_items && left.return_items < left.stock_moves, JSON.stringify(left));
  assert.match(html, /data-n="refunds"[\s\S]*?<b>new<\/b>/);
  assert.match(html, /data-n="stock_moves"[\s\S]*?1 field added/);
  assert.match(html, /data-n="orders"[\s\S]*?used as is/);
});

test("a line that passes a column gets a lane of its own, and two tables that drive each other share one line", () => {
  const names = ["a", "b", "c", "d"], links = [["a", "b"], ["b", "c"], ["a", "c"], ["c", "d"], ["d", "c"]].map(([from, to]) => ({ from, to }));
  const p = place(names, links, { size: 1, lane: 0.1, gap: 0.07 });
  assert.ok(p.layer.get("a") < p.layer.get("b") && p.layer.get("b") < p.layer.get("c"));
  assert.equal(p.edges.filter((e) => new Set([e.a, e.b, "c", "d"]).size === 2).length, 1);
  assert.ok(p.edges.some((e) => e.two));
  const long = p.edges.find((e) => e.a === "a" && e.b === "c");
  assert.equal(long.via.length, p.layer.get("c") - 1, "a place in every layer it passes");
  for (const v of long.via) assert.ok(Math.abs(p.pos.get(v) - p.pos.get("b")) >= 0.5, "nothing passes behind b");
  const wide = place(["hub", ..."abcdefghijk"], [..."abcdefghijk"].map((to) => ({ from: "hub", to })), { most: 4 });
  assert.ok(wide.layers.every((c) => c.length <= 4), "a wide layer goes on in the next");
});

test("a step lists the fields it shows or fills in, numbered as on the screen, with one switch (K13.3)", () => {
  const list = page.split('class="kd kd-screen"').slice(1);
  const two = list.find((x) => x.includes('data-kd-row="1"'));
  const rows = [...two.matchAll(/data-kd-row="(\d)"><span>([^<]*)<\/span><span class="say">([^<]*)<\/span><span class="mono">([^<]*)/g)].map((m) => m.slice(1).join("|"));
  assert.deepEqual(rows.sort(), ["1|You bought|shown|quantity", "2|Each|shown|price", "3|How many come back|filled in|quantity", "4|Why|filled in|reason", "5|Money back to|filled in|payment_id", "6|You get back|filled in|amount"]);
  for (const [n, col] of [[1, "order_items.quantity"], [6, "refunds.amount"]]) assert.match(page, new RegExp(`data-col="${col}" data-kd-n="${n}"`));
  assert.equal(page.match(/<button[^>]*data-kd-marks/g)?.length ?? page.match(/<button[^>]*class="[^"]*kd-tog/g)?.length, 1);
  assert.doesNotMatch(read(planned, "kit/flow-size-guide.html"), /<button[^>]*class="[^"]*kd-tog/);
});

test("a table knows where it started, what drives it and what depends on it (K13.4)", () => {
  const t = model(planned).tables.return_items;
  assert.equal(t.origin.story, NEW);
  assert.equal(t.origin.check, "J12.2");
  assert.deepEqual(t.up.map((l) => l.t).sort(), ["order_items", "returns"]);
  assert.deepEqual(t.down.map((l) => l.t), ["stock_moves"]);
  assert.ok(t.paths.every((p) => p.at(-1) === "return_items" && !model(planned).tables[p[0]].up.length), "each way starts at a starting point");
  assert.deepEqual(t.screens.map((s) => [s.num, s.title]), [["2", "Say how many and why"]], "a step is called by its caption, not by a heading or a number on its screen");
});

test("a table says who created, changed and uses it, and the page lists what no story explains (K13.7)", () => {
  const { tables } = model(built);
  assert.deepEqual(tables.orders.stories.map((s) => `${s.slug}:${s.role}`), ["check-out-on-one-page:new", "add-a-gift-message:changed", `${NEW}:as is`]);
  assert.deepEqual(tables.orders.stories[1].columns, ["gift_message"]);
  assert.match(read(planned, "kit/index.html"), /1 table no story explains[\s\S]{0,400}import_errors/);
  assert.ok(!Object.keys(tables).some((n) => /_new$/.test(n)), "a table rebuilt under another name shows once");
});

// Many areas and one long one, from a schema file as a reader would write it.
function large() {
  const dir = keep(project());
  const t = (name, area, ref) => ({ name, area, at: "db/schema.sql:1", columns: [{ name: "id", type: "uuid", key: "primary" }, ...(ref ? [{ name: "of", type: "uuid", ref }] : [])] });
  const tables = [t("hub", "a1")];
  for (let i = 1; i <= 40; i++) tables.push(t(`big_${i}`, "a1", i <= 12 ? "hub" : ""));
  for (let a = 2; a <= 15; a++) tables.push(t(`t${a}_x`, `a${a}`, "hub"), t(`t${a}_y`, `a${a}`, `t${a}_x`));
  put(dir, "kit/map/schema.json", JSON.stringify({ from: [], areas: [], links: [], tables }));
  story(dir, "one", { number: 1, title: "One", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" });
  return { dir, out: build(dir, { read: false }) };
}
test("the page has at most twelve areas, placed by what feeds what, and a long area folds its unlinked tables (K13.5)", () => {
  const { dir, out } = large();
  const html = read(dir, "kit/index.html"), first = html.match(/data-kd-view=""[\s\S]*?data-kd-view="/)[0];
  const cards = new Set([...first.matchAll(/class="kd-area[^>]*data-n="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(cards.size, 12);
  assert.match(out, /15 areas and shows at most 12/);
  const top = Object.fromEntries([...first.matchAll(/data-n="([^"]+)"[^>]*style="[^"]*top:(\d+)px/g)].map((m) => [m[1], Number(m[2])]));
  assert.ok(Object.entries(top).every(([n, y]) => (n === "a1" ? y === 0 : y > 0)), JSON.stringify(top));
  const area = html.match(/data-kd-view="a1"[\s\S]*?(?=<div class="kd kd-view"|<\/main>|$)/)[0];
  assert.match(area, /28 more with no link to another table/);
  assert.match(area, /data-kd-more/);
});

test("Technical shows columns, types, keys and rules, and Simple the plain words (K13.13)", () => {
  const t = model(planned).tables.return_items;
  const q = t.columns.find((c) => c.name === "quantity");
  assert.equal(q.label, "How many");
  assert.equal(q.type, "integer");
  assert.equal(q.rule, "above 0");
  assert.equal(model(planned).tables.order_items.columns.find((c) => c.name === "order_id").ref, "orders.id");
  assert.match(model(planned).tables.customers.sql, /CREATE TABLE customers/);
  assert.match(block(page), /Returned items[\s\S]*return_items/);
});

test("a planned table shows its plan, and once it is built every column that came out different is marked (K13.8)", () => {
  assert.equal(model(planned).tables.return_items.built, false);
  assert.match(plannedOut, /and 3 planned/);
  const cols = Object.fromEntries(model(built).tables.return_items.columns.map((c) => [c.name, c]));
  assert.equal(cols.quantity.planned, "integer");
  assert.equal(cols.quantity.type, "smallint");
  assert.equal(cols.quantity.differs, "planned integer, built smallint");
  assert.equal(cols.received_at.differs, "built, not planned");
  assert.equal(cols.reason.differs, undefined);
  assert.match(builtOut, /differs {2}return_items\.quantity: planned integer, built smallint/);
  assert.match(builtOut, /\bvalid\b/, "a difference is no error");

  const dir = keep(shop({ built: true }));
  put(dir, "db/migrations/0003_returns.sql", read(dir, "db/migrations/0003_returns.sql").replace("order_item_id uuid NOT NULL REFERENCES order_items(id)", "order_item_id uuid"));
  const out = build(dir);
  assert.match(out, /differs {2}return_items\.order_item_id: planned not null, built null; planned to point to order_items, built without a key/);
  assert.deepEqual(model(dir).tables.return_items.up.find((l) => l.t === "order_items").proof, ["planned foreign key"], "a plan never passes for a key in the code");
  assert.match(model(dir).tables.return_items.columns.find((c) => c.name === "reason").rule, /^planned rule: one of fit/);

  // The later of two plans for a column counts.
  put(dir, "kit/src/model/orders.md", read(dir, "kit/src/model/orders.md").replace("## import_errors", "Changed in: add-a-gift-message (J5.1)\n- quantity smallint\n\n## import_errors"));
  assert.doesNotMatch(build(dir), /return_items\.quantity: planned/);
});

test("a story plans rules for a whole table, and one the code lacks is listed", () => {
  const plan = (dir) => put(dir, "kit/src/model/orders.md", read(dir, "kit/src/model/orders.md")
    .replace("- id uuid pk\n- return_id", "Rule: unique (return_id, order_item_id) where received_at is null\nRule: unique (id)\nRule: Never changes once the money is back\n- received_at timestamptz\n- id uuid pk\n- return_id")
    .replace("## import_errors · Import errors\n", "## import_errors · Import errors\nRule: Only the import writes here\n"));
  const early = keep(shop());
  plan(early);
  assert.doesNotMatch(build(early), /differs|has no column/);
  assert.deepEqual(model(early).tables.return_items.told.map((r) => [r.text, !!r.planned]), [["unique (return_id, order_item_id) where received_at is null", true], ["unique (id)", true], ["Never changes once the money is back", false]]);
  assert.match(ask(early, "data", NEW).stdout, /rules: unique \(return_id, order_item_id\) where received_at is null \(planned\)/);
  assert.match(ask(early, "table", "import_errors").stdout, /rules +Only the import writes here/);

  const dir = keep(shop({ built: true }));
  plan(dir);
  assert.match(build(dir), /differs {2}return_items: unique \(return_id, order_item_id\) where received_at is null is planned, not built/, "a difference is listed and nothing fails");
  put(dir, "db/migrations/0004_once.sql", "CREATE UNIQUE INDEX once ON return_items (return_id, order_item_id) WHERE (received_at IS NULL);\nCREATE UNIQUE INDEX own ON return_items (id);\n");
  assert.doesNotMatch(build(dir), /differs {2}return_items: /);
  put(dir, "kit/src/model/orders.md", read(dir, "kit/src/model/orders.md").replace("Rule: unique (id)", "Rule: unique (idd)"));
  assert.match(build(dir), /return_items has no column idd, which its rule names/);
});

test("a table no story brings is planned with its reason, and held against the code once it is built", () => {
  const plan = "\n## audit_rows · Audit rows\nWho changed what.\nPlanned: comes with the move to Postgres.\n- id uuid pk\n- order_id uuid not null > orders\n- said text not null\nRule: unique (order_id, said)\n";
  const dir = keep(shop());
  put(dir, "kit/src/model/orders.md", read(dir, "kit/src/model/orders.md") + plan);
  assert.match(build(dir), /and 4 planned/);
  const t = model(dir).tables.audit_rows;
  assert.deepEqual([t.built, t.origin, t.why, t.stories], [false, null, "comes with the move to Postgres", []]);
  assert.deepEqual(t.up.map((l) => l.t), ["orders"]);
  assert.deepEqual(t.told, [{ text: "unique (order_id, said)", planned: true }]);
  assert.match(read(dir, "kit/index.html"), /1 table no story explains/, "it has its reason, so it isn't listed as unexplained");
  assert.match(ask(dir, "table", "audit_rows").stdout, /started by +no story: comes with the move to Postgres/);

  put(dir, "db/migrations/0009_audit.sql", "CREATE TABLE audit_rows (id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), extra text);\n");
  const out = build(dir);
  assert.match(out, /differs {2}audit_rows\.said: planned text, not built/);
  assert.match(out, /differs {2}audit_rows\.extra: built, not planned/);
  assert.match(out, /differs {2}audit_rows: unique \(order_id, said\) is planned, not built/);

  put(dir, "kit/src/model/orders.md", read(dir, "kit/src/model/orders.md").replace("Planned: comes with the move to Postgres.", "Planned:"));
  assert.match(build(dir, { ok: false }), /orders\.md:\d+: say why it is planned/);
});

test("the SQL reader ends with today's schema, keeps who made a rebuilt table, and says what it can't read", () => {
  const dir = keep(shop());
  put(dir, "db/migrations/0004_more.sql", `-- story: size-guide
CREATE TABLE public.sizes (id int primary key, product_id uuid, "label" text default 'a, b', FOREIGN KEY (product_id) REFERENCES public.products(id));
ALTER TABLE sizes RENAME COLUMN label TO title, ADD COLUMN cm numeric(5, 1) NOT NULL, ALTER COLUMN title SET NOT NULL;
ALTER TABLE sizes DROP COLUMN cm;
ALTER TABLE sizes FROBNICATE;

-- story: add-a-gift-message
CREATE TABLE sizes_new (id int primary key, product_id uuid references products(id), title text not null, note text);
DROP TABLE sizes;
ALTER TABLE sizes_new RENAME TO sizes;
`);
  assert.match(build(dir), /0004_more\.sql:5: not read: alter table sizes FROBNICATE/);
  const { tables } = model(dir), t = tables.sizes;
  assert.ok(!tables.public && !tables.sizes_new);
  assert.deepEqual(t.columns.map((c) => c.name), ["id", "product_id", "title", "note"]);
  assert.deepEqual(t.up.map((l) => l.t), ["products"]);
  assert.equal(t.origin.story, "size-guide");
  assert.deepEqual(t.stories.map((x) => [x.slug, x.role, x.columns]), [["size-guide", "new", []], ["add-a-gift-message", "changed", ["note"]]]);
});

test("a file's name is no table, and a heading or a field line that can't be read is said", () => {
  const dir = keep(shop());
  put(dir, "kit/src/flow-size-guide.html", read(dir, "kit/src/flow-size-guide.html").replace("A table of sizes.", "In <code>orders.ts</code>."));
  put(dir, "kit/src/model/catalog.md", `${read(dir, "kit/src/model/catalog.md")}\n## later - Later things\n- x int\n`);
  put(dir, `kit/stories/${NEW}.brief.md`, read(dir, `kit/stories/${NEW}.brief.md`).replace("Shows: ", 'Shows: orders "x", '));
  const out = build(dir, { ok: false });
  assert.match(out, /built as before: size-guide/);
  assert.match(out, /ERROR src\/model\/catalog\.md:\d+: "## later - Later things" is no table heading/);
  assert.match(out, /step 2 of the brief: "orders "x"" names no column/);
});

test("an old story gets its picture with no edit, and one that names no table is built as before (K13.11)", () => {
  assert.match(plannedOut, /3 stories with nothing marked by hand, none edited/);
  assert.match(plannedOut, /2 show their data: check-out-on-one-page, add-a-gift-message/);
  assert.match(plannedOut, /1 built as before: size-guide/);
  assert.equal(block(read(planned, "kit/flow-size-guide.html")), "");
  assert.ok(block(read(planned, "kit/flow-add-a-gift-message.html")));
  assert.doesNotMatch(read(planned, "kit/flow-add-a-gift-message.html"), /class="erd-wrap/, "the real tables stand in for the hand-drawn ones");
  // Without a schema and without plans the kit is what it was.
  const dir = keep(shop());
  setting(dir, "off");
  rmSync(join(dir, "kit/src/model"), { recursive: true });
  const src = read(dir, `kit/src/flow-${NEW}.html`).replace(/ data-(col|tables)="[^"]*"/g, "");
  put(dir, `kit/src/flow-${NEW}.html`, src);
  put(dir, `kit/stories/${NEW}.brief.md`, read(dir, `kit/stories/${NEW}.brief.md`).replace(/^ {3}(Shows|Fills in):.*\n/gm, "").replace("stores_data: yes", "stores_data: no"));
  const out = build(dir, { read: false });
  assert.doesNotMatch(out, /data model:/);
  assert.ok(!existsSync(join(dir, "kit/data-model.js")));
  assert.match(read(dir, "kit/flow-add-a-gift-message.html"), /class="erd-wrap/);
  assert.doesNotMatch(read(dir, "kit/index.html"), /href="#data"/);
});

test("an old story whose code word is one letter off a table is listed for a look, and nothing fails", () => {
  const dir = keep(shop());
  put(dir, "kit/src/flow-size-guide.html", read(dir, "kit/src/flow-size-guide.html").replace("A table of sizes.", "Read from <code>product</code>."));
  const out = build(dir);
  assert.match(out, /1 need a look: size-guide/);
  assert.match(out, /size-guide: product is neither planned nor built\. Did you mean products\?/);
});

test("a name that is neither planned nor built stops an open story, says the closest, and only warns in an old one", () => {
  const dir = keep(shop());
  put(dir, `kit/src/flow-${NEW}.html`, read(dir, `kit/src/flow-${NEW}.html`).replace('data-tables="orders, order_items"', 'data-tables="orders, order_item"'));
  put(dir, "kit/src/flow-size-guide.html", read(dir, "kit/src/flow-size-guide.html").replace('<section class="step"', '<section class="step" data-tables="product"'));
  const out = build(dir, { ok: false });
  assert.match(out, /ERROR.*order_item is neither planned nor built\. Did you mean order_items\?/);
  assert.match(out, /warn.*product is neither planned nor built\. Did you mean products\?/);
  assert.doesNotMatch(out, /ERROR.*product is/);
});

test("the build reads the schema again when its files or the reader changed, and keeps the last read when that fails", () => {
  const dir = keep(shop());
  const first = build(dir, { read: false });
  assert.match(first, /7 tables read from db\/migrations/, "the first build reads by itself");
  assert.doesNotMatch(build(dir, { read: false }), /read again|tables read/, "nothing changed, nothing read");
  put(dir, "db/migrations/0009_more.sql", "CREATE TABLE extra (id uuid PRIMARY KEY);\n");
  assert.match(run(dir, "validate.mjs").out, /warn.*db\/migrations changed since the data model was read: run node kit\/build\.mjs/, "the check for CI writes nothing");
  assert.equal(ask(dir, "table", "orders").lines.at(-1), "Next: node kit/build.mjs, then ask again: db/migrations changed since this was read");
  const again = build(dir, { read: false });
  assert.match(again, /db\/migrations changed, so the data model was read again:\n8 tables read/);
  assert.doesNotMatch(again, /changed since/);
  assert.ok(model(dir).tables.extra);

  const script = reader("An unusual project").replace(/, links: \[[^\]]*\]/, ""), last = read(dir, "kit/map/schema.json");
  put(dir, "kit/schema.mjs", script);
  assert.match(build(dir, { read: false }), /kit\/schema\.mjs changed, so the data model was read again/);
  const kept = read(dir, "kit/map/schema.json");
  assert.deepEqual(JSON.parse(kept).tables, JSON.parse(last).tables);

  put(dir, "kit/schema.mjs", `throw new Error("cannot read line 3");\n`);
  assert.match(build(dir, { read: false, ok: false }), /ERROR.*kit\/schema\.mjs failed, so the data model still shows the last read: cannot read line 3\. Run node kit\/schema\.mjs to see where/);
  assert.equal(read(dir, "kit/map/schema.json"), kept);
  assert.ok(model(dir).tables.extra, "the pages keep the last read");

  put(dir, "kit/schema.mjs", script);
  rmSync(join(dir, "db/migrations"), { recursive: true });
  assert.match(build(dir, { read: false, ok: false }), /no table found in db\/migrations, where the last read found 8/);
  assert.equal(read(dir, "kit/map/schema.json"), kept);
  assert.deepEqual(readdirSync(join(dir, "kit/map")).filter((n) => n.startsWith("schema")), ["schema.json"], "no half-written file");
});

test("the same page comes from SQL, a store with no foreign keys, a game's save file, or plans alone (K13.12)", () => {
  assert.match(plannedOut, /data model: 7 tables and 3 planned, 5 areas, read from db\/migrations/);
  const one = (dir) => story(dir, "one", { number: 1, title: "One", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" });

  const store = keep(project());
  one(store);
  put(store, "kit/schema.mjs", reader("A document store, with no foreign keys"));
  put(store, "src/db/types.ts", `/** collection: users */\nexport type User = {\n  _id: ObjectId;\n  name: string;\n};\n\n/** collection: notes */\nexport type Note = {\n  _id: ObjectId;\n  body?: string; // as typed\n};\n\n/** collection: shares */\nexport type Share = {\n  _id: ObjectId;\n};\nexport function insertNote(user, note) {}\nexport function shareNote(note) {}\n`);
  assert.match(build(store), /data model: 3 collections, 1 area, read from src\/db; links declared by the reader/);
  let m = model(store);
  assert.deepEqual(m.tables.notes.up.map((l) => [l.t, l.how, l.proof[0].replace(/:\d+$/, "")]), [["users", "writes", "src/db/types.ts"]]);
  assert.equal(m.tables.notes.columns[1].note, "as typed");
  assert.match(read(store, "kit/index.html"), /href="#data"/);

  const game = keep(project());
  one(game);
  put(game, "kit/schema.mjs", reader("A game's save file"));
  put(game, "game/save/player.gd", "class_name SavePlayer\nextends Resource\n@export var level: int = 1\n@export var backpack: Array[SaveItem]\n");
  put(game, "game/save/item.gd", "class_name SaveItem\nextends Resource\n@export var id: StringName\n@export var count: int = 1 # 1 to 99\n");
  assert.match(build(game), /data model: 2 tables, 1 area, read from game\/save/);
  m = model(game);
  assert.deepEqual(m.tables.player.down.map((l) => [l.t, l.how]), [["item", "holds many"]]);
  assert.deepEqual(m.tables.item.columns.map((c) => c.type), ["StringName", "int"]);

  const plans = keep(project());
  story(plans, "one", { number: 1, title: "One", status: "for approval", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" });
  put(plans, "kit/src/model/orders.md", "---\narea: Orders\nabout: What someone bought.\n---\n## orders · Orders\nOne purchase.\nNew in: one (J1.1)\n- id uuid pk\n");
  assert.match(build(plans, { read: false }), /data model: 1 planned table, no code to read yet/);
  assert.match(read(plans, "kit/index.html"), /These are plans\. There is no code to read yet\./);
});

test("ask data prints a story's tables with their columns, what is planned or changed and the names one link away (K13.10)", () => {
  const { status, lines, stdout } = ask(planned, "data", NEW);
  assert.equal(status, 0);
  assert.equal(lines[0], "7 tables: 3 planned, 1 changed, 3 used as is");
  assert.match(stdout, /^return_items +planned .*quantity integer not null/ms);
  assert.match(stdout, /^stock_moves +changed +\+ return_item_id uuid null > return_items$/m);
  assert.match(stdout, /^one link away: customers · products$/m);
  assert.doesNotMatch(stdout, /import_errors/);
  assert.equal(ask(planned, "data", "12").stdout, stdout, "a story's number names it too");
});

test("ask table prints everything that depends on a table, the same lists as the panel (K13.14)", () => {
  const { lines, stdout } = ask(planned, "table", "order_items");
  const t = model(planned).tables.order_items;
  assert.equal(lines[0], `${t.down.length} table, ${t.stories.length} stories and ${t.screens.length} marked screens depend on order_items`);
  assert.match(stdout, /started by +check-out-on-one-page \(J4\.3/);
  assert.match(stdout, /driven by +orders \(order_id\) · products \(product_id\)/);
  const json = JSON.parse(ask(planned, "table", "Order items", "--json").stdout);
  assert.equal(json.answer, lines[0]);
  assert.deepEqual(json.tables.map((x) => x.table), t.down.map((l) => l.t));
  assert.deepEqual(json.stories.map((x) => x.slug), t.stories.map((x) => x.slug));
  assert.deepEqual(json.screens.map((x) => [x.story, x.step]), t.screens.map((x) => [x.slug, x.num]));
});

test("ask fields prints a step's fields as kit markup, and pasted in they number themselves (K13.15)", () => {
  const dir = keep(shop());
  const file = `kit/src/flow-${NEW}.html`;
  build(dir);
  const { lines, stdout } = ask(dir, "fields", NEW, "2");
  assert.equal(lines[0], "6 fields from 3 tables, 2 shown and 4 filled in; paste into step 2");
  const markup = lines.filter((l) => l.startsWith("<"));
  assert.equal(markup.length, 6);
  // Take out what was there, paste what it printed, and the step has the same list with nothing marked by hand.
  const bare = read(dir, file).replace(/<div class="field" data-col=[\s\S]*?<\/div>/g, "").replace(/<span class="chip line" data-col=[^>]*>[^<]*<\/span>/g, "");
  put(dir, file, bare.replace(/<span class="num">7<\/span>/g, `$&${markup.join("")}`));
  build(dir);
  const rows = [...read(dir, `kit/flow-${NEW}.html`).matchAll(/data-kd-row="(\d)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(rows)].sort(), ["1", "2", "3", "4", "5", "6"]);
  assert.match(stdout, /Next: node kit\/build\.mjs/);
});

test("every answer only reads, stops at about 60 lines, says the same as JSON, and names the closest on a miss (K13.16)", () => {
  const files = (dir) => readdirSync(join(dir, "kit"), { recursive: true }).map((f) => { const s = statSync(join(dir, "kit", f)); return `${f} ${s.isDirectory() ? "" : `${s.size} ${s.mtimeMs}`}`; }).sort().join("\n");
  const before = files(planned);
  const miss = ask(planned, "table", "order_item");
  assert.equal(miss.status, 1);
  assert.match(miss.stdout + miss.stderr, /No table order_item\. Closest: order_items/);
  assert.deepEqual(JSON.parse(ask(planned, "table", "order_item", "--json").stdout).closest[0], "order_items");
  const missed = ask(planned, "data", "send-back");
  assert.equal(missed.status, 1);
  assert.match(missed.stdout + missed.stderr, new RegExp(`Closest: .*${NEW}`));
  const json = JSON.parse(ask(planned, "data", NEW, "--json").stdout);
  assert.equal(json.tables.length, 7);
  assert.deepEqual(json.near, ["customers", "products"]);
  ask(planned, "fields", NEW, "2");
  assert.equal(files(planned), before);

  const dir = keep(project());
  const wide = Array.from({ length: 90 }, (_, i) => ({ name: `table_${i}`, area: "a", at: "x:1", by: [{ story: "one", did: "created" }], columns: [{ name: "id", type: "uuid", key: "primary" }] }));
  put(dir, "kit/map/schema.json", JSON.stringify({ from: [], tables: wide, links: [] }));
  story(dir, "one", { number: 1, title: "One", steps: [{ title: "See", text: "It.", check: "J1.1", screen: "<p>It</p>" }], stores: "no" });
  const long = ask(dir, "data", "one");
  assert.ok(long.lines.length <= 66, `${long.lines.length} lines`);
  assert.match(long.stdout, /--all/);
  assert.ok(ask(dir, "data", "one", "--all").lines.length >= 90);
});
