// Kitflow story map: how the stories connect. A link is written once, in the brief it starts from:
//
//   depends_on: [flow-a, flow-b (H8.6, D-53), flow-c (Reader role)]     each one "builds on"
//
//   ## Connects to
//   - conflicts flow-planned-orders: both say which bucket a buy goes into
//   - relates flow-outside-the-goal (D-61): employer shares never get a bucket
//
// The other direction ("built on by") is computed here, never written. A cited ID (a check like H8.6, a decision
// like D-53) must exist; anything else in the brackets is kept as the why. A conflicts link stays open until it
// cites a decision. The build writes kit/map/map.md from this, one file an agent reads instead of every brief.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const CONNECT_TYPES = ["changes", "relates", "conflicts"];
// How each link type reads on the story it starts from, and on the story it points at.
export const LABELS = {
  depends_on: ["Builds on", "Built on by"],
  changes: ["Changes", "Changed by"],
  relates: ["Relates to", "Relates to"],
  conflicts: ["Conflicts with", "Conflicts with"],
};
const CHECK_ID = /^[A-Z]+\d+\.\d+$/;
const DECISION_ID = /^D-\d+$/;
const isId = (x) => CHECK_ID.test(x) || DECISION_ID.test(x);
const slugOf = (x) => x.trim().replace(/^flow-/, "").replace(/\.html$/, "");

// Splits on the commas that are not inside brackets: "a (b, c), d" is ["a (b, c)", "d"].
export function splitTop(list) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

// "flow-x (H8.6, Reader role): why" → { slug: "x", cites: ["H8.6"], why: "Reader role · why" }
export function parseTarget(item) {
  const m = item.match(/^(\S+)\s*(?:\(([^)]*)\))?\s*(?::\s*(.*))?$/);
  if (!m) return null;
  const inside = (m[2] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const cites = inside.filter(isId);
  const why = [inside.filter((x) => !isId(x)).join(", "), (m[3] ?? "").trim()].filter(Boolean).join(" · ");
  return { slug: slugOf(m[1]), cites, why };
}

// Every link written in the kit's briefs, with where it was written (for the build's messages).
export function readLinks(kitDir) {
  const dir = join(kitDir, "stories");
  const links = [];
  const bad = [];
  if (!existsSync(dir)) return { links, bad };
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".brief.md")).sort()) {
    const from = name.replace(/\.brief\.md$/, "");
    const file = `stories/${name}`;
    const lines = readFileSync(join(dir, name), "utf8").split(/\r?\n/);
    const head = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
    for (let i = 1; i < head; i++) {
      const m = lines[i].match(/^depends_on:\s*\[(.*)\]\s*(?:#.*)?$/);
      if (!m) continue;
      for (const item of splitTop(m[1])) {
        const t = parseTarget(item);
        if (t) links.push({ from, type: "depends_on", ...t, file, line: i + 1, strict: false });
      }
    }
    const at = lines.findIndex((l, i) => i > head && /^##\s+Connects to\s*$/i.test(l));
    if (at < 0) continue;
    let n = 0;
    for (let i = at + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) {
      const item = lines[i].match(/^\s*[-*]\s+(.*)$/);
      if (!item) continue;
      n++;
      const m = item[1].match(/^(\S+)\s+(.+)$/);
      const t = m && parseTarget(m[2]);
      if (!t) bad.push({ file, line: i + 1, n, why: `"${item[1]}" is not "<type> flow-<story>[ (IDs)][: why]"` });
      else links.push({ from, type: m[1], ...t, file, line: i + 1, n, strict: true });
    }
  }
  return { links, bad };
}

// A short edit distance, for "did you mean".
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}
const nearest = (slug, slugs) => {
  const best = [...slugs].map((s) => [s, distance(slug, s)]).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] <= Math.max(2, Math.floor(slug.length / 5)) ? best[0] : null;
};

// Errors for links under ## Connects to, warnings for depends_on (older briefs name stories never written down).
// stories: slugs the kit knows (a brief, a page, or a story the registries name); checks, decisions: their IDs.
export function checkLinks({ links, bad = [] }, { stories, checks, decisions }) {
  const errors = [];
  const warnings = [];
  for (const b of bad) errors.push(`${b.file}: ## Connects to, line ${b.n}: ${b.why}`);
  for (const l of links) {
    const where = l.strict ? `${l.file}: ## Connects to, line ${l.n}` : `${l.file}: depends_on`;
    const say = (m) => (l.strict ? errors : warnings).push(`${where}: ${m}`);
    if (l.strict && !CONNECT_TYPES.includes(l.type)) {
      errors.push(`${where}: "${l.type}" is not a link type; use ${CONNECT_TYPES.join(", ").replace(/, (?=[^,]*$)/, " or ")}`);
      continue;
    }
    if (l.slug === l.from) {
      say("the story names itself");
      continue;
    }
    if (!stories.has(l.slug)) {
      const near = nearest(l.slug, stories);
      say(`names flow-${l.slug}, which is not a story here${near ? `; did you mean flow-${near}?` : ""}`);
    }
    for (const id of l.cites) {
      if (CHECK_ID.test(id) && !checks.has(id)) say(`cites ${id}, which is not a check`);
      if (DECISION_ID.test(id) && !decisions.has(id)) say(`cites ${id}, which is not a decision`);
    }
  }
  return { errors, warnings };
}

// Each story's links both ways, the same story named twice shown once with its cites joined.
// Links to stories that don't exist are left out (the build has already warned).
export function connections(links, stories) {
  const out = new Map([...stories].map((s) => [s, { out: [], in: [] }]));
  const add = (list, entry) => {
    const same = list.find((x) => x.type === entry.type && x.slug === entry.slug);
    if (!same) return list.push(entry);
    same.cites = [...new Set([...same.cites, ...entry.cites])];
    if (entry.why && !same.why.includes(entry.why)) same.why = [same.why, entry.why].filter(Boolean).join(" · ");
  };
  for (const l of links) {
    if (l.slug === l.from || !out.has(l.from) || !out.has(l.slug)) continue;
    if (l.strict && !CONNECT_TYPES.includes(l.type)) continue;
    add(out.get(l.from).out, { type: l.type, slug: l.slug, cites: [...l.cites], why: l.why });
    add(out.get(l.slug).in, { type: l.type, slug: l.from, cites: [...l.cites], why: l.why });
  }
  return out;
}

// A conflicts link is open until it cites a decision.
export const openConflict = (link) => link.type === "conflicts" && !link.cites.some((c) => DECISION_ID.test(c));

// The first sentence under a brief's ## Story, for map.md.
export function storySentence(kitDir, slug) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  if (!existsSync(file)) return "";
  const body = readFileSync(file, "utf8").split(/^## Story\s*$/m)[1]?.split(/^## /m)[0] ?? "";
  const para = body.trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, " ").trim() ?? "";
  return (para.match(/^.*?[.!?](?=\s|$)/) || [para])[0];
}

// kit/map/map.md: every story in two lines and every link in one. stories: [{ num, slug, title, status, epicTitle }].
export function mapMarkdown(kitDir, stories, links) {
  const known = new Set(stories.map((s) => s.slug));
  const rows = stories.map((s) => {
    const head = [`${s.num ?? "-"}`.padEnd(4), `${s.title} (${s.slug})`, s.status, s.epicTitle].filter(Boolean).join(" · ").replace(/^(\S+\s*) · /, "$1");
    const line = storySentence(kitDir, s.slug);
    return line ? `${head}\n    ${line}` : head;
  });
  const word = (t) => LABELS[t]?.[0].toLowerCase() ?? t;
  const linkRows = links
    .filter((l) => known.has(l.from) && known.has(l.slug) && l.slug !== l.from && (l.type === "depends_on" || CONNECT_TYPES.includes(l.type)))
    .map((l) => `${l.from} → ${word(l.type)} → ${l.slug}${l.cites.length ? ` (${l.cites.join(", ")})` : ""}${l.why ? `: ${l.why}` : ""}`);
  return [
    "# Story map. Written by node kit/build.mjs: don't edit, change the briefs.",
    "# Stories: number · name (slug) · status · epic, then the story's first sentence",
    "",
    ...rows,
    "",
    "# Links: from → type → to (cites): why",
    ...(linkRows.length ? linkRows : ["(none yet)"]),
    "",
  ].join("\n");
}

export function writeMap(kitDir, stories, links) {
  const dir = join(kitDir, "map");
  const text = mapMarkdown(kitDir, stories, links);
  const file = join(dir, "map.md");
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, text);
  return true;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FOLD = { wide: 5, phone: 3 };

// The Connections part of a story's facts line, as HTML: one group per kind of link, each story by name and as a
// link, a cited check or decision after it. Past five names (three on a phone) the rest fold behind "N more".
// conn: { out, in } from connections(); names: slug → shown name; checkStory: check ID → the slug of its story.
export function connectionsHtml(conn, { names, checkStory = new Map() }) {
  if (!conn) return "";
  const groups = [];
  const group = (label, list, warn = false) => {
    if (!list.length) return;
    const items = list.map((l, i) => {
      const cites = l.cites
        .map((id) => (DECISION_ID.test(id) ? `<a class="sb-cite" href="index.html#decisions-${esc(id)}">${esc(id)}</a>` : checkStory.get(id) ? `<a class="sb-cite" href="flow-${esc(checkStory.get(id))}.html#check-${esc(id)}">${esc(id)}</a>` : `<span class="sb-cite">${esc(id)}</span>`))
        .join("");
      const fold = i >= FOLD.wide ? " sb-x5" : i >= FOLD.phone ? " sb-x3" : "";
      return `<span class="sb-cn${fold}"><a href="flow-${esc(l.slug)}.html"${l.why ? ` title="${esc(l.why)}"` : ""}>${esc(names.get(l.slug) ?? l.slug)}</a>${cites}</span>`;
    });
    const more = (n, cls) => (n > 0 ? `<button type="button" class="sb-morebtn ${cls}">${n} more</button>` : "");
    groups.push(`<span class="sb-conn${warn ? " warn" : ""}"><b>${label}</b>${items.join("")}${more(list.length - FOLD.wide, "sb-m5")}${more(list.length - FOLD.phone, "sb-m3")}</span>`);
  };
  const of = (list, type) => list.filter((l) => l.type === type);
  group(LABELS.depends_on[0], of(conn.out, "depends_on"));
  group(LABELS.depends_on[1], of(conn.in, "depends_on"));
  group(LABELS.changes[0], of(conn.out, "changes"));
  group(LABELS.changes[1], of(conn.in, "changes"));
  const both = (type) => [...of(conn.out, type), ...of(conn.in, type).filter((l) => !conn.out.some((o) => o.type === type && o.slug === l.slug))];
  group(LABELS.relates[0], both("relates"));
  group(LABELS.conflicts[0], both("conflicts"), true);
  return groups.join("");
}

// The storybook's Map view, as HTML (story 6). Desktop: one lane per epic, every story a card in number order with
// its status strip and "built on by N"; the runtime draws a picked story's lines. Phone: the same stories as a
// timeline per epic, each opening in place to its links as rows. Only "builds on" links are drawn.
// groups: [{ id, title, stories: [{ slug, title, short, tone, buildsOn, builtOnBy }] }], the last two lists of slugs.
const STATUS_WORD = { "in development": "Building" };
export const statusWord = (status) => STATUS_WORD[status] ?? (status ? status.charAt(0).toUpperCase() + status.slice(1) : "Draft");
export const TONE_LABEL = [["ok", "Approved or shipped"], ["acc", "Building"], ["warn", "Waits on you"], ["", "Draft"]];

// groups are the lanes: the kit's sections, or its epics when it has none. epics, when the lanes are sections, adds
// the Epic filter: [id, title] of each one.
export function mapHtml(groups, { epics = null } = {}) {
  const name = (s) => s.short || s.title;
  const builds = (s) => s.buildsOn ?? [];
  const builtBy = (s) => s.builtOnBy ?? [];
  const all = new Map(groups.flatMap((g) => g.stories.map((s) => [s.slug, { ...s, lane: g.id ?? "", epic: epics ? s.epic ?? "" : g.id ?? "" }])));
  const counts = (s) => [builds(s).length ? `builds on ${builds(s).length}` : "", builtBy(s).length ? `built on by ${builtBy(s).length}` : ""].filter(Boolean).join(" · ");
  const lanes = groups.filter((g) => g.stories.length);
  const tones = TONE_LABEL.filter(([t]) => [...all.values()].some((s) => s.tone === t));
  const select = (key, label, options) => (options.length > 1 ? `<label class="sb-fchip sb-msel" data-msel="${key}"><select data-mf="${key}" aria-label="${label}"><option value="">${label}</option>${options.map(([v, l]) => `<option value="${esc(v || "none")}">${label}: ${esc(l)}</option>`).join("")}</select><svg class="i sm"><use href="#i-down"/></svg></label>` : "");
  const card = (s) => {
    const n = builtBy(s).length;
    return `<a class="sb-mcard s-${s.tone || "none"}" href="#map/${esc(s.slug)}" data-story="${esc(s.slug)}" data-tone="${esc(s.tone || "none")}" data-lane="${esc(s.lane || "none")}" data-epic="${esc(s.epic || "none")}" title="${esc(s.title)}"><span class="t">${esc(name(s))}</span>${n ? `<span class="by">built on by ${n}</span>` : ""}</a>`;
  };
  const desk = [
    `<div class="sb-map-top">${select("tone", "Status", tones)}${select(epics ? "lane" : "epic", epics ? "Section" : "Epic", lanes.map((g) => [g.id ?? "", g.title]))}${epics ? select("epic", "Epic", epics.filter(([id]) => [...all.values()].some((s) => s.epic === id))) : ""}<span class="grow"></span><button class="sb-map-find" type="button" data-find><svg class="i sm"><use href="#i-search"/></svg><span>Find a story</span><span class="kbd">/</span></button></div>`,
    `<div class="sb-map-key"><span><i></i>builds on</span><span><i class="from"></i>built on by</span></div>`,
    `<div class="sb-map" id="sb-map"><svg class="sb-map-lines" aria-hidden="true"></svg>${lanes.map((g) => `<div class="sb-lane" data-epic="${esc(g.id ?? "")}"><h4>${esc(g.title)}<span class="n">${g.stories.length}</span></h4><div class="sb-mcards">${g.stories.map((s) => card(all.get(s.slug))).join("")}</div></div>`).join("")}</div>`,
    `<div class="sb-map-panel" id="sb-map-panel" hidden></div>`,
  ].join("\n");
  const rows = (list, lane) =>
    list
      .map((slug, i) => {
        const t = all.get(slug);
        return `<a class="sb-tl-row${i >= FOLD.phone ? " sb-x3" : ""}" href="#map/${esc(slug)}"><span class="t">${esc(name(t))}</span>${t.lane !== lane ? `<span class="xs">${esc(lanes.find((g) => (g.id ?? "") === t.lane)?.title ?? "")}</span>` : ""}<svg class="i sm"><use href="#i-right"/></svg></a>`;
      })
      .join("") + (list.length > FOLD.phone ? `<button type="button" class="sb-tl-row sb-tl-more"><span class="t">${list.length - FOLD.phone} more</span><svg class="i sm"><use href="#i-down"/></svg></button>` : "");
  const item = (s) => {
    const to = builds(s), by = builtBy(s);
    return `<div class="sb-tl-item s-${s.tone || "none"}" data-story="${esc(s.slug)}"><a class="sb-tl-head" href="#map/${esc(s.slug)}"><span class="t">${esc(name(s))}</span>${counts(s) ? `<span class="by">${counts(s)}</span>` : ""}</a><div class="sb-tl-links">${to.length ? `<div class="sb-tl-grp"><span class="h">Builds on</span>${rows(to, s.lane)}</div>` : ""}${by.length ? `<div class="sb-tl-grp"><span class="h">Built on by</span>${rows(by, s.lane)}</div>` : ""}<a class="btn" href="#flow-${esc(s.slug)}">Open story</a></div></div>`;
  };
  const phone = [
    `<div class="sb-tl-epics">${lanes.map((g) => `<button class="sb-fchip" type="button" data-tl-epic="${esc(g.id ?? "")}" aria-pressed="false">${esc(g.title)} <span class="n">${g.stories.length}</span></button>`).join("")}</div>`,
    ...lanes.map((g) => `<div class="sb-tl" data-tl="${esc(g.id ?? "")}" hidden>${g.stories.map((s) => item(all.get(s.slug))).join("")}</div>`),
  ].join("\n");
  return `<div class="sb-map-desk">${desk}</div><div class="sb-map-phone">${phone}</div>`;
}
