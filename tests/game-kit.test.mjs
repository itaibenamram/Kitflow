// The Godot kit (#7): theme.tres, tokens.gd and the kit scene written from the brief, and the rules the build holds
// the scene to (a rule per part, no raw colours, the brief's families).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, godotEngine } from "./plugin-paths.mjs";

const gen = await import(pathToFileURL(join(godotEngine, "gen.mjs")).href);
const G = await import(pathToFileURL(join(godotEngine, "engine.mjs")).href);
const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);

function example() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-kit-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  return { dir, kit: join(dir, "kit"), ui: join(dir, "game/ui/kit") };
}
const build = (kit) => spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" });
const read = (f) => readFileSync(f, "utf8");
const edit = (f, from, to) => { const t = read(f); assert.ok(t.includes(from), `${f} has ${from}`); writeFileSync(f, t.replace(from, to)); };

test("the example's Godot kit is what kit-gen writes from its brief today", async () => {
  const brief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
  const ui = join(gameExample, "game/ui/kit");
  assert.equal(read(join(ui, "theme.tres")), gen.themeText(brief, "1.0"));
  assert.equal(read(join(ui, "tokens.gd")), gen.tokensText(brief, "1.0"));
  for (const f of ["kit.tscn", "kit.gd", "capture.gd", "parts/item_slot.gd", "parts/bag_grid.gd"]) assert.ok(existsSync(join(ui, f)), f);
});

test("the example kit builds valid, one figure per part in the scene", () => {
  const { dir, kit, ui } = example(); // a copy: other test files read the example's own pages at the same time
  try {
    const r = build(kit);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /valid/);
    const parts = read(join(ui, "kit.tscn")).match(/^metadata\/kit_part = /gm).length;
    assert.equal((read(join(kit, "kit.html")).match(/<figure class="part"/g) || []).length, parts);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a part without kit_rule fails the build, naming the part", () => {
  const { dir, kit, ui } = example();
  try {
    const scene = join(ui, "kit.tscn");
    const line = read(scene).split("\n").find((l) => l.startsWith("metadata/kit_rule"));
    edit(scene, line + "\n", "");
    const r = build(kit);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /part [\w-]+ has no kit_rule/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Color("#ff0000") in kit.gd fails the build, naming the line', () => {
  const { dir, kit, ui } = example();
  try {
    const f = join(ui, "kit.gd");
    const lines = read(f).split("\n");
    lines.push('var warning_red := Color("#ff0000")');
    writeFileSync(f, lines.join("\n"));
    const r = build(kit);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, new RegExp(`ui/kit/kit\\.gd:${lines.length} raw colour`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a family the brief switches off must not appear in the scene", () => {
  const { dir, kit } = example();
  try {
    edit(join(kit, "kit.brief.md"), "inventory: true", "inventory: false");
    const r = build(kit);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /inventory part\(s\), but the brief has include\.inventory off/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("changing one brief colour changes theme.tres and tokens.gd together, and nothing else", async () => {
  const { dir, kit, ui } = example();
  try {
    const before = Object.fromEntries(["theme.tres", "tokens.gd", "kit.tscn", "kit.gd"].map((f) => [f, read(join(ui, f))]));
    edit(join(kit, "kit.brief.md"), "rare: 5d9fe0", "rare: 3366ff");
    await gen.generate(kit);
    const after = Object.fromEntries(Object.keys(before).map((f) => [f, read(join(ui, f))]));
    const blue = gen.color("3366ff");
    assert.ok(!before["theme.tres"].includes(blue) && after["theme.tres"].includes(blue), "theme.tres has the new rare colour");
    assert.match(after["tokens.gd"], new RegExp(`^const RARE := ${blue.replace(/[()]/g, "\\$&")}$`, "m"));
    assert.notEqual(after["tokens.gd"], before["tokens.gd"]);
    assert.equal(after["kit.tscn"], before["kit.tscn"], "the scene belongs to the game after the first run");
    assert.equal(after["kit.gd"], before["kit.gd"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("update mode raises kit:version in the theme and the tokens, and a plain re-run keeps it", async () => {
  const { dir, kit, ui } = example();
  try {
    await gen.generate(kit, { version: "1.1" });
    await gen.generate(kit);
    assert.match(read(join(ui, "theme.tres")), /^metadata\/kit_version = "1\.1"$/m);
    assert.match(read(join(ui, "tokens.gd")), /1\.1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("panel frames come from the artist's 9-slice unless the brief says panel: flat", () => {
  const brief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
  assert.ok(!gen.themeText(brief).includes("StyleBoxTexture"), "panel: flat draws flat placeholder boxes");
  assert.throws(() => gen.themeText({ ...brief, brand: { ...brief.brand, panel: "wood" } }), /brand\.panel is "wood": give brand\.panel_art/);
  const art = gen.themeText({ ...brief, brand: { ...brief.brand, panel: "wood", panel_art: "assets/ui/panel.png", panel_slice: 6 } });
  assert.match(art, /\[ext_resource type="Texture2D" path="res:\/\/assets\/ui\/panel\.png" id="2_panel"\]/);
  assert.match(art, /\[sub_resource type="StyleBoxTexture" id="panel"\][^[]*texture_margin_left = 6\.0/);
});

test("godot --import of the example game finishes with no errors", { skip: !G.hasGodot() && "godot is not on PATH" }, () => {
  const { dir } = example();
  try {
    const r = spawnSync("godot", ["--headless", "--path", join(dir, "game"), "--import"], { encoding: "utf8", timeout: 120000 });
    const out = r.stdout + r.stderr;
    assert.equal(r.status, 0, out);
    assert.doesNotMatch(out, /^(ERROR|SCRIPT ERROR)/m, out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
