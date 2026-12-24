// Connected stories (K5): what each story builds on and what builds on it, written once in the briefs; the build
// checks every link and writes kit/map/map.md for agents.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { WEB_KIT_FILES, root, webAssets } from "./plugin-paths.mjs";

const { parseTarget, splitTop } = await import(join(webAssets, "map.mjs"));
let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}

function relayCopy(t) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-map-"));
  t.after(() => rmSync(dir, { recursive: true }));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  return dir;
}
const read = (dir, file) => readFileSync(join(dir, file), "utf8");
function edit(dir, file, from, to) {
  const before = read(dir, file);
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(join(dir, file), after);
}
function build(dir) {
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}
// local-api builds on hand-off; extra lines go under ## Connects to in hand-off's brief.
function linked(t, { depends = "flow-hand-off", connects = [] } = {}) {
  const dir = relayCopy(t);
  edit(dir, "stories/local-api.brief.md", /^(---\n[\s\S]*?)(^status:)/m, `$1depends_on: [${depends}]\n$2`);
  if (connects.length) edit(dir, "stories/hand-off.brief.md", /^## Open$/m, `## Connects to\n\n${connects.map((c) => `- ${c}`).join("\n")}\n\n## Open`);
  return dir;
}
const data = (dir) => JSON.parse(read(dir, "index.html").match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/)[1]);
const story = (dir, slug) => ({ ...data(dir).stories.find((s) => s.slug === slug), conn: read(dir, `flow-${slug}.html`).match(/<div class="sp-facts sp-x">([\s\S]*?)<\/div>/)?.[1] ?? "" });

test("Sunup's depends_on shapes split on the commas outside brackets; IDs are cites, the rest is the why (K5.1, K5.2)", () => {
  assert.deepEqual(splitTop("flow-a, flow-b (H8.6, H8.7, H8.9), flow-c (Reader role)"), ["flow-a", "flow-b (H8.6, H8.7, H8.9)", "flow-c (Reader role)"]);
  assert.deepEqual(parseTarget("flow-household-members (H8.6, D-53)"), { slug: "household-members", cites: ["H8.6", "D-53"], why: "" });
  assert.deepEqual(parseTarget("flow-backup-export (Reader role, finance-close's Sunup client)"), { slug: "backup-export", cites: [], why: "Reader role, finance-close's Sunup client" });
  assert.deepEqual(parseTarget("flow-category-settings (H3.1, D-10)"), { slug: "category-settings", cites: ["H3.1", "D-10"], why: "" });
  assert.deepEqual(parseTarget("flow-clear-dashboard (rail and phone header)"), { slug: "clear-dashboard", cites: [], why: "rail and phone header" });
  assert.deepEqual(parseTarget("flow-planned-orders (D-61): both say which bucket"), { slug: "planned-orders", cites: ["D-61"], why: "both say which bucket" });
  assert.deepEqual(parseTarget("flow-android-app-notifications"), { slug: "android-app-notifications", cites: [], why: "" });
});

test("a story's facts line lists, by name and as links, the stories its brief depends on (K5.1)", (t) => {
  const dir = linked(t);
  const r = build(dir);
  assert.ok(r.ok, r.out);
  const api = story(dir, "local-api");
  assert.match(api.conn, /<b>Builds on<\/b><span class="sb-cn"><a href="flow-hand-off\.html">Hand off from planning to a worker room<\/a><\/span>/);
  assert.equal(story(dir, "hand-off").conflicts.length, 0);
  assert.doesNotMatch(read(dir, "index.html"), /Depends on/, "the old line that never showed is gone");
});

test("on a phone the connections wrap and each name is tall enough to tap; past three names the rest fold (K5.1)", { skip: !chromium && "playwright is not installed" }, async (t) => {
  const dir = relayCopy(t);
  const others = ["first", "second", "third", "fourth"];
  for (const o of others) {
    writeFileSync(join(dir, "stories", `${o}.brief.md`), `---\nflow: ${o}\ntitle: The ${o} story that builds on handing off a room\nnumber: 9\npreset: ux\nroles: [lead]\nsources: [a test]\ndepends_on: [flow-hand-off]\nstores_data: no\nepic: 2\nstatus: for approval\nversion: 1\n---\n\n## Story\n\nAs a lead, I do the ${o} thing.\n\n## Screens\n\nStarts from: Rooms › a room\n\n1. **One.** It works. (L9.1)\n`);
  }
  const r = build(dir);
  assert.ok(r.ok, r.out);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.goto(`${pathToFileURL(join(dir, "index.html")).href}#flow-hand-off`);
  const frame = page.frameLocator("#sb-frame");
  await frame.locator(".sp-more").click();
  const group = frame.locator(".sb-conn", { hasText: "Built on by" });
  await group.waitFor();
  const shown = group.locator(".sb-cn a:visible");
  assert.equal(await shown.count(), 3);
  for (const box of await shown.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))) {
    assert.ok(box.height >= 44, `a name is ${box.height}px tall`);
    assert.ok(box.right <= 390, "nothing runs off the screen");
  }
  await group.getByRole("button", { name: "1 more" }).click();
  assert.equal(await group.locator(".sb-cn a:visible").count(), 4);
});

test("a check or decision a link cites shows after the story's name and opens it (K5.2)", (t) => {
  const dir = linked(t, { depends: "flow-hand-off (L4.1, D-7, the room's owner)" });
  const r = build(dir);
  assert.ok(r.ok, r.out);
  const { conn } = story(dir, "local-api");
  assert.match(conn, /<a href="flow-hand-off\.html" title="the room's owner">Hand off[^<]*<\/a><a class="sb-cite" href="flow-hand-off\.html#check-L4\.1">L4\.1<\/a><a class="sb-cite" href="index\.html#decisions-D-7">D-7<\/a>/);
});

test("a story lists the stories that build on it, computed from their briefs (K5.3)", (t) => {
  const dir = linked(t);
  assert.ok(build(dir).ok);
  assert.doesNotMatch(read(dir, "stories/hand-off.brief.md"), /local-api/, "the older brief says nothing");
  assert.match(story(dir, "hand-off").conn, /<b>Built on by<\/b><span class="sb-cn"><a href="flow-local-api\.html">Read room status from scripts with a personal API key<\/a><\/span>/);
});

test("a brief's ## Connects to list adds changes, relates and conflicts links, shown on both stories (K5.4)", (t) => {
  const dir = linked(t, { depends: "", connects: ["relates flow-local-api: both read the room's state"] });
  const r = build(dir);
  assert.ok(r.ok, r.out);
  for (const [slug, other] of [["hand-off", "local-api"], ["local-api", "hand-off"]]) assert.match(story(dir, slug).conn, new RegExp(`<b>Relates to</b><span class="sb-cn"><a href="flow-${other}.html" title="both read the room's state">`));
  const changes = linked(t, { depends: "", connects: ["changes flow-local-api: the key now belongs to the room"] });
  assert.ok(build(changes).ok);
  assert.match(story(changes, "hand-off").conn, /<b>Changes<\/b>/);
  assert.match(story(changes, "local-api").conn, /<b>Changed by<\/b>/);
});

test("a conflicts link with no decision cited is one line under Needs you; citing a decision settles it (K5.5)", (t) => {
  const open = linked(t, { depends: "", connects: ["conflicts flow-local-api: both decide who owns the key"] });
  assert.ok(build(open).ok);
  assert.match(story(open, "local-api").conn, /<span class="sb-conn warn"><b>Conflicts with<\/b>/);
  const home = read(open, "index.html").match(/<div class="sb-box" id="sb-needs">[\s\S]*?<\/div>\n/)[0];
  assert.match(home, /<span class="sb-nm">Hand off from planning to a worker room<\/span><span class="sb-why">conflicts with Read room status from scripts with a personal API key: both decide who owns the key<\/span>/);
  const settled = linked(t, { depends: "", connects: ["conflicts flow-local-api (D-7): both decide who owns the key"] });
  assert.ok(build(settled).ok);
  assert.doesNotMatch(read(settled, "index.html"), /sb-why">conflicts with/);
  assert.match(story(settled, "hand-off").conn, /Conflicts with/, "a settled conflict still shows on both stories");
});

test("a wrong link fails the build in ## Connects to and warns in depends_on, naming the brief and the line (K5.6)", (t) => {
  const dir = linked(t, { depends: "flow-hand-of (L9.9)", connects: ["relates flow-local-ap", "blocks flow-local-api", "conflicts flow-local-api (D-99)", "relates flow-hand-off", "relates nothing here at all"] });
  const r = build(dir);
  assert.equal(r.ok, false);
  assert.match(r.out, /ERROR stories\/hand-off\.brief\.md: ## Connects to, line 1: names flow-local-ap, which is not a story here; did you mean flow-local-api\?/);
  assert.match(r.out, /ERROR stories\/hand-off\.brief\.md: ## Connects to, line 2: "blocks" is not a link type; use changes, relates or conflicts/);
  assert.match(r.out, /ERROR stories\/hand-off\.brief\.md: ## Connects to, line 3: cites D-99, which is not a decision/);
  assert.match(r.out, /ERROR stories\/hand-off\.brief\.md: ## Connects to, line 4: the story names itself/);
  assert.match(r.out, /ERROR stories\/hand-off\.brief\.md: ## Connects to, line 5: "relates nothing here at all" is not "<type> flow-<story>\[ \(IDs\)\]\[: why\]"/);
  assert.match(r.out, /warn {2}stories\/local-api\.brief\.md: depends_on: names flow-hand-of, which is not a story here; did you mean flow-hand-off\?/);
  assert.match(r.out, /warn {2}stories\/local-api\.brief\.md: depends_on: cites L9\.9, which is not a check/);
  assert.doesNotMatch(r.out, /ERROR stories\/local-api/, "a wrong depends_on only warns");

  const self = linked(t, { depends: "flow-local-api" });
  const s = build(self);
  assert.ok(s.ok, s.out);
  assert.match(s.out, /warn {2}stories\/local-api\.brief\.md: depends_on: the story names itself/);


  const relay = build(relayCopy(t));
  assert.doesNotMatch(relay.out, /open-room/, "a story the checks registry names is known, though it has no brief or page here");
});

test("the build writes kit/map/map.md with every story and every link, marked as generated (K5.7)", (t) => {
  const dir = linked(t, { depends: "flow-hand-off (L4.1)", connects: ["conflicts flow-local-api: both decide who owns the key"] });
  assert.ok(build(dir).ok);
  const map = read(dir, "map/map.md");
  assert.match(map, /^# Story map\. Written by node kit\/build\.mjs: don't edit, change the briefs\./);
  assert.match(map, /^4 {3}Hand off from planning to a worker room \(hand-off\) · for approval · Rooms that work together\n {4}As a developer, I plan a piece of work in a planning room, then send it to the room that builds it\.$/m);
  assert.match(map, /\(local-api\) · /);
  assert.match(map, /^local-api → builds on → hand-off \(L4\.1\)$/m);
  assert.match(map, /^hand-off → conflicts with → local-api: both decide who owns the key$/m);
  const again = build(dir);
  assert.doesNotMatch(again.out, /built map\/map\.md/, "an unchanged map is not rewritten");
  assert.ok(existsSync(join(dir, "map/map.md")));
});

// The map page (K6): every story by epic; a picked story's builds-on links drawn; a timeline on a phone.
const { mapHtml } = await import(join(webAssets, "map.mjs"));
const browserTest = (name, fn) => test(name, { skip: !chromium && "playwright is not installed" }, fn);
// The hash changes before the storybook's hashchange handler runs; wait for both.
const at = async (page, hash) => {
  await page.waitForFunction((h) => location.hash === h, hash);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
};
async function open(t, dir, hash, viewport = { width: 1280, height: 800 }) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${pathToFileURL(join(dir, "index.html")).href}${hash}`);
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

test("the map shows every story in one lane per epic, in number order, with its status edge and 'built on by N', and no lines (K6.1)", (t) => {
  const groups = [
    { id: "2", title: "Rooms", stories: [{ slug: "a", title: "First story", tone: "ok", buildsOn: [], builtOnBy: ["b", "c"] }, { slug: "b", title: "Second story", short: "Second", tone: "acc", buildsOn: ["a"], builtOnBy: [] }] },
    { id: "5", title: "Scripts", stories: [{ slug: "c", title: "Third story", tone: "warn", buildsOn: ["a"], builtOnBy: [] }] },
  ];
  const html = mapHtml(groups);
  const lanes = [...html.matchAll(/<div class="sb-lane" data-epic="(\w*)"><h4>([^<]*)<span class="n">(\d+)<\/span><\/h4><div class="sb-mcards">([\s\S]*?)<\/div><\/div>/g)];
  assert.deepEqual(lanes.map((l) => [l[1], l[2], l[3]]), [["2", "Rooms", "2"], ["5", "Scripts", "1"]]);
  const cards = [...lanes[0][4].matchAll(/<a class="sb-mcard s-(\w+)"[^>]*data-story="(\w+)"[^>]*><span class="t">([^<]*)<\/span>(?:<span class="by">([^<]*)<\/span>)?<\/a>/g)].map((m) => [m[2], m[1], m[3], m[4] ?? ""]);
  assert.deepEqual(cards, [["a", "ok", "First story", "built on by 2"], ["b", "acc", "Second", ""]]);
  assert.match(html, /<svg class="sb-map-lines" aria-hidden="true"><\/svg>/, "no line is drawn until a story is picked");

  const dir = linked(t);
  assert.ok(build(dir).ok);
  const index = read(dir, "index.html");
  assert.match(index, /<a class="sb-srow link" href="#map" data-route="map">[\s\S]*?<span class="t">Map<\/span><span class="n">2<\/span><\/a>/);
  assert.match(index, /<div class="sb-lane" data-epic="2"><h4>Rooms that work together<span class="n">1<\/span><\/h4><div class="sb-mcards"><a class="sb-mcard s-warn"[^>]*data-story="hand-off"[^>]*><span class="t">[^<]+<\/span><span class="by">built on by 1<\/span><\/a>/);
  assert.match(index, /data-story="local-api"[^>]*><span class="t">[^<]+<\/span><\/a>/);
  assert.equal(data(dir).mapMeta, "2 stories · 1 link");
});

browserTest("picking a story draws a line to each story it builds on in ink and each built on it in the accent, and fades the rest (K6.2)", async (t) => {
  const dir = linked(t);
  // A third story, linked to neither, to fade.
  writeFileSync(join(dir, "stories/notes.brief.md"), read(dir, "stories/local-api.brief.md").replace(/^depends_on: .*\n/m, "").replace(/^flow: local-api$/m, "flow: notes").replace(/^number: 6$/m, "number: 7").replace(/^title: .*$/m, "title: Keep notes on a room"));
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map");
  assert.equal(await page.locator(".sb-mcard").count(), 3);
  assert.equal(await page.locator(".sb-map-lines path").count(), 0);
  await page.click('.sb-mcard[data-story="local-api"]');
  await at(page, "#map/local-api");
  assert.deepEqual(await page.$$eval(".sb-map-lines path", (ps) => ps.map((p) => p.getAttribute("class"))), ["to"]);
  assert.match(await page.getAttribute('.sb-mcard[data-story="hand-off"]', "class"), /\bon-to\b/);
  await page.click('.sb-mcard[data-story="hand-off"]');
  await at(page, "#map/hand-off");
  assert.deepEqual(await page.$$eval(".sb-map-lines path", (ps) => ps.map((p) => p.getAttribute("class"))), ["from"]);
  assert.match(await page.getAttribute('.sb-mcard[data-story="local-api"]', "class"), /\bon-from\b/);
  // The line ends at the linked card's left edge, and starts at the picked card.
  const ends = await page.evaluate(() => {
    const m = document.getElementById("sb-map").getBoundingClientRect(), d = document.querySelector(".sb-map-lines path").getAttribute("d").match(/-?[\d.]+/g).map(Number);
    const a = document.querySelector('[data-story="hand-off"]').getBoundingClientRect(), b = document.querySelector('[data-story="local-api"]').getBoundingClientRect();
    return { start: [d[0] + m.left, d[1] + m.top], end: [d.at(-2) + m.left, d.at(-1) + m.top], a: [a.left, a.right, a.top, a.bottom], b: [b.left, (b.top + b.bottom) / 2] };
  });
  assert.ok(ends.start[0] > ends.a[0] && ends.start[0] < ends.a[1] && [ends.a[2], ends.a[3]].some((y) => Math.abs(y - ends.start[1]) < 1));
  assert.ok(Math.abs(ends.end[0] - ends.b[0]) < 1 && Math.abs(ends.end[1] - ends.b[1]) < 1);
  assert.equal(await page.$eval('.sb-mcard[data-story="notes"]', (c) => getComputedStyle(c).opacity), "0.35");
  assert.equal(await page.$eval('.sb-mcard[data-story="local-api"]', (c) => getComputedStyle(c).opacity), "1");
});

browserTest("a name too long for its card's two lines is cut in the middle at word breaks, and the card's hover title holds it whole (K6.7)", async (t) => {
  const dir = linked(t);
  const long = "Keep shared notes on every room so the next person who walks in knows what was said and decided there last week";
  writeFileSync(join(dir, "stories/notes.brief.md"), read(dir, "stories/local-api.brief.md").replace(/^depends_on: .*\n/m, "").replace(/^flow: local-api$/m, "flow: notes").replace(/^number: 6$/m, "number: 7").replace(/^title: .*$/m, `title: ${long}`));
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map");
  const card = await page.$eval('.sb-mcard[data-story="notes"]', (c) => { const t = c.querySelector(".t"); return { text: t.textContent, title: c.title, lines: t.scrollHeight / parseFloat(getComputedStyle(t).lineHeight) }; });
  assert.equal(card.title, long);
  assert.ok(card.lines <= 2.1, `the name takes ${card.lines} lines`);
  const [head, tail] = card.text.split(" … ");
  assert.ok(head && tail && long.startsWith(head) && long.endsWith(tail), card.text);
  assert.ok(long.split(" ").includes(head.split(" ").at(-1)) && long.split(" ").includes(tail.split(" ")[0]), "cut at word breaks");
});

browserTest("the picked story's panel shows its name, status, both counts and Open story; Esc or a click on empty space unpicks it (K6.3)", async (t) => {
  const dir = linked(t);
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map/hand-off");
  const panel = page.locator("#sb-map-panel");
  assert.ok(await panel.isVisible());
  const s = data(dir).stories.find((x) => x.slug === "hand-off");
  assert.match(await panel.innerText(), new RegExp(`${s.title}\\s+For approval · built on by 1`));
  assert.equal(await panel.locator("a.btn").getAttribute("href"), "#flow-hand-off");
  await page.keyboard.press("Escape");
  await at(page, "#map");
  assert.ok(await panel.isHidden());
  assert.equal(await page.locator(".sb-map-lines path").count(), 0);
  await page.click('.sb-mcard[data-story="local-api"]');
  await at(page, "#map/local-api");
  assert.ok(await panel.isVisible());
  await page.mouse.click(700, 420);
  await at(page, "#map");
  assert.ok(await panel.isHidden());
  // Back from the story page returns to the map with the story still picked.
  await page.click('.sb-mcard[data-story="local-api"]');
  await at(page, "#map/local-api");
  await page.click("#sb-map-panel a.btn");
  await at(page, "#flow-local-api");
  await page.goBack();
  await at(page, "#map/local-api");
  assert.ok(await panel.isVisible());
});

browserTest("status and epic filters fade the stories that don't match without moving a card, and / finds a story and picks it (K6.4)", async (t) => {
  const dir = linked(t);
  edit(dir, "stories/hand-off.brief.md", /^status: for approval$/m, "status: approved");
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map");
  const boxes = () => page.$$eval(".sb-mcard", (cs) => cs.map((c) => JSON.stringify(c.getBoundingClientRect())));
  const before = await boxes();
  const faded = () => page.$$eval(".sb-mcard.fade", (cs) => cs.map((c) => c.dataset.story));
  await page.selectOption('[data-mf="tone"]', "warn");
  assert.deepEqual(await faded(), ["hand-off"]);
  await page.selectOption('[data-mf="tone"]', "");
  await page.selectOption('[data-mf="epic"]', "2");
  assert.deepEqual(await faded(), ["local-api"]);
  assert.deepEqual(await boxes(), before, "no card moves");
  await page.selectOption('[data-mf="epic"]', "");
  assert.deepEqual(await faded(), []);
  await page.click(".sb-map-key");
  await page.keyboard.press("/");
  await page.keyboard.type("API key");
  await page.keyboard.press("Enter");
  await at(page, "#map/local-api");
  assert.equal(await page.locator(".sb-map-lines path").count(), 1);
});

browserTest("at 390px the map is a timeline: epic chips on top, the epic's stories in order with their counts, nothing sideways (K6.5)", async (t) => {
  const dir = linked(t);
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map", { width: 390, height: 844 });
  assert.ok(await page.locator("#sb-map").isHidden());
  assert.deepEqual(await page.$$eval("[data-tl-epic]", (bs) => bs.map((b) => [b.dataset.tlEpic, b.getAttribute("aria-pressed")])), [["2", "true"], ["5", "false"]]);
  const items = page.locator(".sb-tl:not([hidden]) .sb-tl-item");
  assert.equal(await items.count(), 1);
  assert.equal(await items.first().locator(".by").innerText(), "built on by 1");
  for (const el of await page.$$("[data-tl-epic], .sb-tl:not([hidden]) .sb-tl-head")) assert.ok((await el.boundingBox()).height >= 34);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
});

browserTest("on a phone a tapped story opens in place with its links as rows, and a row opens that story in its own epic (K6.6)", async (t) => {
  const dir = linked(t);
  assert.ok(build(dir).ok);
  const page = await open(t, dir, "#map", { width: 390, height: 844 });
  await page.click('.sb-tl-item[data-story="hand-off"] .sb-tl-head');
  await at(page, "#map/hand-off");
  const item = page.locator('.sb-tl-item[data-story="hand-off"]');
  assert.match(await item.getAttribute("class"), /\bopen\b/);
  const row = item.locator(".sb-tl-row").first();
  assert.ok((await row.boundingBox()).height >= 44);
  assert.match(await row.innerText(), /Relay from your own scripts/);
  await row.click();
  await at(page, "#map/local-api");
  assert.equal(await page.getAttribute('[data-tl-epic="5"]', "aria-pressed"), "true");
  const there = page.locator('.sb-tl-item[data-story="local-api"]');
  assert.ok(await there.isVisible());
  assert.match(await there.getAttribute("class"), /\bopen\b/);
  // Tapping the open story closes it.
  await there.locator(".sb-tl-head").click();
  await at(page, "#map");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
});
