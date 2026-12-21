// Kit screenshots (#8): one PNG per part per frame from the real Godot kit scene, nearest-filter pixels, the same
// bytes every run, and the phone checks (touch size, safe area). The Godot runs skip on machines without Godot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, godotEngine } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
const C = await import(pathToFileURL(join(gameAssets, "capture.mjs")).href);
const G = await import(pathToFileURL(join(godotEngine, "engine.mjs")).href);
const noGodot = !G.hasGodot() && "godot is not on PATH";

// A small PNG reader for 8-bit RGB/RGBA, non-interlaced: what Godot's save_png writes.
function pixels(file) {
  const b = readFileSync(file);
  let at = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at), kind = b.toString("latin1", at + 4, at + 8), data = b.subarray(at + 8, at + 8 + len);
    if (kind === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); assert.equal(data[8], 8); type = data[9]; }
    if (kind === "IDAT") idat.push(data);
    at += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat)), out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, up = y ? out[(y - 1) * stride + x] : 0, ul = y && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0;
      const p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : ul][f];
      out[y * stride + x] = (row[x] + pred) & 255;
    }
  }
  return { w, h, colours: new Set(Array.from({ length: w * h }, (_, i) => out.subarray(i * bpp, i * bpp + 3).toString("hex"))) };
}

function example() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-capture-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  return { dir, kit: join(dir, "kit"), ui: join(dir, "game/ui/kit") };
}
const quiet = { log: () => {} };
const edit = (f, from, to) => { const t = readFileSync(f, "utf8"); assert.ok(t.includes(from), `${f} has ${from}`); writeFileSync(f, t.replace(from, to)); };

test("the brief's frames map to platforms: with pc+phone the widest frame is the phone", async () => {
  assert.deepEqual(C.framePlatforms({ platform: "pc+phone", frames: ["1920x1080", "2400x1080"] }), [["1920x1080", "pc"], ["2400x1080", "phone"]]);
  assert.deepEqual(C.framePlatforms({ platform: "pc", frames: ["1920x1080"] }), [["1920x1080", "pc"]]);
});

test("the example's manifest has one shot per part per frame, at whole-number scale, with no problems", async () => {
  const kit = join(gameExample, "kit");
  const m = JSON.parse(readFileSync(join(kit, "shots/manifest.json"), "utf8"));
  const parts = readFileSync(join(gameExample, "game/ui/kit/kit.tscn"), "utf8").match(/^metadata\/kit_part = "([^"]+)"/gm).map((l) => l.split('"')[1]);
  assert.deepEqual(m.frames.map((f) => `${f.frame} ${f.platform}`), ["1920x1080 pc", "2400x1080 phone"]);
  for (const { frame } of m.frames) {
    assert.deepEqual(m.parts.filter((p) => p.frame === frame).map((p) => p.part).sort(), [...parts].sort(), frame);
    assert.ok(existsSync(join(kit, "shots", frame, "_frame.png")));
  }
  for (const p of m.parts) {
    for (const k of ["part", "family", "rule", "frame", "file", "w", "h", "scale"]) assert.ok(p[k] !== undefined && p[k] !== "", `${p.part} has ${k}`);
    assert.ok(Number.isInteger(p.scale) && p.w % p.scale === 0 && p.h % p.scale === 0, `${p.file} is a whole multiple`);
    assert.deepEqual(C.readPng(join(kit, p.file)), { w: p.w, h: p.h });
  }
  assert.deepEqual(m.problems, []);
});

test("shots are nearest-filter: a panel with a 1 px border holds only the brief's colours, nothing in between", async () => {
  const brief = V.frontmatter(join(gameExample, "kit/kit.brief.md"));
  const palette = new Set(Object.values(brief.palette).map((h) => String(h).toLowerCase().slice(0, 6)));
  for (const frame of ["1920x1080", "2400x1080"]) for (const part of ["panel-frame", "button", "type-scale"]) {
    const { colours } = pixels(join(gameExample, "kit/shots", frame, `${part}.png`));
    const stray = [...colours].filter((c) => !palette.has(c));
    assert.deepEqual(stray, [], `${frame}/${part}.png has blended colours`);
  }
});

test("capture draws the same bytes as the committed shots (deterministic)", { skip: noGodot }, async () => {
  const { dir, kit } = example();
  try {
    const r = await C.capture(kit, quiet);
    assert.equal(r.failed, false);
    for (const frame of ["1920x1080", "2400x1080"]) for (const f of readdirSync(join(gameExample, "kit/shots", frame))) {
      assert.ok(readFileSync(join(kit, "shots", frame, f)).equals(readFileSync(join(gameExample, "kit/shots", frame, f))), `${frame}/${f} changed between runs`);
    }
    assert.equal(readFileSync(join(kit, "shots/manifest.json"), "utf8"), readFileSync(join(gameExample, "kit/shots/manifest.json"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a button below 44 pt on the phone is reported by part and size", { skip: noGodot }, async () => {
  const { dir, kit, ui } = example();
  try {
    edit(join(ui, "kit.gd"), "n.custom_minimum_size = Vector2(t, t)", 'n.custom_minimum_size = Vector2(48, 48) if n.name == "Sort" else Vector2(t, t)');
    const lines = [];
    const r = await C.capture(kit, { log: (l) => lines.push(l) });
    assert.ok(lines.includes("  2400x1080: sort-button is 36pt, needs 44pt"), lines.join("\n"));
    assert.ok(lines.includes("1920x1080: 16 parts, 0 problems"), "PC frames have no touch rule");
    assert.ok(r.problems.some((p) => p.kind === "touch-size" && p.part === "sort-button"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a part under the phone's notch inset is reported by name", { skip: noGodot }, async () => {
  const { dir, kit, ui } = example();
  try {
    edit(join(ui, "kit.gd"), "$Sheet.offset_left = safe_inset", "$Sheet.offset_left = 0");
    const lines = [];
    await C.capture(kit, { log: (l) => lines.push(l) });
    assert.ok(lines.includes("  2400x1080: panel-frame is under the phone's safe-area inset (48 px each side)"), lines.join("\n"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
