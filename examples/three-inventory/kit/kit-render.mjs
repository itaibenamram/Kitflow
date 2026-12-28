// Kitflow-game's kit page. kit/build.mjs loads this file when it sits next to it (copied in by kit-build), and
// calls renderKit() in place of building src/kit.html: a game's kit lives in the engine, so the page is made from
// the kit's screenshots (kit/shots, written by node kit/capture.mjs) with each part's rule beside them.
// It also holds the kit to its rules: every part has an id and a rule, and the brief's part families are the ones
// in the kit. The engine adapter (engines/<engine>/engine.mjs) reads the parts and adds its own errors, such as
// colours outside the theme.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { loadEngine } from "./engine.mjs";
import { framePlatforms, frontmatter, gameDir, phoneMetrics } from "./validate.mjs";

export const FAMILIES = ["base", "items", "inventory", "hud", "touch", "menus"];
// The kit's parts and every rule they break, from the engine's reading of its kit.
export function kitProblems({ source, parts, errors: engineErrors }, brief) {
  const errors = [];
  for (const p of parts) {
    const id = p.id || p.node;
    if (!p.id) errors.push(`${p.where} node ${p.node} has an empty kit_part`);
    if (!p.rule?.trim()) errors.push(`${p.where} part ${id} has no kit_rule; every part says the rule it follows`);
    if (!FAMILIES.includes(p.family)) errors.push(`${p.where} part ${id}: kit_family "${p.family ?? ""}" must be one of: ${FAMILIES.join(", ")}`);
  }
  const ids = parts.map((p) => p.id);
  for (const id of ids.filter((x, i) => ids.indexOf(x) !== i)) errors.push(`${source}: part ${id} is used twice`);
  const include = typeof brief.include === "object" && brief.include ? brief.include : {};
  for (const f of FAMILIES) {
    const on = String(include[f]) === "true";
    const n = parts.filter((p) => p.family === f).length;
    if (on && !n) errors.push(`${source}: the brief switches on ${f}, but the scene has no ${f} part`);
    if (!on && n) errors.push(`${source}: ${n} ${f} part(s), but the brief has include.${f} off`);
  }
  return [...errors, ...engineErrors];
}

// What the screenshots are made from: the engine kit's own files and the brief's frames. Capture writes it into the
// manifest, so a kit that changed afterwards is not shown with pictures of the old one.
export function kitPrint(kitDir, brief) {
  const dir = join(gameDir(kitDir, brief), String(brief.engine_kit_dir ?? "ui/kit"));
  const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
  const files = walk(dir).filter((f) => /\.(gd|tscn|tres|html|css|m?[jt]s)$/.test(f) && !/(?:^|[\\/])(?:capture|test_runner)\.gd$/.test(f)).map((f) => [relative(dir, f).split("\\").join("/"), f]).sort(([a], [b]) => (a < b ? -1 : 1));
  const h = createHash("sha256");
  h.update(JSON.stringify([brief.base, brief.orientation, framePlatforms(brief), phoneMetrics(brief)]));
  for (const [name, f] of files) h.update(`\n${name}\n${readFileSync(f, "utf8").replace(/\r\n/g, "\n")}`);
  return h.digest("hex").slice(0, 12);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rule = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function renderKit({ here }) {
  const brief = frontmatter(join(here, "kit.brief.md")) ?? {};
  const engine = await loadEngine(here, brief);
  const kit = engine.kitParts(here, brief);
  const parts = kit.parts;
  const errors = kit.missing ? [...kit.errors] : kitProblems(kit, brief);
  const manifestFile = join(here, "shots", "manifest.json");
  if (!existsSync(manifestFile)) return { errors: [...errors, "kit: no screenshots: run node kit/capture.mjs"] };
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const warnings = [];
  for (const f of manifest.frames ?? []) if (!manifest.parts.some((p) => p.frame === f.frame)) errors.push(`kit: no screenshots for the ${f.platform} frame ${f.frame}; run node kit/capture.mjs`);
  const drawn = (manifest.frames ?? []).map((f) => String(f.frame));
  const asked = framePlatforms(brief).map(([f]) => String(f));
  for (const f of asked) if (!drawn.includes(f)) errors.push(`kit: the brief's frame ${f} has no screenshots; run node kit/capture.mjs`);
  if (manifest.made_from === undefined) warnings.push("kit: these screenshots don't say which kit they show (taken before Kitflow 0.31.7); run node kit/capture.mjs once");
  else if (manifest.made_from !== kitPrint(here, brief)) errors.push("kit: the kit or its frames changed after the screenshots were taken; run node kit/capture.mjs");
  const on = (id) => new Set(manifest.parts.filter((p) => p.part === id).map((p) => String(p.frame)));
  const missing = parts.map((p) => p.id).filter((id) => !on(id).size);
  if (missing.length) errors.push(`kit: ${missing.join(", ")} not in the screenshots; run node kit/capture.mjs`);
  // Touch controls are hidden on PC on purpose; any other part belongs in every frame.
  for (const p of parts) {
    const gone = p.family === "touch" || !on(p.id).size ? [] : asked.filter((f) => drawn.includes(f) && !on(p.id).has(f));
    if (gone.length) warnings.push(`kit: ${p.id} is not in the ${gone.join(", ")} screenshots; if it isn't hidden there on purpose, show it and capture again`);
  }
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
  const version = engine.kitVersion(here, brief);
  const order = parts.map((p) => p.id);
  const sections = fams.map((f) => {
    const ids = order.filter((id) => manifest.parts.some((p) => p.part === id && p.family === f));
    const figs = ids.map((id) => {
      const shots = manifest.parts.filter((p) => p.part === id);
      const first = shots[0];
      return `<figure class="part" id="part-${esc(id)}"><div class="plat">${shots.map(img).join("")}</div><figcaption><span class="chip line mono">${esc(id)}</span>${first.new ? ' <span class="chip acc">new</span>' : ""} ${rule(first.rule)}</figcaption></figure>`;
    });
    return `<section class="sec" id="${f}"><h2 class="sec-hd">${title(f)}</h2>${figs.join("\n")}</section>`;
  });
  const drift = String(include.drift_audit) === "true" ? await driftSection(here, errors) : "";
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
  <a href="index.html"><b>${product}</b></a><span class="chip line">kit v${esc(version)} · ${esc(engine.label)}</span>
  <nav>${fams.map((f) => `<a href="#${f}">${title(f)}</a>`).join("")}${drift ? '<a href="#drift">Drift</a>' : ""}</nav>
  <span class="grow"></span>
  <span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span>
</div>
<div class="page">
  <div class="flow-head"><h1>${product} · v${esc(version)}</h1></div>
  <p class="sm mute">${engine.kitSource(brief, (manifest.frames ?? []).map((f) => `${f.platform} ${f.frame}`).join(", "), esc)}</p>
  ${needs.length ? `<section class="sec" id="needs"><h2 class="sec-hd">Needs you</h2><ul>${needs.join("")}</ul></section>` : ""}
  ${house.length ? `<section class="sec" id="house-rules"><h2 class="sec-hd">House rules</h2><ul>${house.join("")}</ul></section>` : ""}
  ${sections.join("\n  ")}
  ${drift}
</div>
</body>
</html>
`;
  return { page, errors: [...errors, ...(manifest.problems ?? []).map((p) => `kit: ${p.message}; fix it and run node kit/capture.mjs`)], warnings };
}

// The drift audit's findings (drift.mjs, next to this file): counts per rule, the top three fixes, every finding.
const RULE_NAMES = { "raw-colour": "Raw colours", "theme-override": "Theme overrides", "fixed-position": "Fixed positions", font: "Fonts", "touch-size": "Touch size" };
async function driftSection(here, errors) {
  if (!existsSync(join(here, "drift.mjs"))) { errors.push("kit: include.drift_audit is on but kit/drift.mjs is missing; copy it from the plugin's assets"); return ""; }
  const { audit, missingFolders, RULES } = await import(pathToFileURL(join(here, "drift.mjs")).href);
  const r = await audit(here);
  if (r.missing.length) errors.push(`kit: ${missingFolders(r.missing)}`);
  const counts = RULES.map((x) => `<span class="chip${r.counts[x] ? " warn" : ""}">${esc(RULE_NAMES[x] ?? x)} ${r.counts[x]}</span>`).join(" ");
  // A game with no UI yet is fine, but it was not checked, and the page must not call that "no drift".
  if (!r.files.length) return `<section class="sec" id="drift"><h2 class="sec-hd">Drift: game vs kit</h2><p class="sm mute">Nothing was checked: no UI files found outside the kit's own folder. If the game has some, name their folders in the brief, drift: { ui: [folders] }.</p></section>`;
  const where = `${r.files.length} UI file(s)`;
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
