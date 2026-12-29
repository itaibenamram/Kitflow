// Kitflow SQL reader: today's tables from SQL files, whether a folder of migrations run in order or one file with the
// whole schema. PostgreSQL, MySQL and SQLite. It reads text and never connects to a database.
//
//   readSql(files, { area, mysql })
//                             files: [{ file, text }] as sources() in model.mjs gives them; area: name → its area's id;
//                             mysql: true or false when it is known, else the text shows it
//                             returns { tables, missed }: tables as writeSchema() takes them, and what it could not
//                             read as [{ at, what }]. Nothing is guessed: a statement it doesn't know is in missed.
//
// A comment right above a statement names its story, "-- story: check-out (J4.3)"; at the top of a file, with an empty
// line under it, it counts for the whole file. A comment on a column's line is the column's note.
// Copied from the plugin, don't edit.

// ---- text to statements ----

const LEX = (slashes) => new RegExp([
  String.raw`(?<c>--[^\n]*|/\*[\s\S]*?\*/|(?<=^|\n)[ \t]*#[^\n]*)`,
  String.raw`(?<body>\$(?<tag>\w*)\$[\s\S]*?\$\k<tag>\$)`,
  slashes ? String.raw`(?<str>'(?:[^'\\]|\\[\s\S]|'')*')` : String.raw`(?<str>[eE]'(?:[^'\\]|\\[\s\S]|'')*'|'(?:[^']|'')*')`,
  "(?<q>\"(?:[^\"]|\"\")*\"|`(?:[^`]|``)*`|\\[[A-Za-z_][\\w ]*\\])",
  String.raw`(?<w>[A-Za-z_\u0080-\uffff][\w$\u0080-\uffff]*)`,
  String.raw`(?<n>\d[\w.]*)`,
  String.raw`(?<p>\S)`,
].join("|"), "g");

// In MySQL a backslash escapes the next letter of a string; elsewhere '\\' is a whole string. Backticks prove nothing:
// SQLite has them too.
function isMysql(texts) {
  return texts.some((text) => {
    const code = text.replace(/--[^\n]*|\/\*(?!!)[\s\S]*?\*\/|\b[eE]'(?:[^'\\]|\\[\s\S]|'')*'/g, " ");
    return /\w\\'\w/.test(code) || /\/\*!\d|\bengine\s*=\s*\w|\bauto_increment\b|\bunsigned\b|\bon\s+update\s+current_timestamp|\bdefault\s+(?:charset|character\s+set)\b|^\s*delimiter\s+\S/im.test(code.replace(/'[^'\n]*'/g, "''"));
  });
}

function lex(text, line, slashes) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(LEX(slashes))) {
    for (; from < m.index; from++) if (text[from] === "\n") line++;
    const g = m.groups, k = ["c", "body", "str", "q", "w", "n", "p"].find((x) => g[x] !== undefined);
    const raw = m[0].trimStart();
    out.push({ k, raw, at: m.index + m[0].length - raw.length, end: m.index + m[0].length, line, last: line + raw.split("\n").length - 1, tag: g.tag, up: k === "w" ? raw.toUpperCase() : raw, v: k === "q" ? raw.slice(1, -1).replace(/""|``/g, (x) => x[0]) : k === "str" ? raw.replace(/^[eE]?'|'$/g, "").replace(/''|\\'/g, "'") : raw });
  }
  return out;
}

// Statements end at ";". Each keeps the comments inside it, and the block of comments that touches its first line.
function statements(text, slashes, line = 1) {
  const out = [];
  let now = [], above = [];
  const flush = () => {
    const first = now.findIndex((t) => t.k !== "c");
    if (first >= 0) {
      const tokens = now.slice(first), lead = [...above, ...now.slice(0, first)];
      const near = [];
      for (let i = lead.length - 1, want = tokens[0].line; i >= 0 && lead[i].last >= want - 1; i--) { near.unshift(lead[i]); want = lead[i].line; }
      out.push({ tokens: tokens.filter((t) => t.k !== "c"), notes: tokens.filter((t) => t.k === "c"), lead: near, sql: text.slice(tokens[0].at, tokens.at(-1).end), line: tokens[0].line });
      above = [];
    } else above.push(...now);
    now = [];
  };
  for (const t of lex(text, line, slashes)) { if (t.k === "p" && t.raw === ";") flush(); else now.push(t); }
  flush();
  return out;
}

const plain = (c) => c.raw.replace(/^(?:--+|#+|\/\*+)\s?|\s*\*\/$/g, "").replace(/^>\s*statement-breakpoint$/, "").replace(/\n\s*\*?\s?/g, " ").trim();
export function storyIn(words) {
  const m = words.match(/\bstory:\s*(?:flow-)?([\w-]+)(?:\s+\(([^)\s]+)\))?/i);
  return m ? { story: m[1], check: m[2] ?? "" } : null;
}

// ---- small steps over tokens ----

const is = (t, ...words) => t?.k === "w" && words.includes(t.up);
const p = (t, ch) => t?.k === "p" && t.raw === ch;
const ident = (t) => t?.k === "w" || t?.k === "q";

// The place after the bracket that closes the one at i.
function closing(ts, i) {
  let depth = 0;
  for (let k = i; k < ts.length; k++) { if (p(ts[k], "(")) depth++; if (p(ts[k], ")") && !--depth) return k + 1; }
  return ts.length;
}
function split(ts) {
  const out = [[]];
  let depth = 0;
  for (const t of ts) {
    if (p(t, "(") || p(t, "[")) depth++;
    if (p(t, ")") || p(t, "]")) depth--;
    if (p(t, ",") && !depth) { out.at(-1).end = t; out.push([]); } else out.at(-1).push(t);
  }
  return out.filter((x) => x.length);
}
// Tokens as one line of SQL, without the quotes around names.
function say(ts) {
  let out = "";
  ts.forEach((t, i) => { out += `${i && ts[i - 1].end < t.at ? " " : ""}${t.k === "q" ? t.v : t.raw}`; });
  return out;
}
const DEFAULTS = ["public", "main", "dbo"];
// A name, maybe with its schema in front: [key, the place after it].
function nameAt(ts, i) {
  if (!ident(ts[i]) && ts[i]?.k !== "str") return [null, i]; // SQLite takes 'users' for a name
  const names = [ts[i].v];
  while (p(ts[i + 1], ".") && ident(ts[i + 2])) { names.push(ts[i + 2].v); i += 2; }
  const [name, schema] = names.reverse();
  return [schema && !DEFAULTS.includes(schema.toLowerCase()) ? `${schema}.${name}` : name, i + 1];
}
const skip = (ts, i, ...words) => { let k = i; for (const w of words) { if (!is(ts[k], w)) return i; k++; } return k; };
const columnList = (ts, i) => split(ts.slice(i + 1, closing(ts, i) - 1)).map((x) => (ident(x[0]) && x.slice(1).every((t) => is(t, "ASC", "DESC")) ? x[0].v : null));

// ---- a column, and a rule on its own line ----

const STOP = new Set("NOT NULL PRIMARY UNIQUE DEFAULT REFERENCES CHECK CONSTRAINT COLLATE GENERATED AUTO_INCREMENT AUTOINCREMENT COMMENT CHARSET ON KEY AS INVISIBLE VISIBLE STORED VIRTUAL AFTER FIRST USING DEFERRABLE INITIALLY MATCH IDENTITY".split(" "));
const stops = (ts, i) => (ts[i].k === "w" && STOP.has(ts[i].up)) || (is(ts[i], "CHARACTER") && is(ts[i + 1], "SET"));
const until = (ts, i, first = 0) => { let k = i + first; while (k < ts.length && !stops(ts, k)) k = p(ts[k], "(") ? closing(ts, k) : k + 1; return Math.min(k, ts.length); };
const oneOf = (ts) => `one of ${ts.filter((t) => t.k === "str").map((t) => t.v).join(", ")}`;

function column(ts) {
  const c = { name: ts[0].v, type: "", null: true, key: "", ref: "", default: "", rule: "", note: "" };
  let i = until(ts, 1), name = "";
  const type = ts.slice(1, i);
  if (type.length === 1 && /^(?:small|big)?serial\d?$/i.test(type[0].v)) c.null = false;
  c.type = say(type).replace(/^(?:public|pg_catalog)\./, "");
  if (is(type[0], "ENUM", "SET") && p(type[1], "(")) Object.assign(c, { type: type[0].raw.toLowerCase(), rule: is(type[0], "ENUM") ? oneOf(type) : oneOf(type).replace("one of", "any of") });
  c.names = [];
  const named = (what) => { c.names.push([name, what]); name = ""; };
  while (i < ts.length) {
    const t = ts[i];
    if (is(t, "CONSTRAINT")) { name = ts[i + 1]?.v ?? ""; i += 2; }
    else if (is(t, "NOT") && is(ts[i + 1], "NULL")) { c.null = false; i += 2; }
    else if (is(t, "PRIMARY")) { c.null = false; named("pkey"); i += 2; }
    else if (is(t, "UNIQUE")) { named("key"); i++; }
    else if (is(t, "DEFAULT")) { const e = until(ts, i + 1, p(ts[i + 1], "(") ? 0 : 1); c.default = say(ts.slice(i + 1, e)); if (/^null\b/i.test(c.default)) c.default = ""; if (/^nextval\(/i.test(c.default)) c.default = "counts up"; i = e; }
    else if (is(t, "REFERENCES")) { const [to, k] = nameAt(ts, i + 1); const cols = p(ts[k], "(") ? columnList(ts, k) : []; if (to) { c.ref = { table: to, column: cols[0] ?? "", nth: 0 }; named("fkey"); } i = p(ts[k], "(") ? closing(ts, k) : k; }
    else if (is(t, "CHECK")) { const e = closing(ts, i + 1); c.rule = say(ts.slice(i + 2, e - 1)); named("check"); i = e; }
    else if (is(t, "COMMENT")) { const k = p(ts[i + 1], "=") ? i + 2 : i + 1; c.note = ts[k]?.v ?? ""; i = k + 1; }
    else if (is(t, "GENERATED", "AS")) {
      const e = ts.findIndex((x, k) => k >= i && p(x, "("));
      if (ts.slice(i, e < 0 ? undefined : e).some((x) => is(x, "IDENTITY"))) { c.default = "counts up"; c.null = false; i = e < 0 ? ts.length : closing(ts, e); }
      else if (e >= 0) { c.rule = `worked out: ${say(ts.slice(e + 1, closing(ts, e) - 1))}`; i = closing(ts, e); }
      else i++;
    } else if (is(t, "AUTO_INCREMENT", "AUTOINCREMENT")) { c.default = "counts up"; i++; }
    else if (is(t, "ON")) i += is(ts[i + 2], "SET", "NO") ? 4 : p(ts[i + 3], "(") ? closing(ts, i + 3) : 3;
    else if (is(t, "COLLATE", "AFTER", "CHARSET")) i += 2;
    else i++;
  }
  return c;
}

// A rule about the table: a key, a foreign key, a check. An index is none, and a column may well be called "key".
const isIndex = (ts) => is(ts[0], "FULLTEXT", "SPATIAL") || (is(ts[0], "KEY", "INDEX") && [1, 2].some((k) => p(ts[k], "(") && ident(ts[k + 1]) && (k === 1 || ident(ts[1]))));
const isRule = (ts) => is(ts[0], "CONSTRAINT", "PRIMARY", "FOREIGN", "UNIQUE", "CHECK", "EXCLUDE") || isIndex(ts);

function addRule(t, all) {
  let ts = all, name = "";
  if (isIndex(ts)) return true;
  if (is(ts[0], "CONSTRAINT")) { const own = is(ts[1], "PRIMARY", "FOREIGN", "UNIQUE", "CHECK", "EXCLUDE"); name = own ? "" : ts[1]?.v ?? ""; ts = ts.slice(own ? 1 : 2); }
  const open = ts.findIndex((x) => p(x, "("));
  if (open < 0) return false; // ADD CONSTRAINT … USING INDEX, and what this reader doesn't know
  const cols = is(ts[0], "CHECK", "EXCLUDE") ? [] : columnList(ts, open);
  const own = cols.map((n) => col(t, n));
  const keep = (kind, undo) => t.names.push({ cols: own, name: name || `${bare(t.name)}_${kind === "pkey" ? "" : `${cols.join("_")}_`}${kind}`, kind, undo });
  // Words, or what gives them: a key names its columns as they are called at the end.
  const text = (words) => { const rule = typeof words === "string" ? { text: words } : words; t.rules.push(rule); return () => { t.rules = t.rules.filter((r) => r !== rule); }; };
  const tail = () => { const k = ts.findIndex((x, i) => is(x, "DEFERRABLE") && !is(ts[i - 1], "NOT")); return k < 0 ? "" : ` ${say(ts.slice(k)).toLowerCase()}`; };
  if (is(ts[0], "PRIMARY")) {
    own.forEach((c) => { if (c) c.null = false; });
    keep("pkey", cols.length === 1 && own[0] ? () => {} : text(() => `primary key (${own.map((c, i) => c?.name ?? cols[i]).join(", ")})${tail()}`));
  } else if (is(ts[0], "UNIQUE")) {
    const alike = ts.slice(0, open).some((x) => is(x, "DISTINCT")) ? "nulls not distinct " : "";
    if (cols.length === 1 && own[0]) keep("key", () => {}); else keep("key", text(own.every(Boolean) ? () => `unique ${alike}(${own.map((c) => c.name).join(", ")})${tail()}` : `unique ${alike}${say(ts.slice(open, closing(ts, open)))}${tail()}`));
    const at = is(ts[1], "KEY", "INDEX") ? 2 : 1; // MySQL: UNIQUE KEY name (…)
    if (!name && ident(ts[at])) t.names.at(-1).name = ts[at].v;
  } else if (is(ts[0], "FOREIGN")) {
    const k = closing(ts, open);
    const [to, at] = nameAt(ts, k + 1);
    if (!is(ts[k], "REFERENCES") || !to) return false;
    const there = p(ts[at], "(") ? columnList(ts, at) : [];
    const refs = own.map((c, i) => ({ table: to, column: there[i] ?? "", nth: i }));
    const unlink = () => own.forEach((c, i) => { if (c?.ref === refs[i]) c.ref = ""; });
    if (cols.length === 1) { if (own[0]) own[0].ref = refs[0]; keep("fkey", unlink); return true; }
    // Several columns that hold only together: one rule, in the order it is written. A column that already points
    // somewhere by itself keeps that link; the rule says the rest.
    own.forEach((c, i) => { if (c && !c.ref) c.ref = refs[i]; });
    const after = say(ts.slice(p(ts[at], "(") ? closing(ts, at) : at)).replace(/\s*\bnot valid\b/i, "").trim();
    const link = { refs };
    t.links.push(link);
    link.undo = text((end) => `foreign key (${own.map((c, i) => c?.name ?? cols[i]).join(", ")}) > ${end(refs)}${after ? ` ${after.toLowerCase()}` : ""}`);
    keep("fkey", () => { unlink(); link.undo(); t.links = t.links.filter((l) => l !== link); });
  } else if (is(ts[0], "CHECK")) {
    const inside = unowned(t, ts.slice(open + 1, closing(ts, open) - 1));
    const about = t.columns.filter((c) => inside.some((x) => ident(x) && x.v === c.name)), words = say(inside);
    if (about.length === 1 && !about[0].rule) { about[0].rule = words; cols.push(about[0].name); keep("check", () => { about[0].rule = ""; }); } else keep("check", text(`check (${words})`));
  } else text(say(ts));
  return true;
}
const col = (t, name) => t.columns.find((c) => c.name === name) ?? t.columns.find((c) => c.name.toLowerCase() === String(name).toLowerCase());
const bare = (name) => name.slice(name.lastIndexOf(".") + 1);
// A rule's words without the table's own name in front of its columns.
const unowned = (t, ts) => ts.filter((x, i, a) => !(ident(x) && x.v === bare(t.name) && p(a[i + 1], ".")) && !(p(x, ".") && a[i - 1]?.v === bare(t.name)));

// A rule that stands in a statement of its own: a unique index, a policy, a trigger. Its name and kind find it again,
// for a later DROP, and saying it again replaces it.
const ALONE = ["policy", "trigger", "rule", "rls"];
function addNamed(t, kind, name, words, cols = []) {
  dropNamed(t, kind, name);
  const rule = { text: words };
  t.rules.push(rule);
  t.names.push({ name, kind, cols, rule, undo: () => { t.rules = t.rules.filter((r) => r !== rule); } });
}
function dropNamed(t, kind, name) {
  const hit = t.names.filter((n) => n.kind === kind && n.name.toLowerCase() === String(name).toLowerCase());
  hit.forEach((n) => n.undo());
  t.names = t.names.filter((n) => !hit.includes(n));
}
// SQL's own words in small letters, so a rule reads as one line of words.
const calm = (t, ts) => say(unowned(t, ts).map((x) => (x.k === "w" && x.raw === x.up ? { ...x, raw: x.raw.toLowerCase() } : x)));

// Who may do what to a table: each role's grants and revokes, the later word winning.
function allow(t, role, granted, rights) {
  const had = t.access.get(role) ?? [];
  const kept = rights.includes("all") ? [] : had.map((x) => ({ ...x, rights: x.rights.filter((r) => !rights.includes(r)) })).filter((x) => x.rights.length);
  t.access.set(role, [...kept, { granted, rights: rights.includes("all") ? ["all"] : rights }]);
}
// Only what was taken away is a rule. PUBLIC has nothing on a table to begin with, so taking it away says nothing.
const taken = (access) => [...access].filter(([role, list]) => list.some((x) => !x.granted) && !(/^public$/i.test(role) && list.length === 1)).map(([role, list]) => {
  const say = (granted) => list.filter((x) => x.granted === granted).flatMap((x) => x.rights).join(", ");
  return `revoked from ${role}: ${say(false)}${say(true) ? `; granted: ${say(true)}` : ""}`;
});

// ---- the files, in order ----

// Undo halves of migrations: a file of its own, or what follows a tool's "down" line. "lock_down.sql" is no undo, so a
// name that only ends that way counts when the file it undoes is there too.
function isUndo(file, all) {
  if (/(?:^|[./])down\.sql$|\.(?:undo|rollback)\.sql$/i.test(file)) return true;
  const end = file.match(/^(.*)([_-])(?:down|undo|rollback)\.sql$/i);
  if (end) return ["up", "do"].some((x) => all.has(`${end[1]}${end[2]}${x}.sql`.toLowerCase())) || all.has(`${end[1]}.sql`.toLowerCase());
  const flyway = file.match(/^(.*\/)?U(\d[\w.]*?)__[^/]*\.sql$/);
  return !!flyway && [...all].some((f) => f.startsWith(`${flyway[1] ?? ""}v${flyway[2]}__`.toLowerCase()));
}
const upOnly = (text) => {
  let down = false;
  return text.split("\n").map((l) => { if (/^\s*--\s*(?:\+\w+\s+|migrate:|@)down\b|^\s*--\s*(?:\/\/@UNDO|=+ ?down ?=+)|^\s*-{2,}\s*down(?:\s+migration)?\s*:?\s*$|^-+ create above \/ drop below -+/i.test(l)) down = true; else if (/^\s*--\s*(?:\+\w+\s+|migrate:|@)up\b|^\s*-{2,}\s*up(?:\s+migration)?\s*:?\s*$/i.test(l)) down = false; return down ? "" : l; }).join("\n");
};
// What stands in a file and is no SQL: a dump's rows, psql's own lines, and the bodies between MySQL's DELIMITER lines.
// Lines stay where they are.
const blank = (s) => s.replace(/[^\n]+/g, "");
// A MySQL trigger's first line says what it guards; its body is no SQL for this reader.
const header = (x) => { const m = x.match(/^\s*create\s+(?:definer\s*=\s*\S+\s+)?trigger\b[\s\S]*?\bfor\s+each\s+row\b/i); return m ? `${m[0]};${blank(x.slice(m[0].length))}` : blank(x); };
const onlySql = (text) => text
  .replace(/^(COPY\b[^;]*\bFROM\s+stdin\b[^;]*;)([^\n]*\n[\s\S]*?^\\\.[ \t]*$)/gim, (all, copy, rows) => copy + blank(rows))
  .replace(/^\\(?:restrict|unrestrict|connect|c|set|unset|i|ir|include|echo|encoding|pset|timing)\b[^\n]*/gm, "")
  .replace(/^[ \t]*DELIMITER[ \t]+(\S+)[ \t]*\n([\s\S]*?)(?:^[ \t]*DELIMITER[ \t]+;[ \t]*$|(?![\s\S]))/gim, (all, mark, body) => `\n${mark === ";" ? body : body.split(mark).map((x) => (/^\s*(?:(?:create|alter|drop|rename)\s+table|drop\s+trigger)\b/i.test(x) ? `${x};` : header(x))).join("")}`);
const GUARDS = /\b(?:table|policy|trigger|unique\s+index)\b/i;
// What an ALTER TABLE can say that changes nothing a reader shows.
const QUIET = "OWNER ENABLE DISABLE FORCE NO VALIDATE CLUSTER REPLICA RESET ATTACH DETACH INHERIT ENGINE CONVERT AUTO_INCREMENT DEFAULT CHARACTER CHARSET COLLATE ORDER ROW_FORMAT ALGORITHM LOCK".split(" ");

export function readSql(files, { area = () => "", mysql = isMysql(files.map((f) => f.text)) } = {}) {
  const tables = new Map(), dropped = new Map(), enums = new Map(), missed = [];
  const other = new Set(); // views, parts of a table and temporary ones: their rules aren't a table's
  const low = (key) => tables.get(key) ?? [...tables.values()].find((t) => t.name.toLowerCase() === String(key).toLowerCase());
  let path = ""; // the schema that a name with none in front belongs to, with its dot: SET search_path
  const full = (name) => (path && !name.includes(".") ? path + name : name);
  const find = (key) => (key ? low(full(key)) ?? low(key) : undefined);
  const near = (t) => (t.name.includes(".") ? t.name.slice(0, t.name.lastIndexOf(".") + 1) : "");
  const ends = (t, ref) => (ref ? low(near(t) + ref.table) ?? low(ref.table) : undefined);
  const target = (t, c) => ends(t, c.ref);
  const pointing = (to) => [...tables.values()].flatMap((t) => t.columns.filter((c) => target(t, c) === to));
  // Every link to a table, those that only a rule of several columns still says included.
  const refsTo = (to) => [...new Set([...tables.values()].flatMap((t) => [...t.columns.map((c) => c.ref), ...t.links.flatMap((l) => l.refs)].filter((r) => ends(t, r) === to)))];
  const unlink = (to) => {
    for (const t of tables.values()) { const gone = t.links.filter((l) => ends(t, l.refs[0]) === to); gone.forEach((l) => l.undo()); t.links = t.links.filter((l) => !gone.includes(l)); }
    pointing(to).forEach((c) => { c.ref = ""; });
  };

  function run(s, file, whole) {
    const ts = s.tokens, at = `${file}:${s.line}`;
    const miss = (why = "") => missed.push({ at, what: `${s.sql.replace(/\s+/g, " ").slice(0, 90)}${why && ` (${why})`}` });
    const from = storyIn(s.lead.map(plain).join(" ")) ?? whole;
    const soon = (k) => is(ts[k - 1], "EXISTS");
    const unknown = (name) => { if (!other.has(name) && !other.has(full(name))) miss(`${name} isn't created before this`); };
    // A statement about a table that isn't ALTER TABLE: kept with its SQL, and with the story that names it.
    const also = (t, whole = true) => { if (whole) t.sql += `\n\n${s.sql};`; if (from && !t.by.some((b) => b.story === from.story)) t.by.push(by("changed", [])); };
    const by = (did, columns) => ({ story: from?.story ?? null, check: from?.check ?? "", did, columns, at });

    if (ts.some((t) => t.k === "str" && /;\s*\n\s*create\s+table\b/i.test(t.raw))) return miss("a string in it holds other statements, so its quotes may be read wrong");
    if (is(ts[0], "SELECT", "WITH")) {
      let depth = 0;
      const into = ts.findIndex((t, i) => { if (p(t, "(")) depth++; if (p(t, ")")) depth--; return !depth && is(t, "INTO") && !is(ts[i - 1], "INSERT", "MERGE", "REPLACE") && ident(ts[i + 1]) && !is(ts[i + 1], "TEMP", "TEMPORARY", "OUTFILE", "DUMPFILE"); });
      if (into > 0) miss("its columns come from a query");
      if (is(ts[0], "SELECT") && ts.some((t) => is(t, "SET_CONFIG")) && ts.find((t) => t.k === "str")?.v === "search_path") path = "";
      return;
    }
    if (is(ts[0], "SET")) {
      const k = skip(ts, 1, is(ts[1], "LOCAL") ? "LOCAL" : "SESSION");
      if (is(ts[k], "SEARCH_PATH")) { const first = ts.slice(k + 2).filter((t) => ident(t) || t.k === "str").map((t) => t.v).find((v) => v && v !== "$user") ?? ""; path = !first || DEFAULTS.includes(first.toLowerCase()) || is(ts[k + 2], "DEFAULT") ? "" : `${first}.`; }
      return;
    }
    if (is(ts[0], "DROP") && is(ts[1], "SCHEMA")) {
      const gone = split(ts.slice(skip(ts, 2, "IF", "EXISTS"))).map((x) => x[0]?.v ?? "").map((n) => (DEFAULTS.includes(n.toLowerCase()) ? "" : `${n}.`));
      for (const t of [...tables.values()]) if (gone.includes(near(t))) { unlink(t); tables.delete(t.name); }
      return;
    }
    if (is(ts[0], "DO")) {
      const body = ts.find((t) => t.k === "body" || t.k === "str");
      if (!body || !GUARDS.test(body.raw)) return;
      const cut = body.k === "body" ? body.tag.length + 2 : 1;
      for (const x of statements(body.raw.slice(cut, -cut), mysql, body.line)) {
        const start = x.tokens.findIndex((t, i) => is(t, "CREATE", "ALTER", "DROP") && x.tokens.slice(i + 1, i + 5).some((y) => is(y, "TABLE", "POLICY", "TRIGGER", "INDEX")) && (!i || is(x.tokens[i - 1], "BEGIN", "THEN", "ELSE", "LOOP")));
        if (start >= 0) run({ ...x, tokens: x.tokens.slice(start), lead: s.lead, sql: say(x.tokens.slice(start)) }, file, whole);
        else if (x.tokens.some((t) => is(t, "EXECUTE")) && GUARDS.test(x.sql)) missed.push({ at: `${file}:${x.tokens.find((t) => is(t, "EXECUTE")).line}`, what: `${x.sql.replace(/\s+/g, " ").slice(0, 90)} (put together while it runs)` });
      }
      return;
    }
    if (is(ts[0], "CREATE")) {
      let i = 1;
      const words = [];
      while (is(ts[i], "OR", "REPLACE", "GLOBAL", "LOCAL", "TEMP", "TEMPORARY", "UNLOGGED", "FOREIGN", "VIRTUAL", "UNIQUE")) words.push(ts[i++].up);
      if (is(ts[i], "TYPE")) { const [name, k] = nameAt(ts, i + 1); if (is(ts[k + 1], "ENUM")) enums.set(name, ts.slice(k + 2).filter((t) => t.k === "str").map((t) => t.v)); return; }
      if (is(ts[i], "INDEX") && words.includes("UNIQUE")) {
        const on = ts.findIndex((t, k) => k > i && is(t, "ON"));
        const [table, after] = nameAt(ts, skip(ts, on + 1, "ONLY"));
        const t = find(table), k = is(ts[after], "USING") ? after + 2 : after;
        if (!t) return unknown(table);
        if (!p(ts[k], "(")) return miss();
        const e = closing(ts, k), list = columnList(ts, k), only = ts.findIndex((x, j) => j >= e && is(x, "WHERE")), alike = ts.slice(e).some((x) => is(x, "DISTINCT"));
        const name = is(ts[on - 1], "INDEX", "CONCURRENTLY", "EXISTS") ? `${bare(t.name)}_${list.join("_")}_idx` : ts[on - 1].v;
        if (ts.slice(i, on).some((x) => is(x, "EXISTS")) && t.names.some((n) => n.name === name)) return;
        if (list.length === 1 && list[0] && col(t, list[0]) && only < 0) t.names.push({ name, kind: "key", cols: [col(t, list[0])], undo: () => {} });
        else {
          // Every column it names, so that dropping one of them drops the index too, as the database does.
          const all = [...ts.slice(k, e), ...(only < 0 ? [] : ts.slice(only))], cols = t.columns.filter((c) => all.some((x) => ident(x) && x.v === c.name));
          addNamed(t, "index", name, `unique ${alike ? "nulls not distinct " : ""}${calm(t, ts.slice(k, e))}${only < 0 ? "" : ` ${calm(t, ts.slice(only))}`}`, cols);
        }
        also(t);
        return;
      }
      // What guards a table's rows, each in a statement of its own.
      const guard = ts.slice(0, 12).findIndex((x) => is(x, "FUNCTION", "PROCEDURE", "TRIGGER", "POLICY", "RULE", "VIEW", "TABLE", "INDEX"));
      if (is(ts[guard], "VIEW")) { other.add(full(nameAt(ts, skip(ts, guard + 1, "IF", "NOT", "EXISTS"))[0] ?? "")); return; }
      if (is(ts[guard], "POLICY", "TRIGGER", "RULE")) {
        const kind = ts[guard].raw.toLowerCase(), from = skip(ts, guard + 1, "IF", "NOT", "EXISTS"), name = ts[from]?.v;
        const on = ts.findIndex((x, k) => k > from && is(x, kind === "rule" ? "TO" : "ON")), [table, k] = nameAt(ts, on + 1);
        const t = on > 0 ? find(table) : undefined;
        if (!t) return on > 0 && table ? unknown(table) : miss();
        if (soon(from) && t.names.some((n) => n.kind === kind && n.name === name)) return;
        const runs = ts.findIndex((x, j) => j > k && is(x, "EXECUTE")), when = ts.findIndex((x, j) => j > k && is(x, "WHEN") && p(ts[j + 1], "("));
        const words = kind === "policy" ? calm(t, ts.slice(k)) || "for all"
          : kind === "rule" ? `${calm(t, ts.slice(from + 2, on))} ${calm(t, ts.slice(k))}`
          : `${calm(t, ts.slice(from + 1, on))}${when > 0 && (runs < 0 || when < runs) ? ` ${calm(t, ts.slice(when, closing(ts, when + 1)))}` : ""}${runs > 0 ? `, runs ${say(ts.slice(runs + 2))}` : ""}`;
        addNamed(t, kind, name, `${kind} ${name}: ${words}`);
        also(t, !ts.some((x) => is(x, "BEGIN")));
        return;
      }
      if (is(ts[i], "TABLE") && words.some((w) => /^TEMP/.test(w))) { other.add(nameAt(ts, skip(ts, i + 1, "IF", "NOT", "EXISTS"))[0]); return; }
      if (!is(ts[i], "TABLE")) return;
      if (words.includes("VIRTUAL")) return miss("a virtual table");
      const soft = skip(ts, i + 1, "IF", "NOT", "EXISTS");
      let [name, k] = nameAt(ts, soft);
      if (!name) return miss();
      name = full(name);
      if (soft > i + 1 && low(name)) return;
      if (is(ts[k], "PARTITION")) { other.add(name); return; } // a part of a table that is already there
      const t = { name, area: "", at, sql: `${s.sql};`, columns: [], rules: [], names: [], links: [], access: new Map(), by: [by("created", [])] };
      // LIKE copies the keys in MySQL, and in PostgreSQL when it says so. It never copies a link.
      const like = (other, keys) => {
        const o = find(other);
        if (!o) return false;
        const copy = new Map(o.columns.map((c) => [c, { ...c, ref: "" }]));
        t.columns.push(...copy.values());
        if (keys) for (const n of o.names) if (["pkey", "key"].includes(n.kind)) { const cols = n.cols.map((c) => copy.get(c)); let undo = () => {}; if (cols.length > 1 && cols.every(Boolean)) { const rule = () => `${n.kind === "pkey" ? "primary key" : "unique"} (${cols.map((c) => c.name).join(", ")})`; t.rules.push(rule); undo = () => { t.rules = t.rules.filter((r) => r !== rule); }; } t.names.push({ ...n, cols, undo, name: mysql ? n.name : n.name.replace(bare(o.name), bare(t.name)) }); } else if (n.kind === "index") addNamed(t, "index", n.name, n.rule.text, n.cols.map((c) => copy.get(c)));
        return true;
      };
      const withKeys = (x) => mysql || x.some((y, i) => is(y, "INCLUDING") && is(x[i + 1], "ALL", "INDEXES"));
      if (is(ts[k], "LIKE")) { if (!like(nameAt(ts, k + 1)[0], mysql)) return miss(); tables.set(name, t); return; }
      if (!p(ts[k], "(") || is(ts[k + 1], "SELECT", "WITH")) return miss("its columns come from a query");
      const end = closing(ts, k), items = split(ts.slice(k + 1, end - 1));
      const rules = [];
      for (const item of items) {
        if (is(item[0], "LIKE") && ident(item[1])) { if (!like(nameAt(item, 1)[0], withKeys(item))) miss(); continue; }
        if (isRule(item)) { rules.push(item); continue; }
        if (!ident(item[0])) { miss(say(item).slice(0, 40)); continue; }
        t.columns.push(own(t, column(item)));
      }
      for (const r of rules) if (!addRule(t, r)) miss(say(r).slice(0, 40));
      // A comment is about what stands before it on its line, or else about what comes next.
      for (const c of s.notes) {
        const item = items.findLast((x) => [...x, ...(x.end ? [x.end] : [])].some((y) => y.end <= c.at && y.last === c.line)) ?? items.find((x) => x[0].at > c.at);
        const its = item && !isRule(item) && col(t, item[0].v), words = plain(c);
        if (its && words) its.note = `${its.note} ${words}`.trim();
      }
      const tail = ts.slice(end), said = tail.findIndex((x) => is(x, "COMMENT")), parent = tail.findIndex((x) => is(x, "INHERITS"));
      if (said >= 0) t.about = tail.slice(said).find((x) => x.k === "str")?.v ?? "";
      if (parent >= 0) like(nameAt(tail, parent + 2)[0]);
      tables.set(name, t);
      return;
    }
    if (is(ts[0], "DROP") && is(ts[1], "TABLE")) { for (const x of split(ts.slice(skip(ts, 2, "IF", "EXISTS")))) { const t = find(nameAt(x, 0)[0]); if (t) { if (is(ts.at(-1), "CASCADE")) unlink(t); dropped.set(t.name, t); tables.delete(t.name); } } return; }
    if (is(ts[0], "DROP") && is(ts[1], "INDEX")) { const n = bare(nameAt(ts, skip(ts, skip(ts, 2, "CONCURRENTLY"), "IF", "EXISTS"))[0] ?? ""); for (const t of tables.values()) forget(t, n); return; }
    if (is(ts[0], "DROP") && is(ts[1], "POLICY", "TRIGGER", "RULE")) {
      const kind = ts[1].raw.toLowerCase(), k = skip(ts, 2, "IF", "EXISTS"), on = ts.findIndex((x) => is(x, "ON"));
      for (const t of on > 0 ? [find(nameAt(ts, on + 1)[0])].filter(Boolean) : tables.values()) dropNamed(t, kind, bare(nameAt(ts, k)[0] ?? ""));
      return;
    }
    if (is(ts[0], "ALTER") && is(ts[1], "POLICY", "TRIGGER")) return miss();
    if (is(ts[0], "ALTER") && is(ts[1], "INDEX")) { const [name, k] = nameAt(ts, skip(ts, 2, "IF", "EXISTS")); if (is(ts[k], "RENAME")) for (const t of tables.values()) for (const n of t.names) if (!ALONE.includes(n.kind) && n.name === bare(name ?? "")) n.name = ts[k + 2].v; return; }
    if (is(ts[0], "GRANT", "REVOKE") && !mysql) {
      const on = ts.findIndex((x) => is(x, "ON")), to = ts.findIndex((x, k) => k > on && is(x, "TO", "FROM"));
      if (on < 0 || to < 0 || (is(ts[1], "GRANT") && is(ts[2], "OPTION"))) return;
      const first = is(ts[on + 1], "TABLE") ? on + 2 : on + 1, every = is(ts[on + 1], "ALL") && is(ts[on + 2], "TABLES");
      if (!every && first === on + 1 && ident(ts[on + 2]) && on + 2 < to) return; // a schema, a sequence, a function
      const stop = ts.findIndex((x, k) => k > to && is(x, "WITH", "GRANTED", "CASCADE", "RESTRICT"));
      const roles = split(ts.slice(to + 1, stop < 0 ? undefined : stop)).map((x) => x.at(-1).v), rights = split(ts.slice(1, on)).map((x) => say(x).toLowerCase().replace(/^all privileges$/, "all"));
      const schema = every && ts[to - 1]?.v, home = !schema || DEFAULTS.includes(schema.toLowerCase()) ? "" : `${schema}.`;
      for (const t of every ? [...tables.values()].filter((x) => near(x) === home) : split(ts.slice(first, to)).map((x) => { const [name] = nameAt(x, 0); return find(name) ?? unknown(name); }).filter(Boolean)) for (const role of roles) allow(t, role, is(ts[0], "GRANT"), rights);
      return;
    }
    if (is(ts[0], "RENAME") && is(ts[1], "TABLE")) { for (const x of split(ts.slice(2))) { const [a, k] = nameAt(x, 0); if (find(a)) rename(find(a), nameAt(x, k + 1)[0], by); } return; }
    if (is(ts[0], "COMMENT") && is(ts[1], "ON")) {
      const text = ts.at(-1).k === "str" ? ts.at(-1).v : "";
      if (is(ts[2], "TABLE")) { const t = find(nameAt(ts, 3)[0]); if (t) t.about = text; }
      if (is(ts[2], "COLUMN")) { const [full] = [say(ts.slice(3, ts.findIndex((x) => is(x, "IS"))))], cut = full.lastIndexOf("."); const t = find(full.slice(0, cut).replace(/^(?:public|main|dbo)\./, "")), c = t && col(t, full.slice(cut + 1)); if (c) c.note = text; }
      return;
    }
    if (is(ts[0], "ALTER") && is(ts[1], "TYPE")) {
      const [name, k] = nameAt(ts, 2), values = enums.get(name);
      if (!values) return;
      if (is(ts[k], "ADD")) { const v = ts.findIndex((x) => x.k === "str"), next = is(ts[v + 1], "BEFORE", "AFTER") ? values.indexOf(ts[v + 2].v) + (is(ts[v + 1], "AFTER") ? 1 : 0) : values.length; if (!values.includes(ts[v].v)) values.splice(next, 0, ts[v].v); }
      else if (is(ts[k], "RENAME") && is(ts[k + 1], "VALUE")) values[values.indexOf(ts[k + 2].v)] = ts.at(-1).v;
      else if (is(ts[k], "RENAME") && is(ts[k + 1], "TO")) { enums.set(ts[k + 2].v, values); enums.delete(name); for (const t of tables.values()) for (const c of t.columns) if (c.type === name) c.type = ts[k + 2].v; }
      return;
    }
    if (is(ts[0], "ALTER") && is(ts[1], "TABLE")) {
      const [name, k] = nameAt(ts, skip(ts, skip(ts, 2, "IF", "EXISTS"), "ONLY"));
      const t = find(name);
      if (!t) return miss(`${name} isn't created before this`);
      const actions = split(ts.slice(p(ts[k], "*") ? k + 1 : k)), touched = [];
      let moved = false;
      for (const a of actions) {
        const what = change(t, a, touched, by);
        if (what === "moved") moved = true;
        else if (!what) missed.push({ at, what: `alter table ${name} ${say(a).slice(0, 90)}` });
      }
      if (moved) return;
      for (const c of s.notes) { const its = actions.find((x) => [...x, ...(x.end ? [x.end] : [])].some((y) => y.end <= c.at && y.last === c.line)); const x = its && touched.map((n) => col(t, n)).find((y) => y && its.some((z) => z.v === y.name)); if (x) x.note = plain(c); }
      if (touched.length || from) { const had = from && t.by.find((b) => b.story === from.story); if (had) { if (had.did === "changed") had.columns.push(...touched.filter((n) => !had.columns.includes(n))); } else t.by.push(by("changed", touched)); }
      t.sql += `\n\n${s.sql};`;
    }
  }

  // A column's own rules, named as the database would name them, so a later DROP CONSTRAINT finds them.
  function own(t, c) {
    const undo = { pkey: () => {}, key: () => {}, fkey: () => { c.ref = ""; }, check: () => { c.rule = ""; } };
    for (const [name, kind] of c.names) t.names.push({ cols: [c], name: name || `${bare(t.name)}_${kind === "pkey" ? "" : `${c.name}_`}${kind}`, kind, undo: undo[kind] });
    delete c.names;
    return c;
  }
  function forget(t, name, kind) {
    const hit = t.names.filter((n) => (kind ? n.kind === kind : !ALONE.includes(n.kind) && n.name.toLowerCase() === String(name).toLowerCase()));
    hit.forEach((n) => n.undo());
    t.names = t.names.filter((n) => !hit.includes(n));
    return hit.length > 0;
  }
  // Renamed, or a new table that takes the name of one dropped before it: then who made the old one still counts.
  function rename(t, to, by) {
    const old = dropped.get(to), key = t.name.includes(".") && !to.includes(".") ? `${t.name.slice(0, t.name.lastIndexOf("."))}.${to}` : to;
    for (const r of refsTo(t)) r.table = key;
    tables.delete(t.name);
    if (old) {
      const fresh = t.columns.map((c) => c.name).filter((n) => !old.columns.some((c) => c.name === n));
      const made = t.by[0];
      t.by = [...old.by, ...(fresh.length || made.story ? [{ ...made, did: "changed", columns: fresh }] : [])];
    }
    t.name = key;
    tables.set(key, t);
  }

  // Links to a column and rules about it follow its new name.
  function renameColumn(t, c, to) {
    const was = c.name, swap = (s) => s.replace(/'(?:[^']|'')*'|[\w$\u0080-\uffff]+/g, (w) => (w === was ? to : w));
    if (was === to) return;
    for (const r of refsTo(t)) if (r.column === was) r.column = to;
    c.name = to;
    for (const r of t.rules) if (r.text) r.text = swap(r.text);
    for (const x of t.columns) x.rule = swap(x.rule);
  }

  function change(t, a, touched, by) {
    if (is(a[0], "ADD")) {
      if (isRule(a.slice(1))) return addRule(t, a.slice(1));
      const i = skip(a, skip(a, 1, "COLUMN"), "IF", "NOT", "EXISTS");
      for (const def of p(a[i], "(") ? split(a.slice(i + 1, closing(a, i) - 1)) : [a.slice(i)]) {
        if (isRule(def)) { if (!addRule(t, def)) return false; continue; }
        if (!ident(def[0])) return false;
        if (col(t, def[0].v)) continue; // IF NOT EXISTS
        t.columns.push(own(t, column(def)));
        touched.push(def[0].v);
      }
      return true;
    }
    if (is(a[0], "DROP")) {
      if (is(a[1], "CONSTRAINT")) { const k = skip(a, 2, "IF", "EXISTS"); return forget(t, a[k]?.v) || k > 2; }
      if (is(a[1], "PRIMARY")) return forget(t, "", "pkey");
      if (is(a[1], "FOREIGN")) return forget(t, a[3]?.v);
      if (is(a[1], "INDEX", "KEY", "CHECK") && ident(a[2])) { forget(t, a[2].v); return true; }
      const k = skip(a, skip(a, 1, "COLUMN"), "IF", "EXISTS"), c = col(t, a[k]?.v);
      if (c) { for (const n of t.names.filter((x) => x.cols?.includes(c))) forget(t, n.name); t.columns.splice(t.columns.indexOf(c), 1); }
      return !!c || k > 2;
    }
    if (is(a[0], "RENAME")) {
      if (is(a[1], "TO", "AS")) { rename(t, nameAt(a, 2)[0], by); return "moved"; }
      if (is(a[1], "CONSTRAINT", "INDEX", "KEY")) { for (const n of t.names) if (n.name === a[2].v) n.name = a[4].v; return true; }
      const k = skip(a, 1, "COLUMN"), c = col(t, a[k]?.v);
      if (!c || !is(a[k + 1], "TO")) return false;
      renameColumn(t, c, a[k + 2].v);
      touched.push(c.name);
      return true;
    }
    if (is(a[0], "MODIFY", "CHANGE")) {
      let k = skip(a, 1, "COLUMN");
      const c = col(t, a[k]?.v);
      if (is(a[0], "CHANGE")) k++;
      if (!c || !ident(a[k])) return false;
      const { names, ...now } = column(a.slice(k));
      renameColumn(t, c, now.name);
      for (const [name, kind] of names) if (["pkey", "key"].includes(kind)) t.names.push({ name: name || c.name, kind, cols: [c], undo: () => {} });
      Object.assign(c, now, { ref: now.ref || c.ref, note: now.note || c.note });
      touched.push(c.name);
      return true;
    }
    if (is(a[0], "ALTER") && !is(a[1], "INDEX", "CONSTRAINT", "CHECK")) {
      const k = skip(a, 1, "COLUMN"), c = col(t, a[k]?.v), rest = a.slice(k + 1);
      if (!c) return false;
      if (is(rest[0], "SET", "DROP") && is(rest[1], "NOT")) c.null = is(rest[0], "DROP");
      else if (is(rest[0], "DROP") && is(rest[1], "DEFAULT", "IDENTITY")) c.default = "";
      else if (is(rest[0], "SET") && is(rest[1], "DEFAULT")) c.default = say(rest.slice(2)).replace(/^nextval\(.*/i, "counts up");
      else if (is(rest[0], "ADD") && is(rest[1], "GENERATED")) c.default = "counts up";
      else if (is(rest[0], "TYPE") || (is(rest[0], "SET") && is(rest[1], "DATA"))) { const from = is(rest[0], "TYPE") ? 1 : 3; c.type = say(rest.slice(from, until(rest, from))).replace(/^public\./, ""); }
      else return is(rest[0], "SET", "RESET", "DROP");
      return true;
    }
    if (is(a[0], "SET") && is(a[1], "SCHEMA")) { rename(t, DEFAULTS.includes(a[2].v) ? bare(t.name) : `${a[2].v}.${bare(t.name)}`, by); return "moved"; }
    if (is(a[0], "ENABLE", "DISABLE", "FORCE", "NO") && a.some((x) => is(x, "SECURITY"))) {
      const owner = a.some((x) => is(x, "FORCE")), on = is(a[0], "ENABLE", "FORCE");
      if (on) addNamed(t, "rls", owner ? "owner" : "on", owner ? "row-level security holds for the table's owner too" : "row-level security is on"); else dropNamed(t, "rls", owner ? "owner" : "on");
      return true;
    }
    if (is(a[0], "ENABLE", "DISABLE") && a.some((x) => is(x, "TRIGGER", "RULE"))) {
      const name = a.at(-1), all = is(name, "ALL", "USER");
      for (const n of t.names) if (["trigger", "rule"].includes(n.kind) && (all || n.name === name.v)) n.rule.text = n.rule.text.replace(/ \(turned off\)$/, "") + (is(a[0], "DISABLE") ? " (turned off)" : "");
      return true;
    }
    if (is(a[0], "ATTACH")) { other.add(find(nameAt(a, 2)[0])?.name); tables.delete(find(nameAt(a, 2)[0])?.name); return true; } // a part of this table
    if (is(a[0], "COMMENT")) { t.about = a.at(-1).v; return true; }
    return is(a[0], "SET", "ALTER", "TABLESPACE") || QUIET.includes(a[0]?.up);
  }

  const names = new Set(files.map((f) => f.file.toLowerCase()));
  const inOrder = [...files].filter((f) => !isUndo(f.file, names)).sort((a, b) => a.file.localeCompare(b.file, "en", { numeric: true }));
  for (const { file, text } of inOrder) {
    const body = upOnly(onlySql(text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")));
    path = "";
    const top = body.match(/^\s*((?:[ \t]*--[^\n]*\n)+)[ \t]*\n/)?.[1];
    for (const s of statements(body, mysql)) run(s, file, top ? storyIn(top) : null);
  }

  // Links end at a real table: in the same schema first. One schema for everything is no part of a name.
  const schemas = new Set([...tables.keys()].map((n) => (n.includes(".") ? n.slice(0, n.indexOf(".")) : "")));
  const only = schemas.size === 1 && [...schemas][0] ? `${[...schemas][0]}.` : "";
  const short = (n) => (only && n.startsWith(only) ? n.slice(only.length) : n);
  const out = [...tables.values()].map((t) => {
    const key = (c) => (t.names.some((n) => n.kind === "pkey" && n.cols.includes(c)) ? "primary" : t.names.some((n) => n.kind === "key" && n.cols.length === 1 && n.cols[0] === c) ? "unique" : "");
    const columns = t.columns.map((c) => {
      const to = target(t, c), first = to?.names.find((n) => n.kind === "pkey")?.cols[c.ref.nth];
      const values = enums.get(c.type) ?? enums.get(bare(c.type));
      return { ...c, key: key(c), ref: c.ref ? `${short(to?.name ?? c.ref.table)}.${c.ref.column || first?.name || "id"}` : "", rule: c.rule || (values ? `one of ${values.join(", ")}` : "") };
    });
    const { names, links, access, ...rest } = t;
    // Where a rule of several columns ends, by the names the other table has at the end.
    const end = (refs) => { const to = ends(t, refs[0]), key = to?.names.find((n) => n.kind === "pkey")?.cols; return `${short(to?.name ?? refs[0].table)} (${refs.map((r) => r.column || key?.[r.nth]?.name || "id").join(", ")})`; };
    const name = short(t.name);
    return { ...rest, rules: [...t.rules.map((r) => r.text ?? r(end)), ...taken(access)], name, area: area(name) || (name.includes(".") ? name.slice(0, name.indexOf(".")) : ""), columns };
  });
  return { tables: out, missed };
}
