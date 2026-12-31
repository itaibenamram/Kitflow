// The opt-in tracker: off by default; when a kit turns it on, every flow names its epic and issues,
// the brief and the page agree, and the build links them through the tracker's adapter without calling it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-tracker-"));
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

const TRACKER = /^tracker: .*$/m;
const run = (dir, script) => spawnSync(process.execPath, [join(dir, script)], { encoding: "utf8" });
const out = (r) => r.stdout + r.stderr;

function trackerOff(dir) {
  edit(dir, "kit.brief.md", TRACKER, "tracker: off");
}

function noIssues(dir) {
  for (const slug of ["hand-off", "local-api"]) {
    edit(dir, `src/flow-${slug}.html`, /\n<meta name="kit:epic"[^>]*>\n<meta name="kit:issues"[^>]*>/, "");
    edit(dir, `stories/${slug}.brief.md`, /^epic: .*\nissues: .*\n/m, "");
  }
}

test("with the tracker on, each flow links its epic and issues in the facts under its name", () => {
  const dir = relayCopy();
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  const head = (page.match(/<header class="sp-head">[\s\S]*?<\/header>/) || [])[0];
  assert.match(head, /Epic <a href="https:\/\/github\.com\/relay-app\/relay\/issues\/5"[^>]*>Relay from your own scripts<\/a><\/span><span class="sp-x">Issues <a [^>]*issues\/21"[^>]*>#21<\/a>, <a [^>]*issues\/22"[^>]*>#22<\/a><\/span>/);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /Epic: \[#5\]\(https:\/\/github\.com\/relay-app\/relay\/issues\/5\) · Issues: \[#21\]\(.*\/issues\/21\), \[#22\]\(.*\/issues\/22\)/);
  rmSync(dir, { recursive: true });
});

test("a GitLab tracker links to its own host and issue path", () => {
  const dir = relayCopy();
  edit(dir, "kit.brief.md", TRACKER, "tracker: { kind: gitlab, repo: relay/app, host: git.relay.dev }");
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  assert.match(readFileSync(join(dir, "flow-hand-off.html"), "utf8"), /href="https:\/\/git\.relay\.dev\/relay\/app\/-\/issues\/14"/);
  rmSync(dir, { recursive: true });
});

test("with the tracker on, a flow with no epic or no issue fails: no issue, no story", () => {
  const dir = relayCopy();
  noIssues(dir);
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /ERROR src\/flow-hand-off\.html: needs <meta name="kit:epic"/);
  assert.match(out(r), /ERROR src\/flow-hand-off\.html: needs <meta name="kit:issues"/);
  rmSync(dir, { recursive: true });
});

test("with the tracker off, flows need no epic or issues, and nothing new shows", () => {
  const dir = relayCopy();
  trackerOff(dir);
  noIssues(dir);
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /valid · 0 warning/);
  assert.doesNotMatch(readFileSync(join(dir, "flow-local-api.html"), "utf8"), /kit-issues/);
  assert.doesNotMatch(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /Epic:|Issues:/);
  rmSync(dir, { recursive: true });
});

test("with the tracker off, numbers a flow does carry show as plain text, never links", () => {
  const dir = relayCopy();
  trackerOff(dir);
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, out(r));
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  assert.match(page, /<span class="sp-x">Epic Relay from your own scripts<\/span><span class="sp-x">Issues #21, #22<\/span>/);
  assert.doesNotMatch(page, /https:\/\/github\.com/);
  rmSync(dir, { recursive: true });
});

test("a brief and page that disagree on epic or issues fail the build", () => {
  const dir = relayCopy();
  edit(dir, "stories/local-api.brief.md", /^epic: 5$/m, "epic: 6");
  edit(dir, "stories/local-api.brief.md", /^issues: .*$/m, "issues: [21]");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /ERROR stories\/local-api\.brief\.md: epic 6 doesn't match the page \(kit:epic 5\)/);
  assert.match(out(r), /ERROR stories\/local-api\.brief\.md: issues \[21\] don't match the page \(kit:issues 21, 22\)/);
  rmSync(dir, { recursive: true });
});

test("issues are numbers only, and the order doesn't matter", () => {
  const dir = relayCopy();
  edit(dir, "stories/local-api.brief.md", /^issues: .*$/m, "issues: [22, 21]");
  assert.equal(run(dir, "validate.mjs").status, 0);
  edit(dir, "src/flow-hand-off.html", '<meta name="kit:issues" content="14">', '<meta name="kit:issues" content="PROJ-14">');
  edit(dir, "stories/hand-off.brief.md", /^issues: .*$/m, "issues: [PROJ-14]");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /"PROJ-14" is not an issue number/);
  rmSync(dir, { recursive: true });
});

test("an epic missing from stories/epics.md warns", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", '<meta name="kit:epic" content="5">', '<meta name="kit:epic" content="9">');
  edit(dir, "stories/local-api.brief.md", /^epic: 5$/m, "epic: 9");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /warn {2}src\/flow-local-api\.html: epic 9 has no row in stories\/epics\.md/);
  rmSync(dir, { recursive: true });
});

test("a tracker without a kind or repo is a kit error", () => {
  const dir = relayCopy();
  edit(dir, "kit.brief.md", TRACKER, "tracker: { kind: jira }");
  const r = run(dir, "validate.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /ERROR kit\.brief\.md: tracker needs kind: github \| gitlab and repo: owner\/name/);
  rmSync(dir, { recursive: true });
});

test("a link to anywhere but the kit's own tracker still fails the build", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-hand-off.html", "<h3>", '<h3><a href="https://github.com/someone-else/repo/issues/1">x</a>');
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 1);
  assert.match(out(r), /src\/flow-hand-off\.html: outside link/);
  rmSync(dir, { recursive: true });
});

test("the storybook data carries each story's epic and issues", async () => {
  const dir = relayCopy();
  assert.equal(run(dir, "build.mjs").status, 0);
  const data = JSON.parse((readFileSync(join(dir, "index.html"), "utf8").match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/) || [])[1]);
  const story = data.stories.find((s) => s.slug === "local-api");
  assert.equal(story.epic, "5");
  assert.deepEqual(story.issues, ["21", "22"]);
  rmSync(dir, { recursive: true });
});
