// The game drift audit (#11): where UI scripts and scenes ignore the kit, by file and line, and the kit page's
// Drift section. The fixture is a HUD written before the kit (tests/fixtures/game-drift).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, root } from "./plugin-paths.mjs";

const D = await import(pathToFileURL(join(gameAssets, "drift.mjs")).href);
const fixture = join(root, "tests/fixtures/game-drift");
const r = D.audit(join(fixture, "kit"));
const at = (rule, where) => r.findings.find((f) => f.rule === rule && f.message.startsWith(where));

test("raw colours in the HUD are found by line, with the palette value to use instead", () => {
  assert.equal(at("raw-colour", "scripts/ui/hud.gd:17 ").message, "scripts/ui/hud.gd:17 raw colour #c8402e; use the theme (palette bad)");
  assert.match(at("raw-colour", "scripts/ui/hud.gd:21 ").message, /raw colour #f0e8d9; use the theme \(palette ink, nearest #f0e8d8\)/);
  assert.match(at("raw-colour", "scripts/ui/hud.gd:27 ").message, /raw colour Color\.GOLD/);
  assert.match(at("raw-colour", "scenes/ui/hud.tscn:23 ").message, /#e8b04a; use the theme \(palette accent\)/);
  assert.ok(!r.findings.some((f) => /hud\.gd:41 /.test(f.message)), "a colour in a comment is not drift");
});

test("label overrides are found in scripts and scenes", () => {
  for (const [where, what] of [["scripts/ui/hud.gd:18 ", "fill"], ["scripts/ui/hud.gd:21 ", "font_color"], ["scripts/ui/hud.gd:22 ", "font_size"], ["scenes/ui/hud.tscn:23 ", "font_color"], ["scenes/ui/hud.tscn:24 ", "font"]]) {
    assert.equal(at("theme-override", where)?.message, `${where}${what} override; use a type variation`);
  }
});

test("the unanchored HP bar and minimap are found; an anchored label is not", () => {
  assert.equal(at("fixed-position", "scripts/ui/hud.gd:14 ").message, "scripts/ui/hud.gd:14 hp_bar at (12, 504) with no anchor; anchor it to a screen edge");
  assert.equal(at("fixed-position", "scenes/ui/hud.tscn:9 ").message, "scenes/ui/hud.tscn:9 Minimap at (520, 8) with no anchor; anchor it to a screen edge");
  assert.equal(r.findings.filter((f) => f.rule === "fixed-position").length, 2);
});

test("a node inside a panel is not flagged: its offset is inside its parent, not on the screen", () => {
  assert.ok(!r.findings.some((f) => f.rule === "fixed-position" && /Marker/.test(f.message)));
});

// XPedition Quest's real HUD (its scripts/ui/hud.gd as merged in PR 38): panels built by a helper, labels inside them.
const xq = D.audit(join(root, "tests/fixtures/game-drift-xq/kit"));
const placed = xq.findings.filter((f) => f.rule === "fixed-position").map((f) => f.message.match(/hud\.gd:(\d+) /)[1]);

test("a panel placed through a helper is found: the HP bar at hud.gd:39", () => {
  assert.equal(xq.findings.find((f) => f.message.startsWith("scripts/ui/hud.gd:39 ")).message, "scripts/ui/hud.gd:39 bar at (12, 504) with no anchor; anchor it to a screen edge");
  assert.match(xq.findings.find((f) => f.rule === "fixed-position" && f.line === 56).message, /slot at \(480 - 52 \+ i \* 60, 478\)/);
});

test("labels placed inside their panel are not flagged (hud.gd:45, :60, :63)", () => {
  for (const line of ["45", "60", "63"]) assert.ok(!placed.includes(line), `hud.gd:${line} is a child's offset`);
  assert.deepEqual(placed, ["39", "50", "56", "68", "73"]);
});

test("other fonts, an antialiased pixel font and small tap targets are found", () => {
  assert.match(at("font", "scripts/ui/hud.gd:28 ").message, /font assets\/fonts\/roboto\.ttf is not the kit's font/);
  assert.match(at("font", "scenes/ui/hud.tscn:4 ").message, /roboto\.ttf/);
  assert.match(at("font", "assets/fonts/pixel.ttf.import:7 ").message, /antialiasing is on for a pixel font/);
  assert.equal(at("touch-size", "scenes/ui/hud.tscn:36 ").message, "scenes/ui/hud.tscn:36 Bag is 36pt on the phone, needs 44pt (39 base px)");
  assert.match(at("touch-size", "scripts/ui/hud.gd:33 ").message, /pause_button is 27pt on the phone, needs 44pt/);
});

test("non-UI folders are left alone: effects may use their own colours", () => {
  assert.deepEqual(r.files, ["scenes/ui/hud.tscn", "scripts/ui/hud.gd"]);
  assert.ok(!r.findings.some((f) => f.file.includes("vfx")));
});

test("high-impact findings come first, and the counts add up", () => {
  const order = r.findings.map((f) => f.impact);
  assert.deepEqual(order, [...order].sort((a, b) => ["high", "medium", "low"].indexOf(a) - ["high", "medium", "low"].indexOf(b)));
  assert.equal(Object.values(r.counts).reduce((a, b) => a + b, 0), r.findings.length);
});

test("the example game has no drift, and its kit page says so", () => {
  const ex = D.audit(join(gameExample, "kit"));
  assert.deepEqual(ex.findings, []);
  assert.match(readFileSync(join(gameExample, "kit/kit.html"), "utf8"), /<section class="sec" id="drift"><h2 class="sec-hd">Drift: game vs kit<\/h2><p class="sm mute">[^<]*no drift\./);
});

test("with drift, the kit page lists counts, the top three fixes and every finding", () => {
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
    assert.equal((section.match(/<tr><td class="num">/g) || []).length, D.audit(join(dir, "kit")).findings.length);
    assert.match(page, /<a href="#drift">Drift<\/a>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
