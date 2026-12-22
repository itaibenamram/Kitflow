// What a three.js repo already says, read before the game interview asks anything. Run through
// node <plugin>/assets/scan.mjs [project dir] [--json], which picks this engine when package.json depends on three.
// Reads package.json (three's version, the bundler, React Three Fiber and UI libraries), index.html's viewport,
// the renderer setup in the source (setSize, setPixelRatio, antialias), CSS custom properties, fonts, UI files,
// raw colours in UI code (reported as drift), and signs that it is a game at all: plenty of websites use three.js
// for one scene, so without a sign the interview asks before treating it as one. Text only: nothing is installed or run.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP = new Set([".git", "node_modules", "dist", "build", ".vite", "coverage", "kit"]);
const CODE = /\.(m?[jt]sx?|vue|svelte)$/;
const BUNDLERS = ["vite", "webpack", "parcel", "esbuild", "rollup", "next"];
const UI_LIBS = ["react", "vue", "svelte", "solid-js", "lit", "@react-three/fiber", "@react-three/drei", "three-mesh-ui", "troika-three-text", "lil-gui"];

function walk(dir, root = dir) {
  if (!existsSync(dir)) return [];
  // Links are skipped: one may point nowhere, or back up the tree.
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP.has(e.name) || e.name.startsWith(".")) return [];
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p, root);
    return e.isFile() ? [relative(root, p).split("\\").join("/")] : [];
  });
}

const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const deps = (pkg) => ({ ...(pkg?.peerDependencies ?? {}), ...(pkg?.devDependencies ?? {}), ...(pkg?.dependencies ?? {}) });
const isUi = (f) => /(^|\/)(ui|hud|menus?|overlay|inventory)(\/|\.|$)|hud|menu|_ui\.|\.ui\.|ui-/i.test(f);
// A colour literal in UI code: #rgb / #rrggbb strings, rgb()/hsl(), or three's hex numbers (0xff8800, new Color(...)).
const RAW = /["'`]#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\(|\bnew\s+(?:THREE\.)?Color\(|\b0x[0-9a-fA-F]{6}\b/;
// In CSS a colour needs no quotes; a custom property's own value (--ink: #efe6d2) is a token, not drift.
const RAW_CSS = /(?<![\w-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\(/;

// Signs of a game: a physics, entity or game-audio library, or game nouns as names in the code (player, enemies, takeDamage).
const GAME_LIBS = ["@dimforge/rapier3d", "@dimforge/rapier3d-compat", "@react-three/rapier", "cannon-es", "cannon", "ammo.js", "bitecs", "miniplex", "ecsy", "yuka", "howler"];
const GAME_WORDS = ["player", "enemy", "enemies", "inventory", "health", "damage", "weapon", "score", "spawn", "respawn", "loot", "quest", "boss", "ammo", "gamepad"];
function gameSigns(d, name, code) {
  const seen = new Set();
  for (const [, t] of code) for (const w of t.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().match(/[a-z]+/g) ?? []) if (GAME_WORDS.includes(w)) seen.add(w);
  const words = GAME_WORDS.filter((w) => seen.has(w));
  return [
    ...GAME_LIBS.filter((l) => d[l]),
    ...(/(^|[-_/\s])game([-_\s]|$)/i.test(name ?? "") ? [`the name ${name}`] : []),
    // One such word can be anything (a page's "score"); two together are a game's.
    ...(words.length >= 2 ? [`code about ${words.slice(0, 4).join(", ")}`] : []),
  ];
}

// The main renderer's own setSize(640, 360). Passes, shadows, render targets and label renderers have a setSize too.
function rendererSize(code) {
  for (const [f, t] of code) {
    const names = [...t.matchAll(/([\w$]+)\s*(?::\s*[\w.]+\s*)?=\s*new\s+(?:[\w$]+\.)?(?:WebGL|WebGPU|SVG)\w*Renderer\b/g)].map((m) => m[1]);
    for (const m of t.matchAll(/([\w$]+)[!?]?\.setSize\(\s*(\d{3,4})\s*,\s*(\d{3,4})\s*[,)]/g))
      if (names.includes(m[1]) || (!names.length && m[1] === "renderer")) return { file: f, m: [m[0], m[2], m[3]] };
  }
  return null;
}

// Whether a folder uses three.js: its package.json depends on three. Whether it is a game is scan's game_signs.
export function detect(dir) {
  const pkg = readJson(join(dir, "package.json"));
  return Boolean(pkg && deps(pkg).three);
}

export function scan(dir) {
  const pkg = readJson(join(dir, "package.json"));
  if (!pkg || !deps(pkg).three) return { three: false };
  const d = deps(pkg);
  const files = walk(dir);
  const code = files.filter((f) => CODE.test(f));
  const text = (f) => readFileSync(join(dir, f), "utf8");
  const all = code.map((f) => [f, text(f)]);
  const find = (re) => { for (const [f, t] of all) { const m = t.match(re); if (m) return { file: f, m }; } return null; };
  // The base size: the renderer's setSize(640, 360) with numbers, else constants named like BASE_WIDTH / BASE_HEIGHT.
  const set = rendererSize(all);
  const bw = find(/\b(?:BASE|VIEW|GAME|RENDER)_?(?:W|WIDTH)\s*=\s*(\d{3,4})\b/i);
  const bh = find(/\b(?:BASE|VIEW|GAME|RENDER)_?(?:H|HEIGHT)\s*=\s*(\d{3,4})\b/i);
  const base = set ? `${set.m[1]}x${set.m[2]}` : bw && bh ? `${bw.m[1]}x${bh.m[1]}` : null;
  const ratio = find(/\.setPixelRatio\(\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/);
  const noAA = find(/\bantialias\s*:\s*false\b/);
  const css = files.filter((f) => /\.(css|scss|less)$/.test(f));
  const pixelated = css.some((f) => /image-rendering\s*:\s*(?:pixelated|crisp-edges)/.test(text(f))) || Boolean(find(/imageRendering\s*=\s*["'](?:pixelated|crisp-edges)["']/));
  const html = existsSync(join(dir, "index.html")) ? readFileSync(join(dir, "index.html"), "utf8") : "";
  const viewport = (html.match(/<meta[^>]+name=["']viewport["'][^>]*content=["']([^"']+)["']/i) || [])[1] ?? null;
  const orientation = (readJson(join(dir, "public/manifest.json")) ?? readJson(join(dir, "manifest.json")) ?? {}).orientation ?? null;
  const tokens = new Set();
  for (const f of css) for (const m of text(f).matchAll(/(--[\w-]+)\s*:/g)) tokens.add(m[1]);
  const fonts = files.filter((f) => /\.(ttf|otf|woff2?|fnt)$/i.test(f));
  const uiFiles = files.filter((f) => (CODE.test(f) || /\.(css|scss|html)$/.test(f)) && isUi(f));
  const drift = [];
  for (const f of uiFiles) {
    text(f).split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      const css = /\.(css|scss|less)$/.test(f);
      if (css && /--[\w-]+\s*:/.test(line)) return;
      const m = line.match(css ? RAW_CSS : RAW);
      if (m) drift.push({ file: f, line: i + 1, text: line.trim().slice(0, 60) });
    });
  }
  const facts = {
    three: true,
    name: pkg.name ?? null,
    game_signs: gameSigns(d, pkg.name, all),
    engine_version: (String(d.three).match(/\d+\.\d+/) || [])[0] ?? null,
    bundler: BUNDLERS.find((b) => d[b]) ?? null,
    typescript: Boolean(d.typescript) || code.some((f) => /\.tsx?$/.test(f)),
    ui_libs: UI_LIBS.filter((l) => d[l]),
    r3f: Boolean(d["@react-three/fiber"]),
    base,
    pixel_ratio: ratio ? ratio.m[1].trim() : null,
    // antialias: false alone says little (post-processing and phone games turn it off too); with a fixed base size it is pixel art.
    render: pixelated || (noAA && base) ? "pixel" : ratio || set ? "smooth" : null,
    viewport,
    safe_area: Boolean(viewport && /viewport-fit\s*=\s*cover/.test(viewport)) || css.some((f) => /env\(safe-area-inset/.test(text(f))),
    orientation: ["landscape", "portrait"].find((o) => String(orientation).startsWith(o)) ?? null,
    tokens: [...tokens].sort(),
    fonts,
    ui_files: uiFiles,
    drift,
  };
  return { ...facts, lines: fromTheRepo(facts) };
}

// One line per round, said instead of asked: round 2 (screens) and round 4 (look).
export function fromTheRepo(f) {
  const screens = [`three ${f.engine_version ?? "(version unknown)"}`];
  if (f.bundler) screens.push(f.bundler === "vite" ? "Vite" : f.bundler);
  if (f.r3f) screens.push("React Three Fiber");
  if (f.base) screens.push(`renderer ${f.base.replace("x", "×")}`);
  if (f.render === "pixel") screens.push("pixel rendering (no antialiasing or pixelated canvas)");
  else if (f.render === "smooth") screens.push(`smooth rendering${f.pixel_ratio ? ` at pixel ratio ${f.pixel_ratio}` : ""}`);
  if (f.safe_area) screens.push("respects the phone's safe area");
  if (f.orientation) screens.push(f.orientation);
  const look = [];
  const ui = f.ui_libs.filter((l) => !l.startsWith("@react-three") && l !== "lil-gui");
  if (ui.length) look.push(`UI in ${ui.join(", ")}`);
  if (f.tokens.length) look.push(`${f.tokens.length} CSS custom properties`);
  if (f.fonts.length) look.push(`font file ${f.fonts[0]}`);
  if (f.drift.length) look.push(`${f.drift.length} raw colour(s) in UI code (drift)`);
  return {
    screens: `From the repo: ${screens.join(", ")}`,
    look: look.length ? `From the repo: ${look.join(", ")}` : null,
  };
}

// The scan as the lines node assets/scan.mjs prints.
export function report(s) {
  if (!s.three) return ["no package.json that depends on three here: not a three.js project"];
  return [
    s.game_signs.length
      ? `Looks like a game: ${s.game_signs.join("; ")}`
      : "No sign of a game here, only three.js: ask whether this is a game or a website with a 3D scene before anything else",
    ...Object.values(s.lines).filter(Boolean),
    `Viewport: ${s.viewport ?? "no viewport meta in index.html"}`,
    `CSS custom properties: ${s.tokens.join(", ") || "none"}`,
    `Fonts: ${s.fonts.join(", ") || "none"}`,
    `UI files: ${s.ui_files.join(", ") || "none"}`,
    ...s.drift.map((d) => `drift ${d.file}:${d.line} ${d.text}`),
  ];
}
