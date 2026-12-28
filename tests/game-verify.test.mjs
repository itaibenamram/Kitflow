// Proving mechanic checks with headless GDScript tests (#6): Godot test evidence, the command verify runs, recording
// pass and fail, and what happens on a machine without Godot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameExample, godotEngine, root } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(root, "core/assets/validate.mjs")).href);
const G = await import(pathToFileURL(join(godotEngine, "engine.mjs")).href);

function gameRepo() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-verify-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
  git("init", "-q");
  git("-c", "user.email=t@t", "-c", "user.name=t", "add", "-A");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "example");
  return dir;
}
const row = (kit, id) => readFileSync(join(kit, "stories/checks.md"), "utf8").split("\n").find((l) => l.startsWith(`| ${id} |`));

test("a .gd test in Evidence is a Godot test; Node test evidence reads as before", () => {
  const gd = V.parseEvidence("tests/inventory_test.gd › stacks merge up to 20");
  assert.deepEqual(gd, [{ label: "tests/inventory_test.gd › stacks merge up to 20", kind: "test", file: "tests/inventory_test.gd", name: "stacks merge up to 20" }]);
  assert.ok(G.runner.matches(gd[0]), "the Godot adapter's runner takes .gd tests");
  assert.ok(!G.runner.matches(V.parseEvidence("tests/rules.test.mjs › a rule")[0]), "and leaves Node tests alone");
  assert.deepEqual(V.parseEvidence("tests/rules.test.mjs › a rule"), [{ label: "tests/rules.test.mjs › a rule", kind: "test", file: "tests/rules.test.mjs", name: "a rule" }]);
});

test("the command comes from the brief's template, one argument per word, the test name kept whole", () => {
  const kit = join(gameExample, "kit");
  const e = V.parseEvidence("tests/inventory_test.gd › stacks merge up to 20")[0];
  const cmd = G.godotCommand(kit, e);
  assert.equal(cmd.bin, "godot");
  assert.deepEqual(cmd.args, ["--headless", "--path", join(gameExample, "game"), "-s", "res://tests/run.gd", "--", "--file=tests/inventory_test.gd", "--name=stacks merge up to 20"]);
  const plain = G.godotCommand(kit, e, { game_dir: "../game" });
  assert.deepEqual(plain.args, ["--headless", "--path", join(gameExample, "game"), "-s", "res://ui/kit/test_runner.gd", "--", "--file=tests/inventory_test.gd", "--name=stacks merge up to 20"], "no template and no GUT: Kitflow-game's runner, which picks the one test");
});

test("evidence names a GDScript test by its function: 'stacks merge up to 20' is test_stacks_merge_up_to_20()", () => {
  const dir = gameRepo();
  try {
    const kit = join(dir, "kit");
    V.recordVerified(kit, "G1.2", { result: "pass", evidence: "tests/inventory_test.gd › stacks merge up to 20" });
    assert.equal(V.readProofs(kit).proofs.get("G1.2").state, "proven");
    assert.throws(() => V.recordVerified(kit, "G1.2", { result: "pass", evidence: "tests/inventory_test.gd › stacks never merge" }), /nothing was recorded/);
    const checks = join(kit, "stories/checks.md");
    writeFileSync(checks, readFileSync(checks, "utf8").replace(/stacks merge up to 20(?= \|| *\|)/, "stacks never merge"));
    assert.match(V.readProofs(kit).proofs.get("G1.2").why, /has no test named "stacks never merge"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("verify records pass and fail from the test's exit code, and the storybook shows a failure red", { skip: !G.hasGodot() && "godot is not installed" }, () => {
  const dir = gameRepo();
  try {
    const kit = join(dir, "kit");
    const fake = (bin, args) => ({ status: args.some((a) => a === "--name=dropping is refused during combat") ? 1 : 0, stdout: "FAIL tests/inventory_test.gd › dropping is refused during combat" });
    const lines = [];
    const r = V.verifyTests(kit, "inventory-rules", G.runner, { run: fake, log: (l) => lines.push(l) });
    assert.equal(r.ran, 10);
    assert.match(row(kit, "G1.2"), /\| pass \d{4}-\d{2}-\d{2} @[0-9a-f]+ by agent \|$/);
    assert.match(row(kit, "G1.9"), /\| fail \d{4}-\d{2}-\d{2} @[0-9a-f]+ by agent \|$/);
    assert.equal(V.readProofs(kit).proofs.get("G1.9").state, "failed");
    const run = spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" });
    assert.match(readFileSync(join(kit, "flow-inventory-rules.html"), "utf8"), /data-check="G1\.9" data-proof="failed"/);
    assert.match(run.stdout, /1 check failed: G1\.9/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("without Godot, verify prints one line, records nothing, and the checks stay as they were (never failed)", () => {
  const dir = gameRepo();
  try {
    const kit = join(dir, "kit");
    const brief = join(kit, "kit.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace('verify: { godot: "godot ', 'verify: { godot: "no-such-godot-here '));
    const before = readFileSync(join(kit, "stories/checks.md"), "utf8");
    const states = () => [...V.readProofs(kit).proofs.values()].map((p) => p.state);
    const was = states();
    const lines = [];
    const r = V.verifyTests(kit, "inventory-rules", G.runner, { log: (l) => lines.push(l) });
    assert.equal(r.missing, true);
    assert.deepEqual(lines, ["no-such-godot-here not found; run kitflow:verify on a machine with Godot. 10 check(s) stay as they are."]);
    assert.equal(readFileSync(join(kit, "stories/checks.md"), "utf8"), before);
    assert.deepEqual(states(), was, "nothing is re-recorded");
    assert.ok(!states().includes("failed"), "a missing Godot never marks a check failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with Godot installed, verify runs the real tests headless and proves every check", { skip: !G.hasGodot() && "godot is not on PATH" }, () => {
  const dir = gameRepo();
  try {
    const kit = join(dir, "kit");
    const run = spawnSync(process.execPath, [join(kit, "validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8", timeout: 600000 });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /10 of 10 passed/);
    assert.ok([...V.readProofs(kit).proofs.entries()].filter(([id]) => id.startsWith("G1.")).every(([, p]) => p.state === "proven"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("verify exits 0 only when every check ran and passed: 1 for a failure or nothing run, 2 for incomplete", () => {
  const pass = { id: "G1.1", pass: true };
  const fail = { id: "G1.2", pass: false };
  assert.equal(V.verifyExitCode({ ran: 1, results: [pass], skipped: [] }), 0);
  assert.equal(V.verifyExitCode({ ran: 1, results: [pass], skipped: ["G1.3"] }), 2, "some checks were not run");
  assert.equal(V.verifyExitCode({ ran: 2, results: [pass, fail], skipped: ["G1.3"] }), 1, "a failure outranks incomplete");
  assert.equal(V.verifyExitCode({ ran: 0, results: [], skipped: ["G1.3"] }), 1, "no check could run");
  assert.equal(V.verifyExitCode({ ran: 0, skipped: [], missing: true }), 1, "the runner is not installed");
  assert.equal(V.verifyExitCode({ ran: 0, skipped: [], error: "no checks" }), 1);
});
