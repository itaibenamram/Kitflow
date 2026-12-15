#!/usr/bin/env node
// What a Godot repo already says, read before the game interview asks anything.
//   node <plugin>/assets/godot-scan.mjs [project dir]        prints the facts and the "From the repo" lines
//   node <plugin>/assets/godot-scan.mjs [project dir] --json  the same as JSON
// Reads project.godot ([display] window size and stretch, handheld orientation, [gui] theme and font), Theme
// resources, fonts, UI scripts, and raw colours in UI code (reported as drift). Text only: Godot is not needed.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = new Set([".git", ".godot", ".import", "node_modules", "addons", "kit"]);
const ORIENTATION = { 0: "landscape", 1: "portrait", 2: "landscape", 3: "portrait", 4: "landscape", 5: "portrait", 6: "both" }; // 4 sensor_landscape, 5 sensor_portrait, 6 sensor

// project.godot is an INI-like file: [section] then key=value, values in Godot's text format.
export function readProjectGodot(text) {
  const out = {};
  let section = "";
  for (const line of text.split(/\r?\n/)) {
    const s = line.match(/^\[([^\]]+)\]\s*$/);
    if (s) { section = s[1]; continue; }
    const kv = line.match(/^([\w/.]+)\s*=\s*(.*)$/);
    if (kv) out[`${section}/${kv[1]}`] = kv[2].trim().replace(/^"(.*)"$/, "$1");
  }
  return out;
}

function walk(dir, root = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    if (SKIP.has(n)) return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p, root) : [relative(root, p)];
  });
}

const isUi = (f) => /(^|\/)(ui|hud|menus?)(\/|$)|hud|menu|inventory_ui|_ui\.|ui_/i.test(f);

export function scan(dir) {
  const file = join(dir, "project.godot");
  if (!existsSync(file)) return { godot: false };
  const p = readProjectGodot(readFileSync(file, "utf8"));
  const num = (k) => (p[k] !== undefined && /^\d+$/.test(p[k]) ? Number(p[k]) : null);
  const w = num("display/window/size/viewport_width");
  const h = num("display/window/size/viewport_height");
  const files = walk(dir);
  const themes = files.filter((f) => f.endsWith(".tres") && /^\[gd_resource type="Theme"/m.test(readFileSync(join(dir, f), "utf8")));
  const fonts = files.filter((f) => /\.(ttf|otf|woff2?|fnt)$/i.test(f));
  const uiScripts = files.filter((f) => /\.(gd|tscn)$/.test(f) && isUi(f));
  const drift = [];
  for (const f of uiScripts) {
    readFileSync(join(dir, f), "utf8").split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/Color\(\s*("#?[0-9a-fA-F]{3,8}"|[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*[\d.]+)?)\s*\)|Color\.[A-Z_]+/g)) drift.push({ file: f, line: i + 1, text: m[0] });
    });
  }
  const facts = {
    godot: true,
    name: p["application/config/name"] ?? null,
    engine_version: (p["application/config/features"]?.match(/"(\d+\.\d+)"/) || [])[1] ?? null,
    base: w && h ? `${w}x${h}` : null,
    stretch_mode: p["display/window/stretch/mode"] ?? null,
    scale: p["display/window/stretch/scale_mode"] === "integer" ? "integer" : p["display/window/stretch/scale_mode"] ? "fractional" : null,
    aspect: p["display/window/stretch/aspect"] ?? null,
    orientation: p["display/window/handheld/orientation"] !== undefined ? ORIENTATION[p["display/window/handheld/orientation"]] ?? null : null,
    theme: p["gui/theme/custom"] ?? null,
    font: p["gui/theme/custom_font"] ?? null,
    themes,
    fonts,
    ui_scripts: uiScripts,
    drift,
  };
  return { ...facts, lines: fromTheRepo(facts) };
}

// One line per round, said instead of asked: round 2 (screens) and round 4 (look).
export function fromTheRepo(f) {
  const screens = [];
  if (f.base) screens.push(f.base.replace("x", "×"));
  if (f.scale === "integer") screens.push("whole-number scaling");
  else if (f.scale === "fractional") screens.push("fractional scaling");
  if (f.aspect === "expand") screens.push("extra width shown at the sides");
  if (f.orientation) screens.push(f.orientation);
  const look = [];
  if (f.theme) look.push(`theme ${f.theme}`);
  if (f.font) look.push(`font ${f.font}`);
  else if (f.fonts.length) look.push(`font file ${f.fonts[0]}`);
  if (f.drift.length) look.push(`${f.drift.length} raw colour(s) in UI code (drift)`);
  return {
    screens: screens.length ? `From the repo: ${screens.join(", ")}` : null,
    look: look.length ? `From the repo: ${look.join(", ")}` : null,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? ".";
  const s = scan(dir);
  if (process.argv.includes("--json")) console.log(JSON.stringify(s, null, 2));
  else if (!s.godot) console.log("no project.godot here: not a Godot project");
  else {
    for (const l of Object.values(s.lines).filter(Boolean)) console.log(l);
    console.log(`Theme resources: ${s.themes.join(", ") || "none"}`);
    console.log(`Fonts: ${s.fonts.join(", ") || "none"}`);
    console.log(`UI scripts and scenes: ${s.ui_scripts.join(", ") || "none"}`);
    for (const d of s.drift) console.log(`drift ${d.file}:${d.line} ${d.text}`);
  }
}
