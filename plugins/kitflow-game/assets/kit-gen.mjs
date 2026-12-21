#!/usr/bin/env node
// Writes a game's kit from kit/kit.brief.md, with the generator of the brief's engine (engines/<engine>/gen.mjs).
//   node <plugin>/assets/kit-gen.mjs <kit dir>                 the kit's theme and tokens (always, from the brief),
//                                                               and the kit scene and part files when missing
//   node <plugin>/assets/kit-gen.mjs <kit dir> --version 1.1   update mode: the kit's version
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEngine } from "./engine.mjs";

export async function generate(kitDir, opts = {}) {
  const gen = await loadEngine(kitDir, undefined, "gen.mjs");
  return gen.generate(kitDir, opts);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const kit = process.argv[2] ?? "kit";
  const i = process.argv.indexOf("--version");
  const r = await generate(kit, { version: i > 0 ? process.argv[i + 1] : undefined });
  console.log(`kit ${r.version}: wrote ${r.wrote.join(", ")} in ${r.dir}`);
}
