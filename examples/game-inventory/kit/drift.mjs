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
import { frameScale, framePlatforms, frontmatter, gameDir, phoneMetrics } from "./validate.mjs";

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

// A number from a constant sum like `540 - 36`, or the text itself when it uses a variable (`480 + i * 60`).
function coord(src) {
  const t = src.trim();
  if (!/^-?[\d.]+(?:\s*[-+*/]\s*-?[\d.]+)*$/.test(t)) return t;
  const terms = t.match(/[-+]?\s*[\d.]+(?:\s*[*/]\s*-?[\d.]+)*/g);
  return terms.reduce((sum, term) => {
    const [first, ...rest] = term.replace(/\s/g, "").split(/(?=[*/])/);
    return sum + rest.reduce((v, r) => (r[0] === "*" ? v * Number(r.slice(1)) : v / Number(r.slice(1))), Number(first));
  }, 0);
}
// `Vector2(x, y)` with plain (unnested) arguments, as two coordinates; null for anything else.
function vec(src) {
  const m = src.trim().match(/^Vector2i?\(([^()]*)\)$/);
  const xy = m?.[1].split(",");
  return xy?.length === 2 ? { x: coord(xy[0]), y: coord(xy[1]) } : null;
}
// A call's arguments, split at its top-level commas.
function args(src) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of src) {
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth--;
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
// Every `name(...)` call on one line, with its arguments.
function calls(line, name) {
  const out = [];
  for (const m of line.matchAll(new RegExp(`(?:^|[^\\w.])${name}\\(`, "g"))) {
    let depth = 1, i = m.index + m[0].length;
    const from = i;
    for (; i < line.length && depth; i++) depth += line[i] === "(" ? 1 : line[i] === ")" ? -1 : 0;
    if (!depth) out.push(args(line.slice(from, i - 1)));
  }
  return out;
}

// Where a script puts nodes at a fixed spot on the screen itself. Only a node whose parent is this script's own
// node (the HUD's CanvasLayer or root Control) counts: a child's offset inside its panel needs no screen anchor.
// A position handed to a local helper that adds the node to `self` (`_panel(Vector2(12, 504), ...)`) is a
// placement too, also through another helper (`_rect(self, pos, ...)`).
export function placements(text) {
  const lines = text.split("\n");
  const indent = (l) => l.match(/^\s*/)[0].replace(/\t/g, "    ").length;
  // Functions (also in inner classes, also with the signature over several lines): name, parameters, body lines.
  const funcs = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^(\s*)(?:static\s+)?func\s+(\w+)\s*\(/);
    if (!head) continue;
    let sig = lines[i], j = i;
    while ((sig.match(/\(/g) ?? []).length > (sig.match(/\)/g) ?? []).length && j + 1 < lines.length) sig += ` ${lines[++j].trim()}`;
    const params = args(sig.slice(sig.indexOf("(") + 1, sig.lastIndexOf(")"))).map((x) => x.match(/^\w+/)?.[0]);
    const own = indent(lines[i]);
    let end = j + 1;
    while (end < lines.length && (!lines[end].trim() || /^\s*#/.test(lines[end]) || indent(lines[end]) > own)) end++;
    funcs.push({ name: head[2], params, start: i, from: j + 1, end, body: lines.slice(j + 1, end) });
  }
  const scope = (i) => funcs.findLast((f) => i >= f.from && i < f.end);
  // Which parent a receiver is, seen from inside a function: "self", a parameter's index, or null (another node).
  const parentOf = (recv, fn) => {
    const r = recv?.replace(/^self\./, "");
    return !r || r === "self" ? "self" : fn && fn.params.includes(r) ? fn.params.indexOf(r) : null;
  };
  const reEsc = (x) => x.replace(/[.$]/g, "\\$&");
  // Where `name` is added as a child: in the function at hand first, else anywhere in the file (a member variable).
  const addedTo = (name, fn) => {
    const re = new RegExp(`(?:^|[^\\w.])(?:([\\w.]+)\\.)?add_child\\(\\s*(?:self\\.)?${reEsc(name)}\\s*[,)]`, "m");
    if (!fn) return text.match(re);
    const body = fn.body.join("\n");
    // A local declared in this function is only ever added here; a member may be added anywhere in the file.
    const local = new RegExp(`^\\s*var\\s+${reEsc(name)}\\b`, "m").test(body) || fn.params.includes(name);
    return body.match(re) || (local ? null : text.match(re));
  };
  // Whether a node sits on the whole screen: the script's own node (the HUD's CanvasLayer or root Control), a node
  // straight under the scene root ($Bar, %Bar, get_node("Bar")), or a full-rect Control that itself sits on the screen.
  const onScreen = (name, fn, depth = 0) => {
    const who = name?.replace(/^self\./, "");
    if (!who || who === "self") return true;
    if (depth > 4) return false;
    const add = addedTo(who, fn);
    if (add) {
      const parent = add[1]?.replace(/^self\./, "");
      if (!parent || parent === "self") return true;
      const fullRect = new RegExp(`(?:^|[^\\w.])${reEsc(parent)}\\.(?:set_anchors(?:_and_offsets)?_preset\\(\\s*(?:Control\\.)?PRESET_FULL_RECT|anchors_preset\\s*=\\s*15\\b)`, "m").test(text);
      return fullRect && onScreen(parent, fn, depth + 1);
    }
    return new RegExp(`(?:^|[^\\w.])${reEsc(who)}\\s*(?::\\s*\\w+)?\\s*:?=\\s*(?:\\$"?\\w+"?|%"?\\w+"?|get_node\\(\\s*"\\w+"\\s*\\))(?:\\s+as\\s+\\w+)?\\s*;?\\s*$`, "m").test(text);
  };
  // helper name → { pos: index of its position parameter, parent: "self" or the index of its parent parameter }
  const helpers = new Map();
  for (let grew = true; grew; ) {
    grew = false;
    for (const fn of funcs) {
      if (helpers.has(fn.name)) continue;
      const body = fn.body.join("\n");
      let found = null;
      for (const [idx, prm] of fn.params.entries()) {
        if (!prm || found) continue;
        const set = body.match(new RegExp(`^\\s*(\\w+)\\.(?:position\\s*=\\s*${prm}\\s*;?\\s*$|set_position\\(\\s*${prm}\\s*[,)])`, "m"));
        const add = set && body.match(new RegExp(`(?:^|[^\\w.])(?:([\\w.]+)\\.)?add_child\\(\\s*${set[1]}\\s*[,)]`));
        const parent = add ? parentOf(add[1], fn) : null;
        if (parent !== null) found = { pos: idx, parent };
        for (const [name, h] of helpers) {
          if (found) break;
          for (const a of fn.body.flatMap((l) => calls(l, name))) {
            if (a[h.pos] !== prm) continue;
            const via = h.parent === "self" ? "self" : parentOf(a[h.parent], fn);
            if (via !== null) { found = { pos: idx, parent: via }; break; }
          }
        }
      }
      if (found) { helpers.set(fn.name, found); grew = true; }
    }
  }
  const out = [];
  lines.forEach((l, i) => {
    if (/^\s*#/.test(l)) return;
    const code = l.replace(/\s#.*$/, "").replace(/;\s*$/, "");
    const fn = scope(i);
    // node.position = Vector2(...) on a node that sits on the screen (or the script's own node)
    const p = code.match(/^\s*(?:([\w.]+)\.)?(?:position|global_position)\s*=\s*(Vector2i?\(.*\))\s*$/);
    const sp = !p && code.match(/^\s*(?:([\w.]+)\.)?set_(?:global_)?position\(/);
    const recv = p ? p[1] : sp ? sp[1] : undefined;
    const at = p ? vec(p[2]) : sp ? vec(calls(code.slice(sp[0].lastIndexOf("set_")), "set_(?:global_)?position")[0]?.[0] ?? "") : null;
    if (at && onScreen(recv, fn)) {
      const who = recv?.replace(/^self\.?/, "");
      out.push({ line: i + 1, who: who || "this node", ...at });
    }
    // var bar := _panel(Vector2(...), ...) where _panel adds what it makes to this node
    for (const [name, h] of helpers) {
      if (fn?.name === name) continue;
      for (const a of calls(code, name)) {
        const where = a[h.pos] && vec(a[h.pos]);
        const parent = h.parent === "self" ? "self" : parentOf(a[h.parent], fn);
        if (!where || parent !== "self") continue;
        const v = code.match(/^\s*(?:var\s+)?([\w.]+)\s*(?::\s*\w+)?\s*:?=/);
        out.push({ line: i + 1, who: v?.[1] ?? `${name}()`, ...where });
      }
    }
  });
  return out;
}

const TAPPABLE = /^(Button|TextureButton|CheckBox|CheckButton|OptionButton|MenuButton|LinkButton)$/;

export function audit(kitDir) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const game = gameDir(kitDir, brief);
  const palette = brief.palette ?? {};
  const font = String(brief.brand?.font ?? "").replace(/^res:\/\//, "");
  const phone = phoneMetrics(brief);
  const phoneFrame = (framePlatforms(brief).find(([, p]) => p === "phone") ?? [])[0];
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
        const ld = code.match(/load\(\s*"res:\/\/([^"]+\.(?:ttf|otf|woff2?|fnt))"\s*\)/);
        if (ld && ld[1] !== font) add("font", f, i + 1, l, `font ${ld[1]} is not the kit's font (${font || "none set"})`, `the theme's font (${font})`);
        if (/\bSystemFont\.new\(\)/.test(code)) add("font", f, i + 1, l, "SystemFont: the kit draws one pixel font", `the theme's font (${font})`);
      }
    });
    if (f.endsWith(".gd")) {
      for (const pl of placements(text)) {
        const name = pl.who.replace(/\./g, "\\.");
        const anchored = new RegExp(`(?:^|[^\\w.])${pl.who === "this node" ? "" : `${name}\\.`}(?:set_anchors(?:_and_offsets)?_preset|anchor_(?:left|right|top|bottom)\\s*=)`, "m").test(text);
        if (!anchored) add("fixed-position", f, pl.line, lines[pl.line - 1], `${pl.who} at (${pl.x}, ${pl.y}) with no anchor; anchor it to a screen edge`, "set_anchors_and_offsets_preset() to the edge it belongs to, with an offset in base pixels");
      }
    }
    if (f.endsWith(".tscn") || f.endsWith(".tres")) {
      for (const m of text.matchAll(/^\[ext_resource type="FontFile"[^\]]*path="res:\/\/([^"]+)"/gm)) if (m[1] !== font) add("font", f, text.slice(0, m.index).split("\n").length, m[0], `font ${m[1]} is not the kit's font (${font || "none set"})`, `the theme's font (${font})`);
    }
    if (f.endsWith(".tscn")) {
      // A node is placed on the screen when it sits on the scene's root (or is the root), or in a full-rect
      // Control that does; deeper ones sit in a panel, and their offsets are inside it.
      const nodes = sceneNodes(text);
      const parentPath = (n) => n.rest.match(/\bparent="([^"]*)"/)?.[1];
      const pathOf = (n) => (parentPath(n) === undefined ? "." : parentPath(n) === "." ? n.name : `${parentPath(n)}/${n.name}`);
      const byPath = new Map(nodes.map((n) => [pathOf(n), n]));
      const sceneOnScreen = (n, depth = 0) => {
        const up = parentPath(n);
        if (up === undefined || up === ".") return true;
        const parent = byPath.get(up);
        return !!parent && depth < 8 && parent.props.anchors_preset?.value === "15" && sceneOnScreen(parent, depth + 1);
      };
      for (const n of nodes) {
        const lm = n.props.layout_mode?.value;
        const off = n.props.offset_left ?? n.props.position;
        if (lm === "0" && off && sceneOnScreen(n)) {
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
