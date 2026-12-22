#!/usr/bin/env node
// Copies the shared core into each plugin, and the build scripts into the kits this repo builds.
// core/ is the only place to edit these files: every copy is overwritten here.
//   node scripts/sync-core.mjs           write the copies
//   node scripts/sync-core.mjs --check   list copies that differ from core/ and exit 1 (the tests run this)
// Why copies and not links: Claude Code copies each plugin into its cache and drops anything outside the plugin's
// folder, and Cursor and Codex load a plugin folder as it is, so each plugin must carry the core inside it.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PLUGINS = ["kitflow", "kitflow-game"];
// The build scripts a kit folder carries, so `node kit/build.mjs` runs without the plugin.
export const KIT_SCRIPTS = ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs"];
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

function files(dir) {
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
}

export function copies() {
  const out = [];
  for (const p of PLUGINS) for (const part of ["assets", "skills", "references", "hooks", "agents"]) {
    for (const f of files(join(root, "core", part))) out.push([f, join(root, "plugins", p, part, relative(join(root, "core", part), f))]);
  }
  for (const k of KITS) for (const f of KIT_SCRIPTS) out.push([join(root, "core/assets", f), join(root, k, f)]);
  for (const { dir, engine } of GAME_KITS) {
    for (const f of GAME_KIT_SCRIPTS) out.push([join(root, "plugins/kitflow-game/assets", f), join(root, dir, f)]);
    for (const f of engineKitFiles(engine)) out.push([join(engines, engine, f), join(root, dir, "engines", engine, f)]);
  }
  return out;
}

export function stale() {
  const css = GAME_KITS.map((k) => join(root, k.dir, "kit.css")).filter((to) => !existsSync(to) || !gameKitCss().equals(readFileSync(to)));
  return [...copies().filter(([from, to]) => !existsSync(to) || !readFileSync(from).equals(readFileSync(to))).map(([, to]) => to), ...css].map((to) => relative(root, to));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes("--check")) {
    const bad = stale();
    for (const f of bad) console.log(`${f} differs from core/; run node scripts/sync-core.mjs`);
    process.exit(bad.length ? 1 : 0);
  }
  for (const [from, to] of copies()) { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to); }
  for (const k of GAME_KITS) writeFileSync(join(root, k.dir, "kit.css"), gameKitCss());
  console.log(`synced ${copies().length} file(s) from core/`);
}
