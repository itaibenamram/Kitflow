// Kitflow data model: what the product knows, what drives what, and which story each table comes from.
//
//   kit/map/schema.json      the tables as the code has them, read by read-sql.mjs or read-drizzle.mjs as the schema: line in
//                            kit.brief.md says, or by the project's own kit/schema.mjs (references/schema-reader.md)
//   kit/src/model/<area>.md  the words an agent proposes once, and the tables a story plans before there is code
//   data-tables, data-col    on a story's steps and fields: what is behind a screen
//
// loadModel() joins the three with the stories, compares planned with built, and refuses a link that has no proof.
// model-page.mjs draws what it returns. Owns the verbs data, table and fields of ask.mjs.
// Nothing here connects to a database or reads the app's code. Copied from the plugin, don't edit.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseModel } from "./erd.mjs";
import { captionAt } from "./screens.mjs";
import { closest } from "./search.mjs";
import { readDrizzle } from "./read-drizzle.mjs";
import { readSql } from "./read-sql.mjs";
import { frontmatter, readBrief, readSchemaSetting, SETTLED, text } from "./validate.mjs";

export const AREAS_MAX = 12;
const SCHEMA = "map/schema.json", READER = "schema.mjs";
const WORDS = "src/model";
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
// order_items → Order items, cartLines → Cart lines
export const readable = (name) => String(name).replace(/\[\]$/, "").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_\-.]+/g, " ").trim().toLowerCase().replace(/^./, (c) => c.toUpperCase());

// ---- the reader's side ----

// The files a reader reads: every file in dir, and below it, whose name ends with one of the endings, in name order.
// dir is relative to the folder the kit is in. A file over 20 MB is data, not a schema, and stops the read.
const TOO_BIG = 20e6;
export function sources(kitDir, dir, ...endings) {
  const root = join(kitDir, "..");
  const been = new Set(); // a link to a folder above it would otherwise be walked round and round
  const walk = (at) => (!existsSync(at) || at === join(kitDir) ? [] : statSync(at).isFile() ? [at] : been.has(realpathSync(at)) || !been.add(realpathSync(at)) ? [] : readdirSync(at).sort().filter((n) => n !== "node_modules" && !n.startsWith(".")).flatMap((n) => walk(join(at, n))));
  return walk(join(root, dir)).filter((f) => !endings.length || endings.some((e) => f.toLowerCase().endsWith(e)))
    .map((f) => {
      if (statSync(f).size > TOO_BIG) throw new Error(`${relative(root, f)} is over 20 MB; read the folder that holds only the schema, not a copy of the data`);
      return f;
    })
    .map((f) => ({ file: relative(root, f).replaceAll("\\", "/"), text: textOf(readFileSync(f)) }));
}
// PowerShell writes UTF-16 when it saves what a command prints.
const textOf = (b) => (b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le") : b.toString("utf8")).replace(/^\uFEFF/, "");

const print = (files) => createHash("sha1").update(files.map((f) => `${f.file}\n${f.text.replace(/\r\n/g, "\n")}`).join("\n")).digest("hex").slice(0, 12);

// What reads the schema: the project's own kit/schema.mjs, or else the ready-made reader the schema: line asks for.
// { name, print } says what to call it and whether it changed, null when there is neither.
const mine = (n) => ({ file: n, text: readFileSync(join(dirname(fileURLToPath(import.meta.url)), n), "utf8") });
function readerOf(kitDir) {
  if (existsSync(join(kitDir, READER))) return { name: `kit/${READER}`, print: print([{ file: READER, text: readFileSync(join(kitDir, READER), "utf8") }]) };
  const set = readSchemaSetting(kitDir);
  if (!set || set.off || set.error) return null;
  return { ...set, name: "how the schema is read", print: print([{ file: `${set.kind}: ${set.path}`, text: "" }, mine("read-sql.mjs"), ...(set.kind === "drizzle" ? [mine("read-drizzle.mjs")] : [])]) };
}
const readSchema = (kitDir) => JSON.parse(readFileSync(join(kitDir, SCHEMA), "utf8"));

// What changed since kit/map/schema.json was written: the folders it was read from, and the reader itself.
function changedSince(kitDir, schema) {
  const dirs = (schema?.from ?? []).filter((f) => print(sources(kitDir, f.dir, ...f.endings)) !== f.print).map((f) => (f.dir === "." ? "the project's files" : f.dir));
  const own = readerOf(kitDir);
  return own && schema?.reader !== own.print ? [...dirs, own.name] : dirs;
}

// Writes kit/map/schema.json. from: [[dir, ...endings]] as given to sources(), so the build knows when they changed.
// The file is replaced in one move, and never by an empty one: a reader that suddenly finds nothing has lost its way.
export function writeSchema(kitDir, { from, areas = [], tables, links = [], missed = [] }, { quiet = false } = {}) {
  const seen = from.map(([dir, ...endings]) => ({ dir, endings, print: print(sources(kitDir, dir, ...endings)) }));
  const file = join(kitDir, SCHEMA), draft = `${file}.${process.pid}`;
  let had = 0;
  try { had = readSchema(kitDir).tables.length; } catch { /* the first read, or a file nobody can read */ }
  if (had && !tables.length) throw new Error(`no table found in ${seen.map((f) => f.dir).join(", ")}, where the last read found ${had}; if that is right, delete kit/${SCHEMA}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(draft, `${JSON.stringify({ from: seen, reader: readerOf(kitDir)?.print ?? "", areas, tables, links, missed }, null, 1)}\n`);
  renameSync(draft, file);
  const line = `${count(tables.length, "table")} read from ${seen.map((f) => (f.dir === "." ? "the project's files" : f.dir)).join(", ")}, written to kit/${SCHEMA}`;
  if (!quiet) console.log(line);
  return line;
}

// The build's first step: reads the schema when its files, or what reads them, changed since the last time. Returns
// what to print and what went wrong; after a failure the last good read stays as it was.
export function refreshSchema(kitDir) {
  const out = { lines: [], errors: [], warnings: [] };
  const reader = readerOf(kitDir);
  if (!reader) return { ...out, lines: suggest(kitDir) };
  let changed = [];
  const notRead = (missed) => (missed ?? []).map((m) => `${m.at}: not read: ${m.what}`);
  try { const last = readSchema(kitDir); changed = changedSince(kitDir, last); if (!changed.length) return { ...out, lines: notRead(last.missed) }; } catch { /* not read yet, or not readable: read it now */ }
  const again = changed.length ? [`${changed.join(", ")} changed, so the data model was read again:`] : [];
  const kept = () => (existsSync(join(kitDir, SCHEMA)) ? "still shows the last read" : "was not read");
  if (reader.kind) {
    try {
      const from = [reader.kind === "sql" && /\.sql$/i.test(reader.path) ? [reader.path] : [reader.path, ".sql"]];
      const got = reader.kind === "sql" ? { from, ...readSql(sources(kitDir, ...from[0])) } : readDrizzle(kitDir, reader.path);
      if (!got.tables.length) throw new Error(`no table found in ${reader.path}`);
      const line = writeSchema(kitDir, got, { quiet: true });
      out.lines.push(...again, line, ...notRead(got.missed));
    } catch (e) {
      // No packages in a clean checkout is no fault of the schema, as long as there is a read to show.
      (e.missing && kept().startsWith("still") ? out.warnings : out.errors).push(`the data model ${kept()}: ${e.message}`);
    }
    return out;
  }
  const r = spawnSync(process.execPath, [join(kitDir, READER)], { cwd: join(kitDir, ".."), encoding: "utf8", timeout: 60000 });
  for (const n of existsSync(join(kitDir, "map")) ? readdirSync(join(kitDir, "map")) : []) if (n === `schema.json.${r.pid}`) rmSync(join(kitDir, "map", n));
  const said = (s) => (s ?? "").split("\n").map((l) => l.trimEnd()).filter(Boolean);
  // Ended well and wrote nothing: what is there, if anything, is the last read.
  const stale = () => { try { return changedSince(kitDir, readSchema(kitDir)).length > 0; } catch { return true; } };
  if (r.status === 0 && stale()) out.errors.push(`kit/${READER} ran and wrote no new kit/${SCHEMA}, so the data model ${kept()}; it has to end with writeSchema()`);
  else if (r.status === 0) out.lines.push(...again, ...said(r.stdout), ...said(r.stderr));
  else {
    const all = said(r.stderr), why = r.error?.code === "ETIMEDOUT" ? "it ran for more than a minute" : all.find((l) => /^\S*Error\b/.test(l)) ?? all.at(-1) ?? `it ended with ${r.status ?? r.signal}`;
    out.errors.push(`kit/${READER} failed, so the data model ${kept()}: ${why.replace(/^Error: /, "")}. Run node kit/${READER} to see where`);
  }
  return out;
}

// A kit with neither a reader nor a schema: line, in a project that has a schema: the line to write, once a build.
function suggest(kitDir) {
  if (existsSync(join(kitDir, SCHEMA)) || readSchemaSetting(kitDir) || frontmatter(join(kitDir, "kit.brief.md"))?.engine !== undefined) return [];
  const root = join(kitDir, ".."), sql = [], configs = [];
  let left = 3000; // a big repository is looked at only so far
  const walk = (dir, depth) => {
    let names = [];
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const n of names) {
      if (left-- < 0) return;
      const at = join(dir, n.name);
      if (n.isDirectory()) { if (depth < 5 && !/^(\.|node_modules$|dist$|build$|vendor$|tests?$|fixtures$|examples$)/.test(n.name) && at !== kitDir) walk(at, depth + 1); }
      else if (/^drizzle\.config\.[cm]?[jt]s$/.test(n.name)) configs.push(at);
      else if (n.name.endsWith(".sql") && statSync(at).size < 5e6 && /\bcreate\s+table\b/i.test(readFileSync(at, "utf8"))) sql.push(at);
    }
  };
  walk(root, 0);
  const rel = (f) => relative(root, f).replaceAll("\\", "/");
  // The folder that holds every file found, or the one file.
  const parts = sql.map((f) => rel(f).split("/")), same = (i) => parts.every((x) => x.length > i + 1 && x[i] === parts[0][i]);
  let k = 0;
  while (parts.length > 1 && same(k)) k++;
  const line = configs.length === 1 ? `{ drizzle: ${rel(configs[0])} }` : !configs.length && parts.length ? `{ sql: ${(parts.length === 1 && parts[0].length === 1 ? parts[0] : parts.length === 1 ? parts[0].slice(0, -1) : parts[0].slice(0, k)).join("/") || "."} }` : "";
  if (configs.length > 1) return [`note  this project has ${configs.length} Drizzle configs (${configs.map(rel).join(", ")}): write the one that holds the schema in kit.brief.md, "schema: { drizzle: ${rel(configs[0])} }" ("schema: off" ends this note)`];
  return line ? [`note  this project has a schema: write "schema: ${line}" in kit.brief.md and the storybook shows its data model ("schema: off" ends this note)`] : [];
}

// ---- src/model/<area>.md ----

// A column on one line: name type [pk] [unique] [null | not null] [> table[.column]] [default x] ["Plain name"] [: rule]
export function parseColumn(line) {
  let rest = line.trim();
  const take = (re) => { const m = rest.match(re); if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`.trim(); return m; };
  const label = take(/"([^"]*)"/)?.[1] ?? "";
  const rule = take(/\s*:\s+(.+)$/)?.[1] ?? "";
  const ref = take(/\s>\s*([^\s,\"]+)/)?.[1] ?? "";
  const fallback = take(/\sdefault\s+('[^']*'|\S+)/i)?.[1] ?? "";
  const notNull = take(/\snot null\b/i);
  const canNull = !notNull && take(/\snull\b/i);
  const pk = take(/\s(?:pk|primary key)\b/i);
  const unique = take(/\sunique\b/i);
  const [name, ...type] = rest.split(/\s+/);
  return { name, type: type.join(" "), null: canNull ? true : notNull || pk ? false : null, key: pk ? "primary" : unique ? "unique" : "", ref, default: fallback, rule, label };
}

function parseArea(source, id, file) {
  const m = source.match(/^---\n([\s\S]*?)\n---\n?/);
  const head = Object.fromEntries((m?.[1] ?? "").split("\n").map((l) => l.match(/^(\w+)\s*:\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
  const area = { id, name: head.area || readable(id), about: head.about ?? "", icon: head.icon ?? "", color: Number(head.color) || 0 };
  const tables = [];
  let t = null, plan = null;
  const errors = [];
  const at = (m?.[0].split("\n").length ?? 1) - 1;
  source.slice(m?.[0].length ?? 0).split("\n").forEach((raw, i) => {
    const line = raw.trim(), where = `${file}:${at + i + 1}`;
    if (!line || line.startsWith("<!--")) return;
    const head2 = line.match(/^##\s+(\S+)(?:\s+·\s+(.+))?$/);
    if (head2) { t = { name: head2[1].replace(/`/g, ""), plain: head2[2]?.trim() ?? "", about: "", area: id, at: where, plans: [], labels: [], by: [], rules: [] }; plan = null; tables.push(t); return; }
    if (line.startsWith(t ? "#" : "##")) { errors.push(`${where}: "${line.slice(0, 40)}" is no table heading; write "## real_name · Plain name"`); return; }
    if (!t) { if (!line.startsWith("#")) errors.push(`${where}: "${line.slice(0, 40)}" stands before any table; a table starts with "## name · Plain name"`); return; }
    const say = line.match(/^(New in|Changed in|Driven by):\s*(.+)$/i);
    if (say && /^driven/i.test(say[1])) {
      for (const x of say[2].split(/,\s*(?![^(]*\))/)) { const d = x.match(/^(\S+?)(?:\s+\((.+)\))?$/); if (d) t.by.push({ table: d[1], how: d[2] ?? "" }); else errors.push(`${where}: write "Driven by: orders (hold), products (sell)"`); }
      return;
    }
    if (say) {
      const x = say[2].match(/^([\w-]+)(?:\s+\((\S+)\))?$/);
      if (!x) { errors.push(`${where}: write "${say[1]}: story-slug (CHECK-ID)"`); return; }
      plan = { story: x[1].replace(/^flow-/, ""), check: x[2] ?? "", did: /^new/i.test(say[1]) ? "created" : "changed", columns: [], rules: [], at: where };
      t.plans.push(plan);
      return;
    }
    // A table no story brings: one that comes with a move to another database, or that only the system writes.
    const own = line.match(/^Planned:\s*(.*)$/i);
    if (own) {
      if (!own[1]) errors.push(`${where}: say why it is planned, "Planned: comes with the move to Postgres"`);
      plan = { story: "", why: own[1].replace(/\.$/, ""), check: "", did: "created", columns: [], rules: [], at: where };
      t.plans.push(plan);
      return;
    }
    // A rule about the whole table: a key of several columns, or words no database holds ("only billing writes it").
    const rule = line.match(/^(?:[-*]\s+)?Rule:\s*(.*)$/i);
    if (rule) { if (rule[1]) (plan ?? t).rules.push({ text: rule[1].replace(/`/g, ""), at: where }); else errors.push(`${where}: write "Rule: unique (shop_id, slug)", or the rule in plain words`); return; }
    const col = line.match(/^[-*]\s+(.+)$/);
    if (col) { const c = parseColumn(col[1].replace(/`/g, "")); if (plan && !c.type) errors.push(`${where}: column ${t.name}.${c.name} has no type`); (plan ? plan.columns : t.labels).push({ ...c, at: where }); return; }
    t.about = `${t.about} ${line}`.trim();
  });
  return { area, tables, errors };
}

// Rules a database holds can be looked for in the code; the rest is kept as the words it is.
const KEYED = /^(?:unique|primary key|foreign key|check)\b/i;
const flat = (s) => s.toLowerCase().replace(/::[\w ]+/g, "").replace(/[()"`]/g, " ").replace(/\s*([,>=<])\s*/g, "$1").replace(/\s+/g, " ").trim();
const inBrackets = (s) => (s.match(/\(([^()]*)\)/)?.[1] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const ruleColumns = (text) => (/^(?:unique|primary key|foreign key)\b/i.test(text) ? inBrackets(text).filter((x) => /^[\w$]+$/.test(x)) : []);
function hasRule(t, text) {
  const want = flat(text), cols = inBrackets(text), one = cols.length === 1 && !/\bwhere\b/i.test(text) ? t.columns.find((c) => c.name === cols[0] && c.built) : null;
  if (t.rules.some((r) => flat(r) === want)) return true;
  if (/^foreign key/i.test(text)) return t.rules.some((r) => flat(r).startsWith(`${want} `)) || (!!one?.ref && flat(`foreign key (${one.name}) > ${one.ref.replace(/\.([^.]+)$/, " ($1)")}`).startsWith(want));
  if (/^check/i.test(text)) return t.columns.some((c) => c.rule && flat(`check ${c.rule}`) === want);
  return !!one && (one.key === "primary" || (one.key === "unique" && !/^primary/i.test(text)));
}

function readAreas(kitDir) {
  const dir = join(kitDir, WORDS);
  const files = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(".md")).sort() : [];
  return files.map((n) => parseArea(readFileSync(join(dir, n), "utf8").replace(/\r\n/g, "\n"), n.slice(0, -3), `${WORDS}/${n}`));
}

// ---- a story's fields ----

// Which columns a step shows and fills in, from its item under ## Screens in the brief:
//   Shows: order_items.quantity "You bought" 2, order_items.price "Each" "€48.00"
//   Fills in: return_items.quantity "How many come back" 1
export function briefFields(brief) {
  const part = (brief.split(/^## (?:Screens|Steps)[^\n]*$/m)[1] ?? "").split(/^## /m)[0];
  const steps = new Map();
  steps.bad = [];
  for (const item of part.split(/\n(?=\d+\.\s)/)) {
    const num = item.match(/^\s*(\d+)\.\s/)?.[1];
    if (!num) continue;
    const fields = [];
    for (const m of item.matchAll(/^\s+(?:[-*]\s+)?(Shows|Fills in):\s*(.+)$/gim)) {
      for (const one of m[2].split(/,\s+(?=`?(?!\d)[^\s,.`"]+(?:(?:\.[^\s,.`"]+)+`?(?:\s|$|,)|`?\s+"))/)) {
        const x = one.replace(/`/g, "").trim().match(/^((?!\d)[^\s,."]+(?:\.[^\s,."]+)*)\.([^\s,."]+)(?:\s+"([^"]*)")?(?:\s+(?:"([^"]*)"|(.+)))?$/);
        // A value in quotes is all a screen shows; a bare one stands after its label.
        if (x) fields.push({ table: x[1], column: x[2], label: x[3] ?? "", value: x[4] ?? x[5] ?? "", whole: x[4] !== undefined, fills: /^fills/i.test(m[1]) });
        else steps.bad.push({ num, words: one.trim() });
      }
    }
    if (fields.length) steps.set(num, fields);
  }
  return steps;
}

const STEP = /<section\b[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>/gi;
const attr = (open, name) => open.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
const list = (v = "") => unesc(v).split(",").map((x) => x.trim()).filter(Boolean);
export const splitColumn = (v) => { const k = v.lastIndexOf("."); return k < 1 ? [v, ""] : [v.slice(0, k), v.slice(k + 1)]; };
const FILLS = /\bclass="(?:[^"]*\s)?(?:field|input|select|textarea|switch|checkbox|radio)(?:\s[^"]*)?"|<(?:input|select|textarea)\b/i;

// The marked fields of one step, numbered in the order the screen reads: the same column has one number everywhere.
function markedFields(html, said) {
  const fields = [];
  for (const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\sdata-col="([^"]+)"[^>]*>/gi)) {
    const id = unesc(m[2]).trim();
    if (fields.some((f) => f.id === id)) continue;
    const [table, column] = splitColumn(id);
    const told = said?.find((f) => f.table === table && f.column === column);
    fields.push({ id, table, column, n: fields.length + 1, fills: told ? told.fills : FILLS.test(m[0]), label: told?.label ?? "" });
  }
  return fields;
}

// ---- which tables a story names ----

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Real names in a story's own words. A name with an underscore can't be anything else; a plain word such as "orders"
// counts only where it stands alone as code.
function namedIn(sourceHtml, brief, tables) {
  const all = `${unesc(sourceHtml)}\n${brief}`;
  const alone = new Set([...sourceHtml.matchAll(/<(?:code|span class="mono"|b class="mono")>([^<]+)</gi), ...brief.matchAll(/`([^`\n]+)`/g)].map((m) => unesc(m[1]).trim()));
  const words = new Set(all.match(/[\w]+(?:\[\])?/g));
  // `orders.total` names a table only when total is a column of it: orders.ts is a file.
  return [...tables.values()].filter(({ name: n, columns }) => {
    if (alone.has(n) || columns.some((c) => alone.has(`${n}.${c.name}`))) return true;
    if (!n.includes("_") && !n.endsWith("[]")) return false;
    return /^\w+(?:\[\])?$/.test(n) ? words.has(n) : new RegExp(`(?<![\\p{L}\\p{N}_.-])${reEsc(n)}(?![\\p{L}\\p{N}_-])`, "u").test(all);
  }).map((t) => t.name);
}

// ---- types ----

const ALIAS = { int: "integer", int4: "integer", int8: "bigint", int2: "smallint", serial: "integer", bigserial: "bigint", bool: "boolean", float8: "double precision", float4: "real", "character varying": "varchar", "timestamp with time zone": "timestamptz", "timestamp without time zone": "timestamp", decimal: "numeric" };
const sameType = (a, b) => { const n = (t) => { const [, w, size = ""] = String(t).toLowerCase().replace(/\s+/g, " ").match(/^([^(]*)(\(.*\))?/); return `${ALIAS[w.trim()] ?? w.trim()}${size.replace(/\s/g, "")}`; }; return n(a) === n(b); };

// ---- the model ----

// stories: [{ slug, num, title, name, status, raw, brief }], raw the page's source with its screens drawn in and
// brief the brief's text. checks and decisions: id → its words. Returns null for a kit with no schema and no plan.
export function loadModel(kitDir, stories, { said = () => "" } = {}) {
  const file = join(kitDir, SCHEMA);
  const areaFiles = readAreas(kitDir);
  const errors = areaFiles.flatMap((a) => a.errors), warnings = [];
  let schema = null;
  if (existsSync(file)) {
    try { schema = readSchema(kitDir); } catch (e) { errors.push(`${SCHEMA}: not readable JSON (${e.message}); run node kit/build.mjs`); }
  }
  if (!schema && !areaFiles.some((a) => a.tables.length)) return errors.length ? { empty: true, errors, warnings } : null;
  const bySlug = new Map(stories.map((s) => [s.slug, s]));
  const byNum = new Map(stories.filter((s) => s.num != null).map((s) => [String(s.num), s.slug]));
  const slugOf = (v) => { const k = String(v ?? "").replace(/^flow-/, ""); return bySlug.has(k) ? k : byNum.get(k) ?? null; };

  // Tables: the code's first, then what a story plans and the code doesn't have yet.
  const tables = new Map();
  const blank = (name, over) => ({ name, plain: "", about: "", area: "", at: "", sql: "", kind: "table", columns: [], rules: [], told: [], changes: [], ...over });
  for (const t of schema?.tables ?? []) {
    if (tables.has(t.name)) { errors.push(`${SCHEMA}: table ${t.name} is there twice; the reader should end with one`); continue; }
    tables.set(t.name, blank(t.name, { ...t, built: true, columns: (t.columns ?? []).map((c) => ({ key: "", ref: "", default: "", rule: "", note: "", label: "", null: null, ...c, type: c.type ?? "", built: true })), rules: t.rules ?? [], changes: [] }));
    for (const b of t.by ?? []) {
      const story = b.story == null || b.story === "" ? null : slugOf(b.story);
      if (b.story != null && b.story !== "" && !story) warnings.push(`${b.at || SCHEMA}: ${t.name} names story ${b.story}, which this kit doesn't have`);
      tables.get(t.name).changes.push({ story, did: b.did === "created" ? "created" : "changed", check: b.check ?? "", columns: b.columns ?? [], at: b.at ?? "" });
    }
  }
  const links = [];
  const addLink = (from, to, how, proof, column = "") => {
    if (from === to) return;
    const have = links.find((l) => l.from === from && l.to === to);
    if (have) { if (!have.proof.includes(proof)) have.proof.push(proof); have.how ||= how; if (column && !have.columns.includes(column)) have.columns.push(column); return; }
    links.push({ from, to, how, proof: [proof], columns: column ? [column] : [] });
  };

  for (const { tables: named } of areaFiles) for (const w of named) {
    const built = tables.has(w.name);
    if (!built && !w.plans.length) { warnings.push(`${w.at}: ${w.name} is neither planned nor built${near(w.name, [...tables.keys()])}`); continue; }
    if (!built) tables.set(w.name, blank(w.name, { built: false, at: w.at }));
    const t = tables.get(w.name);
    if (w.plain) t.plain = w.plain;
    if (w.about) t.about = w.about;
    t.area = w.area;
    for (const r of w.rules) t.told.push({ text: r.text });
    for (const l of w.labels) { const c = t.columns.find((x) => x.name === l.name); if (c) c.label = l.label || c.label; else if (built) warnings.push(`${l.at}: ${w.name} has no column ${l.name}`); }
    for (const p of w.plans) {
      const story = p.story && slugOf(p.story);
      if (p.story && !story) { errors.push(`${p.at}: no story ${p.story}${near(p.story, [...bySlug.keys()])}`); continue; }
      if (story) {
        const before = t.changes.find((c) => c.story === story);
        const change = before ?? { story, did: p.did, check: "", columns: [], at: "" };
        if (!before) t.changes.push(change);
        change.planned = true;
        change.did = p.did;
        change.check ||= p.check;
        if (p.did === "changed") for (const c of p.columns) if (!change.columns.includes(c.name)) change.columns.push(c.name);
      } else t.why = p.why;
      // Of two plans for one column the later one counts.
      const settledBuilt = built && (p.did === "created" || bySlug.get(story).status === "shipped");
      for (const c of p.columns) {
        const now = t.columns.find((x) => x.name === c.name);
        if (now?.built) Object.assign(now, { label: now.label || c.label, planned: c.type, plan: c, plannedBy: story });
        else {
          const col = { ...c, note: "", built: false, planned: c.type, plannedBy: story, ...(settledBuilt ? { differs: `planned ${c.type}, not built` } : {}) };
          if (now) t.columns[t.columns.indexOf(now)] = col; else t.columns.push(col);
        }
      }
      for (const r of p.rules) {
        const there = KEYED.test(r.text) ? hasRule(t, r.text) : null;
        for (const c of ruleColumns(r.text)) if (!t.columns.some((x) => x.name === c)) warnings.push(`${r.at}: ${w.name} has no column ${c}, which its rule names${near(c, t.columns.map((x) => x.name))}`);
        // One the code has is among the table's own rules already.
        if (!there) t.told.push({ text: r.text, ...(story ? { by: story } : {}), ...(there === false ? { planned: true } : {}), ...(there === false && settledBuilt ? { differs: "planned, not built" } : {}) });
      }
      // A table this story made: a column it has and the plan doesn't, unless another story brought it.
      if (p.did === "created" && built && p.columns.length) for (const c of t.columns) {
        if (c.built && !c.planned && !t.changes.some((x) => x.story !== story && x.columns.includes(c.name)) && !w.plans.some((x) => x !== p && x.columns.some((y) => y.name === c.name))) c.differs = "built, not planned";
      }
    }
    for (const d of w.by) {
      if (!tables.has(d.table) && !areaFiles.some((a) => a.tables.some((x) => x.name === d.table && x.plans.length))) { errors.push(`${w.at}: ${w.name} is driven by ${d.table}, which is neither planned nor built${near(d.table, [...tables.keys()])}`); continue; }
      addLink(d.table, w.name, d.how, `declared in ${w.at.replace(/:\d+$/, "")}`);
    }
  }

  // Planned beside built. Only what the plan says is held against the code, and a store with no keys isn't asked for one.
  const tableOf = (ref) => (tables.has(ref) ? ref : splitColumn(ref)[0]);
  const keys = (schema?.tables ?? []).some((t) => (t.columns ?? []).some((c) => c.ref));
  for (const t of tables.values()) for (const c of t.columns) {
    const p = c.plan;
    if (!p) continue;
    const plain = (v) => String(v).toLowerCase().replace(/^\((.*)\)$/, "$1").replace(/::[\w ]+$/, "").replace(/^'(.*)'$/, "$1");
    const off = [];
    if (!sameType(p.type, c.type)) off.push(`planned ${p.type}, built ${c.type || "with no type"}`);
    if (p.null !== null && c.null !== null && p.null !== c.null) off.push(p.null ? "planned null, built not null" : "planned not null, built null");
    if (p.key && p.key !== c.key) off.push(`planned ${p.key === "primary" ? "as the primary key" : "unique"}, built ${c.key === "primary" ? "as the primary key" : c.key || "without"}`);
    if (p.default && plain(p.default) !== plain(c.default)) off.push(`planned default ${p.default}, built ${c.default ? `default ${c.default}` : "with none"}`);
    if (p.ref && c.ref && tableOf(p.ref) !== tableOf(c.ref)) off.push(`planned to point to ${tableOf(p.ref)}, built to ${tableOf(c.ref)}`);
    if (p.ref && !c.ref) { c.plannedRef = p.ref; if (keys) off.push(`planned to point to ${tableOf(p.ref)}, built without a key`); }
    if (p.rule && !c.rule) c.plannedRule = p.rule;
    if (off.length) c.differs = off.join("; ");
    delete c.plan;
  }

  for (const t of tables.values()) for (const c of t.columns) {
    const ref = c.ref || c.plannedRef;
    if (!ref) continue;
    const to = tableOf(ref);
    if (!tables.has(to)) { (c.built ? warnings : errors).push(`${t.at}: ${t.name}.${c.name} points to ${ref}, which is neither planned nor built${near(to, [...tables.keys()])}`); continue; }
    c.refTable = to;
    addLink(to, t.name, "", c.built && c.ref ? "foreign key" : "planned foreign key", c.name);
  }
  for (const l of schema?.links ?? []) {
    const lost = [l.from, l.to].find((x) => !tables.has(x));
    if (lost) { errors.push(`${SCHEMA}: a link names ${lost}, which is not a table${near(lost, [...tables.keys()])}`); continue; }
    if (!String(l.why ?? "").trim()) { errors.push(`${SCHEMA}: the link ${l.from} > ${l.to} has no proof; the reader says where it comes from in why`); continue; }
    addLink(l.from, l.to, l.how ?? "", String(l.why).trim());
  }

  // Stories: which tables each uses, and which fields its steps show.
  const names = [...tables.keys()];
  const plainOf = new Map();
  for (const t of tables.values()) for (const k of [t.name, t.plain || readable(t.name)]) plainOf.set(k.toLowerCase(), plainOf.has(k.toLowerCase()) && plainOf.get(k.toLowerCase()) !== t.name ? null : t.name);
  const columnNames = new Set([...tables.values()].flatMap((t) => t.columns.map((c) => c.name)));
  const used = new Map();
  const report = [];
  for (const s of stories) {
    const raw = s.raw ?? "", brief = s.brief ?? "";
    // A name the author wrote is wrong until it is one: an error while the story is open, a warning once it is settled.
    const wrong = SETTLED.includes(s.status) ? warnings : errors;
    const mine = new Map();
    const add = (n, via) => { if (!mine.has(n)) mine.set(n, via); };
    for (const t of tables.values()) for (const c of t.changes) if (c.story === s.slug) add(t.name, "made for it");
    // What a table made for it points to is behind it too: a refund needs the payment it gives back.
    for (const n of [...mine.keys()]) for (const c of tables.get(n).columns) if (c.refTable && (tables.get(n).changes.some((x) => x.story === s.slug && x.did === "created") || c.plannedBy === s.slug)) add(c.refTable, "its table points to it");
    const words = brief.replace(/^---\n[\s\S]*?\n---/, "").replace(/^## Design review[\s\S]*?(?=^## |$(?![\s\S]))/m, "");
    for (const n of namedIn(raw, words, tables)) add(n, "named in it");
    // A code word one letter off a table's name (return for returns): the author meant the table, or the plan has it wrong.
    const look = [...new Set(codeWords(raw, words))].filter((w) => !tables.has(w) && !columnNames.has(w)).map((w) => [w, names.find((n) => oneOff(w, n))]).filter(([w, n]) => n && !mine.has(n) && w);
    if (SETTLED.includes(s.status)) for (const [w, n] of look) warnings.push(`${s.slug}: ${w} is neither planned nor built. Did you mean ${n}?`);
    const drawn = [];
    for (const m of raw.matchAll(/<pre[^>]*class="[^"]*\bmodel\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi)) {
      const d = parseModel(m[1]);
      const real = new Map(d.things.map((x) => [x.name, plainOf.get(x.name.toLowerCase()) ?? null]));
      drawn.push(...real.values());
      for (const n of real.values()) if (n) add(n, "drawn in it");
      for (const l of d.links) { const a = real.get(l.from), b = real.get(l.to); if (a && b && !links.some((x) => (x.from === b && x.to === a) || (x.from === a && x.to === b))) addLink(a, b, l.label, `the diagram in ${s.name || s.title}`); }
    }
    const lines = briefFields(brief);
    for (const b of lines.bad) wrong.push(`${s.slug}, step ${b.num} of the brief: "${b.words.slice(0, 50)}" names no column; write table.column "Label" value`);
    const not = new Set();
    let written = false;
    const name = (n, where) => {
      if (n.startsWith("!")) { not.add(n.slice(1)); return false; }
      if (tables.has(n)) { add(n, "named by its step"); return true; }
      wrong.push(`${s.slug}, ${where}: ${n} is neither planned nor built${near(n, names)}`);
      return false;
    };
    const module = raw.match(/<section\b[^>]*\bid="data-model"[^>]*>/i)?.[0];
    if (module && attr(module, "data-tables") !== undefined) { written = true; for (const n of list(attr(module, "data-tables"))) name(n, "data model"); }
    const opens = [...raw.matchAll(STEP)];
    const steps = opens.map((m, i) => {
      const html = raw.slice(m.index, opens[i + 1]?.index ?? raw.length).split(/<\/section>/i)[0];
      const cap = html.slice(Math.max(0, captionAt(html))); // a screen can have headings and numbers of its own
      const num = text(cap.match(/class="num"[^>]*>([\s\S]*?)<\//i)?.[1] ?? "") || String(i + 1);
      const title = text(cap.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? "");
      const plan = lines.get(num);
      const step = { num, title, id: attr(m[0], "id") || `step-${i + 1}`, tables: [], fields: [] };
      for (const n of list(attr(m[0], "data-tables"))) { written = true; if (name(n, `step ${num}`)) step.tables.push(n); }
      for (const f of markedFields(html, plan)) {
        written = true;
        if (!name(f.table, `step ${num}`)) continue;
        if (!tables.get(f.table).columns.some((c) => c.name === f.column)) { wrong.push(`${s.slug}, step ${num}: ${f.table} has no column ${f.column}, planned or built${near(f.column, tables.get(f.table).columns.map((c) => c.name))}`); continue; }
        step.fields.push(f);
        if (!step.tables.includes(f.table)) step.tables.push(f.table);
      }
      const missing = html.includes("data-col=") ? (plan ?? []).filter((f) => !step.fields.some((x) => x.table === f.table && x.column === f.column)) : [];
      if (missing.length) warnings.push(`${s.slug}, step ${num}: the brief ${missing[0].fills ? "fills in" : "shows"} ${missing.map((f) => `${f.table}.${f.column}`).join(", ")}, and no field on the screen is marked with it`);
      return step;
    });
    for (const [num, fields] of lines) for (const f of fields) {
      const t = tables.get(f.table);
      if (!t) { if (!steps.some((x) => x.num === num && x.fields.some((y) => y.table === f.table))) name(f.table, `step ${num} of the brief`); }
      else { add(f.table, "named by its step"); if (!t.columns.some((c) => c.name === f.column)) wrong.push(`${s.slug}, step ${num} of the brief: ${f.table} has no column ${f.column}, planned or built${near(f.column, t.columns.map((c) => c.name))}`); }
    }
    for (const n of not) mine.delete(n);
    const roles = new Map();
    for (const n of mine.keys()) {
      const c = tables.get(n).changes.filter((x) => x.story === s.slug);
      roles.set(n, c.some((x) => x.did === "created") ? { role: "new", columns: [] } : c.length ? { role: "changed", columns: [...new Set(c.flatMap((x) => x.columns))] } : { role: "as is", columns: [] });
    }
    // The hand-drawn diagram goes once the real tables say all it did.
    if (roles.size) used.set(s.slug, { roles, steps, lines, replaces: written || (drawn.length > 0 && drawn.every(Boolean)) });
    report.push({ slug: s.slug, status: s.status, tables: roles.size, look: look.length > 0, written, page: opens.length > 0 });
  }

  // Areas: a file each, then the reader's, then the ones tables name. Past twelve, the smallest go into one.
  const areas = new Map();
  for (const a of areaFiles) areas.set(a.area.id, a.area);
  for (const a of schema?.areas ?? []) areas.set(a.id, { name: readable(a.id), about: "", icon: "", color: 0, ...a, ...(areas.get(a.id) ?? {}) });
  for (const t of tables.values()) { t.area ||= "other"; if (!areas.has(t.area)) areas.set(t.area, { id: t.area, name: t.area === "other" ? "Not placed yet" : readable(t.area), about: t.area === "other" ? "Tables no area names." : "", icon: "", color: 0 }); }
  const sizeOf = (id) => [...tables.values()].filter((t) => t.area === id).length;
  for (const id of [...areas.keys()]) if (!sizeOf(id)) areas.delete(id);
  if (areas.size > AREAS_MAX) {
    const small = [...areas.keys()].filter((id) => id !== "more").sort((a, b) => sizeOf(a) - sizeOf(b)).slice(0, areas.size - AREAS_MAX + 1);
    warnings.push(`the data model has ${areas.size} areas and shows at most ${AREAS_MAX}: ${small.join(", ")} are together under Everything else`);
    areas.set("more", { id: "more", name: "Everything else", about: small.map((id) => areas.get(id).name).join(", "), icon: "", color: 0 });
    for (const t of tables.values()) if (small.includes(t.area)) t.area = "more";
    for (const id of small) areas.delete(id);
  }
  // A color stays with its area when another is added: the file says which, and the rest take the free ones in turn.
  const taken = new Set([...areas.values()].map((a) => a.color));
  let next = 1;
  for (const a of areas.values()) { if (a.color) continue; while (taken.has(next)) next++; a.color = next <= 8 ? next : 9; if (next <= 8) next++; }

  // What a person reads: names for tables and columns, and who made, changed and uses each table.
  const unnamed = [];
  for (const t of tables.values()) {
    if (!t.plain) { unnamed.push(t.name); t.plain = readable(t.name); }
    for (const c of t.columns) c.label ||= readable(c.name);
    const order = (s) => bySlug.get(s)?.num ?? Infinity;
    t.stories = [...used].filter(([, u]) => u.roles.has(t.name)).map(([slug, u]) => ({ slug, ...u.roles.get(t.name) })).sort((a, b) => ["new", "changed", "as is"].indexOf(a.role) - ["new", "changed", "as is"].indexOf(b.role) || order(a.slug) - order(b.slug));
    t.screens = [...used].flatMap(([slug, u]) => u.steps.filter((x) => x.tables.includes(t.name)).map((x) => ({ slug, num: x.num, title: x.title, id: x.id })));
    const made = t.changes.find((c) => c.did === "created" && c.story) ?? null;
    t.origin = made ? { story: made.story, check: made.check, words: made.check ? said(made.check) : "" } : null;
    t.madeAt = t.changes.find((c) => c.did === "created")?.at || t.at;
  }
  const shown = (schema?.links ?? []).length + links.length;
  const stale = schema ? changedSince(kitDir, schema) : [];
  if (stale.length) warnings.push(`${stale.join(", ")} changed since the data model was read: run node kit/build.mjs, which reads it again`);
  return { stale, tables, areas, links: shown ? links : [], used, stories: bySlug, unnamed, report, errors, warnings, from: (schema?.from ?? []).map((f) => f.dir), readable: !!schema };
}

// Singular and plural of the same word, as English writes them.
const oneOff = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; return s.length > 3 && (l === `${s}s` || l === `${s}es` || (s.endsWith("y") && l === `${s.slice(0, -1)}ies`)); };
const codeWords = (raw, words) => [...raw.matchAll(/<code[^>]*>\s*([a-z][a-z0-9_]*)\s*<\/code>/g), ...words.matchAll(/`([a-z][a-z0-9_]*)`/g)].map((m) => m[1]);

function near(name, options) {
  const [best] = closest(name, options.map((o) => ({ o, names: [o] })), 1);
  return best ? `. Did you mean ${best.o}?` : "";
}

export const upOf = (m, t) => m.links.filter((l) => l.to === t);
export const downOf = (m, t) => m.links.filter((l) => l.from === t);

// Each way from a starting point down to a table, for the first few tables right before it; a table met twice ends the way. The panel names the rest.
export function pathsTo(m, t, max = 4) {
  // One way for each table right before it, the longest: it names the most of what comes first.
  return upOf(m, t).slice(0, max).map((l) => {
    let best = [l.from, t], left = 200;
    const go = (n, path) => {
      if (left-- < 0) return;
      const up = upOf(m, n).filter((x) => !path.includes(x.from));
      if (!up.length && path.length > best.length) best = path;
      for (const x of up) go(x.from, [x.from, ...path]);
    };
    go(l.from, best);
    return best;
  });
}

// ---- what the build prints ----

export function modelNotes(m) {
  if (!m || m.empty) return [];
  const planned = [...m.tables.values()].filter((t) => !t.built).length, built = m.tables.size - planned;
  const kinds = new Set([...m.tables.values()].filter((t) => t.built).map((t) => t.kind));
  const declared = built && m.links.length && !m.links.some((l) => l.proof.includes("foreign key"));
  const out = [`data model: ${built ? `${count(built, kinds.size === 1 ? [...kinds][0] : "table")}${planned ? ` and ${planned} planned` : ""}, ${count(m.areas.size, "area")}, read from ${m.from.join(", ")}${declared ? "; links declared by the reader" : ""}` : `${count(planned, "planned table")}, no code to read yet`}`];
  for (const t of m.tables.values()) for (const c of t.columns) if (c.differs) out.push(`differs  ${t.name}.${c.name}: ${c.differs}`);
  for (const t of m.tables.values()) for (const r of t.told) if (r.differs) out.push(`differs  ${t.name}: ${r.text} is ${r.differs}`);
  if (m.unnamed.length) out.push(`no plain name yet: ${m.unnamed.slice(0, 12).join(", ")}${m.unnamed.length > 12 ? ` and ${m.unnamed.length - 12} more` : ""}`);
  const old = m.report.filter((r) => r.page && SETTLED.includes(r.status) && !r.written);
  if (old.length) {
    const by = (f) => old.filter(f).map((r) => r.slug);
    out.push(`${count(old.length, "story", "stories")} with nothing marked by hand, none edited`);
    for (const [what, slugs] of [["show their data", by((r) => r.tables && !r.look)], ["need a look", by((r) => r.look)], ["built as before", by((r) => !r.tables && !r.look)]]) if (slugs.length) out.push(`  ${String(slugs.length).padStart(3)} ${what}: ${slugs.join(", ")}`);
  }
  return out;
}

// ---- ask.mjs ----

const columnLine = (c) => [c.name, c.type, c.key === "primary" ? "pk" : c.key === "unique" ? "unique" : "", c.null === true ? "null" : c.null === false && c.key !== "primary" ? "not null" : "", c.ref ? `> ${c.refTable ?? c.ref}` : ""].filter(Boolean).join(" ");
const ruleLines = (t) => [...t.rules, ...t.told.map((r) => `${r.text}${r.differs ? ` (${r.differs})` : r.planned ? " (planned)" : ""}`)];
const noModel = { ok: false, answer: "This kit has no data model yet. Write schema: { sql: <folder> } or schema: { drizzle: <config> } in kit.brief.md (references/schema-reader.md), or plan tables in kit/src/model/<area>.md" };
const roleWord = (r, t) => (r.role === "new" ? (t.built ? "built" : "planned") : r.role === "changed" ? "changed" : "as is");

// Lines no wider than a terminal: pieces joined by " · ", the next line indented to where the first began.
function wrap(first, pieces, width = 118) {
  const lines = [];
  let line = first, empty = true;
  for (const p of pieces) {
    if (!empty && line.length + p.length + 3 > width) { lines.push(line); line = " ".repeat(first.length); empty = true; }
    line += `${empty ? "" : " · "}${p}`; empty = false;
  }
  return [...lines, line.trimEnd()];
}

function storyFor(m, args) {
  const name = args.join(" ").trim().replace(/^flow-/, "");
  const all = [...m.stories.values()];
  const same = (a) => String(a ?? "").toLowerCase() === name.toLowerCase();
  const s = all.find((x) => same(x.slug) || same(x.num) || same(x.name) || same(x.title));
  if (s) return { s };
  const like = name ? closest(name, all.map((x) => ({ slug: x.slug, names: [x.slug, x.title] }))).map((x) => x.slug) : [];
  return { miss: { ok: false, answer: name ? `No story ${name}. Closest: ${like.join(", ")}` : "Name a story: node kit/ask.mjs data <story>", json: { error: "unknown story", name, closest: like } } };
}

export const verbs = {
  data: {
    use: "data <story>",
    does: "the tables a story uses, with their columns, what is planned or changed, and the names one link away",
    run(args, { data: { model: m } }) {
      if (!m || m.empty) return noModel;
      const { s, miss } = storyFor(m, args);
      if (miss) return miss;
      const u = m.used.get(s.slug);
      if (!u) return { ok: true, answer: `${s.slug} names no table`, json: { story: s.slug, tables: [], near: [] } };
      const rank = { planned: 0, built: 0, changed: 1, "as is": 2 };
      const rows = [...u.roles].map(([n, r]) => ({ t: m.tables.get(n), r, word: roleWord(r, m.tables.get(n)) })).sort((a, b) => rank[a.word] - rank[b.word]);
      const n = (w) => rows.filter((x) => x.word === w).length;
      const width = Math.max(...rows.map((x) => x.t.name.length));
      const near2 = [...new Set(m.links.flatMap((l) => (u.roles.has(l.from) !== u.roles.has(l.to) ? [u.roles.has(l.from) ? l.to : l.from] : [])))].sort();
      const changed = rows.find((x) => x.word === "changed");
      const cols = (x, only) => x.t.columns.filter((c) => (x.word !== "changed" ? true : only === x.r.columns.includes(c.name))).map((c) => `${only ? "+ " : ""}${columnLine(c)}${c.differs ? ` (${c.differs})` : !c.built && x.word === "as is" ? " (planned)" : ""}`);
      return {
        ok: true,
        answer: `${count(rows.length, "table")}: ${[["planned"], ["built", "new and built"], ["changed"], ["as is", "used as is"]].filter(([w]) => n(w)).map(([w, l = w]) => `${n(w)} ${l}`).join(", ")}`,
        rows: rows.map((x) => {
          const head = `${x.t.name.padEnd(width)}  ${x.word.padEnd(7)}  `;
          const pad = " ".repeat(head.length), rules = ruleLines(x.t).length ? wrap(`${pad}rules: `, ruleLines(x.t)) : [];
          if (x.word !== "changed" || !x.r.columns.length) return [...wrap(head, cols(x, false).length ? cols(x, false) : x.t.columns.map(columnLine)), ...rules];
          return [...wrap(head, cols(x, true)), ...(cols(x, false).length ? wrap(pad, cols(x, false)) : []), ...rules];
        }),
        after: near2.length ? wrap("one link away: ", near2).join("\n") : "",
        json: { story: s.slug, tables: rows.map((x) => ({ name: x.t.name, plain: x.t.plain, status: x.word, changed: x.r.columns, columns: x.t.columns.map(columnJson), rules: ruleLines(x.t) })), near: near2 },
        next: changed ? `node kit/ask.mjs table ${changed.t.name}` : [...u.lines.keys()].length ? `node kit/ask.mjs fields ${s.slug} ${[...u.lines.keys()][0]}` : "",
      };
    },
  },
  table: {
    use: "table <name>",
    does: "where a table started, what drives it, and everything that depends on it; read it before a change",
    run(args, { data: { model: m } }) {
      if (!m || m.empty) return noModel;
      const name = args.join(" ").trim();
      const all = [...m.tables.values()];
      const t = m.tables.get(name) ?? all.find((x) => [x.name, x.plain].some((k) => k.toLowerCase() === name.toLowerCase()));
      const like = t || !name ? [] : closest(name, all.map((x) => ({ name: x.name, names: [x.name, x.plain] }))).map((x) => x.name);
      if (!t) return { ok: false, answer: name ? `No table ${name}. Closest: ${like.join(", ")}` : "Name a table: node kit/ask.mjs table <name>", json: { error: "unknown table", name, closest: like } };
      const up = upOf(m, t.name), down = downOf(m, t.name);
      const label = (l, x) => `${x}${l.columns.length ? ` (${l.columns.join(", ")})` : l.how ? ` (${l.how})` : ""}`;
      const row = (head, pieces) => (pieces.length ? wrap(head.padEnd(12), pieces).map((line) => [line]) : []);
      const did = (r) => t.stories.filter((x) => x.role === r);
      const screens = [...new Set(t.screens.map((x) => x.slug))].map((slug) => `${slug} ${t.screens.filter((x) => x.slug === slug).map((x) => x.num).join(", ")}`);
      return {
        ok: true,
        answer: `${[count(down.length, "table"), count(t.stories.length, "story", "stories"), count(t.screens.length, "marked screen")].join(", ").replace(/, ([^,]+)$/, " and $1")} depend on ${t.name}`,
        rows: [
          ...row("started by", [t.origin ? `${t.origin.story}${t.origin.check ? ` (${t.origin.check}${t.origin.words ? `: ${t.origin.words}` : ""})` : ""}` : t.why ? `no story: ${t.why}` : t.madeAt ? `${t.madeAt}, and no story says why` : "not recorded"]),
          ...row("defined in", t.at && t.at !== t.madeAt ? [t.at] : (t.origin || t.why) && t.at ? [t.at] : []),
          ...row("driven by", up.length ? up.map((l) => label(l, l.from)) : ["nothing; it is a starting point"]),
          ...row("tables", down.map((l) => `${l.to}${l.columns.length ? `.${l.columns.join(", ")}` : l.how ? ` (${l.how})` : ""}${m.tables.get(l.to).built ? "" : ", planned"}`)),
          ...row("stories", [...did("new").map((x) => `${x.slug} created it`), ...did("changed").map((x) => `${x.slug} ${x.columns.length ? `added ${x.columns.join(", ")}` : "changed its rules"}`), ...(did("as is").length ? [`${did("as is").map((x) => x.slug).join(", ")} ${did("as is").length === 1 ? "uses" : "use"} it`] : [])]),
          ...row("screens", screens),
          ...row("columns", t.columns.map((c) => `${columnLine(c)}${c.differs ? ` (${c.differs})` : ""}`)),
          ...row("rules", ruleLines(t)),
        ],
        json: { name: t.name, plain: t.plain, about: t.about, area: t.area, built: !!t.built, at: t.at, origin: t.origin, ...(t.why ? { why: t.why } : {}), driven_by: up.map((l) => ({ table: l.from, columns: l.columns, how: l.how, proof: l.proof })), tables: down.map((l) => ({ table: l.to, columns: l.columns, how: l.how, proof: l.proof })), stories: t.stories, screens: t.screens.map(({ slug, num, title }) => ({ story: slug, step: num, title })), columns: t.columns.map(columnJson), rules: ruleLines(t) },
      };
    },
  },
  fields: {
    use: "fields <story> <step>",
    does: "a step's fields as kit markup already tied to their columns, from the step's Shows and Fills in lines",
    run(args, { data: { model: m }, kitDir }) {
      if (!m || m.empty) return noModel;
      const num = args.at(-1);
      if (args.length < 2 || !/^\d+$/.test(num)) return { ok: false, answer: "fields needs a story and a step: node kit/ask.mjs fields <story> 2" };
      const { s, miss } = storyFor(m, args.slice(0, -1));
      if (miss) return miss;
      const lines = briefFields(s.brief ?? "");
      const fields = lines.get(num);
      const how = 'under the step in stories/' + s.slug + '.brief.md write  Shows: table.column "Label" value, …  and  Fills in: …';
      if (!fields) return { ok: false, answer: `Step ${num} of ${s.slug} says no columns${lines.size ? `; steps that do: ${[...lines.keys()].join(", ")}` : ""}`, after: `To add them, ${how}`, json: { error: "no fields", story: s.slug, step: num } };
      const bad = fields.find((f) => !m.tables.get(f.table)?.columns.some((c) => c.name === f.column));
      if (bad) return { ok: false, answer: `${bad.table}.${bad.column} is neither planned nor built${m.tables.has(bad.table) ? near(bad.column, m.tables.get(bad.table).columns.map((c) => c.name)) : near(bad.table, [...m.tables.keys()])}`, json: { error: "unknown column", column: `${bad.table}.${bad.column}` } };
      const css = existsSync(join(kitDir, "kit.css")) ? readFileSync(join(kitDir, "kit.css"), "utf8") : "";
      const has = (c) => new RegExp(`\\.${c}(?![\\w-])`).test(css);
      const h = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const markup = fields.map((f) => {
        const col = `data-col="${f.table}.${f.column}"`;
        const label = f.label || m.tables.get(f.table).columns.find((c) => c.name === f.column).label;
        if (!f.fills) return `<span${has("chip") ? ' class="chip line"' : ""} ${col}>${h((f.whole ? [f.value] : [label, f.value]).filter(Boolean).join(" "))}</span>`;
        return has("field") && has("input") ? `<div class="field" ${col}><span class="lbl">${h(label)}</span><span class="input">${h(f.value)}</span></div>` : `<label ${col}>${h(label)} <span>${h(f.value)}</span></label>`;
      });
      const shows = fields.filter((f) => !f.fills).length;
      return {
        ok: true,
        answer: `${count(fields.length, "field")} from ${count(new Set(fields.map((f) => f.table)).size, "table")}, ${shows} shown and ${fields.length - shows} filled in; paste into step ${num}`,
        rows: markup.map((x) => [x]),
        json: { story: s.slug, step: num, fields: fields.map((f, i) => ({ column: `${f.table}.${f.column}`, does: f.fills ? "fills in" : "shows", label: f.label, value: f.value, markup: markup[i] })) },
        next: "node kit/build.mjs",
      };
    },
  },
};

// An answer from before the last change to the schema says so, and sends the agent to the build first.
for (const v of Object.values(verbs)) {
  const run = v.run;
  v.run = (args, kit) => {
    const out = run(args, kit), stale = kit.data.model?.stale ?? [];
    return stale.length ? { ...out, next: `node kit/build.mjs, then ask again: ${stale.join(", ")} changed since this was read` } : out;
  };
}

const columnJson = (c) => ({ name: c.name, type: c.type, null: c.null, key: c.key || null, ref: c.ref || null, default: c.default || null, rule: c.rule || c.plannedRule || null, label: c.label, built: !!c.built, ...(c.differs ? { differs: c.differs } : {}) });

// The brief's text for each story, as loadModel wants them.
export const modelStories = (kitDir, stories, rawOf) => stories.map((s) => {
  const file = join(kitDir, "stories", `${s.slug}.brief.md`);
  return { slug: s.slug, num: s.num, title: s.title, name: s.short || s.title, status: s.status || readBrief(kitDir, s.slug)?.status || "", tone: s.tone ?? "", raw: rawOf(s), brief: existsSync(file) ? readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "" };
});
