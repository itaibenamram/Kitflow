// A story's life past approval: the build works out in development and shipped; changed and reopened keep the
// version they change in kit/history/ with a ## History row; a reopen names its new issue when the tracker is on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-life-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

function edit(dir, file, from, to) {
  const p = join(dir, file);
  const before = readFileSync(p, "utf8");
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(p, after);
}

const run = (dir, ...args) => spawnSync(process.execPath, [join(dir, ...args.slice(0, 1)), ...args.slice(1)], { encoding: "utf8" });
const out = (r) => r.stdout + r.stderr;

function setStatus(dir, slug, status) {
  edit(dir, `src/flow-${slug}.html`, /(?:<meta name="kit:status"[^>]*>\n)?(?=<title>)/, `<meta name="kit:status" content="${status}">\n`);
  edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}`);
}

// What story-revise does before a reopen: keep the built page, and give it a History row.
function keepVersion(dir, slug, { row = true, status = "approved", issues = "21, 22" } = {}) {
  run(dir, "build.mjs"); // writes the built page even when the flow doesn't validate yet
  mkdirSync(join(dir, "history"), { recursive: true });
  cpSync(join(dir, `flow-${slug}.html`), join(dir, `history/flow-${slug}.v1.html`));
  if (row) {
    const p = join(dir, `stories/${slug}.brief.md`);
    writeFileSync(p, `${readFileSync(p, "utf8").trimEnd()}\n\n## History\n\n| Version | Date | Status | Why it changed | Issues |\n|---|---|---|---|---|\n| v1 | 2026-11-20 | ${status} | "Keys should be limited to some rooms" | ${issues} |\n`);
  }
}

function changedRow(dir, slug, why) {
  edit(dir, `src/flow-${slug}.html`, '<h2 class="sec-hd">What this flow needs</h2>', `<section id="changed"><h2 class="sec-hd">What changed</h2><table class="tbl"><tr><th>Was</th><th>Now</th><th>Why</th></tr><tr><td>v1: every room</td><td>reopened</td><td>${why}</td></tr></table></section>\n  <h2 class="sec-hd">What this flow needs</h2>`);
}

test("a brief that still says in development or shipped reads as approved with the code started, and the build works out the rest", () => {
  const dir = relayCopy();
  const status = () => JSON.parse(readFileSync(join(dir, "index.html"), "utf8").match(/id="sb-data">([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, "<")).stories.find((s) => s.slug === "local-api").status;
  for (const word of ["in development", "shipped"]) {
    setStatus(dir, "local-api", word);
    const r = run(dir, "build.mjs");
    assert.equal(r.status, 0, out(r));
    assert.equal(status(), "in development", `${word}, with checks still to build`);
  }
  rmSync(dir, { recursive: true });
});

test("prs: none lets a project without pull requests build and ship a story, and shows no PR", () => {
  const dir = relayCopy();
  edit(dir, "stories/local-api.brief.md", /^status: .*$/m, "status: in development\nprs: none");
  let r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  setStatus(dir, "local-api", "shipped");
  r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  assert.doesNotMatch(readFileSync(join(dir, "index.html"), "utf8") + readFileSync(join(dir, "flow-local-api.html"), "utf8"), /PR #none/);
  rmSync(dir, { recursive: true });
});

test("a reopened flow keeps the version it reopens in history, and says why", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "reopened");
  let r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /a reopened flow keeps the version it reopens: copy kit\/flow-local-api\.html to history\/flow-local-api\.v1\.html/);
  assert.match(out(r), /a reopened flow needs <section id="changed">/);
  keepVersion(dir, "local-api", { issues: "21, 22" });
  changedRow(dir, "local-api", "Issue #30: keys limited to some rooms");
  edit(dir, "src/flow-local-api.html", '<meta name="kit:issues" content="21, 22">', '<meta name="kit:issues" content="21, 22, 30">');
  edit(dir, "stories/local-api.brief.md", /^issues: .*$/m, "issues: [21, 22, 30]");
  r = run(dir, "validate.mjs");
  assert.equal(r.status, 0, out(r));
  rmSync(dir, { recursive: true });
});

test("with the tracker on, a reopen needs an issue the last settled version didn't have", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "reopened");
  keepVersion(dir, "local-api", { issues: "21, 22" });
  changedRow(dir, "local-api", "Keys limited to some rooms");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /reopened, but every issue in kit:issues was already in v1; add the issue that reopens it/);
  rmSync(dir, { recursive: true });
});

test("with the tracker off, a reopen needs no issue", () => {
  const dir = relayCopy();
  edit(dir, "kit.brief.md", /^tracker: .*$/m, "tracker: off");
  setStatus(dir, "local-api", "changed");
  keepVersion(dir, "local-api");
  changedRow(dir, "local-api", "Reword the expiry line");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 0, out(r));
  rmSync(dir, { recursive: true });
});

test("a history row needs its copy, and a copy needs its row", () => {
  const dir = relayCopy();
  keepVersion(dir, "local-api", { row: false });
  let r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /ERROR stories\/local-api\.brief\.md: history\/flow-local-api\.v1\.html has no row in the brief's ## History table \(run node kit\/build\.mjs --adopt-history\)/);
  rmSync(join(dir, "history/flow-local-api.v1.html"));
  const p = join(dir, "stories/local-api.brief.md");
  writeFileSync(p, `${readFileSync(p, "utf8").trimEnd()}\n\n## History\n\n| Version | Date | Status | Why it changed | Issues |\n|---|---|---|---|---|\n| v1 | 2026-11-20 | approved | x | — |\n`);
  r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /history row v1 has no copy at history\/flow-local-api\.v1\.html/);
  rmSync(dir, { recursive: true });
});

test("a settled flow with copies but no rows only warns", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "approved");
  keepVersion(dir, "local-api", { row: false });
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /warn {2}stories\/local-api\.brief\.md: history\/flow-local-api\.v1\.html has no row.*\(fix it in the next version\)/);
  rmSync(dir, { recursive: true });
});

test("--adopt-history writes a row for each copy, with the Why the next version gave", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "approved");
  keepVersion(dir, "local-api", { row: false });
  changedRow(dir, "local-api", "Keys should be limited to some rooms");
  const r = run(dir, "build.mjs", "--adopt-history");
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /adopted 1 past version\(s\) into stories\/local-api\.brief\.md/);
  const brief = readFileSync(join(dir, "stories/local-api.brief.md"), "utf8");
  assert.match(brief, /## History\n\n\| Version \| Date \| Status \| Why it changed \| Issues \|\n\|---\|---\|---\|---\|---\|\n\| v1 \| \d{4}-\d\d-\d\d \| approved \| Keys should be limited to some rooms \| 21, 22 \|\n/);
  assert.doesNotMatch(out(run(dir, "validate.mjs")), /has no row/);
  assert.doesNotMatch(out(run(dir, "build.mjs", "--adopt-history")), /adopted/);
  rmSync(dir, { recursive: true });
});

test("a past version gets a bar that links to the current one, once", () => {
  const dir = relayCopy();
  keepVersion(dir, "local-api");
  assert.equal(run(dir, "build.mjs").status, 0);
  assert.equal(run(dir, "build.mjs").status, 0);
  const page = readFileSync(join(dir, "history/flow-local-api.v1.html"), "utf8");
  assert.equal(page.split("kit-past").length - 1, 1);
  assert.match(page, /<span class="chip warn">past version<\/span><span class="sm">v1 · for approval<\/span><span class="grow"><\/span><a class="sm" href="\.\.\/flow-local-api\.html">Open the current version<\/a>/);
  rmSync(dir, { recursive: true });
});

test("the markdown twin lists past versions with their Why", () => {
  const dir = relayCopy();
  keepVersion(dir, "local-api");
  assert.equal(run(dir, "build.mjs").status, 0);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /## Past versions\n\n\| Version \| Date \| Status \| Why it changed \| Page \|\n[^\n]*\n\| v1 \| 2026-11-20 \| approved \| "Keys should be limited to some rooms" \| history\/flow-local-api\.v1\.html \|/);
  rmSync(dir, { recursive: true });
});

test("the storybook asks for you on reopened and changed flows", () => {
  const dir = relayCopy();
  edit(dir, "kit.brief.md", /^tracker: .*$/m, "tracker: off");
  setStatus(dir, "local-api", "changed");
  keepVersion(dir, "local-api");
  changedRow(dir, "local-api", "Reword the expiry line");
  assert.equal(run(dir, "build.mjs").status, 0);
  const home = (readFileSync(join(dir, "index.html"), "utf8").match(/<section data-view="home">([\s\S]*?)<\/section>/) || [])[1];
  const needs = home.split("sb-chapter")[0];
  assert.match(needs, /Needs you[\s\S]*Read room status[\s\S]*chip warn">changed</);
  assert.ok(existsSync(join(dir, "history/flow-local-api.v1.html")));
  rmSync(dir, { recursive: true });
});

test("decided is no longer a page status", () => {
  const dir = relayCopy();
  setStatus(dir, "hand-off", "decided");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /kit:status must be one of: draft, for approval, approved, in development, shipped, changed, reopened/);
  rmSync(dir, { recursive: true });
});
