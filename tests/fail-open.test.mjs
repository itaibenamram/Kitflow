// Nothing reads as passed, proven, drawn or audited when it was not looked at (the marketplace's "fail-open completion"
// check): each test here is a way that used to end in "valid", "pass" or exit code 0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { root } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/validate.mjs")).href);
const G = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/engines/godot/engine.mjs")).href);
const S = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/shots.mjs")).href);

const git = (dir, ...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir, encoding: "utf8" });
const node = (dir, ...a) => { const r = spawnSync(process.execPath, a, { cwd: dir, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
function copy(t, name) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-open-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(root, "examples", name), dir, { recursive: true, filter: (p) => !/node_modules|[\\/]\.godot/.test(p) });
  git(dir, "init", "-q"); git(dir, "add", "-A"); git(dir, "commit", "-qm", "start");
  return dir;
}
const edit = (f, a, b) => { const s = readFileSync(f, "utf8"); const n = s.replace(a, b); assert.notEqual(n, s, `${f}: nothing to change`); writeFileSync(f, n); };

test("--record pass writes nothing without evidence that is there", (t) => {
  const dir = copy(t, "relay");
  const before = readFileSync(join(dir, "stories/checks.md"), "utf8");
  for (const ev of [[], ["shots/nope.png"], ["stories"], ["kit.css › no such test in it"]]) {
    const r = node(dir, "validate.mjs", "--record", "L4.1", "pass", ...ev);
    assert.equal(r.status, 1, `${ev}: ${r.out}`);
    assert.match(r.out, /nothing was recorded/);
  }
  assert.equal(readFileSync(join(dir, "stories/checks.md"), "utf8"), before);
  assert.equal(node(dir, "validate.mjs", "--record", "L4.1", "fail").status, 0, "a failure needs no evidence");
});

test("recording with uncommitted code says the commit isn't what was tested", (t) => {
  const dir = copy(t, "game-inventory");
  const ev = "tests/inventory_test.gd › stacks merge up to 20";
  assert.doesNotMatch(node(dir, "kit/validate.mjs", "--record", "G1.2", "pass", ev).out, /not committed/);
  edit(join(dir, "game/scripts/rules/inventory.gd"), /$/, "\n# changed\n");
  assert.match(node(dir, "kit/validate.mjs", "--record", "G1.2", "pass", ev).out, /warn .*not committed.*inventory\.gd/);
});

test("a failed check is held by the gate even when marked partly, and keeps its story from shipping", () => {
  const facts = { merged: new Map([["5", "2026-12-01T00:00:00Z"]]), shallow: false, requireSince: null };
  const ids = ["A1.1", "A1.2"];
  const checks = new Map([["A1.1", { status: "done", evidence: "x", verified: "pass 2026-12-01 @abcd123 by agent" }], ["A1.2", { status: "partly", evidence: "x", verified: "fail 2026-12-01 @abcd123 by agent" }]]);
  const proofs = new Map([["A1.1", { state: "proven" }], ["A1.2", { state: "failed" }]]);
  const gate = V.storyGate({ slug: "a", status: "in development", prs: ["5"], ids, checks, proofs, facts });
  assert.deepEqual([gate.notProven, gate.open], [true, ["A1.2"]]);
  checks.get("A1.2").status = "done";
  assert.equal(V.liveStatus({ status: "in development", prs: ["5"], ids, checks, facts }), "in development");
  checks.get("A1.2").verified = "";
  assert.equal(V.liveStatus({ status: "in development", prs: ["5"], ids, checks, facts }), "shipped");
});

test("editing the proof: require line doesn't restart it, so older stories aren't excused again", (t) => {
  const dir = copy(t, "relay");
  const brief = join(dir, "kit.brief.md");
  const at = (when, change) => { change(); spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qam", "x"], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: when, GIT_AUTHOR_DATE: when } }); };
  const set = (v) => () => { const s = readFileSync(brief, "utf8"); writeFileSync(brief, /^proof:.*$/m.test(s) ? s.replace(/^proof:.*$/m, `proof: ${v}`) : s.replace(/^product:.*$/m, `$&\nproof: ${v}`)); };
  at("2027-01-01T00:00:00Z", set("require"));
  at("2027-02-01T00:00:00Z", set("require   # every story"));
  assert.equal(Date.parse(V.gitFacts(dir).requireSince), Date.parse("2027-01-01T00:00:00Z"));
  at("2027-03-01T00:00:00Z", set("show"));
  at("2027-04-01T00:00:00Z", set("require"));
  assert.equal(Date.parse(V.gitFacts(dir).requireSince), Date.parse("2027-04-01T00:00:00Z"), "turned off and on again: a new start");
});

test("a GDScript test counts only as a function: a name in a comment is no test, and verify doesn't run the file for it", (t) => {
  const dir = copy(t, "game-inventory");
  const kit = join(dir, "kit");
  writeFileSync(join(dir, "game/tests/todo_test.gd"), "extends SceneTree\n# stacks explode, test_stacks_explode() TODO\nfunc _init():\n\tquit(0)\n");
  const e = V.parseEvidence("tests/todo_test.gd › stacks explode")[0];
  assert.throws(() => V.recordVerified(kit, "G1.2", { result: "pass", evidence: e.label }), /has no test named/);
  assert.equal(G.godotCommand(kit, e, { game_dir: "../game" }).noTest, "no test_stacks_explode() in tests/todo_test.gd");
});

test("verify records nothing when Godot can't import the game", (t) => {
  const dir = copy(t, "game-inventory");
  const before = readFileSync(join(dir, "kit/stories/checks.md"), "utf8");
  const lines = [];
  const runner = { ...G.runner, available: () => true };
  const r = V.verifyTests(join(dir, "kit"), "inventory-rules", runner, { run: () => ({ status: 1, stdout: "", stderr: "ERROR: broken scene" }), log: (l) => lines.push(l) });
  assert.equal(r.ran, 0);
  assert.equal(V.verifyExitCode(r), 1);
  assert.match(lines.join("\n"), /could not import the game[\s\S]*broken scene/);
  assert.equal(readFileSync(join(dir, "kit/stories/checks.md"), "utf8"), before);
});

test("a kit page doesn't pass with screenshots of an older kit, of other frames, or without a part", (t) => {
  const dir = copy(t, "game-inventory");
  const kit = join(dir, "kit");
  const manifest = join(kit, "shots/manifest.json");
  const build = () => node(kit, "build.mjs");
  const back = () => git(dir, "checkout", "-q", "--", ".");
  assert.equal(build().status, 0, build().out);
  back();
  edit(join(dir, "game/ui/kit/theme.tres"), /$/, "\n; new look\n");
  assert.match(build().out, /ERROR kit: the kit or its frames changed after the screenshots were taken/);
  back();
  edit(join(kit, "kit.brief.md"), "1920x1080, 2400x1080", "2880x1620, 2400x1080");
  assert.match(build().out, /ERROR kit: the brief's frame 2880x1620 has no screenshots/);
  back();
  const drop = (keep) => { const m = JSON.parse(readFileSync(manifest, "utf8")); m.parts = m.parts.filter(keep); writeFileSync(manifest, JSON.stringify(m)); };
  drop((p) => p.part !== "tier-row");
  assert.match(build().out, /ERROR kit: tier-row not in the screenshots/);
  back();
  drop((p) => p.part !== "tier-row" || p.platform !== "phone");
  assert.match(build().out, /warn {2}kit: tier-row is not in the 2400x1080 screenshots/);
  back();
  edit(manifest, /\n {2}"made_from": "[^"]*",/, "");
  const old = build();
  assert.equal(old.status, 0, "shots from an older Kitflow still build");
  assert.match(old.out, /warn {2}kit: these screenshots don't say which kit they show/);
});

for (const name of ["game-inventory", "three-inventory"])
  test(`the drift audit of ${name} fails on a UI folder that isn't there`, (t) => {
    const dir = copy(t, name);
    const ui = join(dir, "game/hud");
    mkdirSync(ui);
    writeFileSync(join(ui, name === "game-inventory" ? "a.gd" : "a.js"), "");
    const brief = join(dir, "kit/kit.brief.md");
    const set = (v) => { const s = readFileSync(brief, "utf8").replace(/^drift:.*\n/m, ""); writeFileSync(brief, s.replace(/^product:.*\n/m, `$&drift: { ui: ${v} }\n`)); };
    set("[hud, hudd]");
    let r = node(dir, "kit/drift.mjs");
    assert.equal(r.status, 1);
    assert.match(r.out, /ERROR the drift audit can't find hudd/);
    set("hud");
    r = node(dir, "kit/drift.mjs");
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /1 UI file\(s\)/);
  });

test("a review of some steps leaves the others for a look", async (t) => {
  const dir = copy(t, "relay");
  await assert.rejects(S.shoot(dir, "hand-off", { only: [99], playwright: null }), /there is no step 99/);
  const { expandScreens, readScreens } = await import(pathToFileURL(join(root, "core/assets/screens.mjs")).href);
  const page = expandScreens(readFileSync(join(dir, "src/flow-hand-off.html"), "utf8"), readScreens(dir));
  const whole = V.reviewedAs(page.html, page.uses);
  const n = (page.html.match(/<section\b[^>]*\bclass="[^"]*\bstep\b/gi) ?? []).length;
  const partial = V.partlyReviewedAs(page.html, page.uses, [2]);
  assert.ok(!V.sinceReview(page.html, page.uses, partial).changed.includes(2));
  assert.equal(V.sinceReview(page.html, page.uses, partial).changed.length, n - 1);
  assert.equal(V.partlyReviewedAs(page.html, page.uses, [2], whole), whole, "the others were reviewed before");
});

test("a palette that isn't a list, and a phone frame with no kit part, fail", (t) => {
  const example = V.frontmatter(join(root, "examples/game-inventory/kit/kit.brief.md"));
  assert.match(V.gameBriefProblems({ ...example, palette: "gold" }).errors.join("\n"), /palette: "gold" must be a list/);
  const dir = copy(t, "game-inventory");
  const page = join(dir, "kit/src/flow-equip-sword.html");
  const s = readFileSync(page, "utf8");
  const at = s.search(/data-platform="phone"/);
  writeFileSync(page, s.slice(0, at) + s.slice(at).replace(/(<div class="screen">)(?:\s*<img[^>]*>)+/, "$1"));
  assert.match(node(join(dir, "kit"), "build.mjs").out, /equip-sword step 1: the phone frame shows no kit part/);
});

test("Kitflow's Godot runner waits for a test that awaits, and fails one that checks nothing", { skip: !G.hasGodot() && "godot is not on PATH" }, (t) => {
  const dir = copy(t, "game-inventory");
  const game = join(dir, "game");
  writeFileSync(join(game, "tests/wait_test.gd"), `extends "res://tests/test_case.gd"
func test_late_failure():
	await Engine.get_main_loop().process_frame
	check(false, "after the await")
func test_late_pass():
	await Engine.get_main_loop().process_frame
	check(true, "fine")
func test_nothing():
	pass
`);
  const run = (name) => spawnSync("godot", ["--headless", "--path", game, "-s", "res://ui/kit/test_runner.gd", "--", "--file=tests/wait_test.gd", `--name=${name}`], { encoding: "utf8" });
  assert.equal(run("late pass").status, 0);
  assert.equal(run("late failure").status, 1);
  assert.match(run("nothing").stdout, /FAIL .*\n.*checked nothing/);
});
