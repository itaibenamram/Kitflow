// Juniper & Co, a made-up online shop, as a project with a kit: SQL migrations and the line that points at them,
// the words of its areas, and a story whose screens are tied to their columns.
// Nothing here comes from a real product.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KIT_SCRIPTS } from "../scripts/sync-core.mjs";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const put = (dir, file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
export const read = (dir, file) => readFileSync(join(dir, file), "utf8");

// The readers as the reference shows them, by the heading they stand under.
export const reader = (heading) => read(root, "core/references/schema-reader.md").split(`## ${heading}`)[1].match(/```js\n([\s\S]*?)```/)[1];

// The schema: line of kit.brief.md, or none.
export const setting = (dir, value) => put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^schema:.*\n/m, "").replace(/^product:.*\n/m, (l) => `${l}${value ? `schema: ${value}\n` : ""}`));

// A project folder with a kit in it: the Relay example's look, without its stories.
export function project() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-shop-"));
  const kit = join(dir, "kit");
  copyRelay(kit);
  for (const f of KIT_SCRIPTS) cpSync(join(root, "core/assets", f), join(kit, f));
  for (const f of ["src/flow-hand-off.html", "src/flow-local-api.html", "src/screens", "stories", "map", "flow-hand-off.html", "flow-local-api.html"]) rmSync(join(kit, f), { recursive: true, force: true });
  mkdirSync(join(kit, "stories"));
  put(kit, "kit.brief.md", read(kit, "kit.brief.md").replace(/^(product|tracker|proof):.*$/gm, (l, k) => (k === "product" ? "product: Juniper & Co\nproof: off\ndesigner: off" : "")));
  return dir;
}
export const run = (dir, script, ...args) => { const r = spawnSync(process.execPath, [join(dir, "kit", script), ...args], { cwd: dir, encoding: "utf8" }); return { ...r, out: `${r.stdout}${r.stderr}` }; };

export const step = ({ n, title, text, check, screen, tables = "" }) => `<section class="step"${n === 1 ? ' data-from="Orders"' : ""}${tables ? ` data-tables="${tables}"` : ""}>
<div class="frame desktop" data-bare="a made-up shop"><kit-piece name="page-${n}"><div class="pad col">${screen}</div></kit-piece></div>
<div class="frame phone" data-bare="a made-up shop"><kit-piece use="page-${n}"></kit-piece></div>
<div class="cap"><span class="num">${n}</span><div><h3>${title}</h3><p>${text}</p><div class="checks"><span class="check" data-check="${check}">${check} it works</span></div></div></div>
</section>`;
export function story(dir, slug, { number, title, status = "shipped", steps, body = "", brief = "", stores = "yes" }) {
  const [family, last] = steps.at(-1).check.split(".");
  const more = Array.from({ length: Math.max(0, 3 - steps.length) }, (_, i) => ({ title: ["See that it's done", "Go back"][i], text: "The page says so.", check: `${family}.${Number(last) + i + 1}`, screen: "<p>Done, the orders are up to date</p>" }));
  steps = [...steps, ...more];
  if (brief) brief += `\n${more.map((s, i) => `${steps.length - more.length + i + 1}. **${s.title}.** ${s.text} (${s.check})`).join("\n")}`;
  const ids = steps.map((s) => s.check);
  put(join(dir, "kit"), `src/flow-${slug}.html`, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="kit:type" content="flow"><meta name="kit:preset" content="ux"><meta name="kit:status" content="${status}"><meta name="kit:version" content="1">
<title>${title}</title><style>/*KIT_CSS*/</style></head><body><!--KIT_ICONS-->
<div class="page"><div class="flow-head"><h1>${title}</h1><span class="chip">${status} · v1</span></div>
<p class="story"><b>As a customer</b>, I do this so that it is done.</p>
<div class="steps">
${steps.map((s, i) => step({ n: i + 1, ...s })).join("\n")}
</div>
${body}
<h2 class="sec-hd">What this flow needs</h2><table class="needs"><tr><th>Check</th><th>What</th><th>Today</th></tr><tr><td>${ids[0]}</td><td>It</td><td><span class="chip">not started</span></td></tr></table>
<section id="open"><h2 class="sec-hd">Open</h2><ol class="open-q"><li>Approve this flow, or mark changes on it.</li></ol></section>
</div></body></html>
`);
  put(join(dir, "kit"), `stories/${slug}.brief.md`, `---
flow: ${slug}
title: ${title}
number: ${number}
preset: ux
stores_data: ${stores}
status: ${status}
prs: none
version: 1
---
## Story
As a customer, I do this so that it is done.

## Screens
Starts from: Orders
${brief || steps.map((s, i) => `${i + 1}. **${s.title}.** ${s.text} (${s.check})`).join("\n")}

## Checks
${ids.map((c) => `- ${c} it works`).join("\n")}
`);
}

const MIGRATIONS = {
  "0001_shop.sql": `-- story: check-out-on-one-page (J4.1)
CREATE TABLE customers (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text
);

CREATE TABLE products (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  price integer NOT NULL CHECK (price >= 0) -- in cents
);

-- story: check-out-on-one-page (J4.2)
CREATE TABLE orders (
  id uuid PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers(id),
  placed_at timestamptz NOT NULL DEFAULT now()
);

-- story: check-out-on-one-page (J4.3)
CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  product_id uuid NOT NULL REFERENCES products(id),
  quantity integer NOT NULL DEFAULT 1,
  price integer NOT NULL, -- what was paid, in cents
  UNIQUE (order_id, product_id)
);

-- story: check-out-on-one-page (J4.2)
CREATE TABLE payments (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  amount integer NOT NULL
);

CREATE TABLE stock_moves (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products(id),
  quantity integer NOT NULL
);

CREATE TABLE import_errors (
  id uuid PRIMARY KEY,
  line text NOT NULL
);
`,
  "0002_gift.sql": `-- story: 5
ALTER TABLE orders ADD COLUMN gift_message text;

CREATE TABLE products_new (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  price integer NOT NULL,
  sold_by text
);
DROP TABLE products;
ALTER TABLE products_new RENAME TO products;
`,
};
export const RETURNS = `-- story: send-something-back (J12.2)
CREATE TABLE returns (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id)
);

-- story: send-something-back (J12.2)
CREATE TABLE return_items (
  id uuid PRIMARY KEY,
  return_id uuid NOT NULL REFERENCES returns(id),
  order_item_id uuid NOT NULL REFERENCES order_items(id),
  quantity smallint NOT NULL,
  reason text NOT NULL,
  received_at timestamptz
);
`;
const AREAS = {
  customers: `---\narea: Customers\nicon: user\nabout: Who buys from us, and where they live.\n---\n## customers · Customers\nSomeone who has an account.\n`,
  catalog: `---\narea: Catalog\nicon: list\nabout: What we sell, and what it costs.\n---\n## products · Products\nOne thing we sell.\n`,
  orders: `---\narea: Orders\nicon: copy\nabout: What someone bought, and what they sent back.\n---
## orders · Orders
One purchase by one customer.

## order_items · Order items
One product in one order, with the price that was paid.
- quantity "How many"

## returns · Returns
One parcel that comes back.
New in: send-something-back (J12.2)
- id uuid pk
- order_id uuid not null > orders

## return_items · Returned items
What comes back in a return, and how many of it.
New in: send-something-back (J12.2)
- id uuid pk
- return_id uuid not null > returns
- order_item_id uuid not null > order_items
- quantity integer not null "How many" : above 0
- reason text not null "Why" : one of fit, damaged, changed mind, other

## import_errors · Import errors
Lines of an old file that couldn't be read.
`,
  payments: `---\narea: Payments\nicon: lock\nabout: Money in, and money back.\n---
## payments · Payments
Money that came in for an order.

## refunds · Refunds
Money that goes back for a return.
New in: send-something-back (J12.3)
- id uuid pk
- payment_id uuid not null > payments "Money back to"
- return_id uuid not null > returns
- amount integer not null "You get back"
`,
  delivery: `---\narea: Delivery\nicon: send\nabout: How many are left.\n---
## stock_moves · Stock moves
Every time the number in stock changes.
Changed in: send-something-back (J12.4)
- return_item_id uuid null > return_items "Came back in"
`,
};

const field = (col, label, value) => `<div class="field" data-col="${col}"><span class="lbl">${label}</span><span class="input">${value}</span></div>`;
// The shop: an old story that names its tables, one that names none, one with a hand-drawn model, and the story being planned.
export function shop({ built = false } = {}) {
  const dir = project();
  for (const [f, sql] of Object.entries(MIGRATIONS)) put(dir, `db/migrations/${f}`, sql);
  if (built) put(dir, "db/migrations/0003_returns.sql", RETURNS);
  for (const [a, md] of Object.entries(AREAS)) put(dir, `kit/src/model/${a}.md`, md);
  setting(dir, "{ sql: db/migrations }");
  story(dir, "check-out-on-one-page", { number: 4, title: "Check out on one page", steps: [
    { title: "Check your cart", text: "Every item, with its price.", check: "J4.1", screen: "<p>Linen shirt</p>" },
    { title: "Pay", text: "The price paid stays.", check: "J4.3", screen: "<p>Pay €48.00</p>" },
  ], body: `<section class="module" id="data-model"><h2 class="sec-hd">Data model</h2><p>The price is kept in <code>order_items</code>.</p></section>`.replace('id="data-model"', 'id="notes"').replace("Data model", "Notes"), stores: "no" });
  story(dir, "add-a-gift-message", { number: 5, title: "Add a gift message", steps: [
    { title: "Write it", text: "The message goes on the order.", check: "J5.1", screen: "<p>Happy birthday, pay later</p>" },
  ], body: `<section class="module" id="data-model"><h2 class="sec-hd">Data model</h2><pre class="model">Customers | who buys
*Orders | carries the message
Customers -> Orders : place</pre></section>` });
  story(dir, "size-guide", { number: 6, title: "Read the size guide", stores: "no", steps: [{ title: "Read it", text: "A table of sizes.", check: "J6.1", screen: "<p>Sizes</p>" }] });
  story(dir, "send-something-back", { number: 12, title: "Send something back and get the money", status: "for approval", steps: [
    { title: "Pick what to send back", text: "Every item of the order.", check: "J12.1", tables: "orders, order_items", screen: "<p>Linen shirt, blue, M</p>" },
    { title: "Say how many and why", text: "The amount changes with the number of items, before anything is sent. ", check: "J12.2", screen: `<h3>Linen shirt, blue, M</h3><span class="num">7</span><div class="row"><span class="chip line" data-col="order_items.quantity">You bought 2</span><span class="chip line" data-col="order_items.price">€48.00 each</span></div>${field("return_items.quantity", "How many come back", "1")}${field("return_items.reason", "Why", "It doesn't fit")}${field("refunds.payment_id", "Money back to", "Card ending 4417")}${field("refunds.amount", "You get back", "€48.00")}<kit-part use="btn" is="primary">Send back</kit-part>` },
  ], brief: `1. **Pick what to send back.** Every item of the order. (J12.1)
2. **Say how many and why.** The amount changes with the number of items, before anything is sent. (J12.2)
   Shows: order_items.quantity "You bought" 2, order_items.price "Each" "€48.00 each"
   Fills in: return_items.quantity "How many come back" 1, return_items.reason "Why" "It doesn't fit", refunds.payment_id "Money back to" Card ending 4417, refunds.amount "You get back" "€48.00"` });
  return dir;
}
