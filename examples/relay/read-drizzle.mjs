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
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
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
// An installed package's folder, found as Node finds it: a monorepo often keeps its packages above the project.
function installed(name, from) {
  for (let d = from; ; d = dirname(d)) {
    const at = join(d, "node_modules", name);
    if (existsSync(join(at, "package.json"))) return at;
    if (d === dirname(d)) return null;
  }
}
function kitOf(from) {
  const at = installed("drizzle-kit", from);
  if (!at) return null;
  const { bin } = JSON.parse(readFileSync(join(at, "package.json"), "utf8"));
  return join(at, typeof bin === "string" ? bin : bin["drizzle-kit"]);
}

// The value of a key of the config itself, not of one inside it (migrations has a schema too).
function setting(config, key) {
  for (const m of config.matchAll(new RegExp(`\\b${key}\\s*:\\s*(\\[[^\\]]*\\]|"[^"]+"|'[^']+'|\`[^\`$]+\`)`, "g"))) {
    let depth = 0;
    for (const ch of config.slice(0, m.index).replace(/(["'`])[^"'`\n]*\1/g, "")) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    if (depth === 1) return m[1];
  }
}

// The short names a tsconfig gives to folders ("@/*"): a name to the paths it may stand for.
function shortNames(root, cwd) {
  for (let d = cwd; ; d = dirname(d)) {
    for (const f of ["tsconfig.json", "jsconfig.json"]) {
      try {
        const { baseUrl, paths = {} } = JSON.parse(bare(readFileSync(join(d, f), "utf8")).replace(/,(\s*[}\]])/g, "$1")).compilerOptions ?? {};
        return (name) => [...Object.entries(paths).flatMap(([k, to]) => {
          const [head, tail] = k.split("*");
          if (tail === undefined ? name !== k : !name.startsWith(head) || !name.endsWith(tail)) return [];
          return to.map((x) => join(d, baseUrl ?? ".", x.replace("*", tail === undefined ? "" : name.slice(head.length, name.length - tail.length))));
        }), ...(baseUrl ? [join(d, baseUrl, name)] : [])];
      } catch { /* none here, or one this can't read: such an import then watches every script */ }
    }
    if (d === root || d === dirname(d)) return () => [];
  }
}

// What to watch: the config, the files or folders its schema line names, and the files those import from the project.
// A schema line that isn't written out as text, or an import that can't be followed: every script of the project is
// watched, which only means reading a little more often.
function watched(kitDir, root, cwd, config) {
  const rel = (f) => slash(relative(root, f)) || ".";
  const said = setting(bare(readFileSync(join(root, config), "utf8")), "schema");
  const paths = [...(said ?? "").matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
  const all = [[config], [".", ...TS]];
  const from = paths.map((p) => {
    const parts = slash(p).split("/"), star = parts.findIndex((x) => /[*?{[(!]/.test(x));
    return [rel(join(cwd, star < 0 ? p : parts.slice(0, star).join("/") || ".")), ...TS];
  });
  if (!from.length || from.some(([at]) => !existsSync(join(root, at)))) return all;
  const names = shortNames(root, cwd), done = new Set();
  const queue = from.flatMap(([dir, ...ends]) => sources(kitDir, dir, ...ends)), known = new Set(queue.map((f) => f.file));
  while (queue.length) {
    const { file, text } = queue.pop();
    for (const [, name] of bare(text).matchAll(/\b(?:from|import|import\s*\(|require\s*\()\s*["']([^"']+)["']/g)) {
      const near = name.startsWith("."), dir = join(root, dirname(file));
      if (!near && (isBuiltin(name) || done.has(name))) continue;
      const hit = (near ? [join(dir, name)] : names(name)).flatMap((base) => [base, ...TS.map((e) => base.replace(/\.[cm]?jsx?$/, "") + e), ...TS.map((e) => join(base, `index${e}`))]).find(isFile);
      if (hit) {
        const at = rel(hit);
        if (known.has(at)) continue;
        known.add(at); from.push([at]); queue.push({ file: at, text: readFileSync(hit, "utf8") });
      } else if (!near) {
        done.add(name);
        const own = installed(name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/"), dir);
        if (!own) return all;
        // A package of the same repository is linked, not copied: its scripts are the project's own.
        const at = rel(realpathSync(own));
        if (!at.includes("node_modules")) from.push([at, ...TS]);
      }
    }
  }
  return [[config], ...from];
}

const snake = (s) => s.replace(/([a-z\d])([A-Z])/g, "$1_$2").toLowerCase();

// Where the TypeScript makes a table, and what its comments say. The SQL has the names; the code may add a prefix.
function callsIn(files) {
  const code = files.map(({ file, text }) => ({ file, text, code: bare(text) }));
  const schemas = new Map(code.flatMap((f) => [...f.code.matchAll(/\b(\w+)\s*=\s*\w*[sS]chema\(\s*["'`]([^"'`]+)["'`]/g)].map((m) => [m[1], m[2]])));
  return code.flatMap(({ file, text, code }) => [...code.matchAll(/(?:\b(\w+)\s*\.\s*)?\b([a-zA-Z]\w*)\(\s*["'`]([\w$-]+)["'`]\s*,\s*(?=\{|\(|\w+\s*=>)/g)].map((m) => ({ file, text, index: m.index, schema: schemas.get(m[1]) ?? "", table: /table$/i.test(m[2]), said: m[3] })));
}
// The one call that made it: a table call before any other, then the one in its schema. Two that fit: no guess.
function place(t, calls) {
  const cut = t.name.lastIndexOf("."), name = t.name.slice(cut + 1), schema = t.name.slice(0, Math.max(cut, 0));
  let fit = calls.filter((c) => c.said === name);
  if (!fit.length) fit = calls.filter((c) => name.endsWith(`_${c.said}`));
  for (const better of [(c) => c.table, (c) => c.schema === schema]) if (fit.length > 1 && fit.some(better)) fit = fit.filter(better);
  if (fit.length !== 1) return;
  const [hit] = fit;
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
  const cwd = home(root, config), bin = kitOf(cwd);
  const from = watched(kitDir, root, cwd, config);
  if (!bin) throw Object.assign(new Error("drizzle-kit isn't installed here; install the project's packages, then build again"), { missing: true });
  // A config that insists on an address gets one that leads nowhere; printing never uses it.
  const said = bare(readFileSync(join(root, config), "utf8")), env = { ...process.env, NO_COLOR: "1" };
  for (const name of ["DATABASE_URL", ...[...said.matchAll(/\benv\.(\w*(?:URL|URI|DSN)\w*)/g)].map((m) => m[1])]) env[name] ||= "postgres://nobody@localhost:1/none";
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
  const read = readSql([{ file: config, text: out.slice(start).join("\n") }], { mysql: /mysql|singlestore/.test(setting(said, "dialect") ?? ""), ...opts });
  const calls = callsIn(from.flatMap(([dir, ...ends]) => sources(kitDir, dir, ...ends)));
  for (const t of read.tables) { t.at = ""; t.by = []; place(t, calls); }
  return { from, ...read, missed: read.missed.map((m) => ({ ...m, at: `${config}, printed line ${m.at.split(":").at(-1)}` })) };
}
