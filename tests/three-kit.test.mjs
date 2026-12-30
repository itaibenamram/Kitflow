// The three.js kit (#21), the example game (#22), proof with Node tests and the drift audit (#23).
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { gameAssets, root, threeEngine, threeExample } from "./plugin-paths.mjs";
import { matchShots } from "../scripts/shots-match.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
const gen = await import(pathToFileURL(join(threeEngine, "gen.mjs")).href);
const T = await import(pathToFileURL(join(threeEngine, "engine.mjs")).href);
const D = await import(pathToFileURL(join(gameAssets, "drift.mjs")).href);
const C = await import(pathToFileURL(join(gameAssets, "capture.mjs")).href);
const kit = join(threeExample, "kit");
const engineKit = join(threeExample, "game/ui/kit");
const brief = V.frontmatter(join(kit, "kit.brief.md"));
const canCapture = (T.playwright(kit) && T.threeBuild(join(threeExample, "game")) ? false : "needs Playwright and three (npm ci in examples/three-inventory/game)");

function copy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-three-"));
  cpSync(threeExample, dir, { recursive: true, filter: (src) => !src.includes("node_modules") });
  if (existsSync(join(threeExample, "game/node_modules"))) cpSync(join(threeExample, "game/node_modules"), join(dir, "game/node_modules"), { recursive: true, dereference: false });
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "example");
  return dir;
}

test("the example's three.js kit is what kit-gen writes from its brief today", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-three-"));
  try {
    cpSync(kit, join(dir, "kit"), { recursive: true });
    const r = await gen.generate(join(dir, "kit"));
    assert.deepEqual(r.wrote.slice(0, 2), ["theme.css", "tokens.js"]);
    assert.ok(r.wrote.includes("kit.html") && r.wrote.includes("kit.js"), "a fresh game gets the kit page");
    for (const f of ["theme.css", "tokens.js", ...readdirSync(join(engineKit, "parts")).map((n) => `parts/${n}`)]) {
      assert.equal(readFileSync(join(dir, "game/ui/kit", f), "utf8"), readFileSync(join(engineKit, f), "utf8"), `${f} is generated, never edited`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("theme.css and tokens.js carry the same values: one brief colour changes both", () => {
  const css = gen.themeText(brief, "1.0", "x.ttf");
  const js = gen.tokensText(brief, "1.0");
  assert.match(css, /--kit-accent: #e8b04a;/);
  assert.match(js, /accent: 0xe8b04a,/);
  const changed = { ...brief, palette: { ...brief.palette, accent: "ffcc00" } };
  assert.match(gen.themeText(changed, "1.0", "x.ttf"), /--kit-accent: #ffcc00;/);
  assert.match(gen.tokensText(changed, "1.0"), /accent: 0xffcc00,/);
  assert.match(css, /^\/\* kit:version 1\.0 \*\//);
  assert.match(css, /\.kit-slot\[data-tier="legendary"\] \{ border-color: var\(--kit-legendary\)/);
  assert.throws(() => gen.themeText({ ...brief, palette: { ...brief.palette, accent: undefined } }), /palette\.accent is missing/);
  assert.throws(() => gen.themeText({ ...brief, brand: { ...brief.brand, panel: "wood" } }), /give brand\.panel_art/);
});

test("the kit page's parts are read from kit.html: 16 parts, each with a family and a rule", () => {
  const k = T.kitParts(kit, brief);
  assert.equal(k.source, "ui/kit/kit.html");
  assert.deepEqual(k.errors, []);
  assert.equal(k.parts.length, 16);
  for (const p of k.parts) assert.ok(p.id && p.rule && ["base", "items", "inventory"].includes(p.family), JSON.stringify(p));
  assert.equal(T.kitVersion(kit, brief), "1.0");
});

test("a colour typed into the kit page or its script is an error that names the line", () => {
  assert.deepEqual(T.rawLines('fill("x", el("div", "", "hi"));\nconst c = new THREE.Color(0xff0000);\n// "#ffffff" in a comment is fine', "ui/kit/kit.js"), ["ui/kit/kit.js:2 raw colour const c = new THREE.Color(0xff0000);; use the theme (theme.css, tokens.js)"]);
  assert.equal(T.rawLines('<div style="color: rgb(1, 2, 3)"></div>', "ui/kit/kit.html").length, 1);
  assert.deepEqual(T.rawLines("scene.background = new THREE.Color(PALETTE.sheet);", "ui/kit/kit.js"), [], "a colour from tokens.js is fine");
});

test("the kit page is built from the three.js shots and says what drew them", () => {
  const html = readFileSync(join(kit, "kit.html"), "utf8");
  assert.match(html, /kit v1\.0 · three\.js/);
  assert.match(html, /Screenshots of <span class="mono">ui\/kit\/kit\.html<\/span>, drawn by three\.js and the browser/);
  assert.equal((html.match(/<figure class="part"/g) || []).length, 16);
  const manifest = JSON.parse(readFileSync(join(kit, "shots/manifest.json"), "utf8"));
  assert.deepEqual(manifest.problems, []);
  for (const p of manifest.parts) assert.equal(p.w % p.scale, 0, `${p.part} at ${p.frame} is a whole-number scale`);
  assert.deepEqual(manifest.frames.map((f) => f.platform), ["pc", "phone"]);
});

test("capture draws the committed shots again (pixel by pixel, a shade of software-GPU noise allowed)", { skip: canCapture }, async () => {
  const dir = copy();
  try {
    const r = await C.capture(join(dir, "kit"), { log: () => {} });
    assert.equal(r.failed, false);
    const rows = await matchShots(join(dir, "kit"));
    assert.deepEqual(rows.filter((row) => !row.ok), [], "every shot matches");
    const git = spawnSync("git", ["status", "--porcelain", "kit/shots"], { cwd: dir, encoding: "utf8" });
    assert.equal(git.stdout, "", "no shot is left changed or added");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a shot that really changed fails the pixel match, and the committed file comes back", { skip: canCapture }, async () => {
  const dir = copy();
  try {
    const shots = join(dir, "kit/shots/1920x1080");
    copyFileSync(join(shots, "bag-grid.png"), join(shots, "button.png"));
    const rows = await matchShots(join(dir, "kit"));
    assert.deepEqual(rows.map((r) => [r.file, r.ok]), [["kit/shots/1920x1080/button.png", false]]);
    const git = spawnSync("git", ["status", "--porcelain", "kit/shots"], { cwd: dir, encoding: "utf8" });
    assert.equal(git.stdout, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a button below 44 pt on the phone and a part under the notch are reported", { skip: canCapture }, async () => {
  const dir = copy();
  try {
    const theme = join(dir, "game/ui/kit/theme.css");
    writeFileSync(theme, readFileSync(theme, "utf8").replace("--kit-touch: 58px;", "--kit-touch: 30px;").replace("padding-left: max(calc(var(--kit-pad) * 2), var(--kit-safe));", "padding-left: 0;"));
    const lines = [];
    const r = await C.capture(join(dir, "kit"), { log: (l) => lines.push(l) });
    const text = lines.join("\n");
    assert.match(text, /2400x1080: button is 22pt, needs 44pt/);
    assert.match(text, /2400x1080: panel-frame is under the phone's safe-area inset \(48 px each side\)/);
    assert.ok(r.problems.some((p) => p.kind === "touch-size") && !r.problems.some((p) => p.frame === "1920x1080" && p.kind === "touch-size"), "only the phone is held to touch size");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("without Playwright or three, capture says what to install and leaves the shots alone", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-three-"));
  try {
    cpSync(kit, join(dir, "kit"), { recursive: true });
    cpSync(join(threeExample, "game"), join(dir, "game"), { recursive: true, filter: (src) => !src.includes("node_modules") });
    const before = readFileSync(join(dir, "kit/shots/manifest.json"), "utf8");
    const lines = [];
    const r = await C.capture(join(dir, "kit"), { log: (l) => lines.push(l) });
    assert.equal(r.failed, true);
    assert.match(lines.join("\n"), /three is not installed in .*: run npm install there|Playwright is not installed/);
    assert.equal(readFileSync(join(dir, "kit/shots/manifest.json"), "utf8"), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the three.js drift audit finds typed colours, inline styles, unanchored HUD parts, other fonts and small buttons", async () => {
  const r = await D.audit(join(root, "tests/fixtures/three-drift/kit"));
  const at = (rule, where) => r.findings.find((f) => f.rule === rule && f.message.startsWith(where));
  assert.deepEqual(r.files, ["src/ui/hud.css", "src/ui/hud.js"]);
  assert.match(at("raw-colour", "src/ui/hud.js:6 ").message, /raw colour #d0563f; use the theme \(palette bad\)/);
  assert.match(at("raw-colour", "src/ui/hud.js:8 ").message, /#e8b04a; use the theme \(palette accent\)/, "three's 0x colours too");
  assert.ok(at("raw-colour", "src/ui/hud.css:1 "), "a colour token defined outside the kit");
  assert.match(at("theme-override", "src/ui/hud.js:6 ").message, /inline background style/);
  assert.match(at("fixed-position", "src/ui/hud.css:2 ").message, /\.minimap at right: 12px with no safe-area anchor/);
  assert.ok(!r.findings.some((f) => f.message.startsWith("src/ui/hud.css:3 ")), "a part anchored with var(--kit-safe) is fine");
  assert.match(at("font", "src/ui/hud.css:4 ").message, /"Comic Sans MS" is not the kit's font/);
  assert.match(at("touch-size", "src/ui/hud.css:5 ").message, /\.btn is 15pt on the phone, needs 44pt \(58 base px\)/);
  assert.deepEqual(r.counts, { "raw-colour": 4, "theme-override": 2, "fixed-position": 2, font: 2, "touch-size": 2 });
  const ex = await D.audit(kit);
  assert.deepEqual([ex.files, ex.findings.length], [["src/ui/hud.css", "src/ui/hud.js"], 0], "the example game's own HUD keeps to its kit");
});

test("verify runs one Node test per check and records it; a name that matches no test is never a pass", () => {
  const e = V.parseEvidence("tests/inventory.test.js › stacks merge up to 20")[0];
  assert.ok(T.runner.matches(e));
  assert.ok(!T.runner.matches(V.parseEvidence("shots/1920x1080/bag-grid.png")[0]));
  const cmd = T.threeCommand(kit, e, brief);
  assert.deepEqual([cmd.bin, ...cmd.args], ["node", "--test", "--test-reporter=tap", "--test-name-pattern=^stacks merge up to 20$", join(threeExample, "game/tests/inventory.test.js")]);
  const dir = copy();
  try {
    const run = spawnSync(process.execPath, [join(dir, "kit/validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8", timeout: 120000 });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /10 of 10 passed/);
    const checks = join(dir, "kit/stories/checks.md");
    writeFileSync(checks, readFileSync(checks, "utf8").replace("tests/inventory.test.js › stacks merge up to 20", "tests/inventory.test.js › stacks merge up to 21"));
    const bad = spawnSync(process.execPath, [join(dir, "kit/validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8", timeout: 120000 });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /T1\.2 {2}tests\/inventory\.test\.js › stacks merge up to 21: no test with that name passed/);
    assert.match(readFileSync(checks, "utf8"), /\| T1\.2 \|.*\| fail \d{4}-\d\d-\d\d by agent · ran \|/);

    // A check whose evidence isn't an engine test: the rest pass, so the run is incomplete, not proven and not failed.
    writeFileSync(checks, readFileSync(checks, "utf8").replace("tests/inventory.test.js › stacks merge up to 21", "shots/1920x1080/bag-grid.png"));
    const some = spawnSync(process.execPath, [join(dir, "kit/validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8", timeout: 120000 });
    assert.equal(some.status, 2, some.stdout + some.stderr);
    assert.match(some.stdout, /not run here .*: T1\.2\n9 of 9 passed\nincomplete: 1 check\(s\) not run/);

    // No check has an engine test: nothing ran, so it must not read as a pass.
    writeFileSync(checks, readFileSync(checks, "utf8").replace(/tests\/inventory\.test\.js › [^|·]+/g, "shots/1920x1080/bag-grid.png "));
    const none = spawnSync(process.execPath, [join(dir, "kit/validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8", timeout: 120000 });
    assert.equal(none.status, 1, none.stdout + none.stderr);
    assert.match(none.stdout, /no check ran, so nothing was proven/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the example's mechanic checks are proven: the same story holds on Godot and on three.js", () => {
  const proofs = V.readProofs(kit);
  const states = [...proofs.proofs.values()].map((p) => p.state);
  assert.equal(states.length, 10);
  assert.deepEqual([...new Set(states)], ["proven"]);
});

test("a game whose Vitest isn't installed records nothing, and npx never downloads one", () => {
  const e = V.parseEvidence("tests/inventory.test.js › stacks merge up to 20")[0];
  const dir = copy();
  try {
    const pkg = join(dir, "game/package.json");
    writeFileSync(pkg, JSON.stringify({ ...JSON.parse(readFileSync(pkg, "utf8")), devDependencies: { vitest: "3.0.0" } }));
    const cmd = T.threeCommand(join(dir, "kit"), e, brief);
    assert.deepEqual([cmd.bin, ...cmd.args.slice(0, 3)], ["npx", "--no-install", "vitest", "run"]);
    assert.equal(cmd.tool.installed, false);
    const lines = [];
    const r = V.verifyTests(join(dir, "kit"), "inventory-rules", T.runner, { run: () => assert.fail("nothing may run"), log: (l) => lines.push(l) });
    assert.equal(r.missing, true);
    assert.match(lines[0], /^vitest not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
