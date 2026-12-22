#!/usr/bin/env node
// Sets one version on all six plugin manifests and KITFLOW_VERSION, syncs core/, and rebuilds this repo's kits.
//   node scripts/release.mjs 0.15.0
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v ?? "")) { console.error("usage: node scripts/release.mjs <major.minor.patch>"); process.exit(1); }
const market = JSON.parse(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"));
const swap = (file, re, to) => { const p = join(root, file); writeFileSync(p, readFileSync(p, "utf8").replace(re, to)); };
for (const p of market.plugins) for (const m of [".claude-plugin", ".codex-plugin", ".cursor-plugin"]) swap(join(p.source, m, "plugin.json"), /"version": "[^"]+"/, `"version": "${v}"`);
swap("core/assets/storybook.mjs", /export const KITFLOW_VERSION = "[^"]+"/, `export const KITFLOW_VERSION = "${v}"`);
const run = (...a) => spawnSync(process.execPath, a.map((x) => join(root, x)), { stdio: "inherit" });
run("scripts/sync-core.mjs");
for (const k of ["kit/build.mjs", "examples/relay/build.mjs", "examples/game-inventory/kit/build.mjs", "examples/three-inventory/kit/build.mjs"]) run(k);
console.log(`Kitflow ${v}`);
