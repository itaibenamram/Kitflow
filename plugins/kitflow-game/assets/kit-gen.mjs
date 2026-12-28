#!/usr/bin/env node
// Writes a game's kit from kit/kit.brief.md, with the generator of the brief's engine (engines/<engine>/gen.mjs).
//   node <plugin>/assets/kit-gen.mjs <kit dir>                 the kit's theme and tokens (always, from the brief),
//                                                               and the kit scene and part files when missing
//   node <plugin>/assets/kit-gen.mjs <kit dir> --version 1.1   update mode: the kit's version
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEngine } from "./engine.mjs";
import { refuseUnknownOptions } from "./validate.mjs";

export async function generate(kitDir, opts = {}) {
  const gen = await loadEngine(kitDir, undefined, "gen.mjs");
  return gen.generate(kitDir, opts);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  refuseUnknownOptions(args, ["--version"]);
  const i = args.indexOf("--version");
  const version = i < 0 ? undefined : args.splice(i, 2)[1];
  if (i >= 0 && !/^\d+(\.\d+)*$/.test(version ?? "")) { console.log("ERROR --version needs a number, like --version 1.1"); process.exit(1); }
  const r = await generate(args[0] ?? "kit", { version });
  console.log(`kit ${r.version}: wrote ${r.wrote.join(", ")} in ${r.dir}`);
}
