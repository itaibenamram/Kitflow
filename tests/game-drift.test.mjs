// The game drift audit (#11): where UI scripts and scenes ignore the kit, by file and line, and the kit page's
// Drift section. The fixture is a HUD written before the kit (tests/fixtures/game-drift).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, godotEngine, root } from "./plugin-paths.mjs";

const D = await import(pathToFileURL(join(gameAssets, "drift.mjs")).href);
const DG = await import(pathToFileURL(join(godotEngine, "drift.mjs")).href);
const fixture = join(root, "tests/fixtures/game-drift");
const r = await D.audit(join(fixture, "kit"));
const at = (rule, where) => r.findings.find((f) => f.rule === rule && f.message.startsWith(where));

test("raw colours in the HUD are found by line, with the palette value to use instead", async () => {
  assert.equal(at("raw-colour", "scripts/ui/hud.gd:17 ").message, "scripts/ui/hud.gd:17 raw colour #c8402e; use the theme (palette bad)");
  assert.match(at("raw-colour", "scripts/ui/hud.gd:21 ").message, /raw colour #f0e8d9; use the theme \(palette ink, nearest #f0e8d8\)/);
  assert.match(at("raw-colour", "scripts/ui/hud.gd:27 ").message, /raw colour Color\.GOLD/);
  assert.match(at("raw-colour", "scenes/ui/hud.tscn:23 ").message, /#e8b04a; use the theme \(palette accent\)/);
  assert.ok(!r.findings.some((f) => /hud\.gd:41 /.test(f.message)), "a colour in a comment is not drift");
});

test("label overrides are found in scripts and scenes", async () => {
  for (const [where, what] of [["scripts/ui/hud.gd:18 ", "fill"], ["scripts/ui/hud.gd:21 ", "font_color"], ["scripts/ui/hud.gd:22 ", "font_size"], ["scenes/ui/hud.tscn:23 ", "font_color"], ["scenes/ui/hud.tscn:24 ", "font"]]) {
    assert.equal(at("theme-override", where)?.message, `${where}${what} override; use a type variation`);
  }
});

test("the unanchored HP bar and minimap are found; an anchored label is not", async () => {
  assert.equal(at("fixed-position", "scripts/ui/hud.gd:14 ").message, "scripts/ui/hud.gd:14 hp_bar at (12, 504) with no anchor; anchor it to a screen edge");
  assert.equal(at("fixed-position", "scenes/ui/hud.tscn:9 ").message, "scenes/ui/hud.tscn:9 Minimap at (520, 8) with no anchor; anchor it to a screen edge");
  assert.equal(r.findings.filter((f) => f.rule === "fixed-position").length, 2);
});

test("a node inside a panel is not flagged: its offset is inside its parent, not on the screen", async () => {
  assert.ok(!r.findings.some((f) => f.rule === "fixed-position" && /Marker/.test(f.message)));
});

// XPedition Quest's real HUD (its scripts/ui/hud.gd as merged in PR 38): panels built by a helper, labels inside them.
const xq = await D.audit(join(root, "tests/fixtures/game-drift-xq/kit"));
const placed = xq.findings.filter((f) => f.rule === "fixed-position").map((f) => f.message.match(/hud\.gd:(\d+) /)[1]);

test("a panel placed through a helper is found: the HP bar at hud.gd:39", async () => {
  assert.equal(xq.findings.find((f) => f.message.startsWith("scripts/ui/hud.gd:39 ")).message, "scripts/ui/hud.gd:39 bar at (12, 504) with no anchor; anchor it to a screen edge");
  assert.match(xq.findings.find((f) => f.rule === "fixed-position" && f.line === 56).message, /slot at \(480 - 52 \+ i \* 60, 478\)/);
});

test("labels placed inside their panel are not flagged (hud.gd:45, :60, :63)", async () => {
  for (const line of ["45", "60", "63"]) assert.ok(!placed.includes(line), `hud.gd:${line} is a child's offset`);
  assert.deepEqual(placed, ["39", "50", "56", "68", "73"]);
});

const spots = (src) => DG.placements(src).map((p) => `${p.line}:${p.who}@${p.x},${p.y}`);

test("a local name is looked up in its own function: the same name elsewhere doesn't decide its parent", async () => {
  const src = "extends CanvasLayer\n\nfunc a() -> void:\n\tvar l := Label.new()\n\tl.position = Vector2(4, 4)\n\tpanel.add_child(l)\n\nfunc b() -> void:\n\tvar l := Label.new()\n\tl.position = Vector2(14, 482)\n\tadd_child(l)\n";
  assert.deepEqual(spots(src), ["10:l@14,482"]);
  const viaHelper = "extends CanvasLayer\n\nfunc a() -> void:\n\tvar l := Label.new()\n\tl.position = Vector2(4, 4)\n\t_attach(l)\n\nfunc b() -> void:\n\tvar l := Label.new()\n\tadd_child(l)\n\tvar offset_bar := Panel.new()\n\toffset_bar.set_position(Vector2(12, 504))\n\tadd_child(offset_bar)\n";
  assert.deepEqual(spots(viaHelper), ["12:offset_bar@12,504"], "a's l is not b's l; a name holding set_ still reads");
});

test("a full-rect Control on the HUD counts as the screen, in scripts and in scenes", async () => {
  const src = "extends CanvasLayer\nvar root: Control\nfunc _ready() -> void:\n\troot = Control.new()\n\troot.set_anchors_preset(Control.PRESET_FULL_RECT)\n\tadd_child(root)\n\tvar bar := Panel.new()\n\tbar.position = Vector2(12, 504)\n\troot.add_child(bar)\n\tvar dot := Panel.new()\n\tdot.position = Vector2(2, 2)\n\tbar.add_child(dot)\n";
  assert.deepEqual(spots(src), ["8:bar@12,504"]);
  const dir = mkdtempSync(join(tmpdir(), "kitflow-drift-"));
  try {
    cpSync(join(fixture, "kit"), join(dir, "kit"), { recursive: true });
    mkdirSync(join(dir, "game/scenes/ui"), { recursive: true });
    writeFileSync(join(dir, "game/scenes/ui/hud.tscn"), '[gd_scene format=3]\n\n[node name="Hud" type="CanvasLayer"]\n\n[node name="HUD" type="Control" parent="."]\nlayout_mode = 3\nanchors_preset = 15\n\n[node name="HPBar" type="Panel" parent="HUD"]\nlayout_mode = 0\noffset_left = 12.0\noffset_top = 504.0\n\n[node name="Dot" type="Panel" parent="HUD/HPBar"]\nlayout_mode = 0\noffset_left = 2.0\noffset_top = 2.0\n');
    assert.deepEqual((await D.audit(join(dir, "kit"))).findings.filter((f) => f.rule === "fixed-position").map((f) => f.message), ["scenes/ui/hud.tscn:9 HPBar at (12, 504) with no anchor; anchor it to a screen edge"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("scene nodes by %Unique name or with `as`, self., semicolons and a second set_position argument still count", async () => {
  const src = "extends Control\n@onready var bar: Panel = %HPBar\n@onready var b2 = $Bar as Panel\nfunc _ready() -> void:\n\tbar.position = Vector2(12, 504);\n\tb2.set_position(Vector2(1, 2), true)\n\tself.bar.position = Vector2(3, 4)\n";
  assert.deepEqual(spots(src), ["5:bar@12,504", "6:b2@1,2", "7:bar@3,4"]);
});

test("a helper with its signature over several lines is still a placement", async () => {
  const src = "extends CanvasLayer\nfunc _ready() -> void:\n\tvar bar := _panel(Vector2(12, 504), Vector2(20, 20))\n\nfunc _panel(\n\tpos: Vector2,\n\tsize: Vector2\n) -> ColorRect:\n\tvar p := ColorRect.new()\n\tp.position = pos\n\tadd_child(p)\n\treturn p\n";
  assert.deepEqual(spots(src), ["3:bar@12,504"]);
});

test("other fonts, an antialiased pixel font and small tap targets are found", async () => {
  assert.match(at("font", "scripts/ui/hud.gd:28 ").message, /font assets\/fonts\/roboto\.ttf is not the kit's font/);
  assert.match(at("font", "scenes/ui/hud.tscn:4 ").message, /roboto\.ttf/);
  assert.match(at("font", "assets/fonts/pixel.ttf.import:7 ").message, /antialiasing is on for a pixel font/);
  assert.equal(at("touch-size", "scenes/ui/hud.tscn:36 ").message, "scenes/ui/hud.tscn:36 Bag is 36pt on the phone, needs 44pt (39 base px)");
  assert.match(at("touch-size", "scripts/ui/hud.gd:33 ").message, /pause_button is 27pt on the phone, needs 44pt/);
});

test("non-UI folders are left alone: effects may use their own colours", async () => {
  assert.deepEqual(r.files, ["scenes/ui/hud.tscn", "scripts/ui/hud.gd"]);
  assert.ok(!r.findings.some((f) => f.file.includes("vfx")));
});

test("high-impact findings come first, and the counts add up", async () => {
  const order = r.findings.map((f) => f.impact);
  assert.deepEqual(order, [...order].sort((a, b) => ["high", "medium", "low"].indexOf(a) - ["high", "medium", "low"].indexOf(b)));
  assert.equal(Object.values(r.counts).reduce((a, b) => a + b, 0), r.findings.length);
});

test("the example game has no UI files to audit yet, and its kit page says nothing was checked, not 'no drift'", async () => {
  const ex = await D.audit(join(gameExample, "kit"));
  assert.deepEqual(ex.findings, []);
  assert.match(readFileSync(join(gameExample, "kit/kit.html"), "utf8"), /<section class="sec" id="drift"><h2[^>]* class="sec-hd">Drift: game vs kit<\/h2><p class="sm mute">Nothing was checked: no UI files found/);
});

test("with drift, the kit page lists counts, the top three fixes and every finding", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-drift-"));
  try {
    cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
    mkdirSync(join(dir, "game/scripts/ui"), { recursive: true });
    cpSync(join(fixture, "game/scripts/ui/hud.gd"), join(dir, "game/scripts/ui/hud.gd"));
    const run = spawnSync(process.execPath, [join(dir, "kit/build.mjs")], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const page = readFileSync(join(dir, "kit/kit.html"), "utf8");
    const section = page.split('<section class="sec" id="drift">')[1].split("</section>")[0];
    assert.match(section, /Raw colours 4/);
    assert.equal((section.match(/<li>/g) || []).length, 3, "three fixes first");
    assert.equal((section.match(/<tr><td class="num">/g) || []).length, (await D.audit(join(dir, "kit"))).findings.length);
    assert.match(page, /<a href="#drift">Drift<\/a>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
