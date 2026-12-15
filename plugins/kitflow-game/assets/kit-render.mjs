// Kitflow-game's kit page. kit/build.mjs loads this file when it sits next to it (copied in by kit-build), and
// calls renderKit() in place of building src/kit.html: a game's kit lives in Godot, so the page is made from the
// kit scene's screenshots (kit/shots, written by node kit/capture.mjs) with each part's rule beside them.
// It also holds the kit scene to its rules: every part has an id and a rule, no colours or theme overrides outside
// the theme, and the brief's part families are the ones in the scene.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { frontmatter, gameDir, phoneMetrics } from "./validate.mjs";

export const FAMILIES = ["base", "items", "inventory", "hud", "touch", "menus"];
const RAW = /Color\s*\(|Color\.[A-Z_]{3,}\b|theme_override_|add_theme_\w+_override/;

// The nodes of a .tscn, with their metadata. Comment lines (;) are skipped.
export function sceneParts(text) {
  const parts = [];
  let cur = null;
  text.split("\n").forEach((line, i) => {
    if (line.startsWith(";")) return;
    const n = line.match(/^\[node name="([^"]+)"/);
    if (n) { cur = { node: n[1], line: i + 1, meta: {} }; parts.push(cur); return; }
    if (line.startsWith("[")) { cur = null; return; }
    const m = cur && line.match(/^metadata\/(kit_\w+) = (.*)$/);
    if (m) cur.meta[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  });
  return parts.filter((p) => p.meta.kit_part !== undefined);
}

// Raw colours and theme overrides in the kit's own files, by line.
export function rawLines(text, file) {
  return text.split("\n").flatMap((line, i) => (line.trim().startsWith(";") || line.trim().startsWith("#") || !RAW.test(line) ? [] : [`${file}:${i + 1} ${line.match(RAW)[0].startsWith("Color") ? "raw colour" : "theme override"} ${line.trim().slice(0, 60)}; use the theme`]));
}

export function sceneProblems(kitDir, brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}) {
  const errors = [];
  const ek = String(brief.engine_kit_dir ?? "ui/kit");
  const dir = join(gameDir(kitDir, brief), ek);
  const scene = join(dir, "kit.tscn");
  if (!existsSync(scene)) return { errors: [`no kit scene at ${ek}/kit.tscn: run kitflow-game:kit-build`], parts: [] };
  const text = readFileSync(scene, "utf8");
  const parts = sceneParts(text);
  for (const p of parts) {
    const id = p.meta.kit_part || p.node;
    if (!p.meta.kit_part) errors.push(`${ek}/kit.tscn:${p.line} node ${p.node} has an empty kit_part`);
    if (!p.meta.kit_rule?.trim()) errors.push(`${ek}/kit.tscn:${p.line} part ${id} has no kit_rule; every part says the rule it follows`);
    if (!FAMILIES.includes(p.meta.kit_family)) errors.push(`${ek}/kit.tscn:${p.line} part ${id}: kit_family "${p.meta.kit_family ?? ""}" must be one of: ${FAMILIES.join(", ")}`);
  }
  const ids = parts.map((p) => p.meta.kit_part);
  for (const id of ids.filter((x, i) => ids.indexOf(x) !== i)) errors.push(`${ek}/kit.tscn: part ${id} is used twice`);
  const include = typeof brief.include === "object" && brief.include ? brief.include : {};
  for (const f of FAMILIES) {
    const on = String(include[f]) === "true";
    const n = parts.filter((p) => p.meta.kit_family === f).length;
    if (on && !n) errors.push(`${ek}/kit.tscn: the brief switches on ${f}, but the scene has no ${f} part`);
    if (!on && n) errors.push(`${ek}/kit.tscn: ${n} ${f} part(s), but the brief has include.${f} off`);
  }
  errors.push(...rawLines(text, `${ek}/kit.tscn`));
  if (existsSync(join(dir, "kit.gd"))) errors.push(...rawLines(readFileSync(join(dir, "kit.gd"), "utf8"), `${ek}/kit.gd`));
  return { errors, parts };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rule = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function renderKit({ here }) {
  const brief = frontmatter(join(here, "kit.brief.md")) ?? {};
  const { errors, parts } = sceneProblems(here, brief);
  const manifestFile = join(here, "shots", "manifest.json");
  if (!existsSync(manifestFile)) return { errors: [...errors, "kit: no screenshots: run node kit/capture.mjs"] };
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const warnings = [];
  for (const f of manifest.frames ?? []) if (!manifest.parts.some((p) => p.frame === f.frame)) errors.push(`kit: no screenshots for the ${f.platform} frame ${f.frame}; run node kit/capture.mjs`);
  const shot = new Set(manifest.parts.map((p) => p.part));
  const missing = parts.map((p) => p.meta.kit_part).filter((id) => !shot.has(id));
  if (missing.length) warnings.push(`kit: ${missing.join(", ")} not in the screenshots; run node kit/capture.mjs`);
  const img = (p) => {
    const file = join(here, p.file);
    if (!existsSync(file)) { errors.push(`kit: ${p.file} is missing; run node kit/capture.mjs`); return ""; }
    const src = `data:image/png;base64,${readFileSync(file).toString("base64")}`;
    // Shown at one CSS pixel per screen pixel of the frame: a whole-number zoom of the base pixels.
    return `<figure><span class="pk">${esc(p.platform === "phone" ? "Phone" : "PC")} · ${esc(p.frame)} · x${p.scale}</span><div class="shotbox"><img class="shot" src="${src}" width="${p.w}" height="${p.h}" alt="${esc(p.part)} on ${esc(p.platform)}"></div></figure>`;
  };
  const house = (readFileSync(join(here, "kit.brief.md"), "utf8").split(/^## House rules\s*$/m)[1] ?? "").split(/^## /m)[0].split("\n").filter((l) => /^- /.test(l)).map((l) => `<li>${esc(l.slice(2)).replace(/`([^`]+)`/g, '<span class="mono">$1</span>')}</li>`);
  const include = typeof brief.include === "object" && brief.include ? brief.include : {};
  const fams = FAMILIES.filter((f) => String(include[f]) === "true");
  const version = (() => { const t = join(gameDir(here, brief), String(brief.engine_kit_dir ?? "ui/kit"), "theme.tres"); return existsSync(t) ? (readFileSync(t, "utf8").match(/^metadata\/kit_version = "([^"]+)"/m) || [])[1] ?? "1.0" : "1.0"; })();
  const order = parts.map((p) => p.meta.kit_part);
  const sections = fams.map((f) => {
    const ids = order.filter((id) => manifest.parts.some((p) => p.part === id && p.family === f));
    const figs = ids.map((id) => {
      const shots = manifest.parts.filter((p) => p.part === id);
      const first = shots[0];
      return `<figure class="part" id="part-${esc(id)}"><div class="plat">${shots.map(img).join("")}</div><figcaption><span class="chip line mono">${esc(id)}</span>${first.new ? ' <span class="chip acc">new</span>' : ""} ${rule(first.rule)}</figcaption></figure>`;
    });
    return `<section class="sec" id="${f}"><h2 class="sec-hd">${title(f)}</h2>${figs.join("\n")}</section>`;
  });
  const drift = String(include.drift_audit) === "true" ? await driftSection(here, warnings) : "";
  const needs = (manifest.problems ?? []).map((p) => `<li data-kit-need="${esc(p.message)}">${esc(p.message)}</li>`);
  const product = esc(brief.product ?? "Kit");
  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="kit:type" content="kit">
<meta name="kit:version" content="${esc(version)}">
<title>${product} kit</title>
<style>/*KIT_CSS*/</style>
</head>
<body>
<!--KIT_ICONS-->
<div class="kit-bar">
  <a href="index.html"><b>${product}</b></a><span class="chip line">kit v${esc(version)} · Godot</span>
  <nav>${fams.map((f) => `<a href="#${f}">${title(f)}</a>`).join("")}${drift ? '<a href="#drift">Drift</a>' : ""}</nav>
  <span class="grow"></span>
  <span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span>
</div>
<div class="page">
  <div class="flow-head"><h1>${product} · v${esc(version)}</h1></div>
  <p class="sm mute">Screenshots of <span class="mono">${esc(String(brief.engine_kit_dir ?? "ui/kit"))}/kit.tscn</span>, drawn by Godot with <span class="mono">theme.tres</span>: base ${esc(brief.base ?? "")}, ${esc((manifest.frames ?? []).map((f) => `${f.platform} ${f.frame}`).join(", "))}. What you approve here is what the game draws.</p>
  ${needs.length ? `<section class="sec" id="needs"><h2 class="sec-hd">Needs you</h2><ul>${needs.join("")}</ul></section>` : ""}
  ${house.length ? `<section class="sec" id="house-rules"><h2 class="sec-hd">House rules</h2><ul>${house.join("")}</ul></section>` : ""}
  ${sections.join("\n  ")}
  ${drift}
</div>
</body>
</html>
`;
  return { page, errors, warnings: [...warnings, ...(manifest.problems ?? []).map((p) => `kit: ${p.message}`)] };
}

// The drift audit's findings (drift.mjs, next to this file): counts per rule, the top three fixes, every finding.
const RULE_NAMES = { "raw-colour": "Raw colours", "theme-override": "Theme overrides", "fixed-position": "Fixed positions", font: "Fonts", "touch-size": "Touch size" };
async function driftSection(here, warnings) {
  if (!existsSync(join(here, "drift.mjs"))) { warnings.push("kit: include.drift_audit is on but kit/drift.mjs is missing; copy it from the plugin's assets"); return ""; }
  const { audit, RULES } = await import(pathToFileURL(join(here, "drift.mjs")).href);
  const r = audit(here);
  const counts = RULES.map((x) => `<span class="chip${r.counts[x] ? " warn" : ""}">${esc(RULE_NAMES[x] ?? x)} ${r.counts[x]}</span>`).join(" ");
  const where = r.files.length ? `${r.files.length} UI file(s)` : "no UI files yet";
  if (!r.findings.length) return `<section class="sec" id="drift"><h2 class="sec-hd">Drift: game vs kit</h2><p class="sm mute">Audited ${where} outside the kit's own folder: no drift. ${counts}</p></section>`;
  const top = r.findings.slice(0, 3).map((f) => `<li><span class="mono">${esc(f.file)}:${f.line}</span> ${esc(f.message.replace(/^\S+:\d+ /, ""))} → ${esc(f.fix)}</li>`).join("");
  const rows = r.findings.map((f, i) => `<tr><td class="num">${i + 1}</td><td>${esc(RULE_NAMES[f.rule] ?? f.rule)}</td><td class="mono">${esc(f.file)}:${f.line}</td><td class="mono">${esc(f.today)}</td><td>${esc(f.fix)}</td><td>${esc(f.impact)}</td></tr>`).join("");
  return `<section class="sec" id="drift"><h2 class="sec-hd">Drift: game vs kit</h2>
  <p class="sm mute">Audited ${where} (node kit/drift.mjs). ${counts}</p>
  <h3>Fix first</h3><ol>${top}</ol>
  <table class="tbl"><thead><tr><th>#</th><th>Rule</th><th>Where</th><th>Today</th><th>Fix</th><th>Impact</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

// Story pages: a screen flow places kit screenshots with <img data-part="bag-grid"> inside
// <div class="shot-frame" data-platform="pc|phone">. Each is filled with that part's shot for the platform's frame,
// embedded, and shown at about the size the player sees it: the frame's scale over the device's pixels per point
// (1 on PC, phone.dpr on phone), rounded to a whole-number zoom of the base pixels so pixels stay square.
export const showZoom = (shot, dpr) => Math.max(1, Math.round(shot.scale / (shot.platform === "phone" ? dpr : 1)));
export function renderPage(page, { here, name }) {
  if (!/<img\b[^>]*\bdata-part="/i.test(page)) return { page };
  const manifestFile = join(here, "shots", "manifest.json");
  if (!existsSync(manifestFile)) return { page, errors: [`${name}: no screenshots: run node kit/capture.mjs`] };
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const errors = [];
  const dpr = phoneMetrics(frontmatter(join(here, "kit.brief.md")) ?? {}).dpr;
  // The frame's platform holds up to the frame's own closing </div>; an image outside any frame takes the part's
  // first shot.
  const fill = (html, platform) =>
    html.replace(/<img\b([^>]*)\bdata-part="([^"]*)"([^>]*)>/gi, (tag, a, id, b) => {
      const shot = manifest.parts.find((p) => p.part === id && (!platform || p.platform === platform));
      if (!shot || !existsSync(join(here, shot.file))) { errors.push(`${name}: no ${platform ?? ""} screenshot of part ${id}; run node kit/capture.mjs`); return tag; }
      const rest = `${a}${b}`.replace(/\s(?:src|width|height|class|alt)="[^"]*"/gi, "").trim();
      const src = `data:image/png;base64,${readFileSync(join(here, shot.file)).toString("base64")}`;
      const z = showZoom(shot, dpr);
      return `<img class="shot" data-part="${esc(id)}" src="${src}" width="${(shot.w / shot.scale) * z}" height="${(shot.h / shot.scale) * z}" alt="${esc(id)} on ${esc(shot.platform)}"${rest ? ` ${rest}` : ""}>`;
    });
  let platform = null;
  const out = page.split(/(<div\b[^>]*\bclass="[^"]*\bshot-frame\b[^"]*"[^>]*>)/i).map((chunk) => {
    if (/^<div\b[^>]*\bclass="[^"]*\bshot-frame\b/i.test(chunk)) { platform = (chunk.match(/\bdata-platform="([^"]*)"/i) || [])[1] ?? null; return chunk; }
    if (!platform) return fill(chunk, null);
    let depth = 1, end = chunk.length;
    for (const m of chunk.matchAll(/<div\b|<\/div>/gi)) {
      depth += m[0].toLowerCase() === "</div>" ? -1 : 1;
      if (depth === 0) { end = m.index; break; }
    }
    const inside = fill(chunk.slice(0, end), platform);
    platform = null;
    return inside + fill(chunk.slice(end), null);
  });
  return { page: out.join(""), errors };
}
