#!/usr/bin/env node
// What a game repo already says, read before the game interview asks anything.
//   node <plugin>/assets/scan.mjs [project dir]         the engine, its facts and the "From the repo" lines
//   node <plugin>/assets/scan.mjs [project dir] --json  the same as JSON
// Each engine adapter has a scan.mjs with detect(dir), scan(dir) and report(facts); the first engine whose
// detect() knows the folder scans it. Text only: no engine needs to be installed.
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { refuseUnknownOptions } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// The engines that can scan a repo, each as { name, ...its scan.mjs }.
export async function scanners() {
  const dir = join(here, "engines");
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(join(dir, n, "scan.mjs"))).sort() : [];
  return Promise.all(names.map(async (name) => ({ name, ...(await import(pathToFileURL(join(dir, name, "scan.mjs")).href)) })));
}

// The engine of the game in dir and what its scan found; engine is null when no adapter knows the folder.
export async function scanRepo(dir) {
  const all = await scanners();
  const found = all.find((s) => s.detect(dir));
  return found ? { engine: found.name, facts: found.scan(dir), report: found.report } : { engine: null, known: all.map((s) => s.name) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? ".";
  refuseUnknownOptions(process.argv.slice(2), ["--json"]);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) { console.log(`ERROR ${dir} is not a folder, so nothing was scanned`); process.exit(1); }
  const r = await scanRepo(dir);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r.engine ? { engine: r.engine, ...r.facts } : r, null, 2));
  else if (!r.engine) console.log(`no game engine Kitflow-game knows here (it knows: ${r.known.join(", ")})`);
  else {
    console.log(`engine: ${r.engine}`);
    for (const l of r.report(r.facts)) console.log(l);
  }
}
