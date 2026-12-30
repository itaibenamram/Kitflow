// Every loop ends, every program a script starts has a time limit, and what nobody saw is said (the marketplace's
// "unbounded resource use" and "fail-open completion" checks).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { root } from "./plugin-paths.mjs";
import { copyRelay } from "./relay.mjs";

const load = (f) => import(pathToFileURL(join(root, "plugins/kitflow/assets", f)).href);
const [V, S, M] = [await load("validate.mjs"), await load("shots.mjs"), await load("model.mjs")];
const read = (...p) => readFileSync(join(root, ...p), "utf8");
const node = (dir, ...a) => { const r = spawnSync(process.execPath, a, { cwd: dir, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
function copy(t) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-limits-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyRelay(dir);
  return dir;
}
const edit = (f, a, b) => { const s = readFileSync(f, "utf8"); const n = s.replace(a, b); assert.notEqual(n, s, `${f}: nothing to change`); writeFileSync(f, n); };

test("a pass needs a test or a screenshot; another file or a pull request only stands beside it", (t) => {
  const dir = copy(t);
  for (const ev of [["kit.css"], ["kit.css", "PR #5"]]) {
    const r = node(dir, "validate.mjs", "--record", "L4.1", "pass", ...ev);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /nothing was recorded/);
  }
  writeFileSync(join(dir, "a.test.mjs"), 'test("L4.1 works", () => {});\n');
  const r = node(dir, "validate.mjs", "--record", "L4.1", "pass", "a.test.mjs › L4.1 works", "kit.css");
  assert.equal(r.status, 0, r.out);
});

test("a test's name in a comment or on a skipped test is no evidence", (t) => {
  const dir = copy(t);
  const record = (src) => { writeFileSync(join(dir, "a.test.mjs"), src); return node(dir, "validate.mjs", "--record", "L4.1", "pass", "a.test.mjs › L4.1 works").status; };
  for (const src of ['// test("L4.1 works")\n', '/* later:\n * L4.1 works\n */\n', 'test.skip("L4.1 works", () => {});\n', 'it.todo("L4.1 works");\n', 'xit("L4.1 works", () => {});\n']) assert.equal(record(src), 1, src);
  assert.equal(record('test("L4.1 works", () => {});\n'), 0);
});

test("a check set back from done is no longer proven by its last pass", () => {
  const row = (status) => ({ status, evidence: "shots/a.png", verified: "pass 2026-12-01 by agent" });
  const dir = mkdtempSync(join(tmpdir(), "kitflow-limits-"));
  mkdirSync(join(dir, "shots"));
  writeFileSync(join(dir, "shots/a.png"), "\x89PNG", "latin1");
  const facts = V.gitFacts(dir);
  assert.equal(V.proofOf(row("done"), { kitDir: dir, facts, slug: "a" }).state, "proven");
  for (const status of ["partly", "not started"]) assert.notEqual(V.proofOf(row(status), { kitDir: dir, facts, slug: "a" }).state, "proven", status);
  rmSync(dir, { recursive: true });
});

test("a review without pictures is marked unseen, and the build says nobody saw the screens", async (t) => {
  const dir = copy(t);
  const none = await S.shoot(dir, "hand-off", { playwright: null });
  mkdirSync(join(dir, ".shots/hand-off"), { recursive: true });
  writeFileSync(join(dir, ".shots/hand-off/old.png"), "png");
  const broken = await S.shoot(dir, "hand-off", { playwright: { chromium: { launch: async () => { throw new Error("no browser here\nmore"); } } } });
  assert.match(broken.skipped, /could not start \(no browser here\)/);
  assert.equal(broken.screens, none.screens);
  assert.deepEqual(readdirSync(join(dir, ".shots/hand-off")), ["old.png"], "the last pictures stay");
  const f = join(dir, "stories/hand-off.brief.md");
  const last = V.readDesignReviews(dir, "hand-off").at(-1);
  assert.ok(last?.screens && !last.unseen);
  edit(f, last.screens, `unseen ${none.screens}`);
  assert.deepEqual([V.readDesignReviews(dir, "hand-off").at(-1).screens, V.readDesignReviews(dir, "hand-off").at(-1).unseen], [none.screens, true]);
  assert.match(node(dir, "build.mjs").out, /^warn .*hand-off.*design review had no pictures/m);
});

test("a schema script that writes nothing is an error, and a folder that links to itself is walked once", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-limits-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyRelay(join(dir, "kit"));
  mkdirSync(join(dir, "db"));
  writeFileSync(join(dir, "db/1.sql"), "CREATE TABLE a (id int);\n");
  symlinkSync(join(dir, "db"), join(dir, "db/one"));
  symlinkSync(join(dir, "db"), join(dir, "db/two"));
  assert.equal(M.sources(join(dir, "kit"), "db").length, 1);
  writeFileSync(join(dir, "db/2.sql"), Buffer.alloc(20e6 + 1, " "));
  assert.throws(() => M.sources(join(dir, "kit"), "db"), /db.2\.sql is over 20 MB/);
  rmSync(join(dir, "db/2.sql"));
  rmSync(join(dir, "kit/map/schema.json"), { force: true });
  writeFileSync(join(dir, "kit/schema.mjs"), "console.log('done');\n");
  const r = node(dir, "kit/build.mjs");
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /^ERROR.*wrote no new kit\/map\/schema\.json/m);
});

test("with proof: off nothing is called proven", (t) => {
  const dir = copy(t);
  edit(join(dir, "kit.brief.md"), /^tracker:.*$/m, "$&\nproof: off");
  edit(join(dir, "stories/local-api.brief.md"), /^status: .*$/m, "status: approved");
  edit(join(dir, "stories/checks.md"), /^(\| L6\.\d+ \|[^|]*\|)[^|]*\|/gm, "$1 done |");
  assert.equal(node(dir, "build.mjs").status, 0);
  const r = node(dir, "ask.mjs", "next", "local-api");
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /all 5 checks are done/i);
  assert.doesNotMatch(r.out, /proven/);
});

for (const plugin of ["kitflow", "kitflow-game"]) test(`${plugin}: the hook and every fix-and-look-again round has a limit, and the package explains itself`, () => {
  const p = (...f) => read("plugins", plugin, ...f);
  const hook = JSON.parse(p("hooks/hooks.json"));
  assert.ok(JSON.stringify(hook).includes('"timeout":150'));
  assert.match(p("hooks/rebuild.mjs"), /timeout: 120000/);
  for (const [f, limit] of [
    ["skills/kit-build/SKILL.md", /after three tries/], ["skills/story-build/SKILL.md", /after three tries/], ["skills/kit-drift-audit/SKILL.md", /after three tries/],
    ["agents/designer.md", /after three tries/], ["agents/designer.md", /at most twice/], ["skills/story-revise/SKILL.md", /at most twice/],
    ["skills/verify/SKILL.md", /after three fixes/], ["skills/verify/SKILL.md", /give it a minute/], ["references/cursor-tools.md", /stop it and close your tab/],
  ]) assert.match(p(f), limit, f);
  assert.ok(existsSync(join(root, "plugins", plugin, "README.md")));
  assert.match(p("README.md"), /Node 18 or later/);
});

test("with no git history, next doesn't say shipped without saying that merges can't be seen", (t) => {
  const dir = copy(t);
  for (const s of ["hand-off", "local-api"]) edit(join(dir, `stories/${s}.brief.md`), /^status: .*\n(?:prs: .*\n)?/m, "status: approved\nprs: [5]\n");
  edit(join(dir, "kit.brief.md"), /^tracker:.*$/m, "$&\nproof: off");
  edit(join(dir, "stories/checks.md"), /^(\| L\d+\.\d+ \|[^|]*\|)[^|]*\|/gm, "$1 done |");
  assert.match(node(dir, "build.mjs").out, /merges can't be seen/, "also with proof: off");
  assert.match(node(dir, "ask.mjs", "next").out, /^Nothing is left[^\n]*\n\nMerges can't be seen in this clone/);
  assert.match(node(dir, "ask.mjs", "next", "local-api").out, /Merges can.t be seen in this clone/);
});

test("a check the page lost stops an open story, and a settled one says so", (t) => {
  const dir = copy(t);
  const page = join(dir, "src/flow-hand-off.html"), brief = join(dir, "stories/hand-off.brief.md");
  const id = readFileSync(page, "utf8").match(/<span class="check" data-check="(L4\.\d+)"/)[1];
  edit(page, new RegExp(`<span class="check" data-check="${id.replace(".", "\\.")}"[\\s\\S]*?</span>`), "");
  let r = node(dir, "build.mjs");
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, new RegExp(`^ERROR.*no step shows ${id.replace(".", "\\.")}, which the brief or stories/checks\\.md gives this story`, "m"));
  edit(join(dir, "stories/checks.md"), new RegExp(`^\\| ${id.replace(".", "\\.")} .*\\n`, "m"), "");
  assert.match(node(dir, "build.mjs").out, /^ERROR.*no step shows/m, "the brief alone is enough");
  edit(brief, /^status: .*$/m, "status: approved");
  r = node(dir, "build.mjs");
  assert.match(r.out, /^warn.*no step shows/m);
  assert.doesNotMatch(r.out, /^ERROR.*no step shows/m);
  edit(join(dir, "kit.brief.md"), /^tracker:.*$/m, "$&\nproof: require");
  assert.match(node(dir, "build.mjs").out, /^ERROR.*no step shows/m, "strict proof doesn't lose it with the page");
});

test("a kit brief whose settings can't be read is an error, so proof: require can't fall away in silence", (t) => {
  const dir = copy(t), brief = join(dir, "kit.brief.md");
  edit(brief, /^tracker:.*$/m, "$&\nProof: require");
  const whole = readFileSync(brief, "utf8");
  assert.equal(V.readProof(dir), "require", "whatever the case of the word");
  writeFileSync(brief, `\uFEFF\n${whole}`);
  assert.equal(V.readProof(dir), "require", "with a byte order mark and an empty line");
  writeFileSync(brief, whole.replace(/^---$/gm, (m, at) => (at ? "" : m)));
  assert.match(node(dir, "build.mjs").out, /^ERROR kit\.brief\.md: its settings can't be read/m);
});

test("a pass typed by hand is no proof without a test or a screenshot", (t) => {
  const dir = copy(t), facts = V.gitFacts(dir);
  const p = V.proofOf({ status: "done", evidence: "kit.css", verified: "pass 2026-12-01 by agent" }, { kitDir: dir, facts, slug: "a" });
  assert.deepEqual([p.state, /no test, walk or screenshot named/.test(p.why)], ["unproven", true]);
});

test("shots.mjs empties only the story's own folder in .shots, and closes the browser when that fails", async (t) => {
  const top = mkdtempSync(join(tmpdir(), "kitflow-limits-")), kit = join(top, "project/kit");
  t.after(() => rmSync(top, { recursive: true, force: true }));
  cpSync(join(root, "examples/relay"), kit, { recursive: true });
  mkdirSync(join(top, "project/app"));
  writeFileSync(join(top, "project/app/keep.txt"), "keep");
  // A page where each of these names leads, so nothing but the name can stop it.
  for (const to of [join(top, "app.html"), join(kit, "flow-...html"), join(kit, "flow-..html")]) cpSync(join(kit, "flow-hand-off.html"), to);
  let open = 0;
  const playwright = { chromium: { launch: async () => { open++; return { newPage: async () => { throw new Error("no page"); }, close: async () => { open--; } }; } } };
  for (const slug of ["a/../../../app", "a\\..\\..\\..\\app", "..", "."]) await assert.rejects(S.shoot(kit, slug, { playwright }), /is not a story's name/, slug);
  assert.ok(existsSync(join(top, "project/app/keep.txt")) && existsSync(join(kit, "kit.brief.md")));
  assert.equal(open, 0, "refused before a browser starts");
  writeFileSync(join(kit, ".shots"), "a file where the folder goes");
  await assert.rejects(S.shoot(kit, "hand-off", { playwright }));
  assert.equal(open, 0, "a browser left open would keep the command running");
});
