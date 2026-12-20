// three.js brief and interview (#20): engine: three, its own keys (ui_layer, render) and the repo scan that the
// interview opens its rounds with.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { gameAssets, gameExample, root } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
const SCAN = await import(pathToFileURL(join(gameAssets, "scan.mjs")).href);
const fixture = join(root, "tests/fixtures/three-scan");

// The example game's brief, moved to three.js: same game, same frames, the two keys only three.js has.
const godotBrief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
const { verify: _verify, ...rest } = godotBrief;
const threeBrief = { ...rest, engine: "three", engine_version: "0.187", base: "960x540", ui_layer: "dom", render: "pixel" };

test("a three.js brief validates with engine: three, ui_layer and render", () => {
  assert.ok(V.knownEngines().includes("three"));
  const r = V.gameBriefProblems(threeBrief);
  assert.deepEqual(r.errors, []);
});

test("a three.js brief needs ui_layer and render, and takes only their listed values", () => {
  const { ui_layer: _u, render: _r, ...none } = threeBrief;
  const missing = V.gameBriefProblems(none).errors;
  assert.ok(missing.includes("game brief needs ui_layer: (engine: three)"), missing.join("\n"));
  assert.ok(missing.includes("game brief needs render: (engine: three)"), missing.join("\n"));
  const wrong = V.gameBriefProblems({ ...threeBrief, ui_layer: "webgl", render: "crisp" }).errors;
  assert.ok(wrong.includes('ui_layer: "webgl" must be one of: dom, canvas, both'), wrong.join("\n"));
  assert.ok(wrong.includes('render: "crisp" must be one of: pixel, smooth'), wrong.join("\n"));
});

test("ui_layer: canvas is allowed but warns that v1 draws parts as HTML over the canvas", () => {
  const r = V.gameBriefProblems({ ...threeBrief, ui_layer: "canvas" });
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => /^ui_layer: canvas: Kitflow-game v1 draws parts as HTML over the canvas/.test(w)), r.warnings.join("\n"));
});

test("a Godot brief doesn't need the three.js keys", () => {
  assert.deepEqual(V.gameBriefProblems(godotBrief).errors, []);
});

test("the scan reads a three.js repo: version, bundler, renderer size, pixel rendering, safe area, tokens, fonts, drift", async () => {
  const r = await SCAN.scanRepo(fixture);
  assert.equal(r.engine, "three");
  const f = r.facts;
  assert.equal(f.engine_version, "0.187");
  assert.equal(f.bundler, "vite");
  assert.equal(f.typescript, true);
  assert.equal(f.r3f, false);
  assert.equal(f.base, "640x360");
  assert.equal(f.render, "pixel");
  assert.equal(f.pixel_ratio, "1");
  assert.equal(f.safe_area, true);
  assert.deepEqual(f.tokens, ["--ink", "--panel"]);
  assert.deepEqual(f.fonts, ["public/fonts/Silkscreen-Regular.woff2"]);
  assert.deepEqual(f.ui_files, ["src/ui/hud.css", "src/ui/hud.ts"]);
  assert.deepEqual(f.drift.map((d) => `${d.file}:${d.line}`), ["src/ui/hud.css:5", "src/ui/hud.ts:5"], "a token's own value is not drift; a typed colour is");
  assert.equal(f.lines.screens, "From the repo: three 0.187, Vite, renderer 640×360, pixel rendering (no antialiasing or pixelated canvas), respects the phone's safe area");
});

test("the scan CLI names the engine first, then the lines the interview opens with", () => {
  const r = spawnSync(process.execPath, [join(gameAssets, "scan.mjs"), fixture], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^engine: three\nFrom the repo: three 0\.187, Vite/);
  const json = JSON.parse(spawnSync(process.execPath, [join(gameAssets, "scan.mjs"), fixture, "--json"], { encoding: "utf8" }).stdout);
  assert.equal(json.engine, "three");
  assert.equal(json.base, "640x360");
});

test("a Godot project is still scanned as Godot, and a web app as no game", async () => {
  assert.equal((await SCAN.scanRepo(join(gameExample, "game"))).engine, "godot");
  assert.equal((await SCAN.scanRepo(join(root, "examples/relay"))).engine, null);
});

test("until the three.js kit lands, the adapter says what is missing instead of failing later", async () => {
  const E = await import(pathToFileURL(join(gameAssets, "engine.mjs")).href);
  const a = await E.loadEngine("/nowhere", threeBrief);
  assert.equal(a.label, "three.js");
  assert.match(a.kitParts("/nowhere", threeBrief).errors[0], /^ui\/kit\/kit\.html: the three\.js kit is not built yet/);
  assert.equal(a.runner.matches(V.parseEvidence("tests/inventory.test.ts › stacks merge")[0]), false);
});
