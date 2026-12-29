#!/usr/bin/env node
// Copies the shared core into each plugin, and the build scripts into the kits this repo builds.
// core/ is the only place to edit these files: every copy is overwritten here.
// It also copies the sources of the worked examples (examples/) into the plugin whose skills point at them.
//   node scripts/sync-core.mjs           write the copies
//   node scripts/sync-core.mjs --check   list copies that differ from core/ and exit 1 (the tests run this)
// Why copies and not links: Claude Code copies each plugin into its cache and drops anything outside the plugin's
// folder, and Cursor and Codex load a plugin folder as it is, so each plugin must carry the core inside it.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGINS = ["kitflow", "kitflow-game"];
// The build scripts a kit folder carries, so `node kit/build.mjs` runs without the plugin.
export const KIT_SCRIPTS = ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"];
const KITS = ["kit", "examples/relay", "examples/game-inventory/kit", "examples/three-inventory/kit"];
// A game kit's page look is the shared base plus the game plugin's additions, joined into kit/kit.css.
const GAME_KITS = [{ dir: "examples/game-inventory/kit", engine: "godot" }, { dir: "examples/three-inventory/kit", engine: "three" }];
// The game plugin's own kit scripts, which a game kit carries next to the core ones.
export const GAME_KIT_SCRIPTS = ["kit-render.mjs", "capture.mjs", "drift.mjs", "engine.mjs"];
// And its engine's adapter, in kit/engines/<engine>/: every .mjs but the generator and the repo scan, which only
// run from the plugin.
const engines = join(root, "plugins/kitflow-game/assets/engines");
export const engineKitFiles = (engine) => readdirSync(join(engines, engine)).filter((n) => n.endsWith(".mjs") && !["gen.mjs", "scan.mjs"].includes(n)).sort();
export const gameKitCss = () => Buffer.concat([readFileSync(join(root, "core/assets/kit.base.css")), readFileSync(join(root, "plugins/kitflow-game/assets/game.css"))]);

// The worked examples each plugin carries: what an agent reads (briefs, sources, stories), not the built pages.
const EXAMPLES = {
  kitflow: ["relay/kit.brief.md", "relay/STYLE.md", "relay/kit.css", "relay/app", "relay/src", "relay/stories"],
  "kitflow-game": ["game-inventory", "three-inventory"].flatMap((g) => ["kit/kit.brief.md", "kit/STYLE.md", "kit/src", "kit/stories", "kit/shots/manifest.json", "game/ui/kit"].map((f) => `${g}/${f}`)),
};

function files(dir) {
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
}

export function copies() {
  const out = [];
  for (const p of PLUGINS) for (const part of ["assets", "skills", "references", "hooks", "agents"]) {
    for (const f of files(join(root, "core", part))) out.push([f, join(root, "plugins", p, part, relative(join(root, "core", part), f))]);
  }
  for (const p of PLUGINS) for (const part of EXAMPLES[p]) {
    const from = join(root, "examples", part);
    for (const f of statSync(from).isDirectory() ? files(from) : [from]) if (!/\.(uid|import)$/.test(f)) out.push([f, join(root, "plugins", p, relative(root, f))]);
  }
  for (const k of KITS) for (const f of KIT_SCRIPTS) out.push([join(root, "core/assets", f), join(root, k, f)]);
  for (const { dir, engine } of GAME_KITS) {
    for (const f of GAME_KIT_SCRIPTS) out.push([join(root, "plugins/kitflow-game/assets", f), join(root, dir, f)]);
    for (const f of engineKitFiles(engine)) out.push([join(engines, engine, f), join(root, dir, "engines", engine, f)]);
  }
  return out;
}

// The shared instructions name the web plugin's skills and agents (kitflow:verify). The game plugin has its own of
// each, and may be installed alone, so its copies name those (kitflow-game:verify).
const GAME = join(root, "plugins", "kitflow-game");
export function contentFor(from, to) {
  const body = readFileSync(from);
  if (!to.startsWith(GAME) || !from.startsWith(join(root, "core")) || !from.endsWith(".md")) return body;
  return Buffer.from(body.toString("utf8").replace(/(?<![-\w])kitflow:(?=[a-z])/g, "kitflow-game:"));
}

export function stale() {
  const css = GAME_KITS.map((k) => join(root, k.dir, "kit.css")).filter((to) => !existsSync(to) || !gameKitCss().equals(readFileSync(to)));
  // A copy of an example file that is gone from examples/.
  const wanted = new Set(copies().map(([, to]) => to));
  const extra = PLUGINS.map((p) => join(root, "plugins", p, "examples")).filter(existsSync).flatMap(files).filter((f) => !wanted.has(f));
  return [...copies().filter(([from, to]) => !existsSync(to) || !contentFor(from, to).equals(readFileSync(to))).map(([, to]) => to), ...css, ...extra].map((to) => relative(root, to));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = process.argv.slice(2).find((a) => a !== "--check");
  if (bad) { console.error(`unknown argument ${bad}; use --check, or nothing to write the copies`); process.exit(1); }
  if (process.argv.includes("--check")) {
    const bad = stale();
    for (const f of bad) console.log(`${f} is not what core/ or examples/ has; run node scripts/sync-core.mjs`);
    process.exit(bad.length ? 1 : 0);
  }
  for (const p of PLUGINS) rmSync(join(root, "plugins", p, "examples"), { recursive: true, force: true });
  for (const [from, to] of copies()) { mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, contentFor(from, to)); }
  for (const k of GAME_KITS) writeFileSync(join(root, k.dir, "kit.css"), gameKitCss());
  console.log(`synced ${copies().length} file(s) from core/ and examples/`);
}
