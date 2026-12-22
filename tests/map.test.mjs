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
const story = (dir, slug) => data(dir).stories.find((s) => s.slug === slug);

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
  assert.match(api.conn, /<b>Builds on<\/b><span class="sb-cn"><a href="#flow-hand-off">Hand off from planning to a worker room<\/a><\/span>/);
  assert.equal(story(dir, "hand-off").conflicts.length, 0);
  assert.match(read(dir, "index.html"), /if\(s\.conn\)bits\.push\(s\.conn\)/, "the facts line shows the connections");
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
  const group = page.locator("#sb-facts .sb-conn", { hasText: "Built on by" });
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
  assert.match(conn, /<a href="#flow-hand-off" title="the room's owner">Hand off[^<]*<\/a><a class="sb-cite" href="#flow-hand-off" data-jump="L4\.1">L4\.1<\/a><a class="sb-cite" href="#decisions" data-dec="D-7">D-7<\/a>/);
  assert.match(read(dir, "index.html"), /a\.dataset\.jump\)jump=a\.dataset\.jump;if\(a\.dataset\.dec\)decJump=a\.dataset\.dec/, "a cite sets where the story or decisions page opens");
});

test("a story lists the stories that build on it, computed from their briefs (K5.3)", (t) => {
  const dir = linked(t);
  assert.ok(build(dir).ok);
  assert.doesNotMatch(read(dir, "stories/hand-off.brief.md"), /local-api/, "the older brief says nothing");
  assert.match(story(dir, "hand-off").conn, /<b>Built on by<\/b><span class="sb-cn"><a href="#flow-local-api">Read room status from scripts with a personal API key<\/a><\/span>/);
});

test("a brief's ## Connects to list adds changes, relates and conflicts links, shown on both stories (K5.4)", (t) => {
  const dir = linked(t, { depends: "", connects: ["relates flow-local-api: both read the room's state"] });
  const r = build(dir);
  assert.ok(r.ok, r.out);
  for (const [slug, other] of [["hand-off", "local-api"], ["local-api", "hand-off"]]) assert.match(story(dir, slug).conn, new RegExp(`<b>Relates to</b><span class="sb-cn"><a href="#flow-${other}" title="both read the room's state">`));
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
