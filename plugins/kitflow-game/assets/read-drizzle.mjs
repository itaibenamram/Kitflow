// Kitflow Drizzle reader: asks the project's own drizzle-kit to print today's schema as SQL ("drizzle-kit export"),
// and hands that to read-sql.mjs. It loads the project's schema files, as drizzle-kit always does, and contacts no
// database. It needs the project's packages installed, and works the same on Drizzle 0.31 and 1.0.
//
//   readDrizzle(kitDir, "drizzle.config.ts")   the config's path from the project's root
//   returns { from, tables, missed }: from is what the build watches, the schema's TypeScript files and what they import
//
// Every table points to its line in the TypeScript file. A comment above it names its story, "// story: check-out
// (J4.3)", and a comment at the end of a column's line is the column's note.
// Copied from the plugin, don't edit.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { sources } from "./model.mjs";
import { readSql, storyIn } from "./read-sql.mjs";

const TS = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs"];
const slash = (p) => p.replaceAll("\\", "/");
const isFile = (f) => existsSync(f) && statSync(f).isFile();
// Text with its comments blanked out, so that a line kept as a comment is never read as code.
const bare = (text) => text.replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (all, str) => str ?? all.replace(/[^\n]/g, " "));

// The folder drizzle-kit is run from: the nearest one, from the config up, with a package.json.
function home(root, config) {
  for (let d = dirname(join(root, config)); ; d = dirname(d)) {
    if (existsSync(join(d, "package.json"))) return d;
    if (d === root || d === dirname(d)) return root;
  }
}
function kitOf(root, from) {
  for (let d = from; ; d = dirname(d)) {
    const at = join(d, "node_modules/drizzle-kit");
    if (existsSync(join(at, "package.json"))) {
      const { bin } = JSON.parse(readFileSync(join(at, "package.json"), "utf8"));
      return join(at, typeof bin === "string" ? bin : bin["drizzle-kit"]);
    }
    if (d === root || d === dirname(d)) return null;
  }
}

// What to watch: the config, the files or folders its schema line names, and the files those import from the project.
// A schema line that isn't written out as text: every script beside the config is watched, which only means reading
// a little more often.
function watched(kitDir, root, cwd, config) {
  const rel = (f) => slash(relative(root, f)) || ".";
  const said = bare(readFileSync(join(root, config), "utf8")).match(/\bschema\s*:\s*(\[[^\]]*\]|"[^"]+"|'[^']+'|`[^`$]+`)/)?.[1];
  const paths = [...(said ?? "").matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
  if (!paths.length) return [[config], [rel(cwd), ...TS]];
  const from = paths.map((p) => {
    const parts = slash(p).split("/"), star = parts.findIndex((x) => /[*?{[(!]/.test(x));
    return [rel(join(cwd, star < 0 ? p : parts.slice(0, star).join("/") || ".")), ...TS];
  });
  const have = () => new Map(from.flatMap(([dir, ...ends]) => sources(kitDir, dir, ...ends)).map((f) => [f.file, f.text]));
  const seen = new Set();
  for (let queue = [...have()]; queue.length;) {
    const [file, text] = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of bare(text).matchAll(/\b(?:from|import|require\()\s*["'](\.[^"']*)["']/g)) {
      const base = join(root, dirname(file), m[1]);
      const hit = [base, ...TS.map((e) => base.replace(/\.[cm]?jsx?$/, "") + e), ...TS.map((e) => join(base, `index${e}`))].find(isFile);
      if (hit && !seen.has(rel(hit)) && !have().has(rel(hit))) { from.push([rel(hit)]); queue.push([rel(hit), readFileSync(hit, "utf8")]); }
    }
  }
  return [[config], ...from];
}

const snake = (s) => s.replace(/([a-z\d])([A-Z])/g, "$1_$2").toLowerCase();

// Where the TypeScript makes a table, and what its comments say. The SQL has the names; the code may add a prefix.
function place(t, files) {
  const name = t.name.slice(t.name.lastIndexOf(".") + 1);
  const calls = files.flatMap(({ file, text }) => [...bare(text).matchAll(/(?:\btable|Table|\b[a-z]\w*)\(\s*["'`]([\w$-]+)["'`]\s*,\s*(?=\{|\(|\w+\s*=>)/g)].map((m) => ({ file, text, index: m.index, said: m[1] })));
  const hit = calls.find((c) => c.said === name) ?? calls.find((c) => name.endsWith(`_${c.said}`));
  if (!hit) return;
  const { file, text, index } = hit;
  const lines = text.split("\n"), line = text.slice(0, index).split("\n").length;
  // The statement may start a line or two higher: export const orders =⏎ pgTable("orders", …
  let top = line - 1;
  while (top > 0 && !/^\s*(?:export|const|let|var)\b/.test(lines[top]) && lines[top - 1].trim() && line - top < 4) top--;
  const above = [];
  for (let i = top - 1; i >= 0 && /^\s*(?:\/\/|\/?\*)/.test(lines[i]); i--) above.unshift(lines[i].replace(/^\s*(?:\/\/+|\/?\*+\/?)\s?|\s*\*\/\s*$/g, ""));
  const from = storyIn(above.join(" "));
  t.at = `${file}:${top + 1}`;
  t.by = [{ story: from?.story ?? null, check: from?.check ?? "", did: "created", columns: [], at: t.at }];
  let depth = 0, end = index;
  const code = bare(text);
  for (; end < code.length; end++) { if ("({[".includes(code[end])) depth++; if (")}]".includes(code[end]) && !--depth) break; }
  for (const l of text.slice(index, end).split("\n")) {
    const m = l.match(/^\s*["']?([\w$]+)["']?\s*:(.*?)\/\/\s*(.+?)\s*$/);
    if (!m || /["'`][^"'`]*$/.test(m[2].replace(/(["'`])[^"'`]*\1/g, ""))) continue;
    const real = m[2].match(/^\s*(?:\w+\.)?\w+\(\s*["'`]([^"'`]+)["'`]/)?.[1];
    const c = t.columns.find((x) => [real, m[1], snake(m[1])].includes(x.name));
    if (c && !c.note) c.note = m[3];
  }
}

export function readDrizzle(kitDir, config, opts = {}) {
  const root = join(kitDir, "..");
  if (!isFile(join(root, config))) throw new Error(`there is no ${config}`);
  const cwd = home(root, config), bin = kitOf(root, cwd);
  const from = watched(kitDir, root, cwd, config);
  if (!bin) throw Object.assign(new Error("drizzle-kit isn't installed here; install the project's packages, then build again"), { missing: true });
  // A config that insists on an address gets one that leads nowhere; printing never uses it.
  const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL || "postgres://nobody@localhost:1/none", NO_COLOR: "1" };
  const r = spawnSync(process.execPath, [bin, "export", `--config=${slash(relative(cwd, join(root, config)))}`], { cwd, env, encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26 });
  const clean = (s) => (s ?? "").replace(/\x1b\[[\d;]*m/g, "").split("\n").map((l) => l.trimEnd()).filter(Boolean);
  const out = clean(r.stdout), start = out.findIndex((l) => /^\s*(?:create|alter|--)/i.test(l));
  // 0.31 ends well even when the schema can't be loaded, so only printed tables count as a read.
  if (r.status !== 0 || !out.some((l) => /^\s*create\s+table\b/i.test(l))) {
    const all = [...clean(r.stderr), ...out];
    const where = all.map((l) => l.match(/\(?((?:\/|[A-Za-z]:\\)[^():]*?):(\d+):\d+\)?$/)).find((m) => m && !/node_modules/.test(m[1]) && !slash(relative(root, m[1])).startsWith(".."));
    const why = r.error?.code === "ETIMEDOUT" ? "it ran for more than a minute" : all.find((l) => /^\s*\[?\w*Error\b/.test(l))?.trim().replace(/^\[?Error:?\s+/, "") ?? all.at(-1) ?? "it printed no table";
    throw new Error(`drizzle-kit export: ${why}${where ? ` (${slash(relative(root, where[1]))}:${where[2]})` : ""}`);
  }
  const read = readSql([{ file: config, text: out.slice(start).join("\n") }], opts);
  const files = from.flatMap(([dir, ...ends]) => sources(kitDir, dir, ...ends));
  for (const t of read.tables) { t.at = ""; t.by = []; place(t, files); }
  return { from, ...read, missed: read.missed.map((m) => ({ ...m, at: `${config}, printed line ${m.at.split(":").at(-1)}` })) };
}
