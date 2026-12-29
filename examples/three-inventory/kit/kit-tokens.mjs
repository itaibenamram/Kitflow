// The values Kitflow's own blocks are drawn with: the storybook, a story's facts and bar, the data drawer. They are
// the kit's, so the blocks look like the product. A kit that names its values its own way (--surface, --border) has
// none of these names, and a browser draws an unknown name as nothing: a drawer with no background. So the build gives
// each missing name a stand-in, made from what the kit does have, and says which ones are missing.
// It also finds the same slip in what an agent wrote: a var(--name) that nothing defines.
import { declarations, words } from "./look.mjs";
import { closest } from "./search.mjs";

const mix = (color, percent) => `color-mix(in oklab, var(${color}) ${percent}%, var(--panel))`;
// Light and dark, used only when the kit has nothing to make the color from.
const COLORS = {
  "--bg": ["#f7f7f9", "#0f1014"], "--panel": ["#ffffff", "#17181d"], "--ink": ["#17171c", "#ececf2"], "--acc": ["#5a57d6", "#8d8aff"],
  "--ok": ["#178a4c", "#4cc98a"], "--warn": ["#b0650a", "#f0b35a"], "--bad": ["#cc2f2f", "#f27a7a"],
};
const MADE = {
  "--sunk": mix("--ink", 6), "--line": mix("--ink", 12), "--line2": mix("--ink", 20),
  "--ink2": mix("--ink", 85), "--mute": mix("--ink", 66), "--faint": mix("--ink", 48),
  "--sel": "var(--acc)", "--selb": mix("--sel", 12),
  "--okb": mix("--ok", 12), "--warnb": mix("--warn", 12), "--badb": mix("--bad", 12),
  "--font": 'system-ui, -apple-system, "Segoe UI", sans-serif', "--mono": "ui-monospace, SFMono-Regular, Menlo, monospace",
  "--fs": "13px", "--fs-sm": "12px", "--fs-xs": "11px",
  "--r-sm": "5px", "--r": "8px", "--r-lg": "12px",
  "--h-control": "30px",
  "--sh": "0 1px 2px rgb(0 0 0 / .06), 0 8px 24px -12px rgb(0 0 0 / .18)",
};
export const KIT_TOKENS = [...Object.keys(COLORS), ...Object.keys(MADE)];

// Names a page can always count on: at the top of the page, with no condition around them.
function onEveryPage(decls) {
  const top = (sel) => sel.split(",").some((x) => /^(:root|html|:where\((:root|html)\))$/.test(x.trim()));
  return new Set(decls.filter((d) => d.prop.startsWith("--") && d.value && d.ctx.length && top(d.ctx.at(-1)) && d.ctx.slice(0, -1).every((c) => /^@layer\b/.test(c))).map((d) => d.prop));
}

// { css, missing }: css goes in front of kit.css. It sits in the lowest layer with no weight of its own, so any value
// the kit sets, anywhere, wins over it.
export function standIns(kitCss) {
  const { decls } = declarations(kitCss);
  const has = onEveryPage(decls);
  const missing = KIT_TOKENS.filter((n) => !has.has(n));
  if (!missing.length) return { css: "", missing };
  // A kit with one theme gets stand-ins of that theme, whatever the reader's computer is set to.
  const scheme = decls.filter((d) => d.prop === "color-scheme").at(-1)?.value ?? "";
  const both = /light-dark\(/.test(kitCss) || decls.some((d) => d.ctx.some((c) => /prefers-color-scheme/.test(c)));
  const color = ([light, dark]) => (both ? `light-dark(${light}, ${dark})` : /^(only )?dark( only)?$/.test(scheme) ? dark : light);
  const value = (n) => {
    if (n === "--panel" && has.has("--bg")) return "var(--bg)";
    if (n === "--bg" && has.has("--panel")) return "var(--panel)";
    return COLORS[n] ? color(COLORS[n]) : MADE[n];
  };
  return { css: `/* Stand-ins for the names this kit doesn't set (kit-tokens.mjs). */\n@layer kitflow-stand-ins { :where(:root) { ${missing.map((n) => `${n}: ${value(n)};`).join(" ")} } }\n`, missing };
}

// The box around a page, <div class="page">, keeps its text off the window's edges, and Kitflow's own rows reach a few
// pixels into that space. A kit without a .page rule, or with one of its product's own that has no side padding, left
// the text at the edge and the page scrolling sideways. The kit's own side padding stays; without one the page gets this.
const flat = (sel) => sel.trim().replace(/:(?:where|is)\(([^()]*)\)/g, "$1").replace(/^(?:(?:html|body)[\s>]+)+/, "");
const noSpace = (v) => !v || /^[+-]?0*\.?0*(?:[a-z]+|%)?$/i.test(v);
export function pageBox(page) {
  const open = page.match(/<(div|main)\b[^>]*class="((?:[^"]*\s)?page(?:\s[^"]*)?)"[^>]*>/i);
  if (!open) return "";
  const own = open[2].split(/\s+/), styles = [...page.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const isBox = (sel) => { const m = flat(sel).match(/^(\w*)((?:\.[\w-]+)+)$/); return !!m && (!m[1] || m[1] === open[1].toLowerCase()) && m[2].slice(1).split(".").every((c) => own.includes(c)); };
  const known = namesSet(styles), side = {};
  let width = "";
  for (const { ctx, prop, value } of declarations(styles).decls) {
    if (!ctx.length || !ctx.slice(0, -1).every((c) => /^@layer\b/.test(c)) || !ctx.at(-1).split(",").some(isBox)) continue;
    if (prop === "max-width" || prop === "width") width = /^(?:none|auto|100%|100vw)$/.test(value) ? "" : value;
    const lost = [...value.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].some((m) => !known.has(m[1]));
    const v = lost ? [] : words(value.replace(/\s*!important$/, ""));
    if (prop === "padding") { side.right = v[1] ?? v[0]; side.left = v[3] ?? side.right; }
    else if (prop === "padding-inline") { side.left = v[0]; side.right = v[1] ?? v[0]; }
    else if (/^padding-(?:left|inline-start)$/.test(prop)) side.left = v[0];
    else if (/^padding-(?:right|inline-end)$/.test(prop)) side.right = v[0];
  }
  if (!noSpace(side.left) && !noSpace(side.right)) return "";
  return `<style>/* kitflow-page */body>.page{box-sizing:border-box;padding:32px 24px 80px${width ? "" : ";display:block;width:auto;max-width:1240px;margin:0 auto"}}</style>`;
}

// What a brief's page is written with. Kitflow writes that page, so each of these classes that the kit doesn't have
// gets its look here, in front of kit.css.
const BRIEF_LOOK = {
  "kit-bar": ".kit-bar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:14px;padding:9px 24px;background:var(--bg);border-bottom:1px solid var(--line)}",
  grow: ".grow{flex:1}",
  chip: ".chip{display:inline-flex;align-items:center;height:20px;padding:0 8px;border:1px solid var(--line2);border-radius:10px;color:var(--mute);font-size:var(--fs-xs);white-space:nowrap}",
  seg: '.seg{display:inline-flex;padding:2px;border-radius:var(--r);background:var(--sunk)}.seg>*{padding:3px 10px;border:0;border-radius:var(--r-sm);background:none;color:var(--mute);font:inherit;font-size:var(--fs-sm);cursor:pointer}.seg>[aria-pressed="true"]{background:var(--panel);color:var(--ink)}',
  lede: ".lede{max-width:820px;margin:14px 0 0}",
  xs: ".xs{font-size:var(--fs-xs)}",
  mute: ".mute{color:var(--mute)}",
  mono: ".mono{font-family:var(--mono);font-size:.92em}",
  story: ".story{max-width:860px;margin:12px 0 6px}",
  "sec-hd": ".sec-hd{margin:44px 0 14px;padding-bottom:8px;border-bottom:1px solid var(--line);font-size:19px}",
  tbl: ".tbl{width:100%;border-collapse:collapse;font-size:var(--fs-sm)}.tbl th,.tbl td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.tbl th{color:var(--mute);font-weight:500}",
};
export function briefLook(classes) {
  const lacks = Object.keys(BRIEF_LOOK).filter((c) => !classes.has(c));
  return lacks.length ? `/* Stand-ins for the classes this kit doesn't have (kit-tokens.mjs). */\n${lacks.map((c) => BRIEF_LOOK[c]).join("\n")}\n` : "";
}

const SET = /(?<![\w-])(--[\w-]+)\s*:|@property\s+(--[\w-]+)/g;
// Set by the pages' own script, so no CSS holds it.
const BY_SCRIPT = ["--frame-w"];
export const namesSet = (source) => new Set([...KIT_TOKENS, ...BY_SCRIPT, ...[...source.matchAll(SET)].map((m) => m[1] ?? m[2])]);
// What a page is drawn with: its tags and its <style> blocks. A var() in a code sample is words, not style.
const drawnWith = (html) => {
  const s = html.replace(/<!--\s*drift:start\s*-->[\s\S]*?<!--\s*drift:end\s*-->/gi, "").replace(/<!--(?!KIT_)[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi, "");
  return [...s.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n") + (s.match(/<[a-z][^>]*>/gi) ?? []).join("\n");
};
// Every name used with no fallback that nothing sets, in kit.css or on a page: each with the closest names the kit has.
export function unknownNames(source, known, { page = false } = {}) {
  const s = (page ? drawnWith(source) : source).replace(/\/\*[\s\S]*?\*\//g, "");
  const own = namesSet(s);
  const used = new Set([...s.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]));
  const near = (n) => closest(n, [...known].map((x) => ({ n: x, names: [x] })), 2).map((x) => x.n);
  return [...used].filter((n) => !own.has(n) && !known.has(n)).map((name) => ({ name, near: near(name) }));
}
export const sayUnknown = (list) => list.map((u) => `${u.name}${u.near.length ? ` (closest: ${u.near.join(", ")})` : ""}`).join("; ");
