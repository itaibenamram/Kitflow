#!/usr/bin/env node
// Where a Godot game's UI ignores its kit. Reads .gd, .tscn and .tres as text (Godot is not needed).
//   node kit/drift.mjs           every finding, file:line, then the counts per rule
//   node kit/drift.mjs --json    the same as JSON
// Copied into the kit folder like build.mjs. kit-render.mjs adds its findings to the kit page when the brief has
// include.drift_audit: true. Only the UI folders count (drift.ui in the brief; default scripts/ui, scenes/ui, ui),
// and never the kit's own folder (engine_kit_dir), which the build already holds to the kit's rules.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { frameScale, frontmatter, gameDir, phoneMetrics } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export const RULES = ["raw-colour", "theme-override", "fixed-position", "font", "touch-size"];
const IMPACT = { "raw-colour": "high", "touch-size": "high", "fixed-position": "high", "theme-override": "medium", font: "medium" };
const DEFAULT_UI = ["scripts/ui", "scenes/ui", "ui"];

const hex2 = (n) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0");
// A Color(...) literal as #rrggbb, or null when it isn't a literal (Color.RED, a variable).
function colourHex(src) {
  const s = src.match(/Color\(\s*"#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?:[0-9a-fA-F]{2})?"\s*\)/);
  if (s) return `#${(s[1].length === 3 ? [...s[1]].map((c) => c + c).join("") : s[1]).toLowerCase()}`;
  const n = src.match(/Color\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  return n ? `#${[n[1], n[2], n[3]].map((x) => hex2(Number(x))).join("")}` : null;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// The palette entry nearest a colour, so the fix names a theme value rather than "a colour".
export function nearest(hex, palette) {
  if (!hex) return null;
  let best = null;
  for (const [name, v] of Object.entries(palette ?? {})) {
    const p = `#${String(v).replace(/^#/, "").slice(0, 6).toLowerCase()}`;
    const d = rgb(hex).reduce((a, c, i) => a + (c - rgb(p)[i]) ** 2, 0);
    if (!best || d < best.d) best = { name, hex: p, d };
  }
  return best;
}

function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    if (n.startsWith(".")) return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(gd|tscn|tres)$/.test(n) ? [p] : [];
  });
}

// The UI files to audit, relative to the game folder.
export function uiFiles(game, brief) {
  const ui = Array.isArray(brief.drift?.ui) ? brief.drift.ui.map(String) : DEFAULT_UI;
  const kitDir = String(brief.engine_kit_dir ?? "ui/kit").replace(/\/+$/, "");
  const seen = new Set();
  for (const d of ui) for (const f of files(join(game, d))) seen.add(relative(game, f).split("\\").join("/"));
  return [...seen].filter((f) => f !== kitDir && !f.startsWith(`${kitDir}/`)).sort();
}

// Nodes of a .tscn with their properties and the line each starts on.
function sceneNodes(text) {
  const nodes = [];
  let cur = null;
  text.split("\n").forEach((line, i) => {
    const n = line.match(/^\[node name="([^"]+)"(?: type="([^"]+)")?(.*)\]$/);
    if (n) { cur = { name: n[1], type: n[2] ?? "", rest: n[3], line: i + 1, props: {} }; nodes.push(cur); return; }
    if (line.startsWith("[")) { cur = null; return; }
    const m = cur && line.match(/^([\w/]+) = (.*)$/);
    if (m) cur.props[m[1]] = { value: m[2], line: i + 1 };
  });
  return nodes;
}

const TAPPABLE = /^(Button|TextureButton|CheckBox|CheckButton|OptionButton|MenuButton|LinkButton)$/;

export function audit(kitDir) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const game = gameDir(kitDir, brief);
  const palette = brief.palette ?? {};
  const font = String(brief.brand?.font ?? "").replace(/^res:\/\//, "");
  const phone = phoneMetrics(brief);
  const frames = (Array.isArray(brief.frames) ? brief.frames : [brief.frames]).filter(Boolean).map(String);
  const phoneFrame = frames.length > 1 ? frames[frames.length - 1] : frames[0];
  const k = phoneFrame ? frameScale(brief.base, phoneFrame, brief.orientation ?? "landscape") : null;
  const phoneOn = /phone/.test(String(brief.platform ?? ""));
  const minBase = k ? Math.ceil((phone.min_tap_pt * phone.dpr) / k) : null;
  const findings = [];
  const add = (rule, file, line, today, message, fix) => findings.push({ rule, file, line, today: today.trim().slice(0, 80), message: `${file}:${line} ${message}`, fix, impact: IMPACT[rule] });
  const colourFix = (hex) => {
    const n = nearest(hex, palette);
    return n ? `use the theme (palette ${n.name}${n.d === 0 ? "" : `, nearest #${n.hex.slice(1)}`})` : "use the theme";
  };

  for (const f of uiFiles(game, brief)) {
    const text = readFileSync(join(game, f), "utf8");
    const lines = text.split("\n");
    const comment = (l) => /^\s*(#|;)/.test(l);
    lines.forEach((l, i) => {
      if (comment(l)) return;
      const code = f.endsWith(".gd") ? l.replace(/\s#.*$/, "") : l;
      for (const m of code.matchAll(/Color\([^()]*\)|Color\.[A-Z_]{3,}\b/g)) {
        const hex = colourHex(m[0]);
        add("raw-colour", f, i + 1, l, `raw colour ${hex ?? m[0]}; ${colourFix(hex)}`, hex && nearest(hex, palette) ? `a theme type variation from palette ${nearest(hex, palette).name}` : "a theme type variation from the brief's palette");
      }
      const o = code.match(/\badd_theme_(color|font|font_size|constant|stylebox|icon)_override\(\s*&?"([^"]+)"/) || code.match(/\btheme_override_(colors|fonts|font_sizes|constants|styles|icons)\/(\w+)/);
      if (o) add("theme-override", f, i + 1, l, `${o[2]} override; use a type variation`, "a type variation in the theme (theme_type_variation)");
      if (f.endsWith(".gd")) {
        const p = code.match(/^\s*(?:([\w.]+)\.)?(?:position|global_position)\s*=\s*Vector2i?\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/) || code.match(/^\s*(?:([\w.]+)\.)?set_(?:global_)?position\(\s*Vector2i?\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/);
        if (p) {
          const who = p[1] ?? "this node";
          const anchored = new RegExp(`${(p[1] ?? "").replace(/\./g, "\\.")}\\.?(?:set_anchors(?:_and_offsets)?_preset|anchor_(?:left|right|top|bottom)\\s*=)`).test(text);
          if (!anchored) add("fixed-position", f, i + 1, l, `${who} at (${Number(p[2])}, ${Number(p[3])}) with no anchor; anchor it to a screen edge`, "set_anchors_and_offsets_preset() to the edge it belongs to, with an offset in base pixels");
        }
        const ld = code.match(/load\(\s*"res:\/\/([^"]+\.(?:ttf|otf|woff2?|fnt))"\s*\)/);
        if (ld && ld[1] !== font) add("font", f, i + 1, l, `font ${ld[1]} is not the kit's font (${font || "none set"})`, `the theme's font (${font})`);
        if (/\bSystemFont\.new\(\)/.test(code)) add("font", f, i + 1, l, "SystemFont: the kit draws one pixel font", `the theme's font (${font})`);
      }
    });
    if (f.endsWith(".tscn") || f.endsWith(".tres")) {
      for (const m of text.matchAll(/^\[ext_resource type="FontFile"[^\]]*path="res:\/\/([^"]+)"/gm)) if (m[1] !== font) add("font", f, text.slice(0, m.index).split("\n").length, m[0], `font ${m[1]} is not the kit's font (${font || "none set"})`, `the theme's font (${font})`);
    }
    if (f.endsWith(".tscn")) {
      for (const n of sceneNodes(text)) {
        const lm = n.props.layout_mode?.value;
        const off = n.props.offset_left ?? n.props.position;
        if (lm === "0" && off) {
          const x = n.props.offset_left?.value ?? (n.props.position?.value.match(/\(([-\d.]+)/) || [])[1];
          const y = n.props.offset_top?.value ?? (n.props.position?.value.match(/,\s*([-\d.]+)/) || [])[1];
          add("fixed-position", f, n.line, `[node name="${n.name}"]`, `${n.name} at (${Number(x)}, ${Number(y)}) with no anchor; anchor it to a screen edge`, "an anchor preset (layout_mode = 1) for the edge it belongs to");
        }
        const tap = TAPPABLE.test(n.type) || /groups=\[[^\]]*"kit_tap"/.test(n.rest);
        const size = n.props.custom_minimum_size?.value.match(/Vector2i?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)/);
        if (phoneOn && minBase && tap && size) {
          const small = Math.min(Number(size[1]), Number(size[2]));
          if (small < minBase) add("touch-size", f, n.props.custom_minimum_size.line, `${n.name} ${n.props.custom_minimum_size.value}`, `${n.name} is ${Math.floor((small * k) / phone.dpr)}pt on the phone, needs ${phone.min_tap_pt}pt (${minBase} base px)`, `custom_minimum_size of at least ${minBase}×${minBase}, or the theme's touch size`);
        }
      }
    }
    if (phoneOn && minBase && f.endsWith(".gd")) {
      lines.forEach((l, i) => {
        const m = l.match(/^\s*(\w+)\.custom_minimum_size\s*=\s*Vector2i?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)/);
        if (!m || !new RegExp(`\\b${m[1]}\\s*(?::\\s*\\w+)?\\s*(?::?=)\\s*(?:${["Button", "TextureButton", "CheckBox", "CheckButton"].join("|")})\\.new\\(`).test(text)) return;
        const small = Math.min(Number(m[2]), Number(m[3]));
        if (small < minBase) add("touch-size", f, i + 1, l, `${m[1]} is ${Math.floor((small * k) / phone.dpr)}pt on the phone, needs ${phone.min_tap_pt}pt (${minBase} base px)`, `custom_minimum_size of at least ${minBase}×${minBase}, or the theme's touch size`);
      });
    }
  }
  // A pixel UI (ui_scale: base) draws its font unsmoothed; Godot keeps that in the font's .import file.
  const imp = join(game, `${font}.import`);
  if (font && String(brief.ui_scale) === "base" && existsSync(imp)) {
    const t = readFileSync(imp, "utf8").split("\n");
    const i = t.findIndex((l) => /^antialiasing=[12]$/.test(l));
    if (i >= 0) add("font", `${font}.import`, i + 1, t[i], "antialiasing is on for a pixel font; set it to 0 (None)", "antialiasing=0 in the font's import settings (kit-build sets it)");
  }
  const order = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.impact] - order[b.impact] || a.file.localeCompare(b.file) || a.line - b.line);
  const counts = Object.fromEntries(RULES.map((r) => [r, findings.filter((x) => x.rule === r).length]));
  return { files: uiFiles(game, brief), findings, counts };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = audit(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? here);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    for (const f of r.findings) console.log(`${f.impact.padEnd(6)} ${f.rule.padEnd(14)} ${f.message}`);
    console.log(`${r.files.length} UI file(s), ${r.findings.length} finding(s): ${RULES.map((x) => `${x} ${r.counts[x]}`).join(", ")}`);
  }
}
