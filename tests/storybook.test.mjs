import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-sb-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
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
  writeFileSync(p, readFileSync(p, "utf8").replace(/(?:<meta name="kit:status"[^>]*>\n)?(?=<title>)/, `<meta name="kit:status" content="${status}">\n`));
  const b = join(dir, "stories", `${file.replace(/^flow-/, "").replace(/\.html$/, "")}.brief.md`);
  writeFileSync(b, readFileSync(b, "utf8").replace(/^status: .*$/m, `status: ${status}`));
}

test("the sidebar lists home, the kit and the registries, then each story on one line with a status strip and no badge (L7.1, K1.1)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  const side = (html.match(/<nav class="sb-side"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  assert.ok(side, "sidebar present");
  const order = ["home", "kit", "checks", "decisions", "flow-hand-off", "flow-local-api"].map((r) => side.indexOf(`data-route="${r}"`));
  assert.ok(order.every((i) => i >= 0), `all routes present: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const item = (side.match(/<a[^>]*data-route="flow-hand-off"[\s\S]*?<\/a>/) || [])[0];
  assert.match(item, /class="sb-srow s-warn"/);
  assert.match(item, /<span class="t">Hand off from planning to a worker room<\/span><\/a>$/);
  assert.doesNotMatch(item, /chip|v1/);
  assert.match(side, /sb-side-foot[\s\S]*approved[\s\S]*waits on you[\s\S]*building[\s\S]*draft/);
  rmSync(dir, { recursive: true });
});

test("Home starts with four numbers and what needs you, then a chapter per epic in story order (L7.2, K1.2)", () => {
  const dir = relayCopy();
  setStatus(dir, "flow-local-api.html", "approved");
  const home = view(storybookHtml(dir), "home");
  const kpis = [...home.matchAll(/<div class="sb-kpi[^"]*"><span class="k">([^<]+)<\/span><span class="v">(\d+)/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(kpis, [["Stories", 2], ["Checks proven", 0], ["Open questions", 3], ["Waiting on you", 1]]);
  const needs = home.split("\n").find((l) => l.includes('id="sb-needs"')) ?? "";
  assert.match(needs, /<b>Needs you<\/b><span class="chip warn">1</);
  assert.match(needs, /Hand off from planning to a worker room/);
  assert.doesNotMatch(needs, /Read room status/);
  const chapters = [...home.matchAll(/<div class="sb-fold sb-chapter" data-epic="(\d+)"[^>]*>[\s\S]*?<b>([^<]+)<\/b>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(chapters, [["2", "Rooms that work together"], ["5", "Relay from your own scripts"]]);
  assert.match(home, /data-epic="5"[\s\S]*Reading what rooms do and cost[\s\S]*data-status="approved"[\s\S]*Read room status[\s\S]*<span>approved<\/span>/);
  assert.doesNotMatch(home, /Not yet placed/);
  rmSync(dir, { recursive: true });
});

test("the checks view has every check once per grouping, named by its story and step (L7.6, K1.8, K1.9)", () => {
  const dir = relayCopy();
  const checks = view(storybookHtml(dir), "checks");
  const byStory = (checks.match(/<div class="sb-groups" data-by="story">([\s\S]*?)<\/div>\n<div class="sb-groups" data-by="status"/) || [])[1] ?? "";
  const byStatus = checks.split('data-by="status"')[1] ?? "";
  for (const line of readFileSync(join(dir, "stories/checks.md"), "utf8").split("\n").filter((l) => l.startsWith("| L"))) {
    const id = line.split("|")[1].trim();
    assert.equal(byStory.split(`>${id}<`).length - 1, 1, `${id} appears once grouped by story`);
    assert.equal(byStatus.split(`>${id}<`).length - 1, 1, `${id} appears once grouped by status`);
  }
  assert.match(rowOf(byStory, "L1.13"), /not in this kit/);
  assert.match(rowOf(byStory, "L6.3"), /href="#flow-local-api" data-jump="L6\.3"[^>]*>3 · See it once</);
  assert.match(rowOf(byStatus, "L6.3"), />Read room status from scripts with a personal API key · step 3</);
  assert.doesNotMatch(checks, /Flow \d/);
  for (const cls of ["fit id", "fit st", "fit where"]) assert.match(rowOf(byStory, "L6.3"), new RegExp(`<td class="${cls}">`));
  assert.match(storybookHtml(dir), /\.sb-reg \.fit \{ width: 1%; white-space: nowrap; \}/);
  rmSync(dir, { recursive: true });
});

test("the decisions view groups each decision under its story, or marks it not in this kit (L7.7, K1.11)", () => {
  const dir = relayCopy();
  const decisions = view(storybookHtml(dir), "decisions");
  assert.match(decisions, /<b>flow-first-launch <span class="xs mute">· not in this kit<\/span><\/b>[\s\S]*data-dec-id="D-7"/);
  assert.match(decisions, /<span class="hl">A check is built only when a test whose title names it passes<\/span><span class="dt">Oct 2, 2026<\/span>|<span class="hl">A check is built only when a test whose title names it passes<\/span><span class="dt">Oct 2<\/span>/);
  rmSync(dir, { recursive: true });
});

test("it is one offline file, rebuilt every time (L7.8, L7.9)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  // The only outside links are the kit's own issue links, and only because its tracker is on.
  assert.doesNotMatch(html.replaceAll("http://www.w3.org", "").replace(/https:\/\/github\.com\/relay-app\/relay\/issues\/\d+/g, ""), /https?:\/\//);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/);
  // No build time on the page: a rebuild with nothing changed leaves the committed index.html as it was.
  assert.match(html, /Built by kit\/build\.mjs\. The next build replaces this page/);
  assert.equal(storybookHtml(dir), html);
  writeFileSync(join(dir, "index.html"), "hand edit");
  assert.match(storybookHtml(dir), /data-view="home"/);
  rmSync(dir, { recursive: true });
});

test("a kit with no stories shows the next step", () => {
  const dir = relayCopy();
  for (const f of ["flow-hand-off.html", "flow-local-api.html"]) rmSync(join(dir, "src", f));
  // A brief is a story too (K1.14), so a kit with none has neither pages nor briefs.
  for (const f of ["hand-off.brief.md", "local-api.brief.md"]) rmSync(join(dir, "stories", f));
  const home = view(storybookHtml(dir), "home");
  assert.match(home, /No stories yet/);
  assert.match(home, /\/story/);
  rmSync(dir, { recursive: true });
});

test("the runtime is injected after an embedded document and before the last closing body tag", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "src/kit.html");
  const embedded = '<script>const preview = "<html><body>Preview</body></html>";</script>';
  writeFileSync(file, readFileSync(file, "utf8").replace("</body>", `${embedded}\n</BODY>`));
  storybookHtml(dir);
  const page = readFileSync(join(dir, "kit.html"), "utf8");
  assert.ok(page.includes(embedded));
  assert.equal(page.match(/kitflow-runtime/g)?.length, 1);
  assert.match(page, /kitflow-runtime[\s\S]*?<\/script>\s*<\/BODY>/);
});

test("a standalone screen is built and listed under Screens without story rules", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  const name = "screen-overview.html";
  const file = join(dir, "src", name);
  const page = `<!doctype html>
<html><head><meta name="kit:type" content="screen"><title>Overview &amp; activity</title>
<style>/*KIT_CSS*/</style></head><body><!--KIT_ICONS-->
<figure class="frame desktop"><p>Overview</p><figcaption>Activity at a glance</figcaption></figure>
</body></html>`;
  writeFileSync(file, page);
  writeFileSync(join(dir, "src", "dashboard.html"), page.replace("Overview &amp; activity", "Dashboard"));
  const html = storybookHtml(dir);
  assert.match(html, /data-fold="screens"[\s\S]*?Screens[\s\S]*?<a class="sb-srow link" href="#screen-overview"[^>]*><span class="t">Overview &amp; activity<\/span>/);
  assert.match(html, /<a class="sb-srow link" href="#screen-dashboard"[^>]*><span class="t">Dashboard<\/span>/);
  assert.match(html, /href="#screen-dashboard"[^>]*aria-label="Dashboard"><span class="dot"><\/span>/);
  const data = JSON.parse(html.match(/id="sb-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data.screens.filter((s) => !/^screen-(?:room|settings)$/.test(s.route)), [
    { file: "dashboard.html", route: "screen-dashboard", title: "Dashboard" },
    { file: name, route: "screen-overview", title: "Overview & activity" },
  ]);
  assert.equal(data.stories.length, 2);
  assert.match(readFileSync(join(dir, name), "utf8"), /kitflow-runtime/);
  assert.ok(!existsSync(join(dir, "stories/screen-overview.md")));

  writeFileSync(file, page.replace('<p>Overview</p><figcaption>Activity at a glance</figcaption>', '<p style="color:#abc">Overview</p>'));
  const result = build(dir);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /src\/screen-overview\.html: 1 figure\(s\) without a figcaption/);
  assert.match(result.stdout, /src\/screen-overview\.html: raw color outside kit\.css/);
});

test("a project's own pages stand in the sidebar, and the build leaves them alone", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  const brief = join(dir, "kit.brief.md"), before = readFileSync(brief, "utf8");
  const pages = (line) => writeFileSync(brief, before.replace(/^---\n/, () => `---\npages: ${line}\n`));
  assert.doesNotMatch(storybookHtml(dir), /More pages<|"ownPages"/, "a kit without the line looks as before");

  const own = "<!doctype html><title>x</title><p style='color:#abc'>https://example.com</p>";
  writeFileSync(join(dir, "plan.html"), own);
  pages("{ Release plan & dates: plan.html, Review: reports/review.html }");
  const run = build(dir), html = readFileSync(join(dir, "index.html"), "utf8");
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(html, /More pages<[\s\S]*?href="#page-plan"[^>]*><span class="t">Release plan &amp; dates<\/span>[\s\S]*?href="#page-reports%2Freview"[^>]*><span class="t">Review</);
  assert.match(run.stdout + run.stderr, /pages: there is no reports\/review\.html/);
  assert.equal(readFileSync(join(dir, "plan.html"), "utf8"), own);

  for (const [line, why] of [["{ Out: ../plan.html }", /is no page in the kit's folder/], ["{ Site: https://example.com/a.html }", /is no page in the kit's folder/], ["{ Kit: kit.html }", /in the sidebar already/], ["plan.html", /pages needs a name and a file/]]) {
    pages(line);
    const bad = build(dir);
    assert.equal(bad.status, 1, line);
    assert.match(bad.stdout + bad.stderr, why);
  }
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
  assert.deepEqual(ix.decisions[0], { id: "D-7", decision: "A check is built only when a test whose title names it passes", headline: "A check is built only when a test whose title names it passes", why: "", by: null, now: null, replaces: [], followers: [], changers: [], date: "2026-10-02", from: "flow-first-launch", about: [], file: null });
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

// Storybook v2 (story K1, "Find any story by name in one calm storybook that scales").

const dataOf = (html) => JSON.parse((html.match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/) || [])[1]);
const git = (dir, ...args) => {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: "2026-11-20T10:00:00Z", GIT_COMMITTER_DATE: "2026-11-20T10:00:00Z" } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
function gitRepo(dir) {
  git(dir, "init", "-q");
  git(dir, "-c", "user.name=t", "-c", "user.email=t@t", "add", ".");
  git(dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "kit");
}

test("filter chips count stories by status, epic and preset, with a sort (K1.2)", () => {
  const dir = relayCopy();
  setStatus(dir, "flow-local-api.html", "approved");
  const home = view(storybookHtml(dir), "home");
  const chips = [...home.matchAll(/data-f="(\w+)" data-v="([^"]+)"[^>]*>([^<]+)<span class="n">(\d+)/g)].map((m) => [m[1], m[2], m[3].trim(), Number(m[4])]);
  assert.deepEqual(chips, [
    ["status", "for approval", "For approval", 1],
    ["status", "approved", "Approved", 1],
    ["epic", "2", "Rooms that work together", 1],
    ["epic", "5", "Relay from your own scripts", 1],
    ["preset", "ux", "ux", 1],
    ["preset", "blueprint", "blueprint", 1],
  ]);
  assert.match(home, /<a class="sb-sline" href="#flow-local-api" data-status="approved" data-epic="5" data-preset="blueprint"/);
  assert.doesNotMatch(home, /data-sort=/, "with no dates there is nothing to sort by but number, so no sort control");
  rmSync(dir, { recursive: true });
});

test("epics fold and keep their count; story lines show created and changed dates from git, and created: wins (K1.3)", () => {
  const dir = relayCopy();
  const p = join(dir, "stories/local-api.brief.md");
  writeFileSync(p, readFileSync(p, "utf8").replace("version: 1\n", "version: 1\ncreated: 2026-10-05\n"));
  gitRepo(dir);
  const html = storybookHtml(dir);
  const home = view(html, "home");
  assert.match(home, /<div class="sb-fold sb-chapter" data-epic="2" data-fold="epic-2"><div class="sb-fh" data-fold-head role="button" tabindex="0" aria-expanded="true">/);
  assert.match(home, /data-epic="2"[\s\S]*?<span class="sb-count">1 story<\/span>/);
  const line = (slug) => (home.match(new RegExp(`<a class="sb-sline" href="#flow-${slug}"[\\s\\S]*?</a>`)) || [])[0] ?? "";
  assert.match(line("hand-off"), /data-changed="2026-11-20" data-created="2026-11-20"/);
  assert.match(line("hand-off"), /<span>changed Nov 20(?:, 2026)?<\/span><span>created Nov 20(?:, 2026)?<\/span>/);
  assert.match(line("local-api"), /data-changed="2026-11-20" data-created="2026-10-05"/);
  assert.match(home, /data-sort="changed" aria-pressed="true">Changed/);
  rmSync(dir, { recursive: true });
});

test("in a shallow clone only changed comes from git; created comes from the brief (K1.3, D-8)", () => {
  const src = relayCopy();
  const p = join(src, "stories/local-api.brief.md");
  writeFileSync(p, readFileSync(p, "utf8").replace("version: 1\n", "version: 1\ncreated: 2026-10-05\n"));
  gitRepo(src);
  const dir = mkdtempSync(join(tmpdir(), "kitflow-shallow-"));
  rmSync(dir, { recursive: true });
  git(tmpdir(), "clone", "-q", "--depth", "1", pathToFileURL(src).href, dir);
  const ix = dataOf(storybookHtml(dir)).stories;
  assert.deepEqual(ix.map((s) => [s.slug, s.created, s.changed]), [["hand-off", null, "2026-11-20"], ["local-api", "2026-10-05", "2026-11-20"]]);
  rmSync(src, { recursive: true });
  rmSync(dir, { recursive: true });
});

test("without git a story has no dates, and the build still passes (K1.3)", async () => {
  const dir = relayCopy();
  const ix = await index(dir);
  assert.deepEqual(ix.stories.map((s) => [s.created, s.changed]), [[null, null], [null, null]]);
  rmSync(dir, { recursive: true });
});

test("the sidebar folds to a rail with a dot per story, named in its tooltip, and the choice is kept (K1.4)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  const rail = (html.match(/<nav class="sb-rail"[^>]*>([\s\S]*?)<\/nav>/) || [])[1] ?? "";
  const dots = [...rail.matchAll(/<a href="#(flow-[\w-]+)" data-route="[^"]+" title="([^"]+)"[^>]*><span class="dot (\w*)"><\/span><\/a>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(dots, [["flow-hand-off", "Hand off from planning to a worker room · for approval", "warn"], ["flow-local-api", "Read room status from scripts with a personal API key · for approval", "warn"]]);
  for (const r of ["home", "kit", "checks", "decisions"]) assert.match(rail, new RegExp(`class="sb-rail-btn" href="#${r}"`));
  assert.match(html, /id="sb-fold"[^>]*title="Fold the sidebar \( \[ \)"/);
  assert.match(html, /body\.sb-folded \.sb-app \{ grid-template-columns: 56px/);
  assert.match(html, /save\('kit-sb-folded',on\)/);
  rmSync(dir, { recursive: true });
});

test("one search index holds stories by name and short name, checks with their story, and decisions (K1.5)", () => {
  const dir = relayCopy();
  const p = join(dir, "stories/local-api.brief.md");
  writeFileSync(p, readFileSync(p, "utf8").replace("version: 1\n", "version: 1\nshort: Room status API\n"));
  const html = storybookHtml(dir);
  const d = dataOf(html);
  assert.equal(d.stories.find((s) => s.slug === "local-api").short, "Room status API");
  assert.deepEqual(d.checks.find((c) => c.id === "L6.3"), { id: "L6.3", check: "the secret is shown once; only its hash is stored", status: "not started", state: "not started", flow: "flow-local-api", file: "flow-local-api.html", num: 6, step: "3", stepTitle: "See it once" });
  assert.deepEqual(d.decisions, [{ id: "D-7", decision: "A check is built only when a test whose title names it passes", headline: "A check is built only when a test whose title names it passes", from: "flow-first-launch", file: null }]);
  assert.match(html, /<div id="sb-pal" class="sb-pal-wrap" hidden><div class="sb-pal" role="dialog"/);
  assert.match(html, /data-find aria-label="Search stories, checks, decisions, rules and kit parts">[\s\S]*?<span class="kbd">⌘K<\/span>/);
  // In the checks view a story named by short: reads by that name.
  assert.match(rowOf(view(html, "checks").split('data-by="status"')[1], "L6.3"), />Room status API · step 3</);
  rmSync(dir, { recursive: true });
});

test("the shell is a column, so the page fills the height whether or not the facts line shows (K1.6)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  rmSync(dir, { recursive: true });
  assert.match(html, /\.sb-main \{ display: flex; flex-direction: column;/);
  assert.match(html, /\.sb-body \{ flex: 1; min-height: 0;/);
  assert.match(html, /#sb-frame \{ display: block; width: 100%; height: 100%;/);
});

test("a page opened inside the storybook hides its own bar and takes the storybook's theme; alone it keeps its bar (K1.7)", () => {
  const dir = relayCopy();
  storybookHtml(dir);
  for (const page of ["kit.html", "flow-local-api.html"]) {
    const html = readFileSync(join(dir, page), "utf8");
    const runtime = html.split("kitflow-runtime")[1];
    assert.match(html, /<div class="kit-bar">/, `${page} keeps its bar when opened alone`);
    assert.match(runtime, /inSb=P\.has\('sb'\)/);
    // Settled in <head>, before the first paint, so the bar never shows and then hides (no jump between pages).
    const head = html.split("<body")[0];
    assert.match(head, /kitflow-embed[\s\S]*classList\.add\('in-storybook'\)[\s\S]*html\.in-storybook \.kit-bar\{display:none\}/);
    assert.match(head, /r\.style\.colorScheme=s/);
    assert.doesNotMatch(html, /kit-chips/, "the kit's sections are in the storybook's sidebar");
    assert.match(runtime, /if\(SCHEMES\.includes\(d\.kitScheme\)\)set\(d\.kitScheme\)/);
    assert.doesNotMatch(runtime, /typeof/);
  }
  assert.match(readFileSync(join(root, "plugins/kitflow/assets/kit.base.css"), "utf8"), /html\.in-storybook \.kit-bar \{ display: none; \}/);
  assert.match(storybookHtml(dir), /u\.search='\?sb&scheme='/);
  rmSync(dir, { recursive: true });
});

test("the kit's sections are under its row with their number of parts, each at its own address (K15.1)", () => {
  const dir = relayCopy();
  const html = storybookHtml(dir);
  const side = html.split('<div class="sb-ksecs">')[1].split("</div>")[0];
  assert.match(html, /data-route="kit">.*<\/a><div class="sb-ksecs">/, "right under the kit's row");
  const rows = [...side.matchAll(/href="#kit-([^"]+)" data-ksec="([^"]+)" title="([^"]+)"><span class="t">[^<]+<\/span>(?:<span class="n">(\d+)<\/span>)?/g)].map((m) => [m[1], m[2], m[3], Number(m[4] ?? 0)]);
  assert.deepEqual(rows.map((r) => r[2]), ["Foundations", "Controls", "Agents", "Messages", "Work and decisions", "Composer", "Window", "Overlays and feedback", "Empty, error, loading"]);
  assert.equal(rows.reduce((n, r) => n + r[3], 0), 22);
  const kit = readFileSync(join(dir, "kit.html"), "utf8");
  for (const [address, id] of rows) {
    assert.equal(address, id);
    assert.match(kit, new RegExp(`<h2 data-kit-sec="${id}" id="${id}"`), "the address is there, and the page can say when it is in view");
  }
  rmSync(dir, { recursive: true });
});

test("a kit, story and screen page starts its own bar with a link to the storybook at that page (K15.5)", () => {
  const dir = relayCopy();
  storybookHtml(dir);
  const pages = readdirSync(dir).filter((n) => /^(kit|flow-.*|screen-.*)\.html$/.test(n));
  assert.ok(pages.includes("kit.html") && pages.some((n) => n.startsWith("flow-")) && pages.some((n) => n.startsWith("screen-")));
  for (const n of pages) assert.match(readFileSync(join(dir, n), "utf8"), new RegExp(`<div class="kit-bar[^"]*"><a class="kit-home" href="index\\.html#${n.replace(".html", "")}"><svg[^>]*>.{0,60}</svg>Storybook</a>`), n);
  // It is a link and nothing more: a page opened alone stays where it is (D-37).
  assert.doesNotMatch(readFileSync(join(dir, "kit.html"), "utf8"), /location\s*=|location\.(?:href|replace|assign)/);
  rmSync(dir, { recursive: true });
});

test("a link a page writes as Flow N reads as that story's name; the bar and pager name stories (K1.8)", () => {
  const dir = relayCopy();
  const p = join(dir, "src/flow-hand-off.html");
  writeFileSync(p, readFileSync(p, "utf8").replace('<p class="story">', '<p class="xs">See <a href="flow-local-api.html">Flow 6</a> and <a href="flow-local-api.html#check-L6.3">Flow 6, step 3</a>; <a href="flow-x.html">Flow 99</a> stays.</p>\n<p class="story">'));
  const html = storybookHtml(dir);
  const page = readFileSync(join(dir, "flow-hand-off.html"), "utf8");
  assert.match(page, /<a href="flow-local-api\.html">Read room status from scripts with a personal API key<\/a>/);
  assert.match(page, /<a href="flow-local-api\.html#check-L6\.3">Read room status from scripts with a personal API key, step 3<\/a>/);
  assert.match(page, /<a href="flow-x\.html">Flow 99<\/a>/);
  assert.match(readFileSync(join(dir, "src/flow-hand-off.html"), "utf8"), />Flow 6<\/a>/, "the source is left alone");
  assert.match(html, /a\.title=dir\+': '\+s\.title/);
  assert.match(html, /crumb\(s\.sectionTitle\|\|s\.epicTitle,/);
  assert.equal(dataOf(html).stories[0].epicTitle, "Rooms that work together");
  rmSync(dir, { recursive: true });
});

test("decisions are grouped by story, newest first, each with a headline, its reasoning and the date (K1.11)", () => {
  const dir = relayCopy();
  writeFileSync(join(dir, "stories/decisions.md"), [
    "| ID | Decision | Date | From |",
    "|---|---|---|---|",
    "| D-1 | Keys are read only. Writing comes later, behind its own scope | 2026-11-01 | flow-local-api |",
    "| D-2 | Handoffs go to rooms on the same repo | 2026-11-03 | flow-hand-off |",
    "| D-3 | Keys expire after 30 days by default; the owner can pick up to 90 | 2026-11-02 | flow-local-api |",
    "",
  ].join("\n"));
  const decisions = view(storybookHtml(dir), "decisions");
  const groups = [...decisions.matchAll(/data-fold="decisions-([\w-]+)"[\s\S]*?<span class="sb-meta">([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(groups.map(([k, m]) => [k, m.replace(/, \d{4}$/, "")]), [["flow-hand-off", "1 decision · Nov 3"], ["flow-local-api", "2 decisions · Nov 2"]]);
  assert.ok(decisions.indexOf('data-dec-id="D-3"') < decisions.indexOf('data-dec-id="D-1"'), "newest decision first within a story");
  assert.match(decisions, /data-dec-id="D-1"[^>]*><span class="id">D-1<\/span><span class="hl">Keys are read only<\/span><span class="dt">Nov 1(?:, 2026)?<\/span><span class="why">Writing comes later, behind its own scope<\/span>/);
  assert.match(decisions, /<span class="hl">Keys expire after 30 days by default<\/span>[\s\S]*?<span class="why">the owner can pick up to 90<\/span>/);
  rmSync(dir, { recursive: true });
});

test("a replaced decision is struck through and names the decision that replaced it (K1.12)", () => {
  const dir = relayCopy();
  writeFileSync(join(dir, "stories/decisions.md"), [
    "| ID | Decision | Date | From |",
    "|---|---|---|---|",
    "| D-1 | Keys never expire (superseded by D-2) | 2026-11-01 | flow-local-api |",
    "| D-2 | Keys expire after 30 days | 2026-11-02 | flow-local-api |",
    "",
  ].join("\n"));
  const decisions = view(storybookHtml(dir), "decisions");
  assert.match(decisions, /<div class="sb-dec old" data-dec-id="D-1"[^>]*><span class="id">D-1<\/span><span class="hl">Keys never expire<\/span>[\s\S]*?<span class="by">superseded by D-2<\/span>/);
  assert.match(decisions, /<div class="sb-dec" data-dec-id="D-2"/);
  assert.match(decisions, /data-df="hide"[^>]*>Hide superseded</);
  assert.match(storybookHtml(dir), /\.sb-dec\.old \.hl \{[^}]*text-decoration: line-through/);
  rmSync(dir, { recursive: true });
});

// Story 1 v2 (#15): a story that is only a brief so far is in the storybook from the start.
function briefOnlyKit() {
  const dir = relayCopy();
  writeFileSync(
    join(dir, "stories/watchlist.brief.md"),
    `---
flow: watchlist
title: Keep a watchlist of rooms I might join
short: Watchlist
number: 7
preset: ux
platform: saas-console
roles: [workspace member]
stores_data: yes
epic: 2
issues: [31]
status: for approval
version: 1
---

## Story

As a workspace member, I keep a **watchlist** of rooms and see each one's \`status\` without joining it. See https://example.com/rooms.

## Screens

Starts from: Rooms › Watch

1. **Watchlist.** One room per line with its status. (L7.1, L7.2)
2. **Add a room.** Search and add. (L7.3)
3. **Remove.** Swipe or the menu. (L7.4)

## Data model

| Thing | Has |
|---|---|
| Room | name \\| status |

## Open

- Does a watched room notify me?
`,
  );
  return dir;
}

test("a story that is only a brief sits in its epic's chapter and under Needs you, marked as a brief with no screens yet (K1.14)", () => {
  const dir = briefOnlyKit();
  const html = storybookHtml(dir);
  const s = dataOf(html).stories.find((x) => x.slug === "watchlist");
  assert.ok(s, "the brief is a story");
  assert.equal(s.brief, true);
  assert.deepEqual([s.title, s.num, s.status, s.version, s.epic, s.issues, s.open], ["Keep a watchlist of rooms I might join", 7, "for approval", "1", "2", ["31"], 1]);
  assert.deepEqual(s.planned, { screens: 3, checks: 4 });
  const chapter = (html.match(/data-fold="epic-2"[\s\S]*?(?=data-fold="epic-)/) || [])[0] ?? "";
  assert.match(chapter, /href="#flow-watchlist"[^>]*data-status="for approval"[\s\S]*?<span>brief · v1<\/span><span>no screens yet, 3 screens, 4 checks planned<\/span>/);
  const needs = (html.match(/id="sb-needs"[\s\S]*?<\/div><\/div>/) || [])[0] ?? "";
  assert.match(needs, /href="#flow-watchlist"[\s\S]*?<span class="sb-why">waits for your approval · brief, no screens yet · v1<\/span>/);
  assert.match(html, /class="sb-srow s-warn" href="#flow-watchlist"[^>]*title="Keep a watchlist of rooms I might join · for approval · brief, no screens yet"/);
  assert.ok(!dataOf(html).checks.some((c) => c.file === "flow-watchlist.html"), "no checks are registered for a brief");
  rmSync(dir, { recursive: true });
});

test("opening a brief-only story shows the brief rendered; once the flow page exists it shows that page (K1.15)", () => {
  const dir = briefOnlyKit();
  storybookHtml(dir);
  const page = readFileSync(join(dir, "flow-watchlist.html"), "utf8");
  assert.match(page, /<meta name="kit:type" content="brief">/);
  assert.match(page, /<h1>Keep a watchlist of rooms I might join<\/h1>[\s\S]*?<b>For approval<\/b>, version 1<\/span><span>Brief, no screens yet/);
  assert.match(page, /<h2 class="sec-hd">Story<\/h2>\n<p class="story">As a workspace member, I keep a <b>watchlist<\/b> of rooms and see each one's <span class="mono">status<\/span>/);
  assert.match(page, /<ol><li><b>Watchlist\.<\/b> One room per line with its status\. \(L7\.1, L7\.2\)<\/li>/);
  assert.match(page, /<table class="tbl"><thead><tr><th>Thing<\/th><th>Has<\/th><\/tr><\/thead><tbody><tr><td>Room<\/td><td>name \| status<\/td><\/tr>/);
  assert.match(page, /<ul><li>Does a watched room notify me\?<\/li><\/ul>/);
  assert.doesNotMatch(page, /https?:\/\/example/, "a URL in a brief is shown as text, never a link");
  assert.match(page, /kitflow-runtime/, "it behaves like every page inside the storybook");
  assert.ok(!readdirSync(join(dir, "stories")).includes("watchlist.md"), "a brief has no markdown twin");
  // The flow is drawn: the same file is now the flow page, and the story reads as a built one.
  const flow = readFileSync(join(dir, "src/flow-hand-off.html"), "utf8")
    .replace(/<meta name="kit:epic" content="[^"]*">/, '<meta name="kit:epic" content="2">')
    .replace(/<meta name="kit:issues" content="[^"]*">/, '<meta name="kit:issues" content="31">')
    .replace(/<h1>[^<]*<\/h1>/, "<h1>Flow · Keep a watchlist of rooms I might join</h1>")
    .replaceAll('<section class="step"', '<section class="step" data-by-hand="copy: the same screens stand in for a new story"');
  writeFileSync(join(dir, "src/flow-watchlist.html"), flow);
  const b = join(dir, "stories/watchlist.brief.md");
  const hand = readFileSync(join(dir, "stories/hand-off.brief.md"), "utf8");
  writeFileSync(b, readFileSync(b, "utf8").replace(/^preset: ux$/m, `preset: ${hand.match(/^preset: (.*)$/m)[1]}`).replace("stores_data: yes", "stores_data: no").replace(/ \(L7\.[^)]*\)/g, ""));
  const run = build(dir);
  assert.equal(run.status, 0, run.stdout);
  const s = dataOf(readFileSync(join(dir, "index.html"), "utf8")).stories.find((x) => x.slug === "watchlist");
  assert.equal(s.brief, false);
  assert.ok(s.screens > 0);
  assert.match(readFileSync(join(dir, "flow-watchlist.html"), "utf8"), /<meta name="kit:type" content="flow">/);
  rmSync(dir, { recursive: true });
});

test("a brief with no flow page yet never fails or warns the build (K1.16)", () => {
  const dir = briefOnlyKit();
  const run = build(dir);
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /^built flow-watchlist\.html from the brief/m);
  assert.doesNotMatch(run.stdout, /watchlist[^\n]*(?:ERROR|warn)|(?:ERROR|warn)[^\n]*watchlist/);
  assert.match(run.stdout, /valid · 0 warning\(s\)/);
  rmSync(dir, { recursive: true });
});

test("the top bar ends with the Kitflow version the storybook was built with, the same as the plugin's (K3.1)", async () => {
  const dir = relayCopy();
  try {
    const { KITFLOW_VERSION } = await import(pathToFileURL(join(dir, "storybook.mjs")).href);
    const manifest = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
    // plugin.json owns the version; the marketplace entry may leave it out, but if it names one it must match.
    const listed = manifest(".claude-plugin/marketplace.json").plugins[0].version;
    const versions = listed === undefined ? {} : { ".claude-plugin/marketplace.json": listed };
    for (const path of ["plugins/kitflow/.claude-plugin/plugin.json", "plugins/kitflow/.codex-plugin/plugin.json", "plugins/kitflow/.cursor-plugin/plugin.json"]) versions[path] = manifest(path).version;
    for (const [path, version] of Object.entries(versions)) assert.equal(version, KITFLOW_VERSION, `${path} and assets/storybook.mjs name the same version`);
    const top = storybookHtml(dir).match(/<div class="sb-top">[\s\S]*?<\/div>\n/)[0];
    const v = KITFLOW_VERSION.replaceAll(".", "\\.");
    assert.match(top, new RegExp(`<span id="sb-kitflow" class="sb-kitflow" title="Built with Kitflow ${v}"><img [^>]*>Kitflow ${v}</span></div>\\n$`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the Kitflow mark is the tab icon and leads the version tag, inlined so the storybook stays offline (K4.1)", () => {
  const dir = relayCopy();
  try {
    const html = storybookHtml(dir);
    const icon = html.match(/<link rel="icon" type="image\/svg\+xml" href="(data:image\/svg\+xml,[^"]+)">/)?.[1];
    assert.ok(icon, "the storybook names an inline SVG tab icon");
    const svg = decodeURIComponent(icon.slice("data:image/svg+xml,".length));
    assert.match(svg, /^<svg [^>]*viewBox="0 0 512 512">[\s\S]*<\/svg>$/);
    for (const color of ["#B8A6FF", "#6D69EF", "#FFB38A"]) assert.ok(svg.includes(color), `the mark keeps the brand's ${color}`);
    const tags = [...html.matchAll(/<span(?: id="sb-kitflow")? class="sb-kitflow"[^>]*>(<img [^>]*>)Kitflow /g)].map((m) => m[1]);
    assert.equal(tags.length, 2, "the top bar's tag and the drawer's foot both carry the mark");
    for (const img of tags) assert.equal(img, `<img src="${icon}" alt="" width="14" height="14">`, "the same mark, decorative, so the tag still reads \"Kitflow <version>\"");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the README opens with the Kitflow lockup, light and dark, from brand/ (K4.3)", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const head = readme.slice(0, readme.indexOf("Turn a product"));
  for (const file of ["lockup-horizontal.svg", "lockup-horizontal-dark.svg"]) {
    assert.ok(head.includes(`brand/${file}`), `the README's first lines show ${file}`);
    assert.ok(existsSync(join(root, "brand", file)), `brand/${file} is in the repo`);
  }
  assert.match(head, /<picture>[\s\S]*prefers-color-scheme: dark[\s\S]*alt="Kitflow"[\s\S]*<\/picture>/);
});

test("a Needs you row keeps its name whole: the reason gives way on a wide screen, and sits under the name on a phone (#24)", () => {
  const css = readFileSync(join(root, "plugins/kitflow/assets", "storybook.mjs"), "utf8");
  assert.match(css, /\.sb-need > \.sb-nm \{ flex-shrink: 0; max-width: 60%; \}/, "on a wide screen the name never shrinks below its text, up to 60% of the row");
  assert.match(css, /\n  \.sb-need > \.sb-nm, \.sb-need > \.sb-why \{ white-space: normal; \}/, "on a phone both wrap, the reason under the name");
});

test("a story edited, built and then committed builds the same page again; dates are author dates (#16)", () => {
  const dir = relayCopy();
  try {
    const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: "2025-03-04T10:00:00Z", GIT_COMMITTER_DATE: "2025-05-06T10:00:00Z" } });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "relay");
    const first = storybookHtml(dir);
    assert.match(first, /changed Mar 4</, "the author date, not the committer date; the newest story year goes without saying");
    assert.doesNotMatch(first, /May 6/);
    const brief = join(dir, "stories/hand-off.brief.md");
    writeFileSync(brief, `${readFileSync(brief, "utf8")}\nOne more line.\n`);
    const now = new Date();
    const edited = storybookHtml(dir);
    const [y, m, d] = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
    assert.match(edited, new RegExp(`changed ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}<`), "an uncommitted edit is changed today");
    git("add", "-A");
    spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "edit"], { cwd: dir });
    assert.equal(storybookHtml(dir), edited, "committing the edit the same day changes nothing on the page");
    assert.ok(y >= 2025);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The Style page (story 10): STYLE.md's rules, the stories that bent them, and the Designer's review on each story.
const ruleOf = (html, id) => html.split('<div class="sb-dec sb-rule').find((r) => r.includes(`data-rule-id="${id}"`))?.split(/<\/div><div class="sb-fold|<\/div><\/div>/)[0] ?? "";

test("the Style page lists every active rule in its STYLE.md group, with its number, title and full text (K10.1)", () => {
  const dir = relayCopy();
  try {
    const html = storybookHtml(dir);
    assert.match(html, /<a class="sb-srow link" href="#decisions"[\s\S]*?<\/a>\s*<a class="sb-srow link" href="#style" data-route="style">[\s\S]*?<span class="t">Style<\/span><span class="n">5<\/span>/);
    const style = view(html, "style");
    const groups = [...style.matchAll(/data-sby="group">[\s\S]*?(?=<div class="sb-groups" data-sby="bent")/g)][0][0];
    assert.deepEqual([...groups.matchAll(/<b>([^<]+)<\/b><span class="sb-meta">/g)].map((m) => m[1]), ["Words", "Layout", "Look", "Retired"], "the file's groups in order; an empty group is left out");
    assert.deepEqual([...groups.matchAll(/data-rule-id="(S\d+)"/g)].map((m) => m[1]), ["S1", "S6", "S3", "S5", "S4", "S2"]);
    const s5 = ruleOf(style, "S5");
    assert.match(s5, /<span class="id">S5<\/span><span class="hl">Three word buttons only<\/span>/);
    assert.match(s5, /<span class="why">primary \(one per screen\), plain, ghost\. A small action on an item is an icon button with its name in a tooltip, 26px on desktop\.<\/span>/, "the full text, without its source");
    assert.match(html, /"style":\{"meta":"5 rules from your comments · 1 retired · STYLE\.md"/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a kit with no STYLE.md has no Style entry at all", () => {
  const dir = relayCopy();
  try {
    rmSync(join(dir, "STYLE.md"));
    const html = storybookHtml(dir);
    assert.doesNotMatch(html, /data-route="style"|<section data-view="style"/);
    assert.match(html, /"style":null/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("each rule shows its source under it, and a story the source names links to it by name (K10.2)", () => {
  const dir = relayCopy();
  try {
    const style = view(storybookHtml(dir), "style");
    assert.match(ruleOf(style, "S6"), /<span class="by">kit interview, Nov 28\. Owner, Nov 30, on hand-off step 2: &quot;one thing at a time, please&quot; · <a href="#flow-hand-off">Hand off from planning to a worker room<\/a><\/span>/);
    assert.match(ruleOf(style, "S4"), /<span class="by">kit interview, Nov 28<\/span>/);
    assert.doesNotMatch(ruleOf(style, "S4"), /<a /, "a source that names no story links nothing");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a rule bent in a story's newest design review says so and opens to each story, its version and why (K10.3)", () => {
  const dir = relayCopy();
  try {
    let style = view(storybookHtml(dir), "style");
    const s5 = ruleOf(style, "S5");
    assert.match(s5, /<button type="button" class="chip" data-bent aria-expanded="false">bent in 1 story<\/button>/);
    assert.match(s5, /<div class="sb-bents" hidden><span class="by"><a href="#flow-hand-off">Hand off from planning to a worker room<\/a> · v1 · two primaries show, because the card stays as it was behind the sheet and only the sheet can be used<\/span>/);
    assert.doesNotMatch(ruleOf(style, "S1"), /bent in/);
    // Most bent first lists the same rules, the bent ones first.
    const bent = style.split('data-sby="bent"')[1];
    assert.deepEqual([...bent.matchAll(/data-rule-id="(S\d+)"/g)].map((m) => m[1]).slice(0, 2), ["S5", "S6"]);
    // A newer review that bends nothing: only the newest review counts.
    const brief = join(dir, "stories/hand-off.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/(\| 1 \| 2026-12-29 \| fbdb371 \| (\w+) \|[^\n]*\n)/, "$1| 1 | 2026-12-30 | fbdb371 | $2 | none | none | none |\n"));
    style = view(storybookHtml(dir), "style");
    assert.doesNotMatch(style, /bent in/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("retired rules sit folded at the end, struck through, each with what replaced it (K10.9)", () => {
  const dir = relayCopy();
  try {
    const style = view(storybookHtml(dir), "style");
    const groups = style.split('data-sby="bent"')[0];
    const retired = groups.split('<div class="sb-fold" data-fold="style-retired" data-fold-default="shut">')[1] ?? "";
    assert.ok(retired, "a Retired group that starts folded");
    assert.match(retired, /<div class="sb-dec sb-rule old" data-rule-id="S2"[^>]*><span class="id">S2<\/span><span class="hl">icon buttons<\/span><span class="dt">to Nov 30<\/span><span class="why">&quot;icon buttons are 26px with the name in a tooltip&quot;\. Merged into S5/);
    assert.doesNotMatch(retired, /data-fold="style-/, "after every active group");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the Designer's question rides on the story's Needs you line, and leaves with a newer review (K10.4)", () => {
  const dir = relayCopy();
  try {
    let home = view(storybookHtml(dir), "home");
    const line = (h) => h.match(/<a class="sb-need" href="#flow-hand-off">[\s\S]*?<\/a>/)?.[0] ?? "";
    assert.match(line(home), /<span class="sb-why">waits for your approval · v1 · Designer asks: Cancel and Not now both close the sheet, but only Not now drops the handoff\. Keep both, or leave Not now on the card only\?<\/span>/);
    assert.match(home, /Waiting on you<\/span><span class="v">2</, "a story still waits once");
    const brief = join(dir, "stories/hand-off.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/(\| 1 \| 2026-12-29 \| fbdb371 \| (\w+) \|[^\n]*\n)/, "$1| 1 | 2026-12-30 | fbdb371 | $2 | none | none | none |\n"));
    home = view(storybookHtml(dir), "home");
    assert.doesNotMatch(line(home), /Designer asks/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a story page shows its newest design review as one chip row that opens the three lists (K10.5)", () => {
  const dir = relayCopy();
  try {
    storybookHtml(dir);
    const page = readFileSync(join(dir, "flow-hand-off.html"), "utf8");
    const head = page.match(/<header class="sp-head">[\s\S]*?<\/header>/)[0];
    assert.match(head, /<details class="sp-review"><summary><span class="chip">Designer<\/span><span class="chip">6 fixed<\/span><span class="chip">2 deviations<\/span><span class="chip warn">1 for you<\/span><span class="chip line mono">STYLE @fbdb371<\/span><\/summary>/);
    assert.match(head, /<b>Fixed<\/b><ul><li><span class="mono">S1<\/span> steps 1–4: work item, model, money and MR ids are mono<\/li>/);
    assert.match(head, /<b>Deviations<\/b><ul><li><span class="mono">S5<\/span> step 2: two primaries show/);
    assert.match(head, /<b>For you<\/b><ul><li>step 2: Cancel and Not now both close the sheet/);
    // designer: off shows no row.
    const kb = join(dir, "kit.brief.md");
    writeFileSync(kb, readFileSync(kb, "utf8").replace(/^---\n/, "---\ndesigner: off\n"));
    storybookHtml(dir);
    assert.doesNotMatch(readFileSync(join(dir, "flow-hand-off.html"), "utf8").match(/<header class="sp-head">[\s\S]*?<\/header>/)[0], /sp-review/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a story redrawn after its newest design review says only that the review is out of date, in grey (K10.8)", () => {
  const dir = relayCopy();
  try {
    const src = join(dir, "src/flow-hand-off.html");
    writeFileSync(src, readFileSync(src, "utf8").replace(/<div class="hcard">[\s\S]*?<\/ul>/, '<div class="hcard">'));
    const run = build(dir);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const head = readFileSync(join(dir, "flow-hand-off.html"), "utf8").match(/<header class="sp-head">[\s\S]*?<\/header>/)[0];
    assert.match(head, /<span class="sp-review"><span class="chip">Designer<\/span><span class="chip line">review out of date<\/span><\/span>/);
    assert.doesNotMatch(head, /fixed|deviation|warn">1 for you/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
