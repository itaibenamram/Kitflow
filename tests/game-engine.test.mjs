// The engine seam (#19): Kitflow-game reaches its engine only through engines/<engine>/, so a second engine is a
// second folder. Godot is the first adapter; moving it behind the seam changed no output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { gameAssets, gameExample, godotEngine, root } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
const E = await import(pathToFileURL(join(gameAssets, "engine.mjs")).href);
const SCAN = await import(pathToFileURL(join(gameAssets, "scan.mjs")).href);

// Code only: skills and references are written for the engines they teach, and say so.
const ENGINE_WORDS = { test: (l) => /godot|three\.js/i.test(l) || /\bTHREE\./.test(l) };
const shared = [
  ...readdirSync(join(root, "core/assets")).filter((n) => n.endsWith(".mjs")).map((n) => join(root, "core/assets", n)),
  ...readdirSync(gameAssets).filter((n) => n.endsWith(".mjs")).map((n) => join(gameAssets, n)),
];

test("no engine is named outside engines/: core and the game plugin's shared scripts ask the adapter", () => {
  for (const f of shared) {
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      assert.ok(!ENGINE_WORDS.test(line), `${f.slice(root.length + 1)}:${i + 1} names an engine; move it into engines/<engine>/\n  ${line.trim()}`);
    });
  }
});

test("every engine adapter gives the kit page, capture, drift and verify what they call", async () => {
  const names = V.knownEngines();
  assert.ok(names.includes("godot"), `engines found: ${names.join(", ")}`);
  for (const name of names) {
    const a = await import(pathToFileURL(join(gameAssets, "engines", name, "engine.mjs")).href);
    for (const fn of ["kitParts", "kitVersion", "kitSource", "captureFrame", "drift"]) assert.equal(typeof a[fn], "function", `${name}: engine.mjs exports ${fn}()`);
    assert.equal(typeof a.label, "string", `${name}: engine.mjs exports a label`);
    for (const fn of ["matches", "command", "available"]) assert.equal(typeof a.runner?.[fn], "function", `${name}: runner.${fn}()`);
    const gen = await import(pathToFileURL(join(gameAssets, "engines", name, "gen.mjs")).href);
    assert.equal(typeof gen.generate, "function", `${name}: gen.mjs exports generate()`);
    const scan = await import(pathToFileURL(join(gameAssets, "engines", name, "scan.mjs")).href);
    for (const fn of ["detect", "scan", "report"]) assert.equal(typeof scan[fn], "function", `${name}: scan.mjs exports ${fn}()`);
  }
});

test("the brief's engine: picks the adapter; an engine with no adapter is a brief error, not a crash later", async () => {
  const a = await E.loadEngine(join(gameExample, "kit"));
  assert.equal(a.label, "Godot");
  await assert.rejects(E.loadEngine("/nowhere", { engine: "unreal" }), /engine: "unreal" has no engine\.mjs here; known engines: godot, three/);
  await assert.rejects(E.loadEngine("/nowhere", { engine: "../core" }), /has no engine\.mjs here/);
  const brief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
  assert.deepEqual(V.gameBriefProblems(brief).errors, []);
  assert.ok(V.gameBriefProblems({ ...brief, engine: "unreal" }).errors.some((e) => /^engine: "unreal" must be one of: godot, three/.test(e)));
});

test("the web plugin's copy of the core knows no engines: a game brief is never built there", () => {
  const web = spawnSync(process.execPath, ["--input-type=module", "-e", `import { knownEngines } from ${JSON.stringify(pathToFileURL(join(root, "plugins/kitflow/assets/validate.mjs")).href)}; console.log(JSON.stringify(knownEngines()))`], { encoding: "utf8" });
  assert.equal(web.stdout.trim(), "[]", web.stderr);
});

test("the repo scan finds the engine by its project file", async () => {
  const r = await SCAN.scanRepo(join(gameExample, "game"));
  assert.equal(r.engine, "godot");
  assert.equal(r.facts.base, "960x540");
  assert.ok(r.report(r.facts).some((l) => l.startsWith("From the repo: 960×540")));
  const none = await SCAN.scanRepo(join(root, "examples/relay"));
  assert.equal(none.engine, null);
  assert.ok(none.known.includes("godot"));
  const cli = spawnSync(process.execPath, [join(gameAssets, "scan.mjs"), join(gameExample, "game")], { encoding: "utf8" });
  assert.match(cli.stdout, /^engine: godot\nFrom the repo: 960×540/);
});

test("kit-gen runs the brief's engine generator", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-engine-"));
  try {
    cpSync(gameExample, dir, { recursive: true });
    rmSync(join(dir, "game/ui/kit/theme.tres"));
    const r = spawnSync(process.execPath, [join(gameAssets, "kit-gen.mjs"), join(dir, "kit")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /wrote theme\.tres, tokens\.gd/);
    assert.equal(readFileSync(join(dir, "game/ui/kit/theme.tres"), "utf8"), readFileSync(join(gameExample, "game/ui/kit/theme.tres"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a game kit carries its engine's adapter, so node kit/build.mjs runs without the plugin", () => {
  for (const f of ["engine.mjs", "kit-render.mjs", "capture.mjs", "drift.mjs", "engines/godot/engine.mjs", "engines/godot/drift.mjs"]) assert.ok(existsSync(join(gameExample, "kit", f)), `kit/${f}`);
  assert.ok(!existsSync(join(gameExample, "kit/engines/godot/gen.mjs")), "the generator stays in the plugin");
  assert.ok(!existsSync(join(godotEngine, "..", "..", "godot")), "the old assets/godot/ folder is gone");
});

test("verify without an engine adapter says so and records nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-engine-"));
  try {
    cpSync(join(gameExample, "kit"), join(dir, "kit"), { recursive: true });
    rmSync(join(dir, "kit/engines"), { recursive: true });
    const before = readFileSync(join(dir, "kit/stories/checks.md"), "utf8");
    const r = spawnSync(process.execPath, [join(dir, "kit/validate.mjs"), "--verify", "inventory-rules"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /ERROR kit\.brief\.md has no engine with a test runner here \(engine: "godot"; known: none\)/);
    assert.equal(readFileSync(join(dir, "kit/stories/checks.md"), "utf8"), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
