// Sections and search (K14): stories under the parts of the product, in the storybook and from ask.mjs. Real typing
// at both widths is in smoke.test.mjs.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ask, build, madeUpKit, relayKit } from "./made-up-kit.mjs";

let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}
const skip = chromium ? false : "playwright is not installed";

// 182 stories in 14 sections, built once; a test that changes a kit makes its own.
let big, browser;
before(async () => {
  big = madeUpKit();
  const run = build(big);
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /valid · 0 warning/);
  if (chromium) browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  rmSync(big, { recursive: true, force: true });
});

const read = (dir, file) => readFileSync(join(dir, file), "utf8");
function edit(dir, file, from, to) {
  const was = read(dir, file), now = was.replace(from, to);
  assert.notEqual(now, was, `${file}: nothing matched ${from}`);
  writeFileSync(join(dir, file), now);
}
function kit(t, options) {
  const dir = options ? madeUpKit(options) : relayKit();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function valid(dir) {
  const run = build(dir);
  assert.equal(run.status, 0, run.out);
  return run.out;
}
async function open(t, dir, hash = "#home", viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  t.after(() => context.close());
  const page = await context.newPage();
  page.on("pageerror", (e) => assert.fail(e.message));
  await page.goto(`${pathToFileURL(join(dir, "index.html")).href}${hash}`);
  return page;
}
// The sidebar as [section, stories in it, statuses in its bar, story rows].
const sidebar = (page) => page.$$eval('.sb-side .sb-sgroup[data-fold^="side-section-"]', (gs) => gs.map((g) => ({
  title: g.querySelector(".sb-side-head .t").textContent,
  n: Number(g.querySelector(".sb-side-head .n").textContent),
  bar: g.querySelector(".sb-mix").title,
  shut: g.classList.contains("shut"),
  rows: [...g.querySelectorAll(".sb-srow")].map((r) => ({ route: r.dataset.route, icon: r.querySelector("use")?.getAttribute("href"), name: r.querySelector(".t").textContent, num: r.querySelector(".n").textContent })),
})));

test("each story sits once in the sidebar, under its section in the order of sections.md, with its icon, short name and number, and the head has the count and the bar (K14.1)", { skip }, async (t) => {
  const page = await open(t, big);
  const side = await sidebar(page);
  assert.deepEqual(side.map((g) => g.title), [...read(big, "stories/sections.md").matchAll(/^\| [a-z]+ \| ([A-Z][a-z]+) \|/gm)].map((m) => m[1]));
  const rows = side.flatMap((g) => g.rows);
  assert.equal(rows.length, 182);
  assert.equal(new Set(rows.map((r) => r.route)).size, 182, "no story twice");
  for (const g of side) assert.equal(g.n, g.rows.length, g.title);
  const catalog = side[1];
  assert.deepEqual(catalog.rows[0], { route: "flow-catalog-overview-11", icon: "#i-list", name: "Catalog overview", num: "11" }, "the section's icon when the story has none");
  assert.equal(side[0].rows.find((r) => r.num === "10").icon, "#i-clock", "its own icon when it has one");
  assert.match(catalog.bar, /^\d+ [a-z ]+(, \d+ [a-z ]+)*$/);
  assert.equal([...catalog.bar.matchAll(/\d+/g)].reduce((n, m) => n + Number(m[0]), 0), catalog.n, "the bar counts every story in the section");
});

test("past 30 stories sections start folded except the open story's and any with one waiting on the owner, and what the reader opens or folds is remembered (K14.2)", { skip }, async (t) => {
  const page = await open(t, big);
  const openOnes = async () => (await sidebar(page)).filter((g) => !g.shut).map((g) => g.title);
  assert.deepEqual(await openOnes(), ["Checkout", "Catalog"], "only the two with a story for approval");
  await page.evaluate(() => { location.hash = "#flow-stock-list-31"; });
  await page.waitForFunction(() => document.querySelector("#sb-title").textContent === "Work with the stock list");
  assert.deepEqual(await openOnes(), ["Checkout", "Catalog", "Stock"]);
  assert.ok(await page.locator('.sb-side [data-route="flow-stock-list-31"]').isVisible());
  await page.locator(".sb-side-head", { hasText: "Checkout" }).click();
  await page.locator(".sb-side-head", { hasText: "Staff" }).click();
  await page.evaluate(() => { location.hash = "#home"; });
  await page.reload();
  const kept = await openOnes();
  assert.ok(!kept.includes("Checkout") && kept.includes("Staff"), kept.join());

  const small = kit(t, { stories: 20, sections: 4 });
  valid(small);
  assert.equal((await sidebar(await open(t, small))).filter((g) => g.shut).length, 0, "30 stories or fewer: all open");
});

test("home has a group per section with its icon, line, bar and counts in words, and Group by switches to epics and is remembered (K14.3)", { skip }, async (t) => {
  const page = await open(t, big);
  const shown = () => page.$$eval(".sb-chapter", (cs) => cs.filter((c) => c.offsetParent).map((c) => c.querySelector(".sb-fh b").textContent));
  assert.equal((await shown()).length, 14);
  const head = page.locator('[data-section="catalog"] .sb-fh');
  assert.equal(await head.locator('use[href="#i-list"]').count(), 1);
  assert.equal(await head.locator(".sb-mix i").count(), 4);
  assert.match(await head.innerText(), /Catalog[\s\S]*13 stories · Everything about catalog[\s\S]*\d+ shipped · \d+ approved · \d+ being built · 1 for you · \d+ draft/);
  assert.match(await page.locator(".sb-kpi").first().innerText(), /182 14 sections/);
  await page.click('[data-hg="epic"]');
  const epics = await shown();
  assert.ok(epics.includes("Rooms that work together") && !epics.includes("Catalog"), epics.join());
  await page.reload();
  assert.deepEqual(await shown(), epics, "remembered");

  // Sections and no epics: nothing to switch between.
  const plain = kit(t, { stories: 13, sections: 3 });
  rmSync(join(plain, "stories/epics.md"));
  edit(plain, "kit.brief.md", /^tracker:.*\n(?: .*\n)*/m, "");
  valid(plain);
  assert.doesNotMatch(read(plain, "index.html").replace(/<script[\s\S]*?<\/script>/g, ""), /data-hg=/);
});

test("Being built on home lists only stories in development, never a shipped one (K14.4)", { skip }, async (t) => {
  const page = await open(t, big);
  const chips = await page.$$eval("#sb-flight .sb-need .chip", (cs) => cs.map((c) => c.textContent));
  assert.ok(chips.length > 5);
  assert.deepEqual([...new Set(chips)], ["in development"]);
  assert.equal(await page.locator("#sb-flight .sb-box-h .chip").innerText(), String(chips.length));
});

test("the bar over a story starts with its section, a link to it on home; the map has a lane per section with section and epic filters (K14.5)", { skip }, async (t) => {
  const page = await open(t, big, "#flow-stock-list-31");
  assert.equal(await page.locator("#sb-crumb").innerText(), "Stock ›");
  await page.click("#sb-crumb");
  await page.waitForFunction(() => document.querySelector('[data-section="stock"]').offsetParent);
  const at = await page.locator('[data-section="stock"]').evaluate((el) => ({ shut: el.classList.contains("shut"), top: el.getBoundingClientRect().top }));
  assert.ok(!at.shut && at.top >= 0 && at.top < 400, JSON.stringify(at));
  await page.goto(`${pathToFileURL(join(big, "index.html")).href}#map`);
  assert.deepEqual((await page.$$eval(".sb-lane h4", (hs) => hs.map((h) => h.firstChild.textContent))).slice(0, 3), ["Checkout", "Catalog", "Delivery"]);
  const clear = () => page.$$eval(".sb-mcard:not(.fade)", (cs) => cs.map((c) => c.dataset.story));
  await page.selectOption('[data-mf="lane"]', "delivery");
  const lane = await clear();
  assert.equal(lane.length, 13);
  assert.ok(lane.every((s) => s.startsWith("delivery-")));
  await page.selectOption('[data-mf="lane"]', "");
  await page.selectOption('[data-mf="epic"]', "2");
  assert.deepEqual(await clear(), ["hand-off"]);
});

test("a small kit with no sections.md looks as it did: epics, no bars, no Group by; a story with no section is Not yet placed, with a warning and never an error (K14.1, K14.3)", (t) => {
  const dir = kit(t);
  assert.match(valid(dir), /valid · 0 warning/);
  const html = read(dir, "index.html").replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
  assert.doesNotMatch(html, /sb-mix|data-hg=|data-section=/);
  assert.match(html, /Rooms that work together/);

  const some = kit(t, { stories: 13, sections: 3, place: false });
  const out = valid(some);
  assert.match(out, /stories\/hand-off\.brief\.md: no section, so the story shows under Not yet placed; add section: with one of checkout, catalog, delivery/);
  assert.match(read(some, "index.html"), /<span class="t" title="Not yet placed">Not yet placed<\/span>/);
  edit(some, "stories/hand-off.brief.md", /^number:/m, "section: chekout\nicon: nope\nnumber:");
  const again = valid(some);
  assert.match(again, /section "chekout" has no row in stories\/sections\.md/);
  assert.match(again, /no icon "nope" in icons\.svg/);
});

test("chips count the results of each kind and keep to one, an empty box lists the stories opened last without the open one, and no result says so and offers everything (K14.8)", { skip }, async (t) => {
  const page = await open(t, big, "#flow-stock-list-31");
  await page.waitForFunction(() => document.querySelector("#sb-title").textContent === "Work with the stock list");
  for (const s of ["stores-list-35", "staff-list-36"]) {
    await page.evaluate((x) => { location.hash = `#flow-${x}`; }, s);
    await page.waitForFunction((x) => document.querySelector(`.sb-side [data-route="flow-${x}"]`).classList.contains("on"), s);
  }
  await page.keyboard.press("/");
  const names = () => page.$$eval("#sb-hits .sb-hit b", (bs) => bs.map((b) => b.textContent));
  assert.deepEqual((await names()).slice(0, 2), ["Stores list", "Stock list"]);
  assert.match(await page.locator("#sb-hits .h").first().innerText(), /Stories, last opened first/);
  await page.keyboard.type("delivery");
  const chips = () => page.$$eval("#sb-scope .sb-fchip", (cs) => cs.map((c) => c.textContent));
  assert.deepEqual(await chips(), ["Everything", "Sections 1", "Stories 13", "Checks 1", "Decisions 0", "Rules 0", "Kit parts 0"]);
  await page.click('#sb-scope [data-scope="story"]');
  assert.equal((await names()).length, 13);
  assert.deepEqual(await page.$$eval("#sb-hits .h", (hs) => hs.map((h) => h.textContent)), ["Stories"]);
  await page.click('#sb-scope [data-scope="rule"]');
  assert.match(await page.locator("#sb-hits").innerText(), /Nothing in Rules has "delivery"/);
  await page.click('#sb-hits [data-scope=""]');
  assert.equal(await page.locator("#sb-hits .h").count(), 3, "back to every kind");
  await page.fill("#sb-q", "zeppelin");
  assert.match(await page.locator("#sb-hits").innerText(), /Nothing has "zeppelin"/);
});

test("ask.mjs section prints a section's stories with status, proof and file; an unknown name lists the closest and exits 1 (K14.10)", () => {
  const r = ask(big, "section", "Delivery");
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trimEnd().split("\n");
  assert.match(lines[0], /^Delivery: 13 stories, \d+ shipped.*\. Everything about delivery$/);
  assert.equal(lines.length, 15, "the answer, a blank line, one line a story");
  assert.match(lines[2], /^ *12  Delivery overview +\S.* no screens yet +stories\/delivery-overview-12\.brief\.md$/);
  assert.equal(ask(big, "section", "delivery").stdout, r.stdout, "by id or title");
  const relay = ask(big, "section", "checkout").stdout;
  assert.match(relay, /4 +Hand off from planning to a worker room +for approval +0 of 10 proven +stories\/hand-off\.brief\.md/);

  const miss = ask(big, "section", "delivry");
  assert.equal(miss.status, 1);
  assert.match(miss.stdout, /^No section "delivry"\. Closest: delivery \(Delivery\)/);
  assert.match(ask(big, "section").stdout, /^14 sections, 182 stories/);
  const json = JSON.parse(ask(big, "section", "delivery", "--json").stdout);
  assert.deepEqual([json.id, json.stories.length, json.stories[0].file], ["delivery", 13, "stories/delivery-overview-12.brief.md"]);
});

test("ask.mjs find prints the search box's results in its order, one a line with kind, name, place and the line that matched (K14.11)", { skip }, async (t) => {
  const page = await open(t, big);
  await page.keyboard.press("/");
  for (const query of ["delivery", "couriers heavy", "worker room", "secret", "L6.3"]) {
    const found = JSON.parse(ask(big, "find", query, "--json").stdout).results;
    // Each kind on its own, since the box shortens a long kind until its chip is chosen.
    const box = [];
    for (const kind of [...new Set(found.map((h) => h.kind))]) {
      await page.fill("#sb-q", query);
      await page.click(`#sb-scope [data-scope="${kind}"]`);
      box.push(...(await page.$$eval("#sb-hits .sb-hit", (hs, k) => hs.map((h) => `${k} ${h.querySelector(".id")?.textContent ?? h.querySelector(".t b").textContent}`), kind)));
    }
    assert.deepEqual(found.map((h) => `${h.kind} ${h.name}`), box, query);
    await page.click('#sb-scope [data-scope=""]');
  }
  const r = ask(big, "find", "couriers", "heavy");
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trimEnd().split("\n"), [
    '1 result for "couriers heavy": 1 story',
    "",
    "story     Checkout import · Checkout · approved  stories/checkout-import-52.brief.md",
    "          Screen 2, planned · Weigh the parcel. The scale fills in the weight, and a heavy parcel needs two couriers.",
  ]);
  assert.equal(ask(big, "find", "zeppelin").status, 1);
});

test("ask.mjs keeps an answer to about 60 lines, says how many are left, and writes nothing (K14.10, K14.11)", () => {
  const files = () => readdirSync(big, { recursive: true }).sort().join("\n");
  const was = files();
  const short = ask(big, "find", "work").stdout.trimEnd().split("\n");
  assert.ok(short.length <= 63, `${short.length} lines`);
  assert.match(short.at(-1), /^\d+ more: add --all$/);
  assert.ok(ask(big, "find", "work", "--all").stdout.split("\n").length > 180);
  const none = ask(big, "nothing");
  assert.equal(none.status, 1);
  assert.match(none.stderr, /No verb "nothing"[\s\S]*find <words>[\s\S]*section \[name\]/);
  assert.equal(files(), was);
});
