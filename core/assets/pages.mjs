// Reads a kit's pages the way the build does: full screens and pieces drawn in, and each story's status taken from
// the record. build.mjs writes the pages from this; ask.mjs answers from it and writes nothing.
// Copied from the plugin, don't edit.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decisionWords, fillDecided } from "./decisions.mjs";
import { readParts, readScreens } from "./screens.mjs";
import { briefOnly, briefSource } from "./storybook.mjs";
import { settle } from "./story-page.mjs";
import { drawPage, meta, parseFlow, readProofs, storyState } from "./validate.mjs";

// The names of the pages in src/. A kit drawn by a game engine has no src/kit.html of its own to build.
export const srcPages = (kitDir) => readdirSync(join(kitDir, "src")).filter((n) => n.endsWith(".html") && !(n === "kit.html" && existsSync(join(kitDir, "kit-render.mjs")))).sort();

export function readPage(kitDir, name, { screens, kit, record, word = () => undefined, decisions = new Map() }) {
  const { html, uses, parts, brief } = drawPage(kitDir, name, { screens, kit });
  if (meta(html, "type") !== "flow") return { name, raw: html, uses };
  // Status words come from the record, whatever the page says: the brief for the story, checks.md for each check.
  // After approval the story's own status is worked out (validate.mjs storyState).
  const ids = brief ? [...new Set(parseFlow(html).steps.flatMap((s) => s.checks.map((c) => c.id)))] : [];
  const status = brief && storyState({ status: brief.status, prs: brief.prs, ids, ...record }).status;
  return { name, raw: settle(fillDecided(html, decisions), { status: status ?? undefined, version: brief?.version, word }), uses, parts };
}

// Every page storyIndex() reads, without building: the pages in src/, the stories that are only a brief, and an
// engine's kit page as it was last built.
export function readPages(kitDir) {
  if (!existsSync(join(kitDir, "src"))) return [];
  const kit = readParts(kitDir);
  const from = { kit, screens: readScreens(kitDir, kit), record: readProofs(kitDir), decisions: decisionWords(kitDir) };
  const pages = srcPages(kitDir).map((name) => readPage(kitDir, name, from));
  if (!pages.some((p) => p.name === "kit.html") && existsSync(join(kitDir, "kit.html"))) pages.push({ name: "kit.html", raw: readFileSync(join(kitDir, "kit.html"), "utf8") });
  return [...pages, ...briefOnly(kitDir).map((slug) => ({ name: `flow-${slug}.html`, raw: briefSource(kitDir, slug) }))];
}
