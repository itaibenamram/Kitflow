// Kitflow-game's three.js adapter: what the kit page, capture, the drift audit and verify need from a three.js game.
// The kit lives in the game: theme.css and tokens.js (written from the brief), and a kit page (kit.html + kit.js)
// that shows every part over a small three.js world. Each part is an element with data-kit-part, data-kit-family,
// data-kit-rule and data-kit-new. assets/engine.mjs loads this file from kit.brief.md's engine: three. Copied into the
// kit folder (kit/engines/three/), like build.mjs.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { gameDir } from "../../validate.mjs";

export const label = "three.js";

const kitDirOf = (brief) => String(brief.engine_kit_dir ?? "ui/kit");
const MARGIN = 2;

// Colours typed into the kit's own files: hex strings, rgb()/hsl(), three.js colour numbers and new Color(...).
// theme.css and tokens.js are written from the brief and hold the only colours.
const RAW = /["'`]#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|(?<![\w-])#(?:[0-9a-fA-F]{6})\b|\b(?:rgba?|hsla?)\(|\bnew\s+(?:THREE\.)?Color\(\s*(?:0x|["'`#\d])|\b0x[0-9a-fA-F]{6}\b/;

export function rawLines(text, file) {
  return text.split("\n").flatMap((line, i) => {
    const t = line.trim();
    if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("<!--")) return [];
    const m = line.match(RAW);
    return m ? [`${file}:${i + 1} raw colour ${t.slice(0, 60)}; use the theme (theme.css, tokens.js)`] : [];
  });
}

// The part elements of kit.html with their attributes, and the line each starts on.
export function pageParts(text) {
  const parts = [];
  for (const m of text.matchAll(/<[a-z][\w-]*\b([^>]*\bdata-kit-part=[^>]*)>/gi)) {
    const attrs = {};
    for (const a of m[1].matchAll(/\bdata-kit-(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    parts.push({ line: text.slice(0, m.index).split("\n").length, attrs });
  }
  return parts;
}

// The kit's parts as the kit page reads them ({ id, node, family, rule, where }), where they come from, and the
// engine's own errors: a missing page, colours typed into the page or its script.
export function kitParts(kitDir, brief) {
  const ek = kitDirOf(brief);
  const dir = join(gameDir(kitDir, brief), ek);
  const source = `${ek}/kit.html`;
  const page = join(dir, "kit.html");
  if (!existsSync(page)) return { source, parts: [], errors: [`no kit page at ${source}: run kitflow-game:kit-build`], missing: true };
  const text = readFileSync(page, "utf8");
  const parts = pageParts(text).map((p) => ({ id: p.attrs.part, node: p.attrs.part || "element", family: p.attrs.family, rule: p.attrs.rule, where: `${source}:${p.line}` }));
  const errors = rawLines(text, source);
  for (const f of ["kit.js", "kit.css"]) if (existsSync(join(dir, f))) errors.push(...rawLines(readFileSync(join(dir, f), "utf8"), `${ek}/${f}`));
  return { source, parts, errors };
}

// The kit's version: the kit:version comment at the top of theme.css, which kit-gen writes.
export function kitVersion(kitDir, brief) {
  const t = join(gameDir(kitDir, brief), kitDirOf(brief), "theme.css");
  return existsSync(t) ? (readFileSync(t, "utf8").match(/^\/\* kit:version ([^ ]+) \*\//m) || [])[1] ?? "1.0" : "1.0";
}

export function kitSource(brief, frames, esc) {
  return `Screenshots of <span class="mono">${esc(kitDirOf(brief))}/kit.html</span>, drawn by three.js and the browser with <span class="mono">theme.css</span>: base ${esc(brief.base ?? "")}, ${esc(frames)}. What you approve here is what the game draws.`;
}

// --- Capture -------------------------------------------------------------------------------------------------
// Headless Chromium (Playwright) opens the kit page over a small static server on the game folder. Each frame is
// drawn at the base size (frame / scale) with the browser's device scale set to the whole number, so the page lays
// out in base pixels and every shot is the base size times the scale. WebGL runs on the software renderer, so this
// needs no GPU and no display.

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json" };

// three's build folder, found from the game the way Node finds it (the game's node_modules, or a parent's).
export function threeBuild(game) {
  try {
    return dirname(createRequire(join(game, "package.json")).resolve("three"));
  } catch {
    return null;
  }
}

// Files from the game folder; /@kitflow/three/* from three's build folder (kit.html's import map points there).
export function serve(game) {
  const root = resolve(game);
  const three = threeBuild(game);
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const [base, rel] = path.startsWith("/@kitflow/three/") ? [three, path.slice("/@kitflow/three/".length)] : [root, path.slice(1)];
    const file = base && normalize(join(base, rel));
    if (!file || !(file === base || file.startsWith(base + sep)) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

// Playwright, from the kit's project or wherever Node finds it (NODE_PATH included); null when it isn't installed.
export function playwright(from) {
  for (const base of [join(from, "package.json"), import.meta.url]) {
    try {
      return createRequire(base)("playwright");
    } catch {}
  }
  return null;
}

let session = null;

export async function prepareCapture({ kitDir, game, log }) {
  const pw = playwright(kitDir);
  if (!pw) return log("Playwright is not installed: npm install --no-save playwright@1.63.0 && npx playwright install chromium");
  if (!threeBuild(game)) return log(`three is not installed in ${game}: run npm install there`);
  const { server, url } = await serve(game);
  const browser = await pw.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--font-render-hinting=none", "--disable-lcd-text"] });
  session = { browser, server, url };
}

export async function finishCapture() {
  if (!session) return;
  await session.browser.close();
  session.server.close();
  session = null;
}

export async function captureFrame({ brief, frame, platform, scale: k, out, phone }) {
  if (!session) return { ok: false, why: "no browser", detail: "Playwright or three is missing (see above)" };
  const [fw, fh] = frame.split("x").map(Number);
  const view = { width: Math.floor(fw / k), height: Math.floor(fh / k) };
  const inset = platform === "phone" ? Math.ceil(phone.safe_inset / k) : 0;
  const page = await session.browser.newPage({ viewport: view, deviceScaleFactor: k });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  try {
    const at = `${session.url}/${kitDirOf(brief).replace(/^\/+|\/+$/g, "")}/kit.html?platform=${platform}&inset=${inset}`;
    const r = await page.goto(at);
    if (!r?.ok()) return { ok: false, why: `kit page answered ${r?.status()}`, detail: at };
    await page.waitForSelector("body[data-kit-ready]", { timeout: 30000 }).catch(() => {});
    if (!(await page.$("body[data-kit-ready]"))) return { ok: false, why: "the kit page never set data-kit-ready", detail: errors.slice(0, 10).join("\n") };
    // A sheet taller than the frame is drawn whole, like the Godot kit scene.
    const tall = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    if (tall > view.height) {
      await page.setViewportSize({ width: view.width, height: tall });
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    }
    const found = await page.evaluate(({ margin }) => {
      const box = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      const parts = [...document.querySelectorAll("[data-kit-part]")].filter((n) => n.offsetParent !== null || n.getClientRects().length).map((n) => {
        const r = box(n);
        const x = Math.max(0, Math.floor(r.x) - margin), y = Math.max(0, Math.floor(r.y) - margin);
        const x2 = Math.min(document.documentElement.clientWidth, Math.ceil(r.x + r.w) + margin), y2 = Math.min(document.documentElement.scrollHeight, Math.ceil(r.y + r.h) + margin);
        const taps = [...n.querySelectorAll("[data-kit-tap], button"), ...(n.matches("[data-kit-tap], button") ? [n] : [])].map(box);
        return { part: n.dataset.kitPart, family: n.dataset.kitFamily ?? "", rule: n.dataset.kitRule ?? "", new: n.dataset.kitNew === "true", x, y, w: x2 - x, h: y2 - y, inner: r, taps };
      });
      return parts;
    }, { margin: MARGIN });
    mkdirSync(out, { recursive: true });
    const parts = [];
    const problems = [];
    for (const p of found) {
      await page.screenshot({ path: join(out, `${p.part}.png`), clip: { x: p.x, y: p.y, width: p.w, height: p.h } });
      parts.push({ part: p.part, family: p.family, rule: p.rule, new: p.new, w: p.w * k, h: p.h * k, base_w: p.w, base_h: p.h, x: p.x * k, y: p.y * k });
      if (platform === "phone") {
        if (p.inner.x * k < phone.safe_inset || (p.inner.x + p.inner.w) * k > fw - phone.safe_inset) problems.push({ part: p.part, kind: "safe-area", message: `${frame}: ${p.part} is under the phone's safe-area inset (${phone.safe_inset} px each side)` });
        const worst = Math.min(...p.taps.map((t) => Math.floor((Math.min(t.w, t.h) * k) / phone.dpr)));
        if (p.taps.length && worst < phone.min_tap_pt) problems.push({ part: p.part, kind: "touch-size", message: `${frame}: ${p.part} is ${worst}pt, needs ${phone.min_tap_pt}pt` });
      }
    }
    if (platform === "phone") {
      // The safe-area bands, drawn over the whole-frame shot only.
      await page.evaluate((w) => {
        for (const side of ["left", "right"]) {
          const band = document.createElement("div");
          band.style.cssText = `position:fixed;top:0;bottom:0;${side}:0;width:${w}px;background:rgba(255,51,153,0.35);z-index:99`;
          document.body.append(band);
        }
      }, phone.safe_inset / k);
    }
    await page.screenshot({ path: join(out, "_frame.png"), clip: { x: 0, y: 0, width: view.width, height: view.height } });
    writeFileSync(join(out, "parts.json"), JSON.stringify({ frame, scale: k, platform, sheet_h: Math.max(tall, view.height) * k, parts, problems }, null, 2));
    if (errors.length) return { ok: false, why: "the kit page logged errors", detail: errors.slice(0, 10).join("\n") };
    return { ok: true };
  } finally {
    await page.close();
  }
}

export { drift } from "./drift.mjs";

// --- Tests ----------------------------------------------------------------------------------------------------
// Evidence "tests/inventory.test.js › stacks merge up to 20" names a Node test. verify runs that one test: with
// the game's own Vitest when it depends on it (npx --no-install vitest run <file> -t "<name>"), else with Node's own runner
// (node --test --test-name-pattern="^<name>$" <file>). kit.brief.md's verify: { three: "<template>" } overrides
// it, with {game}, {file} (absolute) and {name} filled in, one argument per word. A run where no test matched is
// never a pass.
export const NODE_COMMAND = "node --test --test-reporter=tap --test-name-pattern={pattern} {file}";
export const VITEST_COMMAND = "npx --no-install vitest run {file} -t {pattern} --reporter=verbose";
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whether a package is in node_modules of dir or a folder above it (a monorepo's root), where npx finds it too.
function hasModule(dir, name) {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (existsSync(join(d, "node_modules", name))) return true;
    if (d === dirname(d)) return false;
  }
}

export function threeCommand(kitDir, e, brief = {}) {
  const game = gameDir(kitDir, brief);
  const pkg = existsSync(join(game, "package.json")) ? JSON.parse(readFileSync(join(game, "package.json"), "utf8")) : {};
  const vitest = Boolean({ ...pkg.devDependencies, ...pkg.dependencies }.vitest);
  const template = (typeof brief.verify === "object" && brief.verify?.three) || (vitest ? VITEST_COMMAND : NODE_COMMAND);
  const file = [game, kitDir, dirname(kitDir)].map((b) => join(b, e.file)).find((p) => existsSync(p)) ?? join(game, e.file);
  const pattern = `^${reEsc(e.name.trim())}$`;
  const argv = String(template).trim().split(/\s+/).map((w) => w.replaceAll("{game}", game).replaceAll("{file}", file).replaceAll("{name}", e.name).replaceAll("{pattern}", pattern));
  // Run from inside a test runner (as Kitflow's own tests do), node --test would report to that runner instead of
  // printing TAP: the test gets an environment of its own.
  const { NODE_TEST_CONTEXT: _ctx, ...env } = process.env;
  const tool = template === VITEST_COMMAND ? { name: "vitest", installed: hasModule(game, "vitest") } : undefined;
  return { bin: argv[0], args: argv.slice(1), file, game, func: e.name, ambiguous: [], env, tool };
}

const runs = (bin) => spawnSync(bin, ["--version"], { encoding: "utf8", shell: process.platform === "win32" }).status === 0;

export const runner = {
  label: "Node",
  matches: (e) => e.kind === "test" && /\.[cm]?[jt]sx?$/.test(e.file),
  command: threeCommand,
  available: runs,
  // node --test and vitest -t both exit 0 when the name matched nothing, so a pass needs the test itself reported
  // as passed: TAP's "ok N - <name>" or Vitest's "✓ ... <name>".
  crashed: (said, e) => {
    const name = reEsc(e.name.trim());
    return new RegExp(`^\\s*ok \\d+ - ${name}\\s*$|✓.*\\b${name}\\b`, "m").test(said) ? false : "no test with that name passed";
  },
};
