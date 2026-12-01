import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-sb-"));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs"]) cpSync(join(root, "assets", f), join(dir, f));
  return dir;
}

function build(dir) {
  return spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
}

function built(dir) {
  return readdirSync(join(dir, "src"))
    .filter((n) => n.endsWith(".html"))
    .sort()
    .map((name) => ({ name, raw: readFileSync(join(dir, "src", name), "utf8") }));
}

async function index(dir) {
  const { storyIndex } = await import(join(dir, "storybook.mjs"));
  return storyIndex(dir, built(dir));
}

function storybookHtml(dir) {
  const run = build(dir);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /valid/);
  return readFileSync(join(dir, "index.html"), "utf8");
}

const view = (html, name) => (html.match(new RegExp(`<section[^>]*data-view="${name}"[^>]*>([\\s\\S]*?)</section>`)) || [])[1] ?? "";
const rowOf = (html, id) => (html.match(new RegExp(`<tr[^>]*>(?:(?!</tr>)[\\s\\S])*?>${id.replace(".", "\\.")}<(?:(?!</tr>)[\\s\\S])*</tr>`)) || [])[0] ?? "";

// A flow's status changes on its page and its brief together, or the build fails.
function setStatus(dir, file, status) {
  const p = join(dir, "src", file);
  writeFileSync(p, readFileSync(p, "utf8").replace(/<meta name="kit:status" content="[^"]*">/, `<meta name="kit:status" content="${status}">`));
  const b = join(dir, "stories", `${file.replace(/^flow-/, "").replace(/\.html$/, "")}.brief.md`);
  writeFileSync(b, readFileSync(b, "utf8").replace(/^status: .*$/m, `status: ${status}`));
}

test("the sidebar lists the kit, then each story with version and status (L7.1)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  const side = (html.match(/<nav class="side[^"]*"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  assert.ok(side, "sidebar present");
  const order = ["home", "kit", "flow-hand-off", "flow-local-api", "checks", "decisions"].map((r) => side.indexOf(`data-route="${r}"`));
  assert.ok(order.every((i) => i >= 0), `all routes present: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const item = (side.match(/<a[^>]*data-route="flow-hand-off"[\s\S]*?<\/a>/) || [])[0];
  assert.match(item, /v1/);
  assert.match(item, /chip warn">for approval</);
  rmSync(dir, { recursive: true });
});

test("Home starts with what needs you, then a chapter per epic in story order (L7.2)", () => {
  const dir = relayCopy();
  setStatus(dir, "flow-local-api.html", "approved");
  const home = view(storybookHtml(dir), "home");
  const needs = (home.match(/<div class="sb-ch" id="sb-needs">[\s\S]*?<\/div><\/div>/) || [])[0] ?? "";
  assert.match(needs, /<b>Needs you<\/b><span class="chip warn">1</);
  assert.match(needs, /Hand off from planning to a worker room/);
  assert.doesNotMatch(needs, /Read room status/);
  const chapters = [...home.matchAll(/<div class="sb-ch sb-chapter" data-epic="(\d+)">[\s\S]*?<b>([^<]+)<\/b>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(chapters, [["2", "Rooms that work together"], ["5", "Relay from your own scripts"]]);
  assert.match(home, /data-epic="5">[\s\S]*Reading what rooms do and cost[\s\S]*Read room status[\s\S]*chip ok">approved</);
  assert.doesNotMatch(home, /Not yet placed/);
  rmSync(dir, { recursive: true });
});

test("the checks view has every check once, linked to its step (L7.6)", () => {
  const dir = relayCopy();
  const checks = view(storybookHtml(dir), "checks");
  for (const line of readFileSync(join(dir, "stories/checks.md"), "utf8").split("\n").filter((l) => /^\| L/.test(l))) {
    const id = line.split("|")[1].trim();
    assert.equal(checks.split(`>${id}<`).length - 1, 1, `${id} appears once`);
  }
  assert.match(rowOf(checks, "L1.13"), /not in this kit/);
  assert.match(rowOf(checks, "L6.3"), /href="#flow-local-api"[^>]*>Flow 6, step 3</);
  rmSync(dir, { recursive: true });
});

test("the decisions view has every decision, linked or marked not in this kit (L7.7)", () => {
  const dir = relayCopy();
  const decisions = view(storybookHtml(dir), "decisions");
  assert.match(rowOf(decisions, "D-7"), /flow-first-launch · not in this kit/);
  rmSync(dir, { recursive: true });
});

test("it is one offline file, rebuilt every time (L7.8, L7.9)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  // The only outside links are the kit's own issue links, and only because its tracker is on.
  assert.doesNotMatch(html.replaceAll("http://www.w3.org", "").replace(/https:\/\/github\.com\/relay-app\/relay\/issues\/\d+/g, ""), /https?:\/\//);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/);
  assert.match(html, /Built by kit\/build\.mjs at \d\d:\d\d/);
  writeFileSync(join(dir, "index.html"), "hand edit");
  assert.match(storybookHtml(dir), /data-view="home"/);
  rmSync(dir, { recursive: true });
});

test("a kit with no stories shows the next step", () => {
  const dir = relayCopy();
  for (const f of ["flow-hand-off.html", "flow-local-api.html"]) rmSync(join(dir, "src", f));
  const home = view(storybookHtml(dir), "home");
  assert.match(home, /No stories yet/);
  assert.match(home, /\/story/);
  rmSync(dir, { recursive: true });
});

test("titles are escaped in the page and in the embedded data", () => {
  const dir = relayCopy();
  const p = join(dir, "src", "flow-hand-off.html");
  writeFileSync(p, readFileSync(p, "utf8").replace("<h1>Flow · Hand off from planning to a worker room</h1>", "<h1>Flow · Hand off &lt;b&gt; &amp; \"quotes\" &lt;/script&gt;</h1>"));
  const html = storybookHtml(dir);
  assert.doesNotMatch(html, /Hand off <b>/);
  assert.equal((html.match(/<\/script>/gi) || []).length, (html.match(/<script\b/gi) || []).length);
  const data = JSON.parse((html.match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/) || [])[1]);
  assert.equal(data.stories[0].title, 'Hand off <b> & "quotes" </script>');
  rmSync(dir, { recursive: true });
});

test("stories are listed by story number with their facts", async () => {
  const dir = relayCopy();
  const ix = await index(dir);
  assert.deepEqual(ix.stories.map((s) => s.slug), ["hand-off", "local-api"]);
  assert.deepEqual(ix.stories.map((s) => s.num), [4, 6]);
  const h = ix.stories[0];
  assert.equal(h.file, "flow-hand-off.html");
  assert.equal(h.title, "Hand off from planning to a worker room");
  assert.equal(h.status, "for approval");
  assert.equal(h.version, "1");
  assert.equal(h.preset, "ux");
  assert.equal(h.screens, 5);
  assert.equal(h.checkCount, 10);
  assert.equal(ix.kit.title, "Relay design kit");
  assert.equal(ix.kit.version, "1.0");
  rmSync(dir, { recursive: true });
});

test("checks link to the first step that cites them, or say they are not in this kit", async () => {
  const dir = relayCopy();
  const ix = await index(dir);
  const byId = Object.fromEntries(ix.checks.map((c) => [c.id, c]));
  assert.equal(ix.checks.length, 16);
  assert.deepEqual(
    { file: byId["L6.3"].file, step: byId["L6.3"].step, stepTitle: byId["L6.3"].stepTitle, num: byId["L6.3"].num },
    { file: "flow-local-api.html", step: "3", stepTitle: "See it once", num: 6 },
  );
  assert.equal(byId["L1.13"].file, null);
  assert.equal(byId["L1.13"].step, null);
  assert.equal(byId["L1.13"].flow, "flow-open-room");
  rmSync(dir, { recursive: true });
});

test("decisions link to their story, and a missing registry is an empty list", async () => {
  const dir = relayCopy();
  let ix = await index(dir);
  assert.deepEqual(ix.decisions[0], { id: "D-7", decision: "A check is built only when a test whose title names it passes", date: "2026-10-02", from: "flow-first-launch", file: null });
  rmSync(join(dir, "stories/decisions.md"));
  rmSync(join(dir, "stories/checks.md"));
  ix = await index(dir);
  assert.deepEqual(ix.decisions, []);
  assert.deepEqual(ix.checks, []);
  rmSync(dir, { recursive: true });
});


test("a check cited by another story still links to the story checks.md names", async () => {
  const dir = relayCopy();
  const p = join(dir, "src", "flow-hand-off.html");
  writeFileSync(p, readFileSync(p, "utf8").replace('<span class="check" data-check="L4.1">', '<span class="check" data-check="L6.3">L6.3 reused · not started</span><span class="check" data-check="L4.1">'));
  const c = (await index(dir)).checks.find((x) => x.id === "L6.3");
  assert.deepEqual({ file: c.file, step: c.step }, { file: "flow-local-api.html", step: "3" });
  rmSync(dir, { recursive: true });
});

test("a check cited twice in its story links to the first step that cites it", async () => {
  const dir = relayCopy();
  const p = join(dir, "src", "flow-hand-off.html");
  writeFileSync(p, readFileSync(p, "utf8").replace('data-check="L4.3">L4.3 nothing is sent until you send · not started</span>', 'data-check="L4.3">L4.3 nothing is sent until you send · not started</span><span class="check" data-check="L4.1">L4.1 again · not started</span>'));
  const c = (await index(dir)).checks.find((x) => x.id === "L4.1");
  assert.equal(c.step, "1");
  rmSync(dir, { recursive: true });
});

test("a kit.css from before the storybook still gets the disabled pager and the jump highlight", () => {
  const dir = relayCopy();
  const p = join(dir, "kit.css");
  writeFileSync(p, readFileSync(p, "utf8").replace(/^\.ib\.dis[^\n]*\n/m, "").replace(/^\.check\.hit[^\n]*\n/m, ""));
  assert.doesNotMatch(readFileSync(p, "utf8"), /\.ib\.dis|\.check\.hit/);
  const html = storybookHtml(dir);
  assert.match(html, /#sb-pager \.dis\s*\{[^}]*pointer-events:\s*none/);
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  assert.match(page.split("kitflow-runtime")[1], /outline/);
  rmSync(dir, { recursive: true });
});
