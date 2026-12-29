#!/usr/bin/env node
// Sets one version on all six plugin manifests and KITFLOW_VERSION, lists the released scripts, syncs core/, and
// rebuilds this repo's kits.
//   node scripts/release.mjs 0.15.0
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { releasedContent } from "./releases.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v ?? "")) { console.error("usage: node scripts/release.mjs <major.minor.patch>"); process.exit(1); }
// The storybooks show dates and shipped states read from git: rebuilt in a shallow clone they lose them, and CI fails.
if (spawnSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: root, encoding: "utf8" }).stdout?.trim() === "true") { console.error("this clone is shallow, so the storybooks would lose their dates; run git fetch --unshallow first"); process.exit(1); }
const market = JSON.parse(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"));
const swap = (file, re, to) => { const p = join(root, file); writeFileSync(p, readFileSync(p, "utf8").replace(re, to)); };
for (const p of market.plugins) for (const m of [".claude-plugin", ".codex-plugin", ".cursor-plugin"]) swap(join(p.source, m, "plugin.json"), /"version": "[^"]+"/, `"version": "${v}"`);
swap("core/assets/storybook.mjs", /export const KITFLOW_VERSION = "[^"]+"/, `export const KITFLOW_VERSION = "${v}"`);
const run = (script) => {
  const r = spawnSync(process.execPath, [join(root, script)], { stdio: "inherit" });
  if (r.status !== 0) { console.error(`${script} failed, so Kitflow ${v} is not ready`); process.exit(1); }
};
writeFileSync(join(root, "core/assets/releases.json"), `${JSON.stringify(releasedContent(), null, 0).replaceAll(",", ",\n")}\n`);
run("scripts/sync-core.mjs");
for (const k of ["kit/build.mjs", "examples/relay/build.mjs", "examples/game-inventory/kit/build.mjs", "examples/three-inventory/kit/build.mjs"]) run(k);
run("scripts/sync-core.mjs"); // the examples' markdown, as their builds just wrote it
console.log(`Kitflow ${v}`);
