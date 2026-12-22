// Proof (story 2, verified checks): proof: off | show | require in kit.brief.md, show by default. A check is proven
// only by evidence that exists and a Verified cell whose commit resolves; done without that reads as grey unproven.
// The owner sees one sentence per story and one rolled-up Needs you line; under require the build stops a built story
// while any of its checks is not proven.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-proof-"));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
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
  edit(dir, "src/flow-local-api.html", /<meta name="kit:status" content="[^"]*">/, '<meta name="kit:status" content="in development">');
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
  writeFileSync(join(dir, "shots/L6.3.png"), "png");
}

const data = (dir) => JSON.parse(readFileSync(join(dir, "index.html"), "utf8").match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, "<"));
const view = (html, name) => (html.match(new RegExp(`<section[^>]*data-view="${name}"[^>]*>([\\s\\S]*?)</section>`)) || [])[1] ?? "";
const rowOf = (html, id) => (html.match(new RegExp(`<tr[^>]*>(?:(?!</tr>)[\\s\\S])*?>${id.replace(".", "\\.")}<(?:(?!</tr>)[\\s\\S])*</tr>`)) || [])[0] ?? "";

// A relay kit in git: local-api built in PR #5 with L6.1 proven, L6.3 proven by a screenshot, L6.2 done with no evidence,
// L6.5 failed, L6.6 not started.
function provenKit() {
  const dir = relayCopy();
  evidenceFiles(dir);
  building(dir);
  git(dir, "init", "-q");
  const sha = commit(dir, "start");
  setChecks(dir, {
    "L6.1": ["done", "tests/keys.test.mjs › keys list shows label and prefix", `pass 2026-12-01 @${sha} by agent`],
    "L6.2": ["done"],
    "L6.3": ["done", "shots/L6.3.png", `pass 2026-12-01 @${sha} by agent`],
    "L6.5": ["done", "tests/keys.test.mjs › keys list shows label and prefix", `fail 2026-12-01 @${sha} by agent`],
  });
  return { dir, sha };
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

test("a proof chip opens to its evidence, the result, the date, the commit and who ran it (K2.2)", () => {
  const { dir, sha } = provenKit();
  build(dir);
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  const row = rowOf(checks.split('data-by="status"')[0], "L6.3");
  assert.match(row, /<button type="button" class="sb-proof proven" data-ev="L6\.3" aria-expanded="false" aria-controls="ev-L6\.3"/);
  assert.match(row, /<div class="sb-ev" id="ev-L6\.3" hidden>.*shots\/L6\.3\.png.*pass · Dec 1 @/);
  assert.ok(row.includes(`@${sha}`) && row.includes("by agent"), row);
  // Unproven says why; the table header names the column Proof.
  assert.match(rowOf(checks, "L6.2"), /class="sb-proof unproven"[\s\S]*no evidence named; add a screenshot or a test/);
  assert.match(checks, /<th>Proof<\/th>/);
  // The chip toggles its evidence.
  assert.match(readFileSync(join(dir, "index.html"), "utf8"), /const ev=el\.closest\('\[data-ev\]'\)/);
  rmSync(dir, { recursive: true });
});

test("a story says how much is proven in one sentence, and its page chips take the same states (K2.3)", () => {
  const { dir } = provenKit();
  build(dir);
  const s = data(dir).stories.find((x) => x.slug === "local-api");
  assert.equal(s.proof.sentence, "2 of 5 proven · 1 unproven · 1 failed · 1 not started");
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  assert.match(checks, /<span class="sb-meta">2 of 5 proven · 1 unproven · 1 failed · 1 not started<\/span>/);
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  assert.match(page, /data-check="L6\.1" data-proof="proven"/);
  assert.match(page, /data-check="L6\.2" data-proof="unproven" title="unproven: no evidence named/);
  assert.match(page, /data-check="L6\.5" data-proof="failed"/);
  assert.match(page, /\/\* kitflow-proof \*\//);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /^Proof: 2 of 5 proven · 1 unproven · 1 failed · 1 not started$/m);
  rmSync(dir, { recursive: true });
});

test("built-but-unproven stories roll up into one Needs you line as soon as the PR merges, and leave when proven (K2.4)", () => {
  const { dir, sha } = provenKit();
  let r = build(dir);
  let home = view(readFileSync(join(dir, "index.html"), "utf8"), "home");
  assert.doesNotMatch(home, /built, not proven/, "not before the PR merges");
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  home = view(readFileSync(join(dir, "index.html"), "utf8"), "home");
  assert.equal(home.match(/built, not proven/g).length, 1, "one line, never one per story or check");
  assert.match(home, /<details class="sb-roll"><summary class="sb-need"><span class="sb-strip bad"><\/span><span class="sb-nm">1 story built, not proven<\/span><span class="sb-why">Read room status from scripts with a personal API key \(PR #5, 1 failed\)<\/span>/);
  assert.match(out(r), /^proof: 1 story built, not proven: local-api \(PR #5\)\.$/m);
  // Every check proven: the line goes.
  setChecks(dir, Object.fromEntries(["L6.1", "L6.2", "L6.3", "L6.5", "L6.6"].map((id) => [id, ["done", "shots/L6.3.png", `pass 2026-12-01 @${sha} by agent`]])), { six: false });
  r = build(dir);
  assert.doesNotMatch(view(readFileSync(join(dir, "index.html"), "utf8"), "home"), /built, not proven/);
  assert.doesNotMatch(out(r), /built, not proven/);
  rmSync(dir, { recursive: true });
});

test("verify records pass or fail, the date, the commit and who ran it, widening a four-column checks.md (K2.5)", () => {
  const dir = relayCopy();
  evidenceFiles(dir);
  git(dir, "init", "-q");
  const sha = commit(dir, "start");
  const r = node(dir, "validate.mjs", "--record", "L6.3", "pass", "shots/L6.3.png", "--by", "agent");
  assert.equal(r.status, 0, out(r));
  const md = readFileSync(join(dir, "stories/checks.md"), "utf8");
  assert.match(md, /^\| ID \| Check \| Status \| Flow \| Evidence \| Verified \|$/m);
  assert.match(md, /^\| --- \| --- \| --- \| --- \|---\|---\|$/m);
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(md.includes(`| L6.3 | the secret is shown once; only its hash is stored | not started | flow-local-api | shots/L6.3.png | pass ${today} @${sha} by agent |`), md);
  // Other rows are left as they were and read as empty cells.
  assert.match(md, /^\| L6\.1 \| keys list shows label, prefix, expiry and last use \| not started \| flow-local-api \|$/m);
  assert.equal(build(dir).status, 0);
  assert.equal(data(dir).checks.find((c) => c.id === "L6.3").state, "proven");
  // An unknown check is refused.
  assert.equal(node(dir, "validate.mjs", "--record", "L9.9", "pass", "x").status, 1);
  rmSync(dir, { recursive: true });
});

test("after upgrading, existing done rows read grey unproven and the build prints one summary line (K2.6)", () => {
  const dir = relayCopy();
  setChecks(dir, Object.fromEntries(["L4.1", "L4.2", "L4.3", "L6.1", "L6.2"].map((id) => [id, ["done"]])), { six: false });
  const r = build(dir);
  assert.equal(r.status, 0, out(r));
  const text = out(r);
  assert.match(text, /^proof: 5 checks are marked done with no evidence and now read as unproven\.\n {7}Run kitflow:verify <story> to prove them, story by story\.$/m);
  assert.doesNotMatch(text, /^warn .*(?:unproven|evidence)/m, "no warning per check");
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.match(rowOf(view(html, "checks"), "L4.1"), /class="sb-proof unproven"/);
  assert.doesNotMatch(html, /sb-proof claimed|>claimed</);
  rmSync(dir, { recursive: true });
});

test("under require, a built story fails the build while any check is unproven, naming each one (K2.7)", () => {
  const { dir } = provenKit();
  proof(dir, "require");
  commit(dir, "proof: require", "2025-12-01T12:00:00Z");
  // All checks done is enough to fire the gate, with or without a merged PR.
  setChecks(dir, { "L6.6": ["done"] }, { six: false });
  let r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /ERROR src\/flow-local-api\.html: local-api: all checks done, but 3 checks are not proven:\n {4}L6\.2 {2}no evidence named; add a screenshot or a test\n {4}L6\.5 {2}failed on @\w+\n {4}L6\.6 {2}no evidence named[^\n]*\n {4}Fix them and run kitflow:verify local-api\./);
  // A merged PR fires it too; in development, a check not started is still to build, not unproven.
  setChecks(dir, { "L6.6": ["not started"] }, { six: false });
  assert.equal(build(dir).status, 0, "not built yet: no gate");
  commit(dir, "Add keys (#5)", "2026-01-03T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 1);
  assert.match(out(r), /local-api: PR #5 merged, but 2 checks are not proven:\n {4}L6\.2 [^\n]*\n {4}L6\.5 [^\n]*\n {4}Fix them and run kitflow:verify local-api\.\n {4}Still to build \(not held to proof while in development\): L6\.6\./);
  rmSync(dir, { recursive: true });
});

test("a story built before proof: require only warns; its next version must pass (K2.7)", () => {
  const { dir } = provenKit();
  // Merged at 08:00 UTC, written in another time zone: dates are compared as times, never as text.
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00+02:00");
  proof(dir, "require");
  // Turned on but not committed yet: everything already built only warns.
  let r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /^warn {2}src\/flow-local-api\.html: local-api: PR #5 merged, but 2 checks are not proven:[\s\S]*built before proof: require, so this only warns/m);
  commit(dir, "proof: require", "2026-01-02T09:00:00Z");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  // A PR merged after the rule is held to it.
  edit(dir, "stories/local-api.brief.md", "prs: [5]", "prs: [5, 6]");
  commit(dir, "Merge pull request #6 from relay/local-api-2", "2026-01-04T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /ERROR src\/flow-local-api\.html: local-api: PR #5, #6 merged, but 2 checks are not proven/);
  rmSync(dir, { recursive: true });
});

test("a story built across several PRs holds only its delivered checks to proof while in development (K2.12)", () => {
  const { dir, sha } = provenKit();
  proof(dir, "require");
  commit(dir, "proof: require", "2025-12-01T12:00:00Z");
  // Part 1 merged with L6.1, L6.2, L6.3 and L6.5 delivered and proven; L6.6 is not started yet.
  setChecks(dir, Object.fromEntries(["L6.2", "L6.5"].map((id) => [id, ["done", "shots/L6.3.png", `pass 2026-12-01 @${sha} by agent`]])), { six: false });
  commit(dir, "Merge pull request #5 from relay/keys-part-1", "2026-01-02T10:00:00Z");
  let r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.doesNotMatch(out(r), /not proven/);
  assert.doesNotMatch(view(readFileSync(join(dir, "index.html"), "utf8"), "home"), /built, not proven/);
  // The storybook still shows what shipped and what hasn't.
  assert.equal(data(dir).stories.find((x) => x.slug === "local-api").proof.sentence, "4 of 5 proven · 1 not started");

  // Part 2 is in PR #6: L6.6 is done on its branch and names PR #6, so it waits until #6 merges.
  edit(dir, "stories/local-api.brief.md", "prs: [5]", "prs: [5, 6]");
  setChecks(dir, { "L6.6": ["done", "PR #6"] }, { six: false });
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  commit(dir, "Merge pull request #6 from relay/keys-part-2", "2026-01-04T10:00:00Z");
  r = build(dir);
  assert.equal(r.status, 1, "merged: now it must be proven");
  assert.match(out(r), /local-api: PR #5, #6 merged, but 1 check is not proven:\n {4}L6\.6 {2}not verified yet/);

  // Shipped holds every check to proof, done or not.
  setChecks(dir, { "L6.6": ["not started"] }, { six: false });
  edit(dir, "src/flow-local-api.html", 'content="in development"', 'content="shipped"');
  edit(dir, "stories/local-api.brief.md", "status: in development", "status: shipped");
  r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /local-api: PR #5, #6 merged, but 1 check is not proven:\n {4}L6\.6 {2}not started/);
  rmSync(dir, { recursive: true });
});

test("an approved story with a merged PR is held to every check, and the error says how to split it (K2.12)", () => {
  const { dir } = provenKit();
  proof(dir, "require");
  edit(dir, "src/flow-local-api.html", 'content="in development"', 'content="approved"');
  edit(dir, "stories/local-api.brief.md", "status: in development", "status: approved");
  commit(dir, "proof: require", "2025-12-01T12:00:00Z");
  commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
  const r = build(dir);
  assert.equal(r.status, 1, out(r));
  assert.match(out(r), /local-api: PR #5 merged, but 3 checks are not proven:[\s\S]*L6\.6 {2}not started[\s\S]*If this story is built across several PRs, set status: in development; then only checks already done must be proven\./);
  rmSync(dir, { recursive: true });
});

test("proof: off changes nothing, show only warns, require adds the gate (K2.8)", () => {
  for (const level of ["off", "show", "require"]) {
    const { dir } = provenKit();
    if (level !== "show") proof(dir, level);
    commit(dir, `proof ${level}`, "2026-01-01T12:00:00Z");
    commit(dir, "Merge pull request #5 from relay/local-api", "2026-01-02T10:00:00Z");
    const r = build(dir);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
    if (level === "off") {
      assert.equal(r.status, 0, out(r));
      assert.doesNotMatch(out(r), /proof:/);
      assert.doesNotMatch(html, /class="sb-proof|Checks proven|built, not proven|<th>Proof<\/th>/);
      assert.match(html, /<span class="k">Checks done<\/span><span class="v">4 <small>of 16/);
      assert.doesNotMatch(page, /data-proof=|kitflow-proof/);
      assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /- \[x\] `L6\.2`/);
    } else if (level === "show") {
      assert.equal(r.status, 0, out(r));
      assert.match(out(r), /^proof: 1 story built, not proven/m);
      assert.doesNotMatch(out(r), /ERROR/);
    } else {
      assert.equal(r.status, 1, out(r));
      assert.match(out(r), /ERROR .*local-api: PR #5 merged/);
    }
    rmSync(dir, { recursive: true });
  }
  // A word that isn't a level is an error.
  const dir = relayCopy();
  proof(dir, "strict");
  assert.match(out(build(dir)), /ERROR kit\.brief\.md: proof: "strict" must be one of: off, show, require/);
  rmSync(dir, { recursive: true });
});

test("evidence that doesn't exist (test, screenshot, commit) leaves the check unproven (K2.9)", () => {
  const { dir, sha } = provenKit();
  setChecks(dir, {
    "L6.1": ["done", "tests/keys.test.mjs › a test nobody wrote", `pass 2026-12-01 @${sha} by agent`],
    "L6.2": ["done", "tests/missing.test.mjs › keys", `pass 2026-12-01 @${sha} by agent`],
    "L6.3": ["done", "shots/L6.3-phone.png", `pass 2026-12-01 @${sha} by agent`],
    "L6.6": ["done", "shots/L6.3.png", "pass 2026-12-01 @abcdef1 by agent"],
  }, { six: false });
  build(dir);
  const why = (id) => data(dir).checks.find((c) => c.id === id);
  const checks = view(readFileSync(join(dir, "index.html"), "utf8"), "checks");
  assert.equal(why("L6.1").state, "unproven");
  assert.match(rowOf(checks, "L6.1"), /tests\/keys\.test\.mjs has no test named &quot;a test nobody wrote&quot;|tests\/keys\.test\.mjs has no test named "a test nobody wrote"/);
  assert.equal(why("L6.2").state, "unproven");
  assert.match(rowOf(checks, "L6.2"), /evidence tests\/missing\.test\.mjs does not exist/);
  assert.equal(why("L6.3").state, "unproven");
  assert.match(rowOf(checks, "L6.3"), /evidence shots\/L6\.3-phone\.png does not exist/);
  // A commit that doesn't resolve: under show the check is proven with "commit unknown"; under require it is unproven.
  assert.equal(why("L6.6").state, "proven");
  assert.match(rowOf(checks, "L6.6"), /@abcdef1 \(commit unknown\)/);
  proof(dir, "require");
  build(dir);
  assert.equal(why("L6.6").state, "unproven");
  assert.match(rowOf(view(readFileSync(join(dir, "index.html"), "utf8"), "checks"), "L6.6"), /commit @abcdef1 doesn&#39;t resolve|commit @abcdef1 doesn't resolve/);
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

// Story 2 v3 (#17, #18): proof survives a squash merge and a shallow CI clone.
test("--record --sha records against the given commit, such as the squash commit on main, and refuses one that doesn't resolve (K2.10)", () => {
  const dir = relayCopy();
  evidenceFiles(dir);
  git(dir, "init", "-q");
  const merged = commit(dir, "Add keys (#5)");
  commit(dir, "later work on main", "2026-01-02T10:00:00Z");
  const full = git(dir, "rev-parse", merged);
  let r = node(dir, "validate.mjs", "--record", "L6.3", "pass", "shots/L6.3.png", "--sha", full, "--by", "agent");
  assert.equal(r.status, 0, out(r));
  const today = new Date().toISOString().slice(0, 10);
  assert.match(readFileSync(join(dir, "stories/checks.md"), "utf8"), new RegExp(`\\| L6\\.3 \\|.*\\| shots/L6\\.3\\.png \\| pass ${today} @${merged} by agent \\|$`, "m"), "written short, the given commit, not HEAD");
  // --sha=<ref> works too, and the evidence stays the evidence when flags come first.
  r = node(dir, "validate.mjs", "--record", "--sha=HEAD~1", "L6.1", "pass", "shots/L6.3.png");
  assert.equal(r.status, 0, out(r));
  assert.match(readFileSync(join(dir, "stories/checks.md"), "utf8"), new RegExp(`\\| L6\\.1 \\|.*\\| shots/L6\\.3\\.png \\| pass ${today} @${merged} by agent \\|$`, "m"));
  // A commit that isn't here is refused, and nothing is written.
  const before = readFileSync(join(dir, "stories/checks.md"), "utf8");
  r = node(dir, "validate.mjs", "--record", "L6.2", "pass", "shots/L6.3.png", "--sha", "deadbee");
  assert.equal(r.status, 1);
  assert.match(out(r), /^ERROR commit deadbee doesn't resolve here; fetch it first/m);
  assert.equal(readFileSync(join(dir, "stories/checks.md"), "utf8"), before);
  rmSync(dir, { recursive: true });
});

test("in a shallow clone the build says so in one line instead of reporting checks as unproven (K2.11)", () => {
  // Verified on the branch commit, then squash-merged as PR #5: a full clone proves every check.
  const src = relayCopy();
  evidenceFiles(src);
  building(src);
  proof(src, "require");
  git(src, "init", "-q");
  const branch = commit(src, "branch work");
  setChecks(src, Object.fromEntries(["L6.1", "L6.2", "L6.3", "L6.5", "L6.6"].map((id) => [id, ["done", "shots/L6.3.png", `pass 2026-12-01 @${branch} by agent`]])));
  commit(src, "Add keys (#5)", "2026-01-03T10:00:00Z");
  let r = build(src);
  assert.equal(r.status, 0, out(r));
  assert.doesNotMatch(out(r), /shallow/);
  // CI's usual checkout: only HEAD. The branch commit isn't there, and that is said once, not per check.
  const dir = mkdtempSync(join(tmpdir(), "kitflow-proof-shallow-"));
  rmSync(dir, { recursive: true });
  git(tmpdir(), "clone", "-q", "--depth", "1", pathToFileURL(src).href, dir);
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  const lines = out(r).split("\n").filter((l) => /shallow/.test(l));
  assert.deepEqual(lines, ["warn  proof: git history is shallow, so merged PRs and verified commits can't be checked and the proof gate is off for this build; fetch with fetch-depth: 0 (actions/checkout) to check proof."]);
  assert.doesNotMatch(out(r), /doesn't resolve|not proven/);
  const c = data(dir).checks.find((x) => x.id === "L6.1");
  assert.equal(c.state, "proven");
  // Under show it is a note, and nothing else changes.
  edit(dir, "kit.brief.md", "proof: require", "proof: show");
  r = build(dir);
  assert.equal(r.status, 0, out(r));
  assert.match(out(r), /^proof: git history is shallow, so merged PRs and verified commits can't be checked; fetch with fetch-depth: 0/m);
  rmSync(src, { recursive: true });
  rmSync(dir, { recursive: true });
});
