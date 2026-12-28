// The game brief (#4): its shape, the whole-number frame rule, the repo scan the interview opens with, and the
// question bank's rhythm (at most 3 questions a round, recommended option first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { root, WEB_KIT_FILES, webAssets } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/validate.mjs")).href); // the game plugin's copy: it carries the engine adapters a game brief names
const SCAN = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/engines/godot/scan.mjs")).href);
const example = V.frontmatter(join(root, "examples/game-inventory/kit/kit.brief.md"));

test("the example game brief validates", () => {
  assert.equal(example.engine, "godot");
  assert.deepEqual(V.gameBriefProblems(example), { errors: [], warnings: [] });
});

test("frames must be the base times a whole number: 960x540 takes 1920x1080 and a wider 2400x1080, not 1366x768", () => {
  assert.equal(V.frameScale("960x540", "1920x1080"), 2);
  assert.equal(V.frameScale("960x540", "2400x1080"), 2, "a 20:9 phone shows extra width at the sides");
  assert.equal(V.frameScale("640x360", "1920x1080"), 3);
  assert.equal(V.frameScale("960x540", "1366x768"), null);
  assert.equal(V.frameScale("540x960", "1080x2400", "portrait"), 2);
  const bad = V.gameBriefProblems({ ...example, frames: ["1366x768"] });
  assert.ok(bad.errors.some((e) => /frames: 1366x768 is not a whole-number scale of base 960x540/.test(e)), bad.errors.join("\n"));
  const soft = V.gameBriefProblems({ ...example, frames: ["1920x1080", "1366x768"], scale: "fractional" });
  assert.deepEqual(soft.errors, []);
  assert.match(soft.warnings.join("\n"), /1366x768/);
});

test("a game brief names what is wrong: values, inputs per platform, families, tiers", () => {
  const p = (b) => V.gameBriefProblems({ ...example, ...b }).errors.join("\n");
  assert.match(p({ platform: "saas-console" }), /platform: "saas-console" must be one of: pc, phone, pc\+phone, console-later/);
  assert.match(p({ engine: "unity" }), /engine: "unity" must be one of: godot/);
  assert.match(p({ input: { pc: "mouse+keyboard" } }), /input\.phone/);
  assert.match(p({ frames: ["1920x1080"] }), /pc\+phone needs a PC frame and a phone frame/);
  assert.match(p({ include: { base: "true", inventory: "true" } }), /include\.inventory needs include\.items/);
  assert.match(p({ include: { base: "true", tables: "true" } }), /include\.tables is not a game part family/);
  assert.match(p({ tiers: ["common"] }), /at least two rarity tiers/);
  assert.match(p({ ui_scale: undefined }), /game brief needs ui_scale:/);
  assert.match(p({ phone: { dpr: "lots" } }), /phone\.dpr/);
  assert.deepEqual(V.phoneMetrics(example), { dpr: 2.625, safe_inset: 48, min_tap_pt: 44 });
});

test("a brief without engine: goes through the web rules unchanged", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-gb-"));
  try {
    cpSync(join(root, "examples/relay"), dir, { recursive: true });
    for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
    const r = V.validate(dir);
    assert.deepEqual(r.errors, []);
    assert.ok(!r.warnings.some((w) => /game|engine|frames/.test(w)));
    writeFileSync(join(dir, "kit.brief.md"), readFileSync(join(dir, "kit.brief.md"), "utf8").replace("platform: desktop-app", "platform: desktop-app\nengine: godot"));
    assert.ok(V.validate(dir).errors.some((e) => /kit\.brief\.md: game brief needs base:/.test(e)), "engine: switches the game rules on");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the repo scan reads project.godot, so round 2 opens with 'From the repo: 960×540, whole-number scaling'", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-scan-"));
  try {
    writeFileSync(join(dir, "project.godot"), `config_version=5

[application]
config/name="Fixture"
config/features=PackedStringArray("4.8", "GL Compatibility")

[display]
window/size/viewport_width=960
window/size/viewport_height=540
window/stretch/mode="viewport"
window/stretch/aspect="expand"
window/stretch/scale_mode="integer"
window/handheld/orientation=0
`);
    mkdirSync(join(dir, "scripts/ui"), { recursive: true });
    mkdirSync(join(dir, "scripts/vfx"), { recursive: true });
    writeFileSync(join(dir, "scripts/ui/hud.gd"), 'extends Control\nfunc _ready():\n\t$Hp.modulate = Color("#c8402e")\n');
    writeFileSync(join(dir, "scripts/vfx/spark.gd"), 'extends Node2D\nvar c = Color(1, 0.5, 0)\n');
    const s = SCAN.scan(dir);
    assert.equal(s.base, "960x540");
    assert.equal(s.scale, "integer");
    assert.equal(s.engine_version, "4.8");
    assert.match(s.lines.screens, /^From the repo: 960×540, whole-number scaling/);
    assert.deepEqual(s.drift, [{ file: "scripts/ui/hud.gd", line: 3, text: 'Color("#c8402e")' }], "raw colours in UI code only");
    assert.equal(SCAN.scan(join(dir, "scripts")).godot, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the game question bank: six rounds, at most 3 questions each, 2-4 options with the recommended one first", () => {
  const bank = readFileSync(join(root, "plugins/kitflow-game/skills/kit-interview/question-bank.md"), "utf8");
  const rounds = bank.split(/^## Round /m).slice(1);
  assert.equal(rounds.length, 6);
  assert.ok(/^1: Game \(open\)/.test(rounds[0]));
  assert.ok((rounds[0].match(/^\d\. /gm) ?? []).length <= 3);
  for (const r of rounds.slice(1)) {
    // A round may hold one table per engine (three.js asks its own Screens table instead); each is one message.
    const tables = r.split(/\n(?=\| Question)/).slice(1).map((t) => t.split("\n").filter((l) => /^\| /.test(l) && !/^\| Question/.test(l) && !/^\|---/.test(l)));
    const name = r.split("\n")[0];
    for (const t of tables) assert.ok(t.length >= 1 && t.length <= 3, `round ${name}: ${t.length} questions`);
    const rows = tables.flat();
    assert.ok(rows.length >= 1, `round ${name}: no questions`);
    for (const row of rows) {
      const [q, options] = row.split("|").slice(1, 3).map((c) => c.trim());
      const opts = options.split(" · ");
      const max = /multi-select/.test(q) ? 6 : 4;
      assert.ok(opts.length >= 2 && opts.length <= max, `${q}: ${opts.length} options`);
      assert.match(opts[0], /\(Recommended/, `${q}: the first option is the recommended one`);
    }
  }
  assert.doesNotMatch(bank, /saas|`density`|light and dark|theme: light/i, "no web questions");
});

test("a brief that kit-gen can't draw from fails its own check, before the user approves it", async () => {
  const p = (b) => V.gameBriefProblems({ ...example, ...b }).errors.join("\n");
  const { palette: _p, ...none } = example;
  assert.match(V.gameBriefProblems(none).errors.join("\n"), /game brief needs palette:/);
  const { edge: _e, ...noEdge } = example.palette;
  assert.match(p({ palette: noEdge }), /palette\.edge is missing/);
  assert.match(p({ brand: { ...example.brand, panel: "stone" } }), /brand\.panel is "stone": give brand\.panel_art/);
  assert.equal(p({ brand: { ...example.brand, panel: "stone", panel_art: "art/panel.png" } }), "");
  const gen = await import(pathToFileURL(join(root, "plugins/kitflow-game/assets/engines/three/gen.mjs")).href);
  assert.deepEqual(V.GAME.palette, gen.PALETTE_KEYS);
});

test("the interview's brief shape has a palette and sizes kit-gen accepts", () => {
  const shape = readFileSync(join(root, "plugins/kitflow-game/skills/kit-interview/SKILL.md"), "utf8");
  const dir = mkdtempSync(join(tmpdir(), "shape-"));
  const lines = ["palette", "sizes", "tiers"].map((k) => shape.match(new RegExp(`^${k}: .*$`, "m"))[0]);
  writeFileSync(join(dir, "b.md"), `---\n${lines.join("\n")}\n---\n`);
  assert.deepEqual(V.gameBriefProblems({ ...example, ...V.frontmatter(join(dir, "b.md")) }).errors, []);
  rmSync(dir, { recursive: true });
});
