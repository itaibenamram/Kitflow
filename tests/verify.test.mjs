// Proof (story 2, verified checks): proof: off | show | require in kit.brief.md, show by default. A check is proven
// by evidence that exists and a last run that passed; done without that reads as grey unproven. After approval the
// build works out where a story stands. The owner sees one sentence per story and one rolled-up Needs you line; under
// require the build stops while a check marked done is not proven.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-proof-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs", "walk.mjs", "verify.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

function edit(dir, file, from, to) {
  const p = join(dir, file);
  const before = readFileSync(p, "utf8");
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(p, after);
}

const node = (dir, ...args) => spawnSync(process.execPath, args.map((a, i) => (i === 0 ? join(dir, a) : a)), { cwd: dir, encoding: "utf8" });
const build = (dir) => node(dir, "build.mjs");
const out = (r) => r.stdout + r.stderr;

// A git repo with one commit per call; when sets both the author and committer date.
function git(dir, ...args) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
function commit(dir, message, when = "2026-01-01T10:00:00Z") {
  git(dir, "add", "-A");
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", message], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when },
  });
  assert.equal(r.status, 0, r.stderr);
  return git(dir, "rev-parse", "--short", "HEAD");
}

const proof = (dir, level) => edit(dir, "kit.brief.md", /^tracker: .*$/m, (m) => `${m}\nproof: ${level}`);

// local-api becomes "in development" in PR #5; its checks are rewritten as given (id → [status, evidence, verified]).
function building(dir, pr = 5) {
  edit(dir, "src/flow-local-api.html", "<title>", '<meta name="kit:status" content="in development">\n<title>');
  edit(dir, "stories/local-api.brief.md", /^status: .*$/m, `status: in development\nprs: [${pr}]`);
}
function setChecks(dir, rows, { six = true } = {}) {
  const p = join(dir, "stories/checks.md");
  let md = readFileSync(p, "utf8");
  if (six) md = md.replace("| ID | Check | Status | Flow |\n| --- | --- | --- | --- |", "| ID | Check | Status | Flow | Evidence | Verified |\n| --- | --- | --- | --- | --- | --- |");
  const wide = /\| Evidence \| Verified \|/.test(md);
  for (const [id, [status, evidence = "", verified = ""]] of Object.entries(rows)) {
    md = md.replace(new RegExp(`^\\| ${id.replace(".", "\\.")} \\| ([^|]+) \\| [^|]+ \\| ([^|]+) \\|.*$`, "m"), (_, text, flow) => `| ${id} | ${text.trim()} | ${status} | ${flow.trim()} |${wide ? ` ${evidence} | ${verified} |` : ""}`);
  }
  writeFileSync(p, md);
}
// A test file and a screenshot the evidence can name.
function evidenceFiles(dir) {
  mkdirSync(join(dir, "tests"), { recursive: true });
  writeFileSync(join(dir, "tests/keys.test.mjs"), 'test("keys list shows label and prefix", () => {});\n');
  mkdirSync(join(dir, "shots"), { recursive: true });
  writeFileSync(join(dir, "shots/L6.3.png"), "\x89PNG", "latin1");
}

const data = (dir) => JSON.parse(readFileSync(join(dir, "index.html"), "utf8").match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, "<"));
const view = (html, name) => (html.match(new RegExp(`<section[^>]*data-view="${name}"[^>]*>([\\s\\S]*?)</section>`)) || [])[1] ?? "";
const rowOf = (html, id) => (html.match(new RegExp(`<tr[^>]*>(?:(?!</tr>)[\\s\\S])*?>${id.replace(".", "\\.")}<(?:(?!</tr>)[\\s\\S])*</tr>`)) || [])[0] ?? "";

const PASS = "pass 2026-12-01 by agent";
const ALL = ["L6.1", "L6.2", "L6.3", "L6.5", "L6.6"];
const allProven = (dir, opts = { six: false }) => setChecks(dir, Object.fromEntries(ALL.map((id) => [id, ["done", "shots/L6.3.png", PASS]])), opts);
const approve = (dir, prs = "") => {
  edit(dir, "src/flow-local-api.html", 'content="in development"', 'content="approved"');
  edit(dir, "stories/local-api.brief.md", /^status: .*\n(?:prs: .*\n)?/m, `status: approved\n${prs && `prs: ${prs}\n`}`);
};
const approve2 = (dir, prs) => edit(dir, "stories/local-api.brief.md", /^status: .*\n(?:prs: .*\n)?/m, `status: approved\nprs: ${prs}\n`);
const story = (dir) => data(dir).stories.find((x) => x.slug === "local-api");
const home = (dir) => view(readFileSync(join(dir, "index.html"), "utf8"), "home");

// A relay kit in git: local-api built in PR #5 with L6.1 proven, L6.3 proven by a screenshot, L6.2 done with no evidence,
// L6.5 failed, L6.6 not started.
function provenKit() {
  const dir = relayCopy();
  evidenceFiles(dir);
  building(dir);
  git(dir, "init", "-q");
  commit(dir, "start");
  setChecks(dir, {
    "L6.1": ["done", "tests/keys.test.mjs › keys list shows label and prefix", PASS],
    "L6.2": ["done"],
    "L6.3": ["done", "shots/L6.3.png", PASS],
    "L6.5": ["done", "tests/keys.test.mjs › keys list shows label and prefix", "fail 2026-12-01 by agent"],
  });
  return { dir };
}

test("done without existing evidence reads as unproven, and counts as not proven everywhere (K2.1)", () => {
  const { dir } = provenKit();
  const r = build(dir);
  assert.equal(r.status, 0, out(r));
  const d = data(dir);
  const state = Object.fromEntries(d.checks.map((c) => [c.id, c.state]));
  assert.equal(state["L6.1"], "proven");
  assert.equal(state["L6.2"], "unproven");
  assert.equal(state["L6.5"], "failed");
  assert.equal(state["L6.6"], "not started");
  // The KPI, the markdown twin and the page count proven, never done.
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.match(html, /<span class="k">Checks proven<\/span><span class="v">2 <small>of 16<\/small>/);
  const twin = readFileSync(join(dir, "stories/local-api.md"), "utf8");
  assert.match(twin, /- \[x\] `L6\.1`/);
  assert.match(twin, /- \[ \] `L6\.2` .*\(unproven\)/);
  assert.match(twin, /- \[ \] `L6\.5` .*\(failed\)/);
  rmSync(dir, { recursive: true });
});

test("a proof chip opens to its evidence, the result, the date and who ran it, and names no commit (K2.2)", () => {
  const { dir } = provenKit();
  build(dir);
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  const row = rowOf(checks.split('data-by="status"')[0], "L6.3");
  assert.match(row, /<button type="button" class="sb-proof proven" data-ev="L6\.3" aria-expanded="false" aria-controls="ev-L6\.3"/);
  assert.match(row, /<div class="sb-ev" id="ev-L6\.3" hidden>.*shots\/L6\.3\.png.*<span>pass · Dec 1 · looked at by agent<\/span>/);
  // Unproven says why; the table header names the column Proof.
  assert.match(rowOf(checks, "L6.2"), /class="sb-proof unproven"[\s\S]*no evidence named; add a test, a walk or a screenshot/);
  assert.match(rowOf(checks, "L6.5"), /failed on 2026-12-01/);
  assert.match(checks, /<th>Proof<\/th>/);
  // The chip toggles its evidence.
  assert.match(readFileSync(join(dir, "index.html"), "utf8"), /const ev=el\.closest\('\[data-ev\]'\)/);
  rmSync(dir, { recursive: true });
});

test("a story says how much is proven in one sentence, and its page chips take the same states (K2.3)", () => {
  const { dir } = provenKit();
  build(dir);
  const s = data(dir).stories.find((x) => x.slug === "local-api");
  assert.equal(s.proof.sentence, "2 of 5 proven (1 by picture, 1 typed) · 1 unproven · 1 failed · 1 not started");
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  assert.match(checks, /<span class="sb-meta">2 of 5 proven \(1 by picture, 1 typed\) · 1 unproven · 1 failed · 1 not started<\/span>/);
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  assert.match(page, /data-check="L6\.1" data-proof="proven"/);
  assert.match(page, /data-check="L6\.2" data-proof="unproven" title="unproven: no evidence named/);
  assert.match(page, /data-check="L6\.5" data-proof="failed"/);
  assert.match(page, /\/\* kitflow-proof \*\//);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /^Proof: 2 of 5 proven \(1 by picture, 1 typed\) · 1 unproven · 1 failed · 1 not started$/m);
  rmSync(dir, { recursive: true });
});

test("built-but-unproven stories roll up into one Needs you line as soon as the PR merges, and leave when proven (K2.4)", () => {
  const { dir } = provenKit();
  setChecks(dir, { "L6.6": ["done"] }, { six: false });
  let r = build(dir);
  assert.doesNotMatch(home(dir), /built, not proven/i, "not before the PR merges");
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.equal(home(dir).match(/\d+ stor(?:y|ies) built, not proven/g).length, 1, "one line, never one per story or check");
  assert.match(home(dir), /<details class="sb-roll"><summary class="sb-need"><span class="sb-strip acc"><\/span><span class="sb-nm">1 story built, not proven<\/span><span class="sb-why">3 checks have no test or screenshot that passed<\/span>/);
  assert.match(home(dir), /<\/summary>[\s\S]*Read room status[\s\S]*<span class="sb-why">2 of 5 proven · 1 failed · PR #5 merged<\/span>/);
  assert.match(home(dir), /data-f="status" data-v="built, not proven"[^>]*>Built, not proven /);
  assert.match(out(r), /^proof: 1 story built, not proven: local-api \(PR #5 merged\)\.$/m);
  // Every check proven: the line goes.
  allProven(dir);
  r = build(dir);
  assert.doesNotMatch(home(dir), /built, not proven/i);
  assert.doesNotMatch(out(r), /built, not proven/);
  rmSync(dir, { recursive: true });
});

test("recording a pass writes the evidence, result, date and who ran it, needs no commit, and marks the check done (K2.5)", () => {
  // No git at all: nothing about a record needs a commit.
  const dir = relayCopy();
  evidenceFiles(dir);
  const checks = () => readFileSync(join(dir, "stories/checks.md"), "utf8");
  const record = (...args) => node(dir, "validate.mjs", "--record", ...args);
  const today = new Date().toISOString().slice(0, 10);
  let r = record("L6.3", "pass", "shots/L6.3.png", "--by", "agent");
  assert.equal(r.status, 0, out(r));
  assert.equal(out(r), `L6.3  pass ${today} by agent · marked done\n`);
  assert.match(checks(), /^\| ID \| Check \| Status \| Flow \| Evidence \| Verified \|$/m);
  assert.match(checks(), /^\| --- \| --- \| --- \| --- \|---\|---\|$/m);
  assert.ok(checks().includes(`| L6.3 | the secret is shown once; only its hash is stored | done | flow-local-api | shots/L6.3.png | pass ${today} by agent |`), checks());
  // Other rows are left as they were and read as empty cells.
  assert.match(checks(), /^\| L6\.1 \| keys list shows label, prefix, expiry and last use \| not started \| flow-local-api \|$/m);
  assert.equal(build(dir).status, 0);
  assert.equal(data(dir).checks.find((c) => c.id === "L6.3").state, "proven");
  // A failed run keeps the check done: it was built, and now it reads failed.
  r = record("L6.3", "fail", "shots/L6.3.png");
  assert.equal(out(r), `L6.3  fail ${today} by agent\n`);
  assert.ok(checks().includes(`| done | flow-local-api | shots/L6.3.png | fail ${today} by agent |`), checks());
  // A script that still passes --sha works, whatever the commit, and hears that it isn't needed.
  r = record("--sha=deadbee", "L6.1", "pass", "shots/L6.3.png");
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /--sha isn't needed/);
  assert.ok(checks().includes(`| done | flow-local-api | shots/L6.3.png | pass ${today} by agent |`), checks());
  // A pull request number may stand beside evidence, never in place of it.
  r = record("L6.2", "pass", "PR #5");
  assert.equal(r.status, 1);
  assert.match(out(r), /a pass names its evidence, a test, a walk or a screenshot; nothing was recorded/);
  assert.equal(record("L6.2", "pass", "PR #5 · shots/L6.3.png").status, 0);
  // An unknown check is refused.
  assert.equal(record("L9.9", "pass", "shots/L6.3.png").status, 1);
  rmSync(dir, { recursive: true });
});

test("after upgrading, existing done rows read grey unproven and the build prints one summary line (K2.6)", () => {
  const dir = relayCopy();
  setChecks(dir, Object.fromEntries(["L4.1", "L4.2", "L4.3", "L6.1", "L6.2"].map((id) => [id, ["done"]])), { six: false });
  const r = build(dir);
  assert.equal(r.status, 0, out(r));
  const text = out(r);
  assert.match(text, /^proof: 5 checks are marked done and not proven\.\n {7}Run node kit\/verify\.mjs <story> to prove them, story by story\.$/m);
  assert.doesNotMatch(text, /^warn .*(?:unproven|evidence)/m, "no warning per check");
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.match(rowOf(view(html, "checks"), "L4.1"), /class="sb-proof unproven"/);
  assert.doesNotMatch(html, /sb-proof claimed|>claimed</);
  rmSync(dir, { recursive: true });
});

test("under require, a check marked done and not proven fails the build before the merge as well as after (K2.7)", () => {
  const { dir } = provenKit();
  proof(dir, "require");
  commit(dir, "proof: require", "2025-12-01T12:00:00Z");
  // PR #5 is still open. What is still to build is named and never fails the build.
  const error = /ERROR local-api: 2 checks are marked done and not proven:\n {4} {2}L6\.2 {2}no evidence named; add a test, a walk or a screenshot\n {4} {2}L6\.5 {2}failed on 2026-12-01\n {4}Fix them and run node kit\/verify\.mjs local-api\.\n {4}Still to build: L6\.6\.\n/;
  let r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), error);
  commit(dir, "Add keys (#5)", "2026-01-03T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 1);
  assert.match(out(r), error);
  // Proven: only the check still to build is left, and the build passes.
  setChecks(dir, { "L6.2": ["done", "shots/L6.3.png", PASS], "L6.5": ["done", "shots/L6.3.png", PASS] }, { six: false });
  assert.equal(build(dir).status, 0);
  // A failed run holds the build whatever the check's status says.
  setChecks(dir, { "L6.6": ["partly", "shots/L6.3.png", "fail 2026-12-02 by agent"] }, { six: false });
  r = build(dir);
  assert.equal(r.status, 1);
  assert.match(out(r), /ERROR local-api: 1 check is not proven:\n {4} {2}L6\.6 {2}failed on 2026-12-02/);
  rmSync(dir, { recursive: true });
});

test("under require, a story that merged before the rule, or names no pull request, only warns (K2.7)", () => {
  const { dir } = provenKit();
  setChecks(dir, { "L6.5": ["done"] }, { six: false }); // not proven; a failed check never only warns
  // Merged at 08:00 UTC, written in another time zone: dates are compared as times, never as text.
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00+02:00");
  proof(dir, "require");
  // Turned on but not committed yet: everything already built only warns.
  let r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /^warn {2}local-api: 2 checks are marked done and not proven:[\s\S]*It merged before proof: require, so this only warns/m);
  commit(dir, "proof: require", "2026-01-02T09:00:00Z");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  // The next part's pull request is held to it, open or merged.
  edit(dir, "stories/local-api.brief.md", "prs: [5]", "prs: [5, 6]");
  assert.equal(build(dir).status, 1, "open");
  commit(dir, "Merge pull request #6 from relay/local-api-2", "2026-01-04T10:00:00Z");
  assert.equal(build(dir).status, 1, "merged after the rule");
  // An approved story nobody named a pull request for.
  approve(dir);
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /^warn {2}local-api: 2 checks[\s\S]*It names no pull request, so this only warns\./m);
  // "prs: none" is an answer, not a gap: nothing will merge later, so it is held now.
  edit(dir, "stories/local-api.brief.md", "status: approved", "status: approved\nprs: none");
  r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /^ERROR local-api: 2 checks are marked done and not proven/m);
  rmSync(dir, { recursive: true });
});

test("a failed check always stops a build under require, whatever git can't see", () => {
  const { dir } = provenKit();
  proof(dir, "require");
  setChecks(dir, { "L6.2": ["done", "shots/L6.3.png", PASS] }, { six: false });
  const fails = (why) => { const r = build(dir); assert.equal(r.status, 1, `${why}: ${out(r)}`); assert.doesNotMatch(out(r), /so this only warns/, why); };
  fails("no pull request merged yet");
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
  fails("merged before the rule");
  approve(dir);
  fails("names no pull request");
  approve2(dir, "none");
  fails("prs: none");
  approve2(dir, "[5]");
  rmSync(join(dir, ".git"), { recursive: true });
  fails("no git");
  rmSync(dir, { recursive: true });
});

test("a story built across several pull requests stays in development until its last check is done and its last pull request has merged (K2.12)", () => {
  const { dir } = provenKit();
  proof(dir, "require");
  commit(dir, "proof: require", "2025-12-01T12:00:00Z");
  approve(dir, "[5, 6]");
  // Part 1 merged with four checks proven; L6.6 comes with part 2.
  setChecks(dir, { "L6.2": ["done", "shots/L6.3.png", PASS], "L6.5": ["done", "shots/L6.3.png", PASS] }, { six: false });
  commit(dir, "Merge pull request #5 from relay/keys-part-1", "2026-01-02T10:00:00Z");
  let r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.equal(story(dir).status, "in development");
  assert.equal(story(dir).proof.sentence, "4 of 5 proven (3 by picture, 1 typed) · 1 not started");
  assert.match(home(dir), /Being built[\s\S]*4 of 5 proven · PRs #5 merged, #6 open/);
  assert.match(readFileSync(join(dir, "flow-local-api.html"), "utf8"), /PRs #5 merged, #6 open/);
  // An old check that rests on a pull request number alone waits until that one merges, and never fails the build.
  setChecks(dir, { "L6.6": ["done", "PR #6"] }, { six: false });
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  // Its last check is proven on the branch, and the pull request is still open.
  allProven(dir);
  build(dir);
  assert.equal(story(dir).status, "in development");
  commit(dir, "Merge pull request #6 from relay/keys-part-2", "2026-01-04T10:00:00Z");
  build(dir);
  assert.equal(story(dir).status, "shipped");
  rmSync(dir, { recursive: true });
});

test("an approved story whose checks are all done, but not all proven, reads built, not proven, with nobody editing its brief (K2.13)", () => {
  const { dir } = provenKit();
  approve(dir);
  let r = build(dir);
  assert.equal(story(dir).status, "approved", "a check is still to build and no pull request is named");
  setChecks(dir, { "L6.6": ["done"] }, { six: false });
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.equal(story(dir).status, "built, not proven");
  assert.match(home(dir), /1 story built, not proven[\s\S]*2 of 5 proven · 1 failed · no PR named/);
  assert.match(readFileSync(join(dir, "flow-local-api.html"), "utf8"), /<b>Built, not proven<\/b>/);
  assert.match(readFileSync(join(dir, "map/map.md"), "utf8"), /built, not proven/);
  assert.match(out(node(dir, "ask.mjs", "find", "room status", "--kind", "story")), /built, not proven/);
  assert.match(readFileSync(join(dir, "stories/local-api.brief.md"), "utf8"), /^status: approved$/m);
  // Everything proven and still no pull request: nothing says the code is in, so the build asks.
  allProven(dir);
  r = build(dir);
  assert.equal(story(dir).status, "in development");
  assert.match(out(r), /warn {2}stories\/local-api\.brief\.md: every check is proven and no pull request is named; add prs:/);
  rmSync(dir, { recursive: true });
});

test("once every check is proven and its pull request merges, the next build reads shipped, with no edit to the story (K2.14)", () => {
  for (const merge of ["Merge pull request #5 from relay/local-api", "Add keys (#5)"]) {
    const { dir } = provenKit();
    approve(dir, "[5]");
    allProven(dir);
    build(dir);
    assert.equal(story(dir).status, "in development");
    const brief = readFileSync(join(dir, "stories/local-api.brief.md"), "utf8");
    commit(dir, merge, "2026-01-02T10:00:00Z");
    const r = build(dir);
    assert.equal(r.status, 0, out(r));
    assert.equal(story(dir).status, "shipped", merge);
    assert.match(readFileSync(join(dir, "flow-local-api.html"), "utf8"), /<b>Shipped<\/b>/);
    assert.equal(readFileSync(join(dir, "stories/local-api.brief.md"), "utf8"), brief);
    rmSync(dir, { recursive: true });
  }
  // A project without pull requests ships on proof alone; what waits for the owner never ships by itself.
  const { dir } = provenKit();
  approve(dir, "none");
  allProven(dir);
  build(dir);
  assert.equal(story(dir).status, "shipped");
  edit(dir, "src/flow-local-api.html", 'content="approved"', 'content="for approval"');
  edit(dir, "stories/local-api.brief.md", "status: approved", "status: for approval");
  build(dir);
  assert.equal(story(dir).status, "for approval");
  rmSync(dir, { recursive: true });
});

test("a record that names a commit still counts, whether or not that commit exists (K2.15)", () => {
  const { dir } = provenKit();
  setChecks(dir, { "L6.1": ["done", "shots/L6.3.png", "pass 2026-12-01 @deadbee by agent"], "L6.2": ["done", "shots/L6.3.png", `pass 2026-12-01 @${git(dir, "rev-parse", "--short", "HEAD")} by agent`] }, { six: false });
  build(dir);
  const state = Object.fromEntries(data(dir).checks.map((c) => [c.id, c.state]));
  assert.deepEqual([state["L6.1"], state["L6.2"]], ["proven", "proven"]);
  assert.doesNotMatch(view(readFileSync(join(dir, "index.html"), "utf8"), "checks"), /deadbee/);
  rmSync(dir, { recursive: true });
});

test("when every named pull request has merged and checks are still to build, the build and Being built say so (K2.16)", () => {
  const { dir } = provenKit();
  let r = build(dir);
  assert.doesNotMatch(out(r), /still to build/);
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /^merged, with checks still to build: local-api \(PR #5 merged · 1 to build\)\.$/m);
  assert.match(home(dir), /Being built[\s\S]*2 of 5 proven · 1 failed · PR #5 merged · 1 to build/);
  // The next part is named: nothing to say.
  edit(dir, "stories/local-api.brief.md", "prs: [5]", "prs: [5, 6]");
  assert.doesNotMatch(out(build(dir)), /still to build/);
  rmSync(dir, { recursive: true });
});


test("proof: off leaves proof out, show only warns, require adds the gate (K2.8)", () => {
  for (const level of ["off", "show", "require"]) {
    const { dir } = provenKit();
    if (level !== "show") proof(dir, level);
    setChecks(dir, { "L6.6": ["done"] }, { six: false });
    commit(dir, `proof ${level}`, "2026-01-01T12:00:00Z");
    commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
    const r = build(dir);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
    if (level === "off") {
      assert.equal(r.status, 0, out(r));
      assert.doesNotMatch(out(r), /proof:/);
      assert.doesNotMatch(html, /class="sb-proof|Checks proven|data-v="built, not proven"|<th>Proof<\/th>/);
      assert.equal(story(dir).status, "shipped", "done is enough");
      assert.match(html, /<span class="k">Checks done<\/span><span class="v">5 <small>of 16/);
      assert.doesNotMatch(page, /data-proof=|kitflow-proof/);
      assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /- \[x\] `L6\.2`/);
    } else if (level === "show") {
      assert.equal(r.status, 0, out(r));
      assert.match(out(r), /^proof: 1 story built, not proven/m);
      assert.doesNotMatch(out(r), /ERROR/);
    } else {
      assert.equal(r.status, 1, out(r));
      assert.match(out(r), /ERROR local-api: 3 checks are marked done and not proven/);
    }
    rmSync(dir, { recursive: true });
  }
  // A word that isn't a level is an error.
  const dir = relayCopy();
  proof(dir, "strict");
  assert.match(out(build(dir)), /ERROR kit\.brief\.md: proof: "strict" must be one of: off, show, require/);
  rmSync(dir, { recursive: true });
});

test("evidence that doesn't exist (a test or a screenshot) makes the check unproven (K2.9)", () => {
  const { dir } = provenKit();
  setChecks(dir, {
    "L6.1": ["done", "tests/keys.test.mjs › a test nobody wrote", PASS],
    "L6.2": ["done", "tests/missing.test.mjs › keys", PASS],
    "L6.3": ["done", "shots/L6.3-phone.png", PASS],
  }, { six: false });
  build(dir);
  const state = (id) => data(dir).checks.find((c) => c.id === id).state;
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  for (const id of ["L6.1", "L6.2", "L6.3"]) assert.equal(state(id), "unproven");
  assert.match(rowOf(checks, "L6.1"), /tests\/keys\.test\.mjs has no test named (?:&quot;|")a test nobody wrote/);
  assert.match(rowOf(checks, "L6.2"), /evidence tests\/missing\.test\.mjs does not exist/);
  assert.match(rowOf(checks, "L6.3"), /evidence shots\/L6\.3-phone\.png does not exist/);
  rmSync(dir, { recursive: true });
});

test("a four-column checks.md still builds, and a six-column row with a bar in its text keeps its evidence (K2.6, K1.10)", async () => {
  const dir = relayCopy();
  assert.equal(build(dir).status, 0);
  setChecks(dir, { "L6.3": ["done", "shots/L6.3.png", "pass 2026-12-01 @abc1234 by agent"] });
  edit(dir, "stories/checks.md", "the secret is shown once; only its hash is stored", "the secret | its hash");
  const { readChecks, registryProblems } = await import(join(dir, "validate.mjs"));
  assert.deepEqual(readChecks(dir).get("L6.3"), { check: "the secret | its hash", status: "done", flow: "flow-local-api", evidence: "shots/L6.3.png", verified: "pass 2026-12-01 @abc1234 by agent" });
  assert.deepEqual(registryProblems(dir), [{ file: "stories/checks.md", id: "L6.3", cells: 7, expected: 6 }]);
  rmSync(dir, { recursive: true });
});

test("in a clone without its history, proof reads the same, named pull requests are taken as merged, and one warning says so (K2.11)", () => {
  const src = relayCopy();
  evidenceFiles(src);
  building(src);
  proof(src, "require");
  git(src, "init", "-q");
  commit(src, "branch work");
  allProven(src, { six: true });
  commit(src, "Add keys (#5)", "2026-01-03T10:00:00Z");
  commit(src, "later work on main", "2026-01-04T10:00:00Z");
  let r = build(src);
  assert.equal(r.status, 0, out(r));
  assert.doesNotMatch(out(r), /history/);
  assert.equal(story(src).status, "shipped");
  // CI's usual checkout: only HEAD, so the merge isn't there.
  const dir = mkdtempSync(join(tmpdir(), "kitflow-proof-shallow-"));
  rmSync(dir, { recursive: true });
  git(tmpdir(), "clone", "-q", "--depth", "1", pathToFileURL(src).href, dir);
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.deepEqual(out(r).split("\n").filter((l) => /history/.test(l)), ["warn  this clone has no history, so merges can't be seen. Named pull requests are taken as merged. Fetch with fetch-depth: 0 to check them."]);
  assert.equal(data(dir).checks.find((x) => x.id === "L6.1").state, "proven");
  assert.equal(story(dir).status, "shipped");
  // An unproven check reads unproven there too, and require stops the build: it can't see enough to excuse a story.
  setChecks(dir, { "L6.2": ["done"] }, { six: false });
  r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /^ERROR local-api: 1 check is marked done and not proven:[\s\S]*Merges can't be seen here[^\n]*fetch-depth: 0/m);
  assert.equal(story(dir).status, "built, not proven");
  rmSync(src, { recursive: true });
  rmSync(dir, { recursive: true });
});
