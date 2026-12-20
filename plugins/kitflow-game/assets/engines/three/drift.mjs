// Where a three.js game's UI ignores its kit: the three.js half of the drift audit (assets/drift.mjs runs it, ranks
// the findings and prints them). Reads the UI's .js, .ts, .jsx, .tsx, .css, .html, .vue and .svelte files as text.
// Only the UI folders count (drift.ui in the brief; default src/ui, src/hud, ui), and never the kit's own folder
// (engine_kit_dir), which the build already holds to the kit's rules.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { frameScale, framePlatforms, gameDir, phoneMetrics } from "../../validate.mjs";

const DEFAULT_UI = ["src/ui", "src/hud", "ui"];
const FILES = /\.(m?[jt]sx?|css|scss|html|vue|svelte)$/;

function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    if (n.startsWith(".") || n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : FILES.test(n) ? [p] : [];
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

// A colour literal as #rrggbb: "#e8b04a", #e8b04a in CSS, 0xe8b04a, rgb(232, 176, 74); null for anything else.
export function colourHex(src) {
  const h = src.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?:[0-9a-fA-F]{2})?\b/) || src.match(/\b0x([0-9a-fA-F]{6})\b/);
  if (h) return `#${(h[1].length === 3 ? [...h[1]].map((c) => c + c).join("") : h[1]).toLowerCase()}`;
  const n = src.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  return n ? `#${[n[1], n[2], n[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, "0")).join("")}` : null;
}

const CODE_COLOUR = /["'`]#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\([^)]*\)|\b0x[0-9a-fA-F]{6}\b/g;
const CSS_COLOUR = /(?<![\w-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\([^)]*\)/g;
const STYLE_SET = /\.style\.(color|background(?:Color)?|border(?:Color)?|font(?:Family|Size)?)\s*=|\.style\.setProperty\(\s*["'](color|background(?:-color)?|border(?:-color)?|font(?:-family|-size)?)["']/;
const TAPPABLE = /\bbutton\b|\.btn\b|\[data-kit-tap\]|\.kit-btn\b|\.slot\b/;

// CSS rule blocks with their selector, body and the line each starts on.
function cssBlocks(text) {
  const out = [];
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ selector: m[1].trim(), body: m[2], line: text.slice(0, m.index + m[0].indexOf(m[1].trim())).split("\n").length });
  return out;
}

// Every finding in the game's UI files, through add(rule, file, line, today, message, fix); returns the files read.
export function drift(kitDir, brief, { add, colourFix, nearest }) {
  const game = gameDir(kitDir, brief);
  const palette = brief.palette ?? {};
  const phone = phoneMetrics(brief);
  const phoneFrame = (framePlatforms(brief).find(([, p]) => p === "phone") ?? [])[0];
  const k = phoneFrame ? frameScale(brief.base, phoneFrame, brief.orientation ?? "landscape") : null;
  const phoneOn = /phone/.test(String(brief.platform ?? ""));
  const minBase = k ? Math.ceil((phone.min_tap_pt * phone.dpr) / k) : null;
  const font = String(brief.brand?.font ?? "");
  const variant = (hex) => (hex && nearest(hex, palette) ? `the theme's --kit-${nearest(hex, palette).name} (a kit class, or PALETTE.${nearest(hex, palette).name} in canvas code)` : "a colour from the theme (theme.css, tokens.js)");
  for (const f of uiFiles(game, brief)) {
    const text = readFileSync(join(game, f), "utf8");
    const lines = text.split("\n");
    const css = /\.(css|scss)$/.test(f);
    lines.forEach((l, i) => {
      const t = l.trim();
      if (/^(\/\/|\*|\/\*|<!--)/.test(t)) return;
      const code = css ? l : l.replace(/\s\/\/.*$/, "");
      // A colour token defined outside the kit (--hp: #d0563f) is drift too: the kit's theme.css holds them all.
      for (const m of code.matchAll(css ? CSS_COLOUR : CODE_COLOUR)) {
        const hex = colourHex(m[0]);
        add("raw-colour", f, i + 1, l, `raw colour ${hex ?? m[0]}; ${colourFix(hex)}`, variant(hex));
      }
      const s = !css && (code.match(STYLE_SET) || code.match(/\bstyle="[^"]*\b(color|background|border-color|font)\s*:/));
      if (s) add("theme-override", f, i + 1, l, `inline ${s[1] ?? s[2]} style; use a theme class`, "a class from theme.css (kit-panel, kit-mute, kit-tier-*) instead of setting the style");
      const fam = code.match(/font-family\s*:\s*([^;}{]+)/i) || code.match(/\.fontFamily\s*=\s*["'`]([^"'`]+)/);
      if (fam && !/\bkit\b|var\(--kit/.test(fam[1])) add("font", f, i + 1, l, `font ${fam[1].trim()} is not the kit's font (${font || "none set"})`, "the kit's font: the kit-ui class, or font-family: kit");
      if (/new\s+FontFace\(|@font-face/.test(code)) add("font", f, i + 1, l, "a second font is loaded; the kit draws one font", `the theme's font (${font})`);
      const pos = !css && code.match(/\.style\.(left|top|right|bottom)\s*=\s*["'`]?\d+(?:px)?["'`]?/);
      if (pos) add("fixed-position", f, i + 1, l, `${pos[1]} set in pixels from code with no safe-area anchor; anchor it to a screen edge`, "a CSS class that anchors to the edge with var(--kit-safe) or env(safe-area-inset-*)");
    });
    if (css) {
      for (const b of cssBlocks(text)) {
        const fixed = /position\s*:\s*(fixed|absolute)/.test(b.body);
        const px = b.body.match(/\b(left|right|top|bottom)\s*:\s*(\d+)px/);
        if (fixed && px && !/env\(safe-area-inset|--kit-safe/.test(b.body)) add("fixed-position", f, b.line, `${b.selector} { ${px[0]} }`, `${b.selector} at ${px[1]}: ${px[2]}px with no safe-area anchor; anchor it to a screen edge`, "var(--kit-safe) or env(safe-area-inset-*) on the edge it belongs to");
        if (phoneOn && minBase && TAPPABLE.test(b.selector)) {
          for (const m of b.body.matchAll(/\b(?:min-)?(width|height)\s*:\s*(\d+)px/g)) {
            const n = Number(m[2]);
            if (n < minBase) add("touch-size", f, b.line, `${b.selector} { ${m[0]} }`, `${b.selector} is ${Math.floor((n * k) / phone.dpr)}pt on the phone, needs ${phone.min_tap_pt}pt (${minBase} base px)`, `at least ${minBase} base px, or var(--kit-touch)`);
          }
        }
      }
    }
  }
  return uiFiles(game, brief);
}
