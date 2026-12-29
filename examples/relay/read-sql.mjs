// Kitflow SQL reader: today's tables from SQL files, whether a folder of migrations run in order or one file with the
// whole schema. PostgreSQL, MySQL and SQLite. It reads text and never connects to a database.
//
//   readSql(files, { area })  files: [{ file, text }] as sources() in model.mjs gives them; area: name → its area's id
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

function lex(text, line = 1) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(LEX(text.includes("`")))) {
    for (; from < m.index; from++) if (text[from] === "\n") line++;
    const g = m.groups, k = ["c", "body", "str", "q", "w", "n", "p"].find((x) => g[x] !== undefined);
    const raw = m[0].trimStart();
    out.push({ k, raw, at: m.index + m[0].length - raw.length, end: m.index + m[0].length, line, last: line + raw.split("\n").length - 1, tag: g.tag, up: k === "w" ? raw.toUpperCase() : raw, v: k === "q" ? raw.slice(1, -1).replace(/""|``/g, (x) => x[0]) : k === "str" ? raw.replace(/^[eE]?'|'$/g, "").replace(/''|\\'/g, "'") : raw });
  }
  return out;
}

// Statements end at ";". Each keeps the comments inside it, and the block of comments that touches its first line.
function statements(text, line) {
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
  for (const t of lex(text, line)) { if (t.k === "p" && t.raw === ";") flush(); else now.push(t); }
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
    if (p(t, "(")) depth++;
    if (p(t, ")")) depth--;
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
  if (!ident(ts[i])) return [null, i];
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
  c.type = say(type).replace(/^(?:public|pg_catalog)\./, "");
  if (is(type[0], "ENUM", "SET") && p(type[1], "(")) Object.assign(c, { type: type[0].raw.toLowerCase(), rule: is(type[0], "ENUM") ? oneOf(type) : oneOf(type).replace("one of", "any of") });
  c.names = [];
  const named = (what) => { c.names.push([name, what]); name = ""; };
  while (i < ts.length) {
    const t = ts[i];
    if (is(t, "CONSTRAINT")) { name = ts[i + 1]?.v ?? ""; i += 2; }
    else if (is(t, "NOT") && is(ts[i + 1], "NULL")) { c.null = false; i += 2; }
    else if (is(t, "PRIMARY")) { c.key = "primary"; c.null = false; named("pkey"); i += 2; }
    else if (is(t, "UNIQUE")) { c.key ||= "unique"; named("key"); i++; }
    else if (is(t, "DEFAULT")) { const e = until(ts, i + 1, p(ts[i + 1], "(") ? 0 : 1); c.default = say(ts.slice(i + 1, e)); if (/^null\b/i.test(c.default)) c.default = ""; if (/^nextval\(/i.test(c.default)) c.default = "counts up"; i = e; }
    else if (is(t, "REFERENCES")) { const [to, k] = nameAt(ts, i + 1); const cols = p(ts[k], "(") ? columnList(ts, k) : []; c.ref = { table: to, column: cols[0] ?? "" }; named("fkey"); i = p(ts[k], "(") ? closing(ts, k) : k; }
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
  const keep = (kind, undo) => t.names.push({ name: name || `${bare(t.name)}_${kind === "pkey" ? "" : `${cols.join("_")}_`}${kind}`, kind, undo });
  const text = (words) => { t.rules.push(words); return () => { t.rules = t.rules.filter((r) => r !== words); }; };
  if (is(ts[0], "PRIMARY")) {
    own.forEach((c) => { if (c) c.null = false; });
    if (cols.length === 1 && own[0]) { own[0].key = "primary"; keep("pkey", () => { own[0].key = ""; }); } else {
      const undo = text(`primary key (${cols.join(", ")})`), was = own.map((c) => c?.key);
      own.forEach((c) => { if (c) c.key = "primary"; });
      keep("pkey", () => { undo(); own.forEach((c, i) => { if (c) c.key = was[i]; }); });
    }
  } else if (is(ts[0], "UNIQUE")) {
    if (cols.length === 1 && own[0]) { own[0].key ||= "unique"; keep("key", () => { if (own[0].key === "unique") own[0].key = ""; }); if (!name && ident(ts[1]) && !is(ts[1], "KEY", "INDEX")) t.names.at(-1).name = ts[1].v; } else keep("key", text(`unique ${say(ts.slice(open, closing(ts, open)))}`));
  } else if (is(ts[0], "FOREIGN")) {
    const k = closing(ts, open);
    if (!is(ts[k], "REFERENCES")) return false;
    const [to, at] = nameAt(ts, k + 1), there = p(ts[at], "(") ? columnList(ts, at) : [];
    own.forEach((c, i) => { if (c) c.ref = { table: to, column: there[i] ?? "" }; });
    keep("fkey", () => own.forEach((c) => { if (c) c.ref = ""; }));
  } else if (is(ts[0], "CHECK")) {
    const inside = ts.slice(open + 1, closing(ts, open) - 1).filter((x, i, a) => !(ident(x) && x.v === bare(t.name) && p(a[i + 1], ".")) && !(p(x, ".") && a[i - 1]?.v === bare(t.name)));
    const about = t.columns.filter((c) => inside.some((x) => ident(x) && x.v === c.name)), words = say(inside);
    if (about.length === 1 && !about[0].rule) { about[0].rule = words; cols.push(about[0].name); keep("check", () => { about[0].rule = ""; }); } else keep("check", text(`check (${words})`));
  } else text(say(ts));
  return true;
}
const col = (t, name) => t.columns.find((c) => c.name === name) ?? t.columns.find((c) => c.name.toLowerCase() === String(name).toLowerCase());
const bare = (name) => name.slice(name.lastIndexOf(".") + 1);

// ---- the files, in order ----

// Undo halves of migrations: a file of its own, or what follows a tool's "down" line.
const UNDO_FILE = /(?:^|[./_-])(?:down|undo|rollback)\.sql$|(?:^|\/)U\d[^/]*\.sql$/i;
const upOnly = (text) => {
  let down = false;
  return text.split("\n").map((l) => { if (/^\s*--\s*(?:\+\w+\s+|migrate:|@)down\b|^\s*--\s*(?:\/\/@UNDO|=+ ?down ?=+)/i.test(l)) down = true; else if (/^\s*--\s*(?:\+\w+\s+|migrate:|@)up\b/i.test(l)) down = false; return down ? "" : l; }).join("\n");
};
// What an ALTER TABLE can say that changes nothing a reader shows.
const QUIET = "OWNER ENABLE DISABLE FORCE NO VALIDATE CLUSTER REPLICA RESET ATTACH DETACH INHERIT ENGINE CONVERT AUTO_INCREMENT DEFAULT CHARACTER CHARSET COLLATE ORDER ROW_FORMAT ALGORITHM LOCK".split(" ");

export function readSql(files, { area = () => "" } = {}) {
  const tables = new Map(), dropped = new Map(), enums = new Map(), missed = [];
  const find = (key) => tables.get(key) ?? [...tables.values()].find((t) => t.name.toLowerCase() === String(key).toLowerCase());

  function run(s, file, whole) {
    const ts = s.tokens, at = `${file}:${s.line}`;
    const miss = (why = "") => missed.push({ at, what: `${s.sql.replace(/\s+/g, " ").slice(0, 90)}${why && ` (${why})`}` });
    const from = storyIn(s.lead.map(plain).join(" ")) ?? whole;
    const by = (did, columns) => ({ story: from?.story ?? null, check: from?.check ?? "", did, columns, at });

    if (is(ts[0], "DO")) {
      const body = ts.find((t) => t.k === "body" || t.k === "str");
      if (!body || !/\btable\b/i.test(body.raw)) return;
      const cut = body.k === "body" ? body.tag.length + 2 : 1;
      for (const x of statements(body.raw.slice(cut, -cut), body.line)) {
        const start = x.tokens.findIndex((t, i) => is(t, "CREATE", "ALTER", "DROP") && x.tokens.slice(i + 1, i + 4).some((y) => is(y, "TABLE")) && (!i || is(x.tokens[i - 1], "BEGIN", "THEN", "ELSE", "LOOP")));
        if (start >= 0) run({ ...x, tokens: x.tokens.slice(start), lead: s.lead, sql: say(x.tokens.slice(start)) }, file, whole);
        else if (x.tokens.some((t) => is(t, "EXECUTE")) && /\btable\b/i.test(x.sql)) missed.push({ at: `${file}:${x.tokens.find((t) => is(t, "EXECUTE")).line}`, what: `${x.sql.replace(/\s+/g, " ").slice(0, 90)} (put together while it runs)` });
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
        let [name, k] = nameAt(ts, skip(ts, on + 1, "ONLY"));
        const t = find(name);
        if (is(ts[k], "USING")) k += 2;
        const c = t && p(ts[k], "(") ? columnList(ts, k) : [];
        if (c.length === 1 && c[0] && col(t, c[0]) && !ts.slice(k).some((x) => is(x, "WHERE")) && !col(t, c[0]).key) { const own = col(t, c[0]); own.key = "unique"; t.names.push({ name: ts[on - 1].v, kind: "key", undo: () => { if (own.key === "unique") own.key = ""; } }); }
        return;
      }
      if (!is(ts[i], "TABLE") || words.some((w) => /^TEMP/.test(w))) return;
      if (words.includes("VIRTUAL")) return miss("a virtual table");
      const soft = skip(ts, i + 1, "IF", "NOT", "EXISTS");
      let [name, k] = nameAt(ts, soft);
      if (!name) return miss();
      if (soft > i + 1 && find(name)) return;
      if (is(ts[k], "PARTITION")) return; // a part of a table that is already there
      const t = { name, area: "", at, sql: `${s.sql};`, columns: [], rules: [], names: [], by: [by("created", [])] };
      const like = (other) => { const o = find(other); if (o) t.columns.push(...o.columns.map((c) => ({ ...c, key: "", ref: "" }))); return !!o; };
      if (is(ts[k], "LIKE")) { if (!like(nameAt(ts, k + 1)[0])) return miss(); tables.set(name, t); return; }
      if (!p(ts[k], "(") || is(ts[k + 1], "SELECT", "WITH")) return miss("its columns come from a query");
      const end = closing(ts, k), items = split(ts.slice(k + 1, end - 1));
      const rules = [];
      for (const item of items) {
        if (is(item[0], "LIKE") && ident(item[1])) { if (!like(nameAt(item, 1)[0])) miss(); continue; }
        if (isRule(item)) { rules.push(item); continue; }
        if (!ident(item[0])) { miss(say(item).slice(0, 40)); continue; }
        t.columns.push(own(t, column(item)));
      }
      for (const r of rules) if (!addRule(t, r)) miss(say(r).slice(0, 40));
      // A comment is about what stands before it on its line, or else about what comes next.
      for (const c of s.notes) {
        const item = items.find((x) => [...x, ...(x.end ? [x.end] : [])].some((y) => y.end <= c.at && y.last === c.line)) ?? items.find((x) => x[0].at > c.at);
        const its = item && !isRule(item) && col(t, item[0].v), words = plain(c);
        if (its && words) its.note = `${its.note} ${words}`.trim();
      }
      const tail = ts.slice(end), said = tail.findIndex((x) => is(x, "COMMENT")), parent = tail.findIndex((x) => is(x, "INHERITS"));
      if (said >= 0) t.about = tail.slice(said).find((x) => x.k === "str")?.v ?? "";
      if (parent >= 0) like(nameAt(tail, parent + 2)[0]);
      tables.set(name, t);
      return;
    }
    if (is(ts[0], "DROP") && is(ts[1], "TABLE")) { for (const x of split(ts.slice(skip(ts, 2, "IF", "EXISTS")))) { const t = find(nameAt(x, 0)[0]); if (t) { dropped.set(t.name, t); tables.delete(t.name); } } return; }
    if (is(ts[0], "DROP") && is(ts[1], "INDEX")) { const n = bare(nameAt(ts, skip(ts, skip(ts, 2, "CONCURRENTLY"), "IF", "EXISTS"))[0] ?? ""); for (const t of tables.values()) forget(t, n); return; }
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
    const undo = { pkey: () => { c.key = ""; }, key: () => { if (c.key === "unique") c.key = ""; }, fkey: () => { c.ref = ""; }, check: () => { c.rule = ""; } };
    for (const [name, kind] of c.names) t.names.push({ name: name || `${bare(t.name)}_${kind === "pkey" ? "" : `${c.name}_`}${kind}`, kind, undo: undo[kind] });
    delete c.names;
    return c;
  }
  function forget(t, name, kind) {
    const hit = t.names.filter((n) => (kind ? n.kind === kind : n.name.toLowerCase() === String(name).toLowerCase()));
    hit.forEach((n) => n.undo());
    t.names = t.names.filter((n) => !hit.includes(n));
    return hit.length > 0;
  }
  // Renamed, or a new table that takes the name of one dropped before it: then who made the old one still counts.
  function rename(t, to, by) {
    const old = dropped.get(to), key = t.name.includes(".") && !to.includes(".") ? `${t.name.slice(0, t.name.lastIndexOf("."))}.${to}` : to;
    if (!old) for (const x of tables.values()) for (const c of x.columns) if (c.ref && c.ref.table === t.name) c.ref.table = key;
    tables.delete(t.name);
    if (old) {
      const fresh = t.columns.map((c) => c.name).filter((n) => !old.columns.some((c) => c.name === n));
      const made = t.by[0];
      t.by = [...old.by, ...(fresh.length || made.story ? [{ ...made, did: "changed", columns: fresh }] : [])];
    }
    t.name = key;
    tables.set(key, t);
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
      if (c) t.columns.splice(t.columns.indexOf(c), 1);
      return !!c || k > 2;
    }
    if (is(a[0], "RENAME")) {
      if (is(a[1], "TO", "AS")) { rename(t, nameAt(a, 2)[0], by); return "moved"; }
      if (is(a[1], "CONSTRAINT", "INDEX", "KEY")) { for (const n of t.names) if (n.name === a[2].v) n.name = a[4].v; return true; }
      const k = skip(a, 1, "COLUMN"), c = col(t, a[k]?.v);
      if (!c || !is(a[k + 1], "TO")) return false;
      const was = c.name;
      c.name = a[k + 2].v;
      for (const x of tables.values()) for (const y of x.columns) if (y.ref && y.ref.column === was && find(y.ref.table) === t) y.ref.column = c.name;
      touched.push(c.name);
      return true;
    }
    if (is(a[0], "MODIFY", "CHANGE")) {
      let k = skip(a, 1, "COLUMN");
      const c = col(t, a[k]?.v);
      if (is(a[0], "CHANGE")) k++;
      if (!c || !ident(a[k])) return false;
      const { names, ...now } = column(a.slice(k));
      Object.assign(c, now, { key: now.key || c.key, ref: now.ref || c.ref, note: now.note || c.note });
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
    if (is(a[0], "ATTACH")) { tables.delete(find(nameAt(a, 2)[0])?.name); return true; } // a part of this table
    if (is(a[0], "COMMENT")) { t.about = a.at(-1).v; return true; }
    return is(a[0], "SET", "ALTER", "TABLESPACE") || QUIET.includes(a[0]?.up);
  }

  const inOrder = [...files].filter((f) => !UNDO_FILE.test(f.file)).sort((a, b) => a.file.localeCompare(b.file, "en", { numeric: true }));
  for (const { file, text } of inOrder) {
    const body = upOnly(text.replace(/\r\n/g, "\n"));
    const top = body.match(/^\s*((?:[ \t]*--[^\n]*\n)+)[ \t]*\n/)?.[1];
    for (const s of statements(body)) run(s, file, top ? storyIn(top) : null);
  }

  // Links end at a real table: in the same schema first. One schema for everything is no part of a name.
  const schemas = new Set([...tables.keys()].map((n) => (n.includes(".") ? n.slice(0, n.indexOf(".")) : "")));
  const only = schemas.size === 1 && [...schemas][0] ? `${[...schemas][0]}.` : "";
  const short = (n) => (only && n.startsWith(only) ? n.slice(only.length) : n);
  const out = [...tables.values()].map((t) => {
    const near = t.name.includes(".") ? `${t.name.slice(0, t.name.lastIndexOf("."))}.` : "";
    const columns = t.columns.map((c) => {
      const to = c.ref && (find(near + c.ref.table) ?? find(c.ref.table));
      const values = enums.get(c.type) ?? enums.get(bare(c.type));
      return { ...c, ref: c.ref ? `${short(to?.name ?? c.ref.table)}.${c.ref.column || to?.columns.find((x) => x.key === "primary")?.name || "id"}` : "", rule: c.rule || (values ? `one of ${values.join(", ")}` : "") };
    });
    const { names, ...rest } = t;
    const name = short(t.name);
    return { ...rest, name, area: area(name) || (name.includes(".") ? name.slice(0, name.indexOf(".")) : ""), columns };
  });
  return { tables: out, missed };
}
