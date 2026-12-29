// The app's own look, for a web kit. look: src/styles/tokens.css in kit.brief.md names the app's style file (or several,
// in the order the app loads them), and --r-lg: app(--r-tile); in kit.css takes that value from the app. The build
// draws every page with the app's values and fonts (drawLook), stops at a link that no longer holds, and says what
// changed. Where a value the kit types itself differs from the app's, the kit page and `ask look` show both; neither
// is an error, because which one is right is the owner's choice. Owns the verb look.
// It reads CSS and nothing else: no Sass, no theme set in JavaScript. Copied from the plugin, don't edit.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { closest } from "./search.mjs";
import { frontmatter } from "./validate.mjs";

const MODES = ["light", "dark"];
const posix = (p) => p.replaceAll("\\", "/");
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

// ---- The setting ----

// { paths, files } | { off } | { error } | null. Paths start at the project's root, the folder the kit is in.
export function readLookSetting(kitDir) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const v = brief.look;
  if (v === undefined || v === "" || brief.engine !== undefined) return null;
  if (v === "off") return { off: true };
  const say = "look needs the app's style file, such as look: src/styles/tokens.css, a list of them in the order the app loads them, or off";
  if (typeof v === "object" && !Array.isArray(v)) return { error: say };
  const paths = [v].flat().map((p) => posix(p.replace(/^(["'])(.*)\1$/, "$2")).replace(/^\.\//, ""));
  if (!paths.length) return { error: say };
  for (const p of paths) {
    if (isAbsolute(p) || p.split("/").includes("..")) return { error: `look: "${p}" must be a path inside the project` };
    if (!p.endsWith(".css")) return { error: `look: ${p} is not a CSS file, and the build reads nothing else` };
    if (!existsSync(join(kitDir, "..", p))) return { error: `look: there is no ${p} in the project` };
  }
  return { paths, files: paths.map((p) => join(kitDir, "..", p)) };
}

// ---- Reading CSS ----

const OPEN = { "(": ")", "[": "]", "{": "}" };
// The place after the string or the bracketed text that starts at i.
function skip(s, i) {
  const c = s[i];
  if (c === '"' || c === "'") { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === "\\") i++; return i + 1; }
  const end = OPEN[c];
  for (i++; i < s.length && s[i] !== end;) i = s[i] === "\\" ? i + 2 : s[i] === '"' || s[i] === "'" || OPEN[s[i]] ? skip(s, i) : i + 1;
  return i + 1;
}
// Splits where the test holds, outside strings and brackets.
function split(s, test) {
  const out = [];
  let from = 0;
  for (let i = 0; i < s.length;) {
    if (s[i] === '"' || s[i] === "'" || OPEN[s[i]]) i = skip(s, i);
    else if (test(s[i])) { out.push(s.slice(from, i)); from = ++i; }
    else i++;
  }
  return [...out, s.slice(from)].map((x) => x.trim());
}
const commas = (s) => split(s, (c) => c === ",");
export const words = (s) => split(s, (c) => /\s/.test(c)).filter(Boolean);
// Comments become spaces, so every position still fits; a string that looks like one stays.
const quiet = (css) => css.replace(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?(?:\*\/|$)/g, (x) => (x.startsWith("/*") ? x.replace(/[^\n]/g, " ") : x));

// Every declaration in order: { ctx: the rules and at-rules around it, prop, value, at, to }, and every at-rule
// without a block. at and to are the value's place in the file.
export function declarations(css) {
  const s = quiet(css), out = [], bare = [];
  const walk = (i, end, ctx) => {
    let from = i, colon = -1;
    const close = (to) => {
      const raw = s.slice(from, to);
      if (raw.trim().startsWith("@")) bare.push({ ctx, text: raw.trim(), n: out.length });
      else if (colon >= 0) {
        const value = s.slice(colon + 1, to), lead = value.match(/^\s*/)[0].length;
        out.push({ ctx, prop: s.slice(from, colon).trim(), value: value.trim(), at: colon + 1 + lead, to: colon + 1 + value.trimEnd().length });
      }
    };
    while (i < end) {
      const c = s[i];
      if (c === ";") { close(i); from = ++i; colon = -1; }
      else if (c === "{" && !(colon >= 0 && s.slice(from, colon).trim().startsWith("--"))) { const to = skip(s, i); walk(i + 1, Math.min(to - 1, end), [...ctx, s.slice(from, i).trim()]); from = i = to; colon = -1; }
      else if (c === '"' || c === "'" || OPEN[c]) i = skip(s, i);
      else { if (c === ":" && colon < 0) colon = i; i++; }
    }
    close(end);
  };
  walk(0, s.length, []);
  return { decls: out, bare };
}

const unquote = (s) => s.trim().replace(/^(["'])([\s\S]*)\1$/, "$2");
// The file an @import names: beside this one, else a package's. A bundler looks in the same two places.
function importedFile(spec, dir) {
  if (/^(?:[a-z]+:)?\/\//i.test(spec)) return { outside: true };
  const file = (p) => [p, `${p}.css`].find((x) => existsSync(x) && statSync(x).isFile());
  const near = file(join(dir, spec));
  if (near || /^[./]/.test(spec)) return { file: near };
  const [, name, sub] = spec.match(/^((?:@[^/]+\/)?[^/]+)\/?(.*)$/) ?? [];
  for (let d = dir; name; d = dirname(d)) {
    const at = join(d, "node_modules", name);
    if (existsSync(at)) {
      let pkg = {};
      try { pkg = JSON.parse(readFileSync(join(at, "package.json"), "utf8")); } catch { /* read by path */ }
      const pick = (e) => (typeof e === "string" ? e : e && typeof e === "object" ? pick(e.style ?? e.default ?? e.import) : null);
      const named = pick(pkg.exports?.[sub ? `./${sub}` : "."] ?? null);
      const found = [named, sub, ...(sub ? [] : [pkg.style, "index.css"])].filter((p) => p && !(extname(p) && extname(p) !== ".css")).map((p) => file(join(at, p))).find(Boolean);
      return { file: found };
    }
    if (d === dirname(d)) break;
  }
  return {};
}

// The declarations of the style files as the browser gets them: files in order, each @import in its place.
function load(files) {
  const decls = [], order = [], read = [], missing = [];
  const add = (css, file, outer, seen) => {
    const { decls: mine, bare } = declarations(css);
    let next = 0;
    const until = (n) => { while (next < n) { const d = mine[next++]; decls.push({ ...d, ctx: [...outer, ...d.ctx], file }); } };
    for (const b of bare) {
      until(b.n);
      const layers = b.text.match(/^@layer\s+([\s\S]+)$/);
      if (layers) order.push({ n: decls.length, names: commas(layers[1]).map((l) => [...outer, ...b.ctx].filter((c) => /^@layer/.test(c)).map((c) => c.slice(6).trim()).concat(l).join(".")) });
      const imp = b.text.match(/^@import\s+(?:url\(\s*)?("[^"]*"|'[^']*'|[^\s)"']+)\s*\)?\s*([\s\S]*)$/);
      if (!imp || !file) continue;
      const spec = unquote(imp[1]);
      const got = importedFile(spec, dirname(file));
      if (got.outside) continue;
      if (!got.file) { missing.push(spec); continue; }
      if (seen.includes(got.file)) continue;
      const layer = imp[2].match(/\blayer(?:\(([^)]*)\))?/), media = imp[2].replace(/\blayer(\([^)]*\))?|\b(supports|source|theme|prefix)\([^)]*\)/g, "").trim();
      add(readFileSync(got.file, "utf8"), got.file, [...outer, ...(layer ? [`@layer ${layer[1] ?? ""}`] : []), ...(media ? [`@media ${media}`] : [])], [...seen, got.file]);
    }
    until(mine.length);
    if (file) read.push(file);
  };
  for (const f of files) typeof f === "string" ? add(readFileSync(f, "utf8"), f, [], [f]) : add(f.css, null, [], []);
  return { decls, order, read, missing };
}

// ---- Which rules hold in light, and which in dark ----

// The page the selectors are tried on: <html> and <body>, with everything an app may use to say its theme (a class, a
// data attribute, the system setting) saying the same one.
const says = (v, mode) => [mode, `${mode}-theme`, `theme-${mode}`, `${mode}-mode`, `mode-${mode}`].includes(v.toLowerCase());
const add = (a, b) => a.map((n, i) => n + b[i]);
// A selector without combinators on html or body: its specificity, or null.
function compound(sel, el, mode, negated = false) {
  let spec = [0, 0, 0];
  for (let rest = sel; rest;) {
    const m = rest.match(/^(?:(\*)|([a-z][\w-]*)|\.((?:\\.|[\w-])+)|#[\w-]+|\[([^\]]*)\]|(::?)([\w-]+))/i);
    if (!m) return null;
    rest = rest.slice(m[0].length);
    if (m[1]) continue;
    if (m[2]) { if (m[2].toLowerCase() !== el) return null; spec = add(spec, [0, 0, 1]); }
    else if (m[3]) { if (!says(m[3], mode)) return null; spec = add(spec, [0, 1, 0]); }
    else if (m[4] !== undefined) {
      const a = m[4].match(/^\s*(data-[\w-]+)\s*(?:[~|^$*]?=\s*("[^"]*"|'[^']*'|[^\s"']+))?/);
      // :not([data-theme]) is the state before anybody chose, and the system setting then says the same.
      if (!a || (a[2] === undefined ? negated || !/theme|mode|scheme/.test(a[1]) : !says(unquote(a[2]), mode))) return null;
      spec = add(spec, [0, 1, 0]);
    } else if (m[5] === ":") {
      const args = rest[0] === "(" ? rest.slice(1, skip(rest, 0) - 1) : null;
      if (args !== null) rest = rest.slice(skip(rest, 0));
      const name = m[6].toLowerCase();
      if ((name === "root" || name === "host") && args === null) { if (el !== "html") return null; spec = add(spec, [0, 1, 0]); }
      else if (["is", "where", "not"].includes(name)) {
        const got = commas(args ?? "").map((x) => compound(x, el, mode, name === "not")).filter(Boolean);
        if (Boolean(got.length) === (name === "not")) return null;
        if (name === "is") spec = add(spec, got.sort().at(-1));
        if (name === "not") spec = add(spec, [0, 1, 0]);
      } else return null;
    } else return null;
  }
  return spec;
}
// Where a selector holds: [1 for body, 0 for html, ...specificity], or null. What is set on body wins over html for
// everything drawn on the page, whatever the selectors.
function holds(sel, mode) {
  const parts = words(sel.replace(/\s*>\s*/g, " "));
  if (parts.length === 1) { const html = compound(sel, "html", mode); if (html) return [0, ...html]; const body = compound(sel, "body", mode); return body && [1, ...body]; }
  if (parts.length !== 2) return null;
  const a = compound(parts[0], "html", mode), b = compound(parts[1], "body", mode);
  return a && b && [1, ...add(a, b)];
}

// true, false, or "width" when only the size of the screen decides.
function media(query, mode) {
  const each = commas(query).map((q) => {
    if (/^\s*not\b|\bprint\b/.test(q)) return false;
    const scheme = q.match(/prefers-color-scheme\s*:\s*(\w+)/)?.[1];
    if (scheme && scheme !== mode) return false;
    if (/width|height|orientation|aspect-ratio/.test(q)) return "width";
    return scheme !== undefined || /^\s*(?:only\s+)?(?:screen|all)\s*$/.test(q);
  });
  return each.includes(true) || (each.includes("width") && "width");
}

// How strongly a declaration holds in a mode: { on: true | false | "width", key }. The key compares as the cascade does.
function strength(d, mode, rank) {
  let sels = null, wide = false;
  const layer = [];
  for (const c of d.ctx) {
    const at = c.match(/^@([\w-]+)\s*([\s\S]*)$/);
    if (!at) {
      const own = commas(c);
      sels = sels ? sels.flatMap((p) => own.map((s) => (s.includes("&") ? s.replaceAll("&", p) : `${p} ${s}`))) : own;
      continue;
    }
    const [, name, rest] = at;
    if (name === "layer") layer.push(rest.trim());
    else if (name === "theme") { layer.push("@theme"); sels = [":root"]; }
    else if (name === "supports") { if (/^not\b/.test(rest)) return { on: false }; }
    else if (name === "media" || name === "variant") {
      const on = name === "media" ? media(rest, mode) : MODES.includes(rest.trim()) ? rest.trim() === mode : /^(?:max-|min-)?(?:\w*sm|md|lg|\w*xl)\b/.test(rest) && "width";
      if (!on) return { on: false };
      wide ||= on === "width";
    } else if (name === "container") wide = true;
    else return { on: false };
  }
  const best = (sels ?? []).map((s) => holds(s, mode)).filter(Boolean).sort(compare).at(-1);
  if (!best) return { on: false };
  const [body, ...spec] = best;
  return { on: wide ? "width" : true, key: [body, /!\s*important$/.test(d.value) ? 1 : 0, ...rank(layer), ...spec] };
}
const compare = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
const DEEP = 6; // layers inside layers

// ---- Values ----

// Replaces every name(...) in a value, the inner ones first. to(args) gets the arguments as written.
function calls(value, name, to) {
  const re = new RegExp(`(?<![\\w-])${name}\\(`, "y");
  let out = "", last = 0;
  for (let i = 0; i < value.length;) {
    if (value[i] === '"' || value[i] === "'") { i = skip(value, i); continue; }
    re.lastIndex = i;
    if (!re.test(value)) { i++; continue; }
    const open = re.lastIndex - 1, end = skip(value, open);
    out += value.slice(last, i) + to(calls(value.slice(open + 1, end - 1), name, to));
    last = i = end;
  }
  return out + value.slice(last);
}
const pickMode = (value, mode) => calls(value, "light-dark", (a) => commas(a)[mode === "light" ? 0 : 1] ?? a);
const round = (n) => String(Math.round(n * 1e4) / 1e4);
// rem as px, with the root size it was written for, and sums of px worked out, so 0.75rem and 12px are the same value.
function plainSizes(value, root) {
  if (/^url\(/i.test(value)) return value;
  const px = value.replace(/"[^"]*"|'[^']*'|url\([^)]*\)|(?<![\w.#-])([+-]?(?:\d+\.?\d*|\.\d+))rem\b/gi, (x, n) => (n === undefined ? x : `${round(n * root)}px`));
  return calls(px, "calc", (sum) => { const done = work(sum); return done ?? `calc(${sum})`; });
}
function work(sum) {
  const t = sum.replace(/calc\(/g, "(").match(/(?:\d+\.?\d*|\.\d+)(?:px)?|[-+*/()]/g) ?? [];
  if (t.join("") !== sum.replace(/calc\(/g, "(").replace(/\s+/g, "")) return null;
  let i = 0;
  const atom = () => {
    const x = t[i++];
    if (x === "(") { const v = plus(); i++; return v; }
    if (x === "-") { const v = atom(); return v && [-v[0], v[1]]; }
    return /^[\d.]/.test(x ?? "") ? [parseFloat(x), x.endsWith("px") ? 1 : 0] : null;
  };
  const times = () => { let a = atom(); while (a && (t[i] === "*" || t[i] === "/")) { const op = t[i++], b = atom(); a = b && (op === "*" ? [a[0] * b[0], a[1] + b[1]] : b[0] ? [a[0] / b[0], a[1] - b[1]] : null); } return a; };
  const plus = () => { let a = times(); while (a && (t[i] === "+" || t[i] === "-")) { const op = t[i++], b = times(); a = b && a[1] === b[1] ? [op === "+" ? a[0] + b[0] : a[0] - b[0], a[1]] : null; } return a; };
  const v = plus();
  return v && i >= t.length && (v[1] === 0 || v[1] === 1) ? `${round(v[0])}${v[1] ? "px" : ""}` : null;
}

// What an app's style files hold: names, at(name) → { light, dark } or { why }, fonts, and how it switches themes.
export function readApp(files) {
  const { decls, order, read, missing } = load(files);
  // A layer's place is where its name is first seen. What Tailwind's @theme sets comes before all of them.
  const layers = ["@theme"];
  const path = (l) => l.map((_, i) => l.slice(0, i + 1).join("."));
  const meet = (names) => names.forEach((n) => { if (!layers.includes(n)) layers.push(n); });
  let o = 0;
  decls.forEach((d, n) => {
    while (order[o]?.n <= n) order[o++].names.forEach((x) => meet(path(x.split("."))));
    meet(path(d.ctx.filter((c) => /^@layer/.test(c)).map((c) => c.slice(6).trim())));
  });
  const rank = (l) => Array.from({ length: DEEP }, (_, i) => (i < l.length ? (l[i] === "@theme" ? 0 : layers.indexOf(l.slice(0, i + 1).filter((x) => x !== "@theme").join("."))) : Infinity)).map((x) => (x === Infinity ? 1e9 : x));
  const wins = { light: new Map(), dark: new Map() }, wide = new Set();
  decls.forEach((d) => {
    if (!d.prop.startsWith("--") && !["font-size", "color-scheme"].includes(d.prop)) return;
    for (const mode of MODES) {
      const s = strength(d, mode, rank);
      if (s.on === "width") wide.add(d.prop);
      if (s.on !== true) continue;
      const now = wins[mode].get(d.prop);
      if (!now || compare(s.key, now.key) >= 0) wins[mode].set(d.prop, { key: s.key, value: d.value.replace(/\s*!\s*important$/, ""), file: d.file });
    }
  });
  // The root's own font size only: body text at 14px does not change what a rem is.
  const rootSize = (mode) => {
    const w = wins[mode].get("font-size");
    const v = w && w.key[0] === 0 ? w.value.match(/^([\d.]+)(px|%|rem|em)$/) : null;
    return v ? v[1] * { px: 1, "%": 0.16, rem: 16, em: 16 }[v[2]] : 16;
  };
  const schemes = (mode) => (wins[mode].get("color-scheme")?.value ?? "").split(/\s+/).filter((x) => MODES.includes(x));
  const at = (name) => {
    const out = {};
    for (const mode of MODES) {
      const own = schemes(mode), used = own.length === 1 ? own[0] : mode;
      const get = (n, from, seen) => {
        const w = wins[mode].get(n);
        if (!w || seen.includes(n) || w.value === "initial") return null;
        const value = calls(w.value, "var", (a) => {
          const [to, ...rest] = commas(a);
          const v = get(to, n, [...seen, n]);
          if (typeof v === "string") return v;
          if (rest.length) return rest.join(", ");
          out.why ??= v?.why ?? { name: n, file: w.file, from: to };
          return "";
        });
        const only = value.match(/(?<![\w-])(theme|--[\w-]+)\(/);
        if (only) out.why ??= { name: n, file: w.file, from: `${only[1]}()`, build: true };
        return value;
      };
      const v = get(name, null, []);
      if (v === null) return null;
      out[mode] = plainSizes(pickMode(v, used).replace(/\s+/g, " ").trim(), rootSize(mode));
    }
    return out;
  };
  const names = [...new Set(MODES.flatMap((m) => [...wins[m].keys()]))].filter((n) => /^--[^\s*]+$/.test(n));
  const values = new Map(names.map((n) => [n, at(n)]).filter(([, v]) => v));
  return {
    values, wide, read, missing,
    // The one theme of an app that has only one, else null.
    only: [...values.values()].some((v) => v.light !== v.dark) ? null : schemes("light").length === 1 ? schemes("light")[0] : "one",
    faces: decls.filter((d) => d.ctx.at(-1) === "@font-face").reduce((out, d) => {
      if (out.at(-1)?.ctx !== d.ctx.join("\n") + d.file || d.prop in out.at(-1).set) out.push({ ctx: d.ctx.join("\n") + d.file, file: d.file, set: {} });
      out.at(-1).set[d.prop] = d.value;
      return out;
    }, []),
  };
}

// ---- What kind of value it is, and when two are the same ----

const NAMED = "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor".split(" ");
const COLOR_FN = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;
const isColor = (v) => /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(v) || (COLOR_FN.test(v) && skip(v, v.indexOf("(")) === v.length) || NAMED.includes(v.toLowerCase());
const isLength = (v) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:px|em|ex|ch|vw|vh|vmin|vmax|%)?$/.test(v) || /^(?:calc|clamp|min|max)\(/.test(v);
const isShadow = (v) => v !== "none" && !BARE.test(v) && commas(v).every((s) => { const w = words(s); return w.filter(isLength).length >= 2 && w.every((x) => isLength(x) || isColor(x) || x === "inset"); });
const BARE = /^[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%(?:\s*\/\s*[\d.]+%?)?$|^\d{1,3}[\s,]+\d{1,3}[\s,]+\d{1,3}$/;

// #rrggbb with the alpha after it, for the forms apps write; null for the rest, which are compared as text.
function hex(v) {
  const byte = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  const out = (rgb, a = 1) => `#${rgb.map((x) => byte(x * 255)).join("")}${a < 1 ? byte(a * 255) : ""}`;
  const s = v.toLowerCase();
  if (s === "white") return "#ffffff";
  if (s === "black") return "#000000";
  if (s === "transparent") return "#00000000";
  if (/^#[\da-f]{3,4}$/.test(s)) return hex(`#${[...s.slice(1)].map((c) => c + c).join("")}`);
  if (/^#[\da-f]{6,8}$/.test(s)) return s.replace(/^(#.{6})ff$/, "$1");
  const m = s.match(/^(rgba?|hsla?|oklch|oklab)\(([^()]*)\)$/);
  if (!m) return null;
  const n = m[2].split(/[\s,/]+/).filter(Boolean).map((x) => (x === "none" ? [0, ""] : [parseFloat(x), x.replace(/^[+-]?[\d.]+(?:e[+-]?\d+)?/, "")]));
  if (n.length < 3 || n.some(([x, u]) => Number.isNaN(x) || !["", "%", "deg"].includes(u))) return null;
  const part = ([x, u], whole = 1) => (u === "%" ? (x / 100) * whole : x);
  const a = n[3] ? part(n[3]) : 1;
  if (m[1].startsWith("rgb")) return out(n.slice(0, 3).map((x) => part(x, 255) / 255), a);
  if (m[1].startsWith("hsl")) {
    const h = ((n[0][0] % 360) + 360) % 360, S = n[1][0] / 100, L = n[2][0] / 100, c = (1 - Math.abs(2 * L - 1)) * S;
    return out([0, 8, 4].map((k) => { const t = (k + h / 30) % 12; return L - (c / 2) * Math.max(-1, Math.min(t - 3, 9 - t, 1)); }), a);
  }
  const L = part(n[0]), C = part(n[1], 0.4), H = (n[2][0] * Math.PI) / 180;
  const [A, B] = m[1] === "oklch" ? [C * Math.cos(H), C * Math.sin(H)] : [C, part(n[2], 0.4)];
  const [l, M, z] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map((x) => x ** 3);
  return out([4.0767416621 * l - 3.3077115913 * M + 0.2309699292 * z, -1.2684380046 * l + 2.6097574011 * M - 0.3413193965 * z, -0.0041960863 * l - 0.7034186147 * M + 1.707614701 * z].map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)), a);
}
const bright = (v) => { const h = hex(v); return h ? [1, 3, 5].reduce((n, i, k) => n + parseInt(h.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][k], 0) / 255 : null; };

const GENERIC = /^(?:system-ui|-apple-system|blinkmacsystemfont|ui-[\w-]+|sans-serif|serif|monospace|cursive|fantasy|math|emoji|inherit|segoe ui.*|arial|helvetica(?: neue)?|georgia|times(?: new roman)?|courier(?: new)?|menlo|monaco|consolas|sfmono-regular|sf (?:pro|mono).*|liberation .*|dejavu .*|apple color emoji|noto color emoji|verdana|tahoma|cambria|roboto|ubuntu|cantarell|oxygen)$/i;
const families = (v) => commas(v).map(unquote);
const fontName = (v) => (GENERIC.test(families(v)[0]) ? "the system's font" : families(v)[0]);
const kindOf = (name, v) => {
  if (isColor(v)) return "color";
  if (isShadow(v)) return "shadow";
  if (!isLength(v) && !BARE.test(v) && /^--(?:.*-)?(?:font|mono|sans|serif|family)/.test(name) && !/size|weight|feature|variation/.test(name) && /^["'a-z-]/i.test(v)) return "font";
  if (isLength(v)) return /^--(?:.*-)?(?:r|radius|rounded|corner)(?:-|$)/.test(name) ? "corner" : /^--(?:.*-)?(?:fs|text|font-size|fontsize|size-text)(?:-|$)/.test(name) ? "text" : "size";
  return "other";
};
// Two values are the same when a person would see no difference: colors within one step of 255, fonts by the first
// family that isn't the system's.
function sameValue(kind, a, b) {
  if (kind === "font") return families(a)[0].toLowerCase() === families(b)[0].toLowerCase();
  const near = (x, y) => { const p = hex(x), q = hex(y); if (!p || !q || p.length !== q.length) return null; for (let i = 1; i < p.length; i += 2) if (Math.abs(parseInt(p.slice(i, i + 2), 16) - parseInt(q.slice(i, i + 2), 16)) > 1) return false; return true; };
  const even = (v) => words(v.replace(/\s*,\s*/g, ", ")).map((w) => (hex(w.replace(/,$/, "")) ?? w.toLowerCase().replace(/(^|[^\d])0\./g, "$1.")) + (w.endsWith(",") ? "," : "")).join(" ").replace(/\b0px\b/g, "0");
  return (kind === "color" ? near(a, b) : null) ?? even(a) === even(b);
}

// ---- The kit's side ----

const LINK = /(?<![\w-])app\(\s*(--[^\s(),]+)\s*\)/g;
const kitCss = (kitDir) => (existsSync(join(kitDir, "kit.css")) ? readFileSync(join(kitDir, "kit.css"), "utf8") : "");
// Every declaration of kit.css that takes a value from the app: { prop, value, names, at, to }.
const linksOf = (css) => declarations(css).decls.filter((d) => /(?<![\w-])app\(/.test(d.value)).map((d) => ({ ...d, names: [...d.value.matchAll(LINK)].map((m) => m[1]) }));

// The value for both themes: light-dark() holds only colors, so in a shadow it goes round each color, and two shadows
// of another shape are both there with the other one see-through. null when it can't be written.
function both(light, dark) {
  if (light === dark) return light;
  if (isColor(light) && isColor(dark)) return `light-dark(${light}, ${dark})`;
  const parts = (v) => commas(v).map(words);
  const inside = (a, b) => {
    if (a === b) return a;
    if (isColor(a) && isColor(b)) return `light-dark(${a}, ${b})`;
    const f = a.match(/^([\w-]+)\(/)?.[1];
    if (!f || !b.startsWith(`${f}(`)) return null;
    const r = join2(a.slice(f.length + 1, -1), b.slice(f.length + 1, -1));
    return r && `${f}(${r})`;
  };
  const join2 = (a, b) => {
    const A = parts(a), B = parts(b);
    if (A.length !== B.length || A.some((x, i) => x.length !== B[i].length)) return null;
    const out = A.map((x, i) => x.map((w, k) => inside(w, B[i][k])));
    return out.flat().includes(null) ? null : out.map((x) => x.join(" ")).join(", ");
  };
  const same = join2(light, dark);
  if (same) return same;
  const shade = (v) => v === "none" || isShadow(v);
  if (!shade(light) || !shade(dark)) return null;
  const only = (v, put) => (v === "none" ? [] : commas(v).map((s) => { const w = words(s); return (w.some(isColor) ? w : [...w, "currentcolor"]).map((x) => (isColor(x) ? put(x) : x)).join(" "); }));
  return [...only(light, (c) => `light-dark(${c}, transparent)`), ...only(dark, (c) => `light-dark(transparent, ${c})`)].join(", ");
}

const nameFile = (kitDir, f) => posix(relative(join(kitDir, ".."), f));

// The kit's links worked out: { setting, app, links, problems }. Null for a kit that names no style file and links none.
function readLinks(kitDir) {
  const setting = readLookSetting(kitDir), css = kitCss(kitDir);
  const links = linksOf(css);
  if (setting?.error) return { setting, css, links, problems: [{ file: "kit.brief.md", message: setting.error }] };
  if (!setting?.files) return links.length && frontmatter(join(kitDir, "kit.brief.md"))?.engine === undefined
    ? { setting, css, links, problems: [{ file: "kit.css", message: `${links[0].prop}: ${links[0].value} needs the app's style file; write look: <file> in kit.brief.md` }] }
    : null;
  const app = readApp(setting.files), problems = [];
  const where = list(setting.paths);
  for (const l of links) {
    const say = (m) => problems.push({ file: "kit.css", message: `${l.prop}: ${m}` });
    if ((l.value.match(/(?<![\w-])app\(/g) ?? []).length !== l.names.length) { say(`${l.value}: app() takes one name of the app's, such as app(--primary)`); continue; }
    const bad = l.names.find((n) => !app.values.get(n) || app.values.get(n).why);
    if (bad) {
      const why = app.values.get(bad)?.why;
      const gone = app.missing.length ? `. It imports ${list(app.missing)}, which ${app.missing.length === 1 ? "is" : "are"} not there: install the project's packages first` : "";
      if (why) say(`${why.file ? nameFile(kitDir, why.file) : where} takes ${why.name} from ${why.from}, which is only ${why.build ? "worked out when the app is built" : "set while the app runs"}; write ${kindOf(l.prop, "x") === "font" ? "the font's name" : "the value"} here${gone}`);
      else say(`the app has no ${bad}; closest: ${closest(bad, [...app.values.keys()].map((n) => ({ n, names: [n] }))).map((x) => x.n).join(", ") || "none, it sets no variables"}${gone}`);
      continue;
    }
    const as = (mode) => plainSizes(pickMode(l.value.replace(LINK, (_, n) => app.values.get(n)[mode]), mode), 16);
    [l.light, l.dark] = [as("light"), as("dark")];
    l.kind = kindOf(l.prop, l.light);
    l.out = both(l.light, l.dark);
    if (l.out !== null) continue;
    if (BARE.test(l.light)) say(`${l.names[0]} is a color as bare numbers, light ${l.light} and dark ${l.dark}; write hsl(app(${l.names[0]})) here, or rgb(), and use the kit's value without it`);
    else say(`${l.names[0]} is ${l.light} in light and ${l.dark} in dark, and only a color or a shadow can differ by theme in the kit; write the kit's value here`);
  }
  return { setting, app, css, links, problems, where };
}

export const lookProblems = (kitDir) => readLinks(kitDir)?.problems ?? [];
// Every style file the kit's look is read from, the imported ones too, for the hook that builds again after an edit.
export function lookFiles(kitDir) {
  const setting = readLookSetting(kitDir);
  return setting?.files ? load(setting.files).read : [];
}

// kit.css with the app's values in place of its links.
function linked({ css, links }) {
  let out = css;
  for (const l of [...links].sort((a, b) => b.at - a.at)) if (l.out != null) out = out.slice(0, l.at) + l.out + out.slice(l.to);
  return out;
}

const RECORD = /\/\* kitflow-look (\{.*?\}) \*\//;

// For the build: { css, note, lines, errors, warnings }. css is what every page is drawn with. note goes onto the kit
// page only: the values and fonts it was built with, which is what the next build compares with. Copies the fonts.
export function drawLook(kitDir) {
  const got = readLinks(kitDir);
  if (!got) return { css: kitCss(kitDir), note: "", lines: suggest(kitDir), errors: [] };
  if (got.problems.length) return { css: got.css, note: "", lines: [], errors: got.problems.map((p) => `${p.file}: ${p.message}`) };
  const { app, links, where } = got;
  const page = join(kitDir, "kit.html");
  let last = null;
  try { last = JSON.parse(readFileSync(page, "utf8").match(RECORD)[1]); } catch { /* the first build with a look */ }
  const lines = [];

  const now = Object.fromEntries(links.map((l) => [l.prop, [l.value, l.light, l.dark]]));
  const moved = Object.entries(now).filter(([k, [link, light, dark]]) => last?.values[k]?.[0] === link && (last.values[k][1] !== light || last.values[k][2] !== dark));
  if (moved.length) {
    const wide = Math.max(...moved.map(([k]) => k.length));
    lines.push(`look  ${count(moved.length, "value")} changed in ${where}, and every page was drawn again`);
    for (const [k, [link, ...is]] of moved) {
      const was = last.values[k].slice(1), themed = was[0] !== was[1] || is[0] !== is[1];
      const turn = (i) => (was[i] === is[i] ? `${is[i]}, the same` : `${was[i]}, now ${is[i]}`);
      const from = link === `app(${k})` ? "" : ` (the app's ${links.find((l) => l.prop === k).names.join(", ")})`;
      lines.push(`      ${k.padEnd(wide)}   ${themed ? `light ${turn(0)}    dark ${turn(1)}` : turn(0)}${from}`);
    }
  }

  const fonts = copyFonts(kitDir, app, links, where, last?.fonts ?? []);
  lines.push(...fonts.lines);
  let css = linked(got);
  // An app with one theme: the kit has the same one, and no switch.
  const colors = links.filter((l) => l.kind === "color");
  if (app.only && colors.length) {
    const ground = links.find((l) => l.prop === "--bg") ?? colors[0];
    const light = bright(ground.light);
    const scheme = MODES.includes(app.only) ? app.only : light !== null && light < 0.4 ? "dark" : "light";
    css += `\n/* The app has one theme. */\n:root { color-scheme: ${scheme} !important; }\n.seg:has(> [data-scheme]) { display: none; }\n`;
    lines.push(`look  the app has only a ${scheme} theme, so the kit is drawn in ${scheme} only`);
  }
  return { css: fonts.css + css, note: `\n${fonts.beside}/* kitflow-look ${JSON.stringify({ values: now, fonts: fonts.files }).replaceAll("*/", "*\\/")} */\n`, lines, errors: [] };
}

// The font files the linked fonts need, from the app's @font-face rules into kit/fonts/, and those rules for the kit's
// pages. A file an earlier build copied and nothing names any more goes. beside: the rules for the app's fonts that the
// kit types otherwise; the Kit and app card shows them from where they are, so nothing is copied for a comparison.
function copyFonts(kitDir, app, links, where, before) {
  const lines = [], css = [], files = [];
  const stacks = links.filter((l) => l.kind === "font");
  const wanted = new Set(stacks.flatMap((l) => families(l.light).map((f) => f.toLowerCase())));
  const typed = new Set(links.map((l) => l.prop));
  const shows = new Set(declarations(kitCss(kitDir)).decls.filter((d) => !typed.has(d.prop) && app.values.has(d.prop) && kindOf(d.prop, d.value) === "font").map((d) => families(app.values.get(d.prop).light)[0].toLowerCase()));
  const has = new Set(), taken = new Map();
  let beside = "";
  for (const { file, set } of app.faces) {
    const family = unquote(set["font-family"] ?? "");
    const ours = wanted.has(family.toLowerCase());
    if (!(ours || shows.has(family.toLowerCase())) || !set.src) continue;
    const urls = [...set.src.matchAll(/url\(\s*("[^"]*"|'[^']*'|[^)]*?)\s*\)/g)].map((m) => unquote(m[1]));
    const found = urls.map((u) => ({ u, at: /^data:/.test(u) ? u : fontFile(kitDir, file, u) })).filter((x) => x.at).sort((a, b) => /woff2/.test(b.u) - /woff2/.test(a.u))[0];
    if (!found) continue;
    has.add(family.toLowerCase());
    let src = found.at;
    const rest = Object.entries(set).filter(([k]) => !["font-family", "src"].includes(k)).map(([k, v]) => ` ${k}: ${v};`).join("");
    if (!ours) { beside += `@font-face { font-family: "${family}"; src: url("${src.startsWith("data:") ? src : posix(relative(kitDir, src))}");${rest} }\n`; continue; }
    if (!src.startsWith("data:")) {
      let name = basename(src).replace(/[^\w.-]/g, "-");
      for (let n = 2; taken.has(name) && taken.get(name) !== src; n++) name = basename(src).replace(/[^\w.-]/g, "-").replace(/(\.\w+)?$/, `-${n}$1`);
      taken.set(name, src);
      src = `fonts/${name}`;
    }
    css.push(`@font-face { font-family: "${family}"; src: url("${src}");${rest} }\n`);
  }
  if (taken.size) mkdirSync(join(kitDir, "fonts"), { recursive: true });
  for (const [name, from] of taken) {
    const to = join(kitDir, "fonts", name);
    if (!existsSync(to) || !readFileSync(to).equals(readFileSync(from))) copyFileSync(from, to);
    files.push(name);
  }
  const own = kitCss(kitDir);
  for (const old of before) if (!taken.has(old) && basename(old) === old && !own.includes(old) && existsSync(join(kitDir, "fonts", old))) rmSync(join(kitDir, "fonts", old));
  const none = new Set(stacks.map((l) => families(l.light)[0]).filter((f) => !GENERIC.test(f) && !has.has(f.toLowerCase()) && !own.match(new RegExp(`@font-face[^}]*${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"))));
  for (const f of none) lines.push(`look  ${f} has no font file in ${where}, so pages may show the next font in the list. If another style file has its @font-face, add that file to look:`);
  return { css: css.join(""), beside, lines, files };
}
// A font file as the style file names it: beside it, or from the site's root, which is a folder such as public/.
function fontFile(kitDir, css, url) {
  if (/^(?:[a-z]+:)?\/\//i.test(url)) return null;
  const clean = decodeURI(url.replace(/[?#].*$/, ""));
  if (!clean.startsWith("/")) { const at = resolve(dirname(css), clean); return existsSync(at) && statSync(at).isFile() ? at : null; }
  const root = resolve(kitDir, "..");
  for (let d = dirname(css); ; d = dirname(d)) {
    for (const sub of ["public", "static", "src", ""]) { const at = join(d, sub, clean); if (existsSync(at) && statSync(at).isFile()) return at; }
    if (d === root || d === dirname(d)) return null;
  }
}

// ---- The kit next to the app ----

const CALLED = { "--bg": "page", "--panel": "panel", "--sunk": "sunk surface", "--line": "lines", "--line2": "stronger lines", "--ink": "text", "--ink2": "second text", "--mute": "quiet text", "--faint": "faint text", "--acc": "accent", "--acc-ink": "text on the accent", "--accb": "accent background", "--sel": "selection", "--selb": "selection background", "--ok": "ok", "--okb": "ok background", "--warn": "warning", "--warnb": "warning background", "--bad": "error", "--badb": "error background", "--brand": "brand gradient", "--font": "main font", "--mono": "mono font", "--fs": "text size", "--fs-sm": "small text", "--fs-xs": "smallest text", "--fs-h1": "page title size", "--fs-title": "section title size", "--r-sm": "small corners", "--r": "card corners", "--r-lg": "large corners", "--sh": "shadow", "--h-control": "control height", "--h-icon": "icon button size" };

// Every value of the kit against the app's: { where, linked, differ, same, other, only, rest, wide }, or null without a
// style file to compare with. differ: the same name with another value. other: the same value under another name, to
// check by its meaning. rest: the app's values that none of this explains.
export function compareLook(kitDir) {
  const got = readLinks(kitDir);
  if (!got?.app || got.problems.length) return null;
  const { app, css, links } = got;
  const kit = readApp([{ css: linked(got) }]);
  const top = new Map(declarations(css).decls.filter((d) => d.prop.startsWith("--") && d.ctx.length === 1 && commas(d.ctx[0]).includes(":root")).map((d) => [d.prop, d]));
  const comment = (d) => css.slice(d.to).match(/^\s*;[ \t]*\/\*\s*([^*\n]{1,40}?)\s*\*\//)?.[1];
  const taken = new Map(links.filter((l) => top.has(l.prop)).map((l) => [l.prop, l]));
  const out = { where: got.where, linked: [], differ: [], same: [], other: [], only: [], rest: [], wide: [] };
  const apps = [...app.values].filter(([, v]) => !v.why);
  const used = new Set(links.flatMap((l) => l.names));
  for (const [name, d] of top) {
    const k = kit.values.get(name);
    if (!k) continue;
    const kind = kindOf(name, k.light);
    const row = { name, called: CALLED[name] ?? comment(d) ?? name.slice(2).replace(/^fs-(.+)/, "$1 text size").replaceAll("-", " "), kind, kit: k };
    if (taken.has(name)) { out.linked.push({ ...row, link: taken.get(name).value }); continue; }
    // A value set to another of the kit's follows that one, and has nothing of its own to link.
    if (taken.has(d.value.match(/^var\((--[^\s(),]+)\)$/)?.[1])) { out.linked.push({ ...row, link: d.value }); continue; }
    const same = (n, v) => (kindOf(n, v.light) === kind || kind === "other") && sameValue(kind, k.light, v.light) && sameValue(kind, k.dark, v.dark);
    const mine = app.values.get(name)?.why ? null : app.values.get(name);
    if (mine && same(name, mine)) { out.same.push(row); used.add(name); continue; }
    // Under another name: a color anywhere, a size only among its own kind. Among several, the name most like the kit's.
    const others = kind === "other" || (mine && kind === "color") ? [] : apps.filter(([n, v]) => n !== name && same(n, v)).map(([n]) => ({ n, names: [n] }));
    if (others.length && kind !== "size") { const to = closest(`${name} ${row.called}`, others, others.length).map((x) => x.n); out.other.push({ ...row, to }); to.forEach((n) => used.add(n)); }
    else if (mine) { out.differ.push({ ...row, app: mine }); used.add(name); }
    else out.only.push(row);
  }
  out.rest = apps.filter(([n, v]) => !used.has(n) && ["color", "font", "corner"].includes(kindOf(n, v.light))).map(([name, v]) => ({ name, app: v }));
  out.wide = links.flatMap((l) => l.names.filter((n) => app.wide.has(n)).map((n) => ({ name: l.prop, from: n, app: app.values.get(n) }))).concat(out.same.concat(out.differ).filter((r) => app.wide.has(r.name)).map((r) => ({ name: r.name, from: r.name, app: app.values.get(r.name) })));
  return out;
}
export const differText = (n) => `${count(n, "value")} ${n === 1 ? "differs" : "differ"} from the app`;

const shown = (kind, v) => (kind === "font" ? (GENERIC.test(families(v)[0]) ? fontName(v) : `"${fontName(v)}"`) : v);
const pair = (kind, v) => (shown(kind, v.light) === shown(kind, v.dark) ? shown(kind, v.light) : `${v.light} (dark ${v.dark})`);

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// The Kit and app card of the Design kit page.
export function lookCard(look) {
  const side = (label, kind, v) => {
    const one = (x) => (kind === "color" || /-gradient\(/.test(x) ? `<i style="background:${esc(x)}"></i>` : kind === "corner" ? `<i style="border-radius:${esc(x)}"></i>` : kind === "shadow" ? `<i style="box-shadow:${esc(x)}"></i>` : "");
    const same = v.light === v.dark;
    const show = kind === "font" ? `<span class="kit-lk-f" style="font-family:${esc(v.light)}">${esc(fontName(v.light))}</span>`
      : kind === "text" ? `<span class="kit-lk-t" style="font-size:${esc(v.light)}">Aa</span><span>${esc(v.light)}</span>`
      : `${same ? one(v.light) : one(v.light) + one(v.dark)}<span>${esc(same ? v.light : `${v.light}, dark ${v.dark}`)}</span>`;
    return `<div class="kit-lk-s"><span>${label}</span>${show}</div>`;
  };
  const row = (r) => `<div class="kit-lk"><div class="kit-lk-w"><b>${esc(r.called.replace(/^./, (c) => c.toUpperCase()))}</b><code>${esc(r.name)}</code></div>${side("Kit", r.kind, r.kit)}${side("App", r.kind, r.app)}</div>`;
  const n = look.linked.length, same = look.same.length + look.other.length;
  const lead = look.differ.length ? `Compared with ${look.where}. ${count(look.differ.length, "value")} ${look.differ.length === 1 ? "differs" : "differ"}. Tell your agent which side is right.` : `Compared with ${look.where}. Nothing differs.`;
  const tail = [
    n ? `${count(n, "value")} ${n === 1 ? "comes" : "come"} from the app.` : "",
    same ? `${count(same, n || look.differ.length ? "other value" : "value")} ${same === 1 ? "is" : "are"} the same in both.` : "",
    look.only.length ? `${look.only.length} ${look.only.length === 1 ? "is" : "are"} used only by the kit, such as ${look.only.slice(0, 2).map((r) => r.called).join(" and ")}.` : "",
  ].filter(Boolean).join(" ");
  return `<div class="kit-att kit-look" id="kit-and-app"><div class="kit-att-t">Kit and app</div><p>${esc(lead)}</p>${look.differ.map(row).join("")}${tail ? `<p>${esc(tail)}</p>` : ""}</div>`;
}
export const LOOK_CSS = `.kit-look{margin-bottom:14px}
.kit-lk{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr);gap:4px 14px;align-items:center;padding:10px 14px;border-top:1px solid var(--line)}
.kit-lk-w{min-width:0}.kit-lk-w>*{display:block}.kit-lk-w>b{color:var(--ink)}.kit-lk-w>code{font-family:var(--mono);font-size:var(--fs-xs);color:var(--mute)}
.kit-lk-s{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;min-width:0}.kit-lk-s>span{min-width:0;overflow-wrap:anywhere}.kit-lk-s>span:first-child{flex:none;min-width:24px;color:var(--mute);font-size:var(--fs-xs)}
.kit-lk-s>span:last-child{flex:1 1 90px}
.kit-lk-s>i{flex:none;width:44px;height:34px;box-sizing:border-box;background:var(--sunk);border:1px solid var(--line2)}
.kit-lk-f{font-size:17px}.kit-lk-t{line-height:1.2}
@media (max-width:720px){.kit-lk{grid-template-columns:minmax(0,1fr)}}`;

// ---- A project that names no style file yet ----

// The one style file with the app's variables in it, when there is one.
function findStyle(kitDir) {
  const root = join(kitDir, ".."), found = [];
  let left = 3000; // a big repository is looked at only so far
  const walk = (dir, depth) => {
    let names = [];
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (names.some((n) => n.name === "kit.brief.md")) return; // a kit's own files are not the app's
    for (const n of names) {
      if (left-- < 0) return;
      const at = join(dir, n.name);
      if (n.isDirectory()) { if (depth < 6 && !/^(\.|node_modules$|dist$|build$|out$|coverage$|vendor$|public$|static$|tests?$|fixtures$|examples$)/.test(n.name)) walk(at, depth + 1); }
      else if (n.name.endsWith(".css") && !n.name.endsWith(".min.css")) {
        let css = ""; // a file that can't be read, or is gone by now, is no reason to stop a build for a hint
        try { if (statSync(at).size < 1e6) css = readFileSync(at, "utf8"); } catch { continue; }
        const values = [...readApp([{ css }]).values.entries()];
        if (values.length >= 3 && values.some(([k, v]) => v.light && (kindOf(k, v.light) === "color" || BARE.test(v.light)))) found.push(at);
      }
    }
  };
  walk(root, 0);
  return found.length === 1 ? posix(relative(root, found[0])) : null;
}
function suggest(kitDir) {
  if (readLookSetting(kitDir) || !existsSync(join(kitDir, "kit.css")) || frontmatter(join(kitDir, "kit.brief.md"))?.engine !== undefined) return [];
  const file = findStyle(kitDir);
  return file ? [`note  this project keeps its look in ${file}: write "look: ${file}" in kit.brief.md and the kit is compared with it ("look: off" ends this note)`] : [];
}

// build.mjs --start-look <file>: the kit came first, so its values become the app's first style file and the kit reads
// them from there. Returns the line to print; throws with what is in the way.
export function startLook(kitDir, path) {
  const rel = posix(path ?? "").replace(/^\.\//, "");
  if (!rel.endsWith(".css")) throw new Error("--start-look needs the style file to write, such as --start-look src/look.css");
  if (isAbsolute(rel) || rel.split("/").includes("..")) throw new Error(`--start-look ${rel}: must be a path inside the project`);
  const file = join(kitDir, "..", rel), briefFile = join(kitDir, "kit.brief.md");
  if (existsSync(file)) throw new Error(`${rel} already exists. Write "look: ${rel}" in kit.brief.md, and node kit/ask.mjs look says what can be linked`);
  const setting = readLookSetting(kitDir);
  if (setting && !setting.off) throw new Error(`this kit already takes its look from ${setting.paths ? list(setting.paths) : "the look: line in kit.brief.md"}`);
  if (frontmatter(briefFile)?.engine !== undefined) throw new Error("--start-look is for a web kit; a game's look is in its engine's theme");
  const css = readFileSync(join(kitDir, "kit.css"), "utf8");
  const root = declarations(css).decls.filter((d) => d.ctx.length === 1 && d.ctx[0] === ":root" && (d.prop.startsWith("--") || d.prop === "color-scheme"));
  const mine = root.filter((d) => d.prop.startsWith("--"));
  if (!mine.length) throw new Error("kit.css has no values in :root to start from");
  let out = css;
  for (const d of [...mine].reverse()) out = `${out.slice(0, d.at)}app(${d.prop})${out.slice(d.to)}`;
  const brief = readFileSync(briefFile, "utf8"), eol = brief.includes("\r\n") ? "\r\n" : "\n";
  const line = `look: ${rel}`;
  const wrote = /^look:.*$/m.test(brief) ? brief.replace(/^look:.*$/m, line) : brief.replace(/^(\uFEFF?\s*---\r?\n[\s\S]*?\r?\n)(---)/, (_, head, end) => `${head}${line}${eol}${end}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `/* The product's look. The kit in ${basename(resolve(kitDir))}/ reads it from here. */\n:root {\n${root.map((d) => `  ${d.prop}: ${d.value};`).join("\n")}\n}\n`);
  writeFileSync(join(kitDir, "kit.css"), out);
  writeFileSync(briefFile, wrote);
  return `Wrote ${rel} with ${count(mine.length, "value")}, and linked the kit to it. Load it in the app before its other styles.\n`;
}

// ---- The answer in a terminal ----

const FEW = 2; // lines that say the obvious, before --all
export const verbs = {
  look: {
    use: "look",
    does: "the kit's colors, font, sizes and corners against the app's style file, with the line that links each one; ask before you copy a value from the app",
    run(_args, { kitDir, flags }) {
      const got = readLinks(kitDir);
      if (got?.problems.length) return { ok: false, answer: got.problems.map((p) => `${p.file}: ${p.message}`).join("\n"), json: { error: "look can't be read" } };
      const look = compareLook(kitDir);
      if (!look) {
        const file = findStyle(kitDir);
        return { ok: false, answer: `This kit names no style file of the app. ${file ? `Write "look: ${file}" in kit.brief.md and ask again.` : 'Write "look: <the app\'s CSS file with its variables>" in kit.brief.md, or start one from the kit: node kit/build.mjs --start-look src/look.css'}` };
      }
      const { linked: on, differ, same, other, only, rest, wide } = look;
      const can = same.length + other.length;
      const width = (rows) => Math.max(0, ...rows.map((r) => r.name.length));
      const cut = (lines, few = FEW) => (flags?.all || lines.length <= few + 1 ? lines : [...lines.slice(0, few), `  … ${lines.length - few} more: --all`]);
      const block = (head, lines) => (lines.length ? [["", head, ...lines]] : []);
      const w = width(differ), kits = differ.map((r) => pair(r.kind, r.kit)), kw = Math.min(40, Math.max(0, ...kits.map((k) => k.length)));
      const line = (r) => `  ${r.name}: app(${r.to[0]});`, lw = Math.max(0, ...other.map((r) => line(r).length));
      const rows = [
        ...block("Differ, so ask the owner which is right", differ.map((r, i) => `  ${r.name.padEnd(w)}   kit ${kits[i].padEnd(kw)}  app ${pair(r.kind, r.app)}`)),
        ...block("Same name, same value", cut(same.map((r) => `  ${r.name}: app(${r.name});`))),
        ...block("Same value under another name; check that it means the same", cut(other.map((r) => `${line(r).padEnd(lw)}  ${pair(r.kind, r.kit)}${r.to.length > 1 ? `, also ${r.to.slice(1, 4).join(", ")}` : ""}`), 12)),
        ...block("Linked", cut(on.map((r) => `  ${r.name}: ${r.link};`))),
        ...block("Only in the kit", [`  ${only.map((r) => r.name).join(" ")}`].filter(() => only.length)),
        ...block("Only in the app. One may be the same thing with another value: then ask the owner which is right", cut(rest.map((r) => `  ${r.name}  ${pair(kindOf(r.name, r.app.light), r.app)}`), 12)),
        ...block("Also changes with the width of the screen; the kit takes the one without a width", wide.map((r) => `  ${r.name}${r.from === r.name ? "" : ` (${r.from})`}  ${pair("", r.app)}`)),
      ];
      if (rows[0]) rows[0].shift();
      const say = [on.length ? `${on.length} linked` : "", `${count(differ.length, "value")} ${differ.length === 1 ? "differs" : "differ"}`, `${can} can be linked`, `${only.length} ${only.length === 1 ? "is" : "are"} used only by the kit`].filter(Boolean);
      return {
        ok: true,
        answer: `The kit and ${look.where}: ${say.join(", ")}`,
        rows,
        after: can ? "Paste the lines over the same ones in kit/kit.css." : null,
        json: { files: look.where, linked: on.map((r) => ({ name: r.name, link: r.link })), differ: differ.map((r) => ({ name: r.name, kit: r.kit, app: r.app })), same: same.map((r) => ({ name: r.name, link: `app(${r.name})` })), other: other.map((r) => ({ name: r.name, link: `app(${r.to[0]})`, also: r.to.slice(1), value: r.kit })), onlyKit: only.map((r) => r.name), onlyApp: rest, changesWithWidth: wide.map((r) => r.from) },
      };
    },
  },
};
