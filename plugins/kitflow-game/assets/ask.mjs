#!/usr/bin/env node
// Kitflow, asked from a terminal: node kit/ask.mjs <verb> <name>. For an agent that needs one answer and not a page.
// It only reads the kit's own files, when asked, with the functions the build uses; it writes nothing and keeps no
// index. Each verb belongs to the file that knows the answer (its `verbs`); this one only sends it there and prints.
//   --all    every line, when an answer is longer than about 60
//   --json   the same answer for a tool
// Exit code: 0 with an answer, 1 without one (an unknown name lists the closest ones).
// Copied from the plugin, don't edit.
import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { adapterErrors, loadAdapters } from "./adapters.mjs";
import { readPages } from "./pages.mjs";
import { storybookData, storyIndex } from "./storybook.mjs";
import { verbs as parts } from "./parts.mjs";
import { verbs as screens } from "./screens.mjs";
import { verbs as search } from "./search.mjs";
import { verbs as decisions } from "./decisions.mjs";
import { verbs as model } from "./model.mjs";
import { verbs as look } from "./look.mjs";
import { verbs as work } from "./work.mjs";
import { verbs as play } from "./play.mjs";

const VERBS = { ...work, ...play, ...search, ...decisions, ...parts, ...screens, ...look, ...model };
const LINES = 60;
const kitDir = dirname(fileURLToPath(import.meta.url));
// The kit may sit in any folder, so a command in an answer names it as the person asking would.
const at = relative(process.cwd(), kitDir).replace(/\\/g, "/") || ".";
const script = (file) => { const path = at === "." ? file : `${at}/${file}`; return /\s/.test(path) ? `"${path}"` : path; };
const here = (line) => (typeof line === "string" ? line.replace(/\bnode kit\/([\w-]+\.mjs)/g, (_, file) => `node ${script(file)}`) : line);

const flags = {};
const words = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--all" || argv[i] === "--json") flags[argv[i].slice(2)] = true;
  else if (argv[i] === "--kind") flags.kind = argv[++i] ?? "";
  else if (argv[i].startsWith("--kind=")) flags.kind = argv[i].slice(7);
  else if (/^--(?!help$)/.test(argv[i])) stop(`unknown option ${argv[i]}. Options: --all, --json, --kind`);
  else words.push(argv[i]);
}
const help = () => ["node kit/ask.mjs <verb> <name> [--all] [--json]", "", ...Object.values(VERBS).flatMap((v) => [`  ${v.use}`, `      ${v.does}`])].join("\n");
const [name, ...args] = words;
if (!name || name === "help" || name === "--help") { console.log(here(help())); process.exit(name ? 0 : 1); }
if (!Object.hasOwn(VERBS, name)) stop(`No verb "${name}".\n\n${help()}`);

await loadAdapters(kitDir);
const pages = readPages(kitDir);
const index = storyIndex(kitDir, pages);
if (adapterErrors(kitDir).length) stop(adapterErrors(kitDir).join("\n"));
const out = VERBS[name].run(args, { data: storybookData(index), index, pages, kitDir, at, flags });
for (const k of ["answer", "after", "next"]) out[k] = here(out[k]);
if (flags.json) console.log(JSON.stringify(Array.isArray(out.json) ? out.json : { answer: out.answer, ...(out.json ?? { error: out.answer }), ...(out.next ? { next: out.next } : {}) }, null, 2));
else {
  const rows = out.rows ?? [];
  let shown = 0, used = 1;
  while (shown < rows.length && (flags.all || used + rows[shown].length <= LINES)) used += rows[shown++].length;
  const lines = [out.answer];
  if (rows.length) lines.push("", ...rows.slice(0, shown).flat());
  if (shown < rows.length) lines.push("", `${rows.length - shown} more: add --all`);
  if (out.after) lines.push("", out.after);
  if (out.next) lines.push("", `Next: ${out.next}`);
  console.log(lines.join("\n"));
}
process.exitCode = out.ok ? 0 : 1;

function stop(message) {
  console.error(here(message));
  process.exit(1);
}
