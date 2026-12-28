// Fixes from the fresh-eyes review of Kitflow-game v1 (PR 15): one test per finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, godotEngine, root } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
const C = await import(pathToFileURL(join(gameAssets, "capture.mjs")).href);
const R = await import(pathToFileURL(join(gameAssets, "kit-render.mjs")).href);
const S = await import(pathToFileURL(join(godotEngine, "scan.mjs")).href);
const G = await import(pathToFileURL(join(godotEngine, "engine.mjs")).href);
const D = await import(pathToFileURL(join(gameAssets, "drift.mjs")).href);
const e = V.parseEvidence("tests/inventory_test.gd › stacks merge up to 20")[0];

function tempGame() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-fix-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  return { dir, kit: join(dir, "kit"), game: join(dir, "game") };
}

test("GUT is filtered by the test's function name, not the words from Evidence", async () => {
  const { dir, kit, game } = tempGame();
  try {
    mkdirSync(join(game, "addons/gut"), { recursive: true });
    writeFileSync(join(game, "addons/gut/gut_cmdln.gd"), "extends SceneTree\n");
    const cmd = G.godotCommand(kit, e, { game_dir: "../game" });
    assert.ok(cmd.args.includes("-gunit_test_name=test_stacks_merge_up_to_20"), cmd.args.join(" "));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("kit-gen ships the test runner, and a name that matches no test fails instead of passing", { skip: !G.hasGodot() && "godot is not on PATH" }, async () => {
  const { dir, kit, game } = tempGame();
  try {
    assert.ok(existsSync(join(game, "ui/kit/test_runner.gd")));
    const run = (name) => spawnSync("godot", ["--headless", "--path", game, "-s", "res://ui/kit/test_runner.gd", "--", "--file=tests/inventory_test.gd", `--name=${name}`], { encoding: "utf8", timeout: 300000 });
    spawnSync("godot", ["--headless", "--path", game, "--import"], { encoding: "utf8", timeout: 300000 });
    assert.equal(run("stacks merge up to 20").status, 0);
    assert.notEqual(run("stacks never merge").status, 0);
    assert.ok(kit);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the repo scan reads sensor_landscape as landscape and sensor_portrait as portrait", async () => {
  const o = (n) => S.readProjectGodot(`[display]\nwindow/handheld/orientation=${n}\n`)["display/window/handheld/orientation"];
  assert.equal(o(4), "4");
  const dir = mkdtempSync(join(tmpdir(), "kitflow-scan-"));
  try {
    for (const [n, want] of [[4, "landscape"], [5, "portrait"], [6, "both"]]) {
      writeFileSync(join(dir, "project.godot"), `config_version=5\n\n[display]\n\nwindow/handheld/orientation=${n}\n`);
      assert.equal(S.scan(dir).orientation, want, `orientation=${n}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the phone frame is the widest aspect wherever it is listed, and a tie is a brief error", async () => {
  assert.deepEqual(V.framePlatforms({ platform: "pc+phone", frames: ["2400x1080", "2880x1620"] }), [["2400x1080", "phone"], ["2880x1620", "pc"]]);
  const brief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
  const tie = V.gameBriefProblems({ ...brief, frames: ["1920x1080", "1280x720"] });
  assert.ok(tie.errors.some((x) => /only one frame may be; 1920x1080 and 1280x720 tie/.test(x)), tie.errors.join("\n"));
  assert.ok(V.gameBriefProblems({ ...brief, frames: ["1920x1080", "1920x1080"] }).errors.some((x) => /each frame is listed once/.test(x)));
});

test("drift measures touch size at the phone frame even when it is listed first", async () => {
  const { dir, kit, game } = tempGame();
  try {
    const f = join(kit, "kit.brief.md");
    writeFileSync(f, readFileSync(f, "utf8").replace("frames: [1920x1080, 2400x1080]", "frames: [2400x1080, 2880x1620]"));
    mkdirSync(join(game, "scenes/ui"), { recursive: true });
    writeFileSync(join(game, "scenes/ui/hud.tscn"), '[gd_scene format=3]\n\n[node name="Hud" type="Control"]\n\n[node name="Bag" type="Button" parent="."]\nlayout_mode = 1\ncustom_minimum_size = Vector2(40, 40)\n');
    const r = await D.audit(kit);
    assert.match(r.findings.find((x) => x.rule === "touch-size")?.message ?? "", /Bag is 30pt on the phone, needs 44pt \(58 base px\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a Values row may use Godot's res:// path form", async () => {
  const dir = join(gameExample, "game");
  assert.equal(V.livesIn("res://scripts/rules/inventory.gd:STACK_MAX", dir).ok, true);
  assert.equal(V.livesIn("res://scripts/rules/nope.gd", dir).why, "missing");
});

test("parts name tier variations the way kit-gen writes them (very_rare is VeryRare)", async () => {
  for (const f of ["item_slot.gd", "item_tooltip.gd", "loot_label.gd", "tier_row.gd"]) {
    const t = readFileSync(join(godotEngine, "templates/parts", f), "utf8");
    assert.doesNotMatch(t, /"(?:Slot|Tier)" \+ String\([^)]*\)\.capitalize\(\)/, f);
    assert.match(t, /to_pascal_case\(\)/, f);
  }
  const theme = (await import(pathToFileURL(join(godotEngine, "gen.mjs")).href)).themeText({ ...V.frontmatter(join(gameExample, "kit/kit.brief.md")), tiers: ["common", "very_rare"], palette: { ...V.frontmatter(join(gameExample, "kit/kit.brief.md")).palette, very_rare: "123456" } });
  assert.match(theme, /^SlotVeryRare\/base_type/m);
});

test("an item with no icon draws its slot without crashing, and the tooltip shows stats the worn item loses", async () => {
  const slot = readFileSync(join(godotEngine, "templates/parts/item_slot.gd"), "utf8");
  assert.match(slot, /ResourceLoader\.exists\(item\.icon\)/);
  assert.match(slot, /if _icon != null:/);
  const tip = readFileSync(join(godotEngine, "templates/parts/item_tooltip.gd"), "utf8");
  assert.match(tip, /for stat in worn\.stats:/);
  assert.match(tip, /item\.stats\.get\(stat, 0\) - worn\.stats\.get\(stat, 0\)/);
});

test("an image outside a shot frame doesn't inherit the last frame's platform", async () => {
  const html = '<div class="shot-frame" data-platform="phone" data-input="tap"><div class="screen"><img data-part="bag-grid"></div></div><section id="decided"><img data-part="bag-grid"></section>';
  const { page, errors } = R.renderPage(html, { here: join(gameExample, "kit"), name: "t" });
  assert.deepEqual(errors, []);
  assert.deepEqual([...page.matchAll(/alt="bag-grid on (\w+)"/g)].map((m) => m[1]), ["phone", "pc"]);
});

test("with no stories yet, the kit's capture problems still show under Needs you", async () => {
  const { dir, kit } = tempGame();
  try {
    for (const f of readdirSync(join(kit, "src"))) rmSync(join(kit, "src", f));
    for (const f of readdirSync(join(kit, "stories")).filter((n) => n.endsWith(".brief.md") || (n.endsWith(".md") && !["checks.md", "decisions.md", "epics.md"].includes(n)))) rmSync(join(kit, "stories", f));
    writeFileSync(join(kit, "stories/checks.md"), "# Checks\n\n| ID | Check | Status | Flow | Evidence | Verified |\n| --- | --- | --- | --- | --- | --- |\n");
    const m = join(kit, "shots/manifest.json");
    const j = JSON.parse(readFileSync(m, "utf8"));
    j.problems = [{ part: "bag-grid", kind: "touch-size", message: "2400x1080: bag-grid is 39pt, needs 44pt", frame: "2400x1080" }];
    writeFileSync(m, JSON.stringify(j));
    spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" });
    const index = readFileSync(join(kit, "index.html"), "utf8");
    assert.match(index, /id="sb-needs"/);
    assert.match(index, /2400x1080: bag-grid is 39pt, needs 44pt/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed capture leaves the old shots alone, and a manifest frame with no shots fails the build", async () => {
  const { dir, kit } = tempGame();
  try {
    const before = readFileSync(join(kit, "shots/manifest.json"), "utf8");
    const r = await C.capture(kit, { log: () => {}, run: () => ({ status: 1, stdout: "", stderr: "SCRIPT ERROR: boom" }) });
    assert.equal(r.failed, true);
    assert.equal(readFileSync(join(kit, "shots/manifest.json"), "utf8"), before);
    assert.ok(existsSync(join(kit, "shots/2400x1080/bag-grid.png")));
    assert.ok(!existsSync(join(kit, "shots.new")));
    const m = JSON.parse(before);
    m.parts = m.parts.filter((p) => p.frame !== "2400x1080");
    writeFileSync(join(kit, "shots/manifest.json"), JSON.stringify(m));
    const run = spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" });
    assert.notEqual(run.status, 0);
    assert.match(run.stdout + run.stderr, /no screenshots for the phone frame 2400x1080/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("console-later stories draw the pc frame, the same as capture", async () => {
  assert.deepEqual(V.gamePlatforms({ platform: "console-later" }), ["pc"]);
  assert.deepEqual(V.framePlatforms({ platform: "console-later", frames: ["1920x1080"] }), [["1920x1080", "pc"]]);
});

test("the README tells Cursor and Codex users the plugin moved to plugins/kitflow/", async () => {
  assert.match(readFileSync(join(root, "README.md"), "utf8"), /\*\*Moved in 0\.13\.0\.\*\* The web plugin now lives in `plugins\/kitflow\/`/);
});

// Second look at the fixes.

test("a portrait phone is still the phone: frames are compared by how elongated they are", async () => {
  assert.deepEqual(V.framePlatforms({ platform: "pc+phone", frames: ["1080x1920", "1080x2400"] }), [["1080x1920", "pc"], ["1080x2400", "phone"]]);
  assert.deepEqual(V.framePlatforms({ platform: "pc+phone", frames: ["1920x1080", "2400×1080px"] }), [["1920x1080", "phone"], ["2400×1080px", "pc"]], "a malformed frame doesn't crash");
});

test("a test that crashes is never a pass, even when Godot exits 0", { skip: !G.hasGodot() && "godot is not installed" }, async () => {
  const { dir, kit } = tempGame();
  try {
    const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "example");
    const fake = () => ({ status: 0, stdout: "ok   tests/inventory_test.gd › stacks merge up to 20", stderr: "SCRIPT ERROR: Invalid call. Nonexistent function 'get_size' in base 'Nil'." });
    const r = V.verifyTests(kit, "inventory-rules", G.runner, { run: fake, log: () => {} });
    assert.ok(r.results.every((x) => !x.pass));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the runner is used only for files with test_ functions; a file without the test's function fails instead of running", async () => {
  const { dir, kit, game } = tempGame();
  try {
    writeFileSync(join(game, "tests/old_test.gd"), "extends SceneTree\n\nfunc _init() -> void:\n\tquit(0)\n");
    const old = G.godotCommand(kit, V.parseEvidence("tests/old_test.gd › bag opens")[0], { game_dir: "../game" });
    assert.equal(old.noTest, "no test_bag_opens() in tests/old_test.gd");
    const own = G.godotCommand(kit, V.parseEvidence("tests/old_test.gd › bag opens")[0], { game_dir: "../game", verify: { godot: "godot --headless --path {game} -s res://{file}" } });
    assert.deepEqual([own.noTest, own.args.slice(-2)], [null, ["-s", "res://tests/old_test.gd"]], "the brief's own command may run it");
    const now = G.godotCommand(kit, e, { game_dir: "../game" });
    assert.ok(now.args.includes("res://ui/kit/test_runner.gd"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with GUT, a name that other tests contain is not recorded: GUT would run them too", async () => {
  const { dir, kit, game } = tempGame();
  try {
    mkdirSync(join(game, "addons/gut"), { recursive: true });
    writeFileSync(join(game, "addons/gut/gut_cmdln.gd"), "extends SceneTree\n");
    const cmd = G.godotCommand(kit, V.parseEvidence("tests/inventory_test.gd › stacks merge")[0], { game_dir: "../game" });
    writeFileSync(join(game, "tests/inventory_test.gd"), readFileSync(join(game, "tests/inventory_test.gd"), "utf8") + "\n\nfunc test_stacks_merge() -> void:\n\tpass\n");
    const again = G.godotCommand(kit, V.parseEvidence("tests/inventory_test.gd › stacks merge")[0], { game_dir: "../game" });
    assert.deepEqual(again.ambiguous, ["test_stacks_merge_up_to_20"]);
    assert.ok(cmd);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with GUT, a check whose test isn't in the file fails without a run: GUT exits 0 when nothing matches", () => {
  const { dir, kit, game } = tempGame();
  try {
    mkdirSync(join(game, "addons/gut"), { recursive: true });
    writeFileSync(join(game, "addons/gut/gut_cmdln.gd"), "extends SceneTree\n");
    const brief = join(kit, "kit.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/^verify:.*\n/m, ""));
    const checks = join(kit, "stories/checks.md");
    writeFileSync(checks, readFileSync(checks, "utf8").replace("› stacks merge up to 20", "› a test nobody wrote"));
    const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir, encoding: "utf8" });
    git("init", "-q"); git("add", "-A"); git("commit", "-qm", "example");
    const lines = [];
    const r = V.verifyTests(kit, "inventory-rules", { ...G.runner, available: () => true }, { run: () => ({ status: 0, stdout: "" }), log: (l) => lines.push(l) });
    assert.deepEqual(r.results.filter((x) => !x.pass).map((x) => x.id), ["G1.2"]);
    assert.ok(lines.some((l) => /G1\.2 .*no test_a_test_nobody_wrote\(\) in tests\/inventory_test\.gd/.test(l)), lines.join("\n"));
    assert.equal(V.verifyExitCode(r), 1);
    assert.ok(G.runner.crashed("[ERROR]:  Nothing was run."));
    assert.ok(G.runner.crashed("Totals\nRisky/Pending        1"));
    assert.equal(G.runner.crashed("---- All tests passed! ----"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a drift audit that finds no UI files says nothing was checked and exits 1", () => {
  const { dir, kit } = tempGame();
  try {
    const brief = join(kit, "kit.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/^drift:.*\n/m, "").replace(/^kit_dir:/m, "drift: { ui: [no/such/folder] }\nkit_dir:"));
    const run = spawnSync(process.execPath, [join(kit, "drift.mjs")], { encoding: "utf8" });
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout, /nothing was checked: no UI files found/);
    assert.doesNotMatch(run.stdout, /0 finding/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("validate.mjs refuses an option it doesn't know, and checks a game brief on its own with --brief", () => {
  const { dir, kit } = tempGame();
  const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  try {
    const typo = run(join(kit, "validate.mjs"), "--verfy", "inventory-rules");
    assert.equal(typo.status, 1);
    assert.match(typo.stdout, /unknown option --verfy/);
    const plugin = join(gameAssets, "validate.mjs");
    const brief = join(kit, "kit.brief.md");
    const good = run(plugin, "--brief", brief);
    assert.equal(good.status, 0, good.stdout + good.stderr);
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/^platform:.*$/m, "platform: toaster"));
    const bad = run(plugin, "--brief", brief);
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /platform: "toaster" must be one of/);
    assert.equal(run(plugin, "--brief", join(dir, "nope.md")).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
