// The game's engine adapter. Each engine Kitflow-game supports has a folder engines/<name>/ whose engine.mjs gives
// the kit page its parts, capture its frames, the drift audit its findings and verify its test runner. Nothing
// outside engines/ names an engine; kit.brief.md's engine: picks the folder. Copied into the kit folder with the
// engine's engine.mjs and drift.mjs, so node kit/build.mjs runs without the plugin.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { frontmatter, knownEngines } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// The adapter module of the kit's engine (engines/<engine>/<file>, engine.mjs unless asked for gen.mjs or scan.mjs).
export async function loadEngine(kitDir, brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}, file = "engine.mjs") {
  const name = String(brief.engine ?? "");
  const path = join(here, "engines", name, file);
  if (!/^[a-z][\w-]*$/.test(name) || !existsSync(path)) throw new Error(`kit.brief.md engine: "${name}" has no ${file} here; known engines: ${knownEngines().join(", ") || "none"}`);
  return import(pathToFileURL(path).href);
}
