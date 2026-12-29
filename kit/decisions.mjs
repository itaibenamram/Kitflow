// The decisions a product already made, held against its stories: who follows each one, who wants to change it, what
// replaced it, and whether a story means the same thing by its number. stories/decisions.md holds the words, once:
//
//   | D-9 | Only a person changes a room's limit. (superseded by D-16) | 2026-10-20 | flow-watch-the-spend | limits, agents |
//
// The last cell, About, is optional: tables or plain words. A brief cites the number and no words:
//
//   ## Follows
//   - D-12
//   - changes D-9: agents may lower a limit
//
// The build, the pages and `node kit/ask.mjs decisions` all read them here, so they can't give different answers.
// What replaced what and who follows is worked out each time, never written. It compares words, not meaning: whether
// two decisions disagree is for a reader. Copied from the plugin, don't edit.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pageSource } from "./adapters.mjs";
import { readLinks } from "./map.mjs";
import { closest } from "./search.mjs";
import { blockById, frontmatter, parseFlow, readDecisions, SETTLED } from "./validate.mjs";

const WAITING = ["for approval", "changed", "reopened"];
const ID = /\bD-\d+\b/g;
const SUPERSEDED = /\s*[,;]?\s*[([]?\s*\bsuperseded by (D-\d+)\b\s*[)\]]?/i;
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const slugOf = (from) => String(from ?? "").trim().replace(/^flow-/, "").replace(/\.html$/, "");
const byNumber = (a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2));
const uniq = (list) => [...new Set(list)];
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/:\/\//g, "&#58;//");
// What a row or an entry says once the note about its replacement is off.
const without = (t) => String(t ?? "").replace(new RegExp(SUPERSEDED.source, "gi"), "").trim();

// ---- the words ----

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LONG_WORDS = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u;
const LITTLE = new Set("the and for are not with from this that its has have was were but can may will when what which who how than then them they their our your you any all each every only into onto over under also one two does done been being must never always both more most other some such very out where too own yet use used uses using new same just here there still until after before while without within instead".split(" "));

const stem = (word) => (word.length > 5 ? word.replace(/(?:ings?|ed|es|s|e)$/, "") : word.length > 3 ? word.replace(/s$/, "") : word);

// The words of a text that say something, without endings. A language written without spaces gives pairs of letters.
// Words of fewer than `short` letters are left out where words are long; elsewhere a word of two letters counts.
export function wordsOf(text, short = 4) {
  const out = new Set();
  for (const [word] of String(text ?? "").toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    if (NO_SPACES.test(word)) { const k = [...word]; if (k.length === 1) out.add(word); for (let i = 0; i + 1 < k.length; i++) out.add(k[i] + k[i + 1]); continue; }
    if (LITTLE.has(word) || [...word].length < (LONG_WORDS.test(word) ? short : 2) || /^\d+$/.test(word)) continue;
    out.add(stem(word));
  }
  return out;
}

// The same word in two forms: approve and approval, limit and limits, or one with a letter put in front, as Hebrew does.
const same = (a, b) => {
  if (a === b) return true;
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  if (!LONG_WORDS.test(x)) return x.length >= 3 && y.length - x.length <= 2 && y.includes(x);
  return x.length >= 5 && y.startsWith(x.slice(0, Math.max(5, x.length - 2)));
};
const has = (words, w) => words.has(w) || [...words].some((x) => same(x, w));
const scripts = (t) => new Set(["Latin", "Cyrillic", "Greek", "Han", "Hebrew", "Arabic", "Hangul", "Thai", "Devanagari", "Hiragana", "Katakana"].filter((x) => new RegExp(`\\p{Script=${x}}{2}`, "u").test(t)));

// How much two texts under one number share: the part of the shorter one's words that the other has too, 0 to 1. null
// is too little to go on: under three words, two alphabets, or a note about the decision instead of its words.
function shared(here, list) {
  const [a, b] = [without(here), without(list)];
  const [x, y] = [wordsOf(a), wordsOf(b)].sort((p, q) => p.size - q.size);
  // A note about the decision, not its words.
  if (x.size < 3 || /^(?:as proposed|approved|agreed|confirmed|replaced|superseded)(?:$|[,.;:)]| (?:by|on|in|with|as)\b)/i.test(a)) return null;
  const [sa, sb] = [scripts(a), scripts(b)];
  if (![...sa].some((k) => sb.has(k))) return null;
  return [...x].filter((w) => has(y, w)).length / x.size;
}

// Under one word in five, the two can't be the same decision.
export const meansSomethingElse = (here, list) => (shared(here, list) ?? 1) < 0.2;
// Under half, a reader has to say. Asked only of a number another story gave out: that is where two stories that were
// written at the same time collide, and everyday words such as "field" or "target" hide it. A story's own decision
// may read quite differently in its brief.
const mayMeanSomethingElse = (here, list) => (shared(here, list) ?? 1) < 0.5;

// ---- the list and the briefs ----

const plain = (t) => t.replace(/`[^`]*`/g, " ").replace(/\*\*/g, "");

// The list items under a brief's heading, each with the lines it runs on to. Code blocks are examples.
function itemsUnder(brief, heading) {
  const lines = (brief.replace(/^```[\s\S]*?^```/gm, "").split(new RegExp(`^## ${heading}\\s*$`, "im"))[1]?.split(/^## /m)[0] ?? "").split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const m = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)$/);
    if (m) out.push(m[1]);
    else if (out.length && line.trim()) out[out.length - 1] += ` ${line.trim()}`;
  }
  return out;
}

// An entry of a Decided list that starts with one number: { id, says }. A number in backticks is an example; the
// words in backticks after it are part of what was decided.
function entry(item) {
  const starts = /^\[?(D-\d+)\b\]?\s*([\s\S]*)$/;
  const m = starts.test(plain(item).trim()) && item.replace(/`|\*\*/g, "").trim().match(starts);
  if (!m || /^(?:,|and|to|through|–|-)\s*D-\d+/i.test(m[2])) return null;
  return { id: m[1], says: m[2].replace(/^[\s:.,;·–—-]+/, "").trim() };
}

function readStory(kitDir, slug, links) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  const brief = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const page = join(kitDir, "src", `flow-${slug}.html`);
  const flow = existsSync(page) ? parseFlow(pageSource(kitDir, `flow-${slug}.html`)) : null;
  const cites = new Map(); // id → { note, changes }
  const add = (id, note = "", changes = false) => { const c = cites.get(id) ?? { note: "", changes: false }; cites.set(id, { note: c.note || note, changes: c.changes || changes }); };
  const unread = []; // items under Follows that name a decision in a way nobody can read
  const listed = []; // the numbers a list item stands for, so an unknown one can be named
  for (const item of itemsUnder(brief, "Follows")) {
    const said = item.replace(/[`*[\]]/g, "").trim();
    const m = said.match(/^((?:would\s+)?changes?\s*:?\s+)?((?:D-\d+)(?:\s*(?:,|and|&|\/|–)\s*D-\d+)*)\s*([:.,;–—-]?)\s*([\s\S]*)$/i);
    if (!m) { if (/\bD-\d+/.test(said)) unread.push(said); continue; }
    const late = m[1] || m[3] ? null : m[4].match(/^changes\s*:\s*/i);
    for (const id of m[2].match(ID)) { add(id, m[4].slice(late?.[0].length ?? 0).trim(), Boolean(m[1] || late)); listed.push(id); }
  }
  const decided = itemsUnder(brief, "Decided");
  for (const item of decided) for (const id of plain(item).match(ID) ?? []) add(id);
  for (const l of links) for (const id of l.cites) if (/^D-/.test(id)) add(id, l.why);
  const entries = [...decided.map((x) => ({ ...entry(x), file: `stories/${slug}.brief.md` })), ...(flow?.decided ?? []).map((x) => ({ ...entry(x), file: `src/flow-${slug}.html` }))].filter((e) => e.id);
  // What the page says was decided counts too: older stories were decided there and not in the brief.
  // An entry that says what replaced its decision knows about the new one.
  for (const e of entries) for (const id of [e.id, e.says.match(/\b(?:superseded|replaced) by (D-\d+)\b/i)?.[1]]) if (id) add(id);
  const open = flow ? flow.open : itemsUnder(brief, "Open");
  const head = frontmatter(file) ?? {};
  return { slug, title: String(head.title ?? "").trim() || flow?.title || slug, status: String(head.status ?? flow?.status ?? "draft").trim(), cites, listed: uniq([...listed, ...entries.map((e) => e.id)]), entries, unread, asked: new Set(open.flatMap((q) => plain(q).match(ID) ?? [])), page: Boolean(flow) };
}

// Every decision and every story that cites one.
//   list      id → { id, says, about, from, date, by, now, replaces, followers, changers }
//             by: the number its row names; now: the last one that replaced it, when that is in the list
//   stories   slug → { title, status, cites, … }
//   problems  rows whose replacement can't be followed
export function readFollowing(kitDir) {
  const list = new Map();
  for (const d of readDecisions(kitDir)) if (!list.has(d.id)) list.set(d.id, { ...d, says: without(d.decision), from: slugOf(d.from), by: (`${d.decision} ${d.date} ${d.from}`.match(SUPERSEDED) ?? [])[1] ?? null, now: null, replaces: [], followers: [], changers: [] });
  const problems = [];
  for (const d of list.values()) {
    const seen = [];
    for (let x = d; x?.by && !seen.includes(x); x = list.get(x.by)) { seen.push(x); if (x.by === d.id) { problems.push({ ids: seen.map((y) => y.id), why: "circle" }); break; } }
  }
  for (const ids of new Set(problems.map((p) => p.ids).flat())) list.get(ids).circle = true;
  for (const d of list.values()) if (d.circle) d.by = null;
  const circles = new Map(problems.map((p) => [[...p.ids].sort().join(), p]));
  const missing = [];
  for (const d of list.values()) {
    if (!d.by) continue;
    let x = d;
    while (x?.by) x = list.get(x.by);
    d.now = x?.id ?? null;
    if (!list.has(d.by)) missing.push({ ids: [d.id], why: "missing", by: d.by });
    else list.get(d.by).replaces.push(d.id);
  }
  const dir = join(kitDir, "stories");
  const links = readLinks(kitDir).links;
  const stories = new Map((existsSync(dir) ? readdirSync(dir) : []).filter((n) => n.endsWith(".brief.md")).sort().map((n) => n.replace(/\.brief\.md$/, "")).map((slug) => [slug, readStory(kitDir, slug, links.filter((l) => l.from === slug))]));
  for (const st of stories.values()) for (const [id, c] of st.cites) {
    const d = list.get(id);
    if (d) (c.changes && !settledChange(list, st, id) ? d.changers : d.followers).push(st.slug);
  }
  return { list, stories, problems: [...circles.values(), ...missing] };
}

// A story has dealt with a replaced decision once it cites the one that holds now, or is where that one was made.
const knows = (list, st, id) => { const now = list.get(id)?.now; return Boolean(now) && (st.cites.has(now) || list.get(now).from === st.slug); };
const settledChange = (list, st, id) => knows(list, st, id);

// Approved stories that still follow a replaced decision, by the decision; waiting ones say it on their own row.
export function stillFollowing({ list, stories }) {
  const behind = [...stories.values()].flatMap((st) => [...st.cites.keys()].filter((id) => list.get(id)?.now && !knows(list, st, id)).map((id) => ({ id, now: list.get(id).now, slug: st.slug, status: st.status })));
  const settled = behind.filter((b) => SETTLED.includes(b.status));
  return {
    groups: uniq(settled.map((b) => b.id)).map((id) => ({ id, now: list.get(id).now, says: list.get(list.get(id).now).says, stories: settled.filter((b) => b.id === id).map((b) => b.slug) })),
    waiting: new Map(uniq(behind.filter((b) => WAITING.includes(b.status)).map((b) => b.slug)).map((slug) => [slug, behind.filter((b) => b.slug === slug)])),
  };
}

// What one story follows or would change, in the list's words, without the decisions made in it. For its page.
export function earlierDecisions({ list, stories }, slug) {
  const st = stories.get(slug);
  if (!st) return [];
  const out = [...st.cites].filter(([id]) => list.has(id) && list.get(id).from !== slug).map(([id, c]) => {
    const d = list.get(id);
    const done = knows(list, st, id);
    return { ...d, note: c.note, how: c.changes ? (done ? "changed" : "changes") : d.now && !done ? "behind" : d.by ? "replaced" : "follows" };
  });
  const order = ["changes", "behind", "changed", "follows", "replaced"];
  return out.sort((a, b) => order.indexOf(a.how) - order.indexOf(b.how) || -byNumber(a, b));
}

// ---- the build ----

const next = (list) => `D-${Math.max(0, ...[...list.keys()].map((id) => Number(id.slice(2)) || 0)) + 1}`;
const cut = (t, n = 160) => (t.length > n ? `${t.slice(0, t.lastIndexOf(" ", n) > 0 ? t.lastIndexOf(" ", n) : n)}…` : t);

// The build's findings: { errors, warnings, notes }. A story that is settled is never stopped: it gets one line.
export function decisionProblems(kitDir) {
  const all = readFollowing(kitDir);
  const { list, stories, problems } = all;
  const errors = [], warnings = [], notes = [];
  for (const p of problems) {
    warnings.push(p.why === "circle"
      ? `stories/decisions.md: ${p.ids.join(" and ")} replace each other, so neither counts as replaced. Take "superseded by" out of the one that holds`
      : `stories/decisions.md: ${p.ids[0]} is superseded by ${p.by}, which isn't in the list`);
  }
  const other = new Map(), unknown = new Map();
  // Each new decision is offered a number of its own. Two stories share one only when they say it in the same words:
  // approving a merge and approving an archive read alike and are two decisions. So where another story's words under
  // that number come close, both are shown and a reader says whether they are one.
  // A number any story uses already isn't free, except to the one story that uses it.
  const highest = Number(next(list).slice(2)) - 1;
  const users = new Map();
  for (const st of stories.values()) for (const id of st.cites.keys()) users.set(id, (users.get(id) ?? 0) + 1);
  let last = highest;
  const given = [];
  const plainly = (t) => without(t).toLowerCase().replace(/\s+/g, " ").replace(/\s*\.$/, "").trim();
  const free = (id, says, story) => {
    if (!list.has(id) && Number(id.slice(2)) > highest && users.get(id) === 1) return { number: id, like: "" };
    const others = given.filter((g) => g.id === id);
    const twin = others.find((g) => plainly(g.says) === plainly(says));
    if (twin) return { number: twin.number, like: says || twin.story === story ? "" : `\n      ${twin.story} cites ${id} too. Two decisions? Give each its own number.` };
    const near = others.map((g) => ({ ...g, close: shared(says, g.says) ?? 1 })).filter((g) => g.close >= 0.2).sort((a, b) => b.close - a.close);
    do last++; while (users.has(`D-${last}`));
    given.push({ id, says, story, number: `D-${last}` });
    return { number: `D-${last}`, like: near.length ? `\n      May be ${near.map((g) => `${g.number}, offered to ${g.story}${g.says ? `: “${cut(without(g.says))}”` : ", which gives only the number"}`).join("\n             and ")}\n      One decision? Use one number for both.` : "" };
  };
  const put = (map, st, id) => map.set(st.slug, uniq([...(map.get(st.slug) ?? []), id]));
  for (const st of stories.values()) {
    const settled = SETTLED.includes(st.status);
    const brief = `stories/${st.slug}.brief.md`;
    for (const id of st.listed) {
      if (list.has(id)) continue;
      if (settled) { put(unknown, st, id); continue; }
      const { number, like } = free(id, st.entries.find((e) => e.id === id && e.says)?.says ?? "", st.slug);
      errors.push(`${brief}: ${id} isn't in stories/decisions.md\n      New decision? Give it a row there; ${number} is free.${like}`);
    }
    for (const u of st.unread) warnings.push(`${brief}: ## Follows can't read "${cut(u, 80)}". Write "- D-12", or "- changes D-9: what changes"`);
    const said = new Set();
    for (const e of st.entries) {
      const d = list.get(e.id);
      if (!d || said.has(e.id)) continue;
      const sure = meansSomethingElse(e.says, d.decision);
      if (!sure && (settled || d.from === st.slug || !stories.has(d.from) || !mayMeanSomethingElse(e.says, d.decision))) continue;
      said.add(e.id);
      if (settled) { put(other, st, e.id); continue; }
      const { number, like } = free(e.id, e.says, st.slug);
      if (!sure) {
        warnings.push(`${e.file}: ${e.id} may mean two things\n      here   “${cut(without(e.says))}”\n      list   “${cut(d.says)}” (from ${d.from})\n      The same decision? Write only the number. A new one? Give it its own number and a row in stories/decisions.md; ${number} is free.${like}`);
        continue;
      }
      errors.push(`${e.file}: ${e.id} means two things\n      here   “${cut(without(e.says))}”\n      list   “${cut(d.says)}”${d.from ? ` (from ${d.from})` : ""}\n      New decision? Give it its own number, ${number}, and a row in stories/decisions.md.${like}\n      The same one? Write only the number: the page takes the words from the list.`);
    }
    if (!WAITING.includes(st.status)) continue;
    for (const [id, c] of st.cites) {
      const d = list.get(id);
      if (!c.changes || !d || knows(list, st, id) || st.asked.has(id)) continue;
      errors.push(d.now
        ? `${brief}: changes ${id}, which ${d.now} has replaced. Add ${d.now} under ## Follows, with what it means here`
        : `${brief}: changes ${id} (“${cut(d.says, 90)}”) and nobody is asked. Add a question that names ${id} under Open${st.page ? " on the page" : ""}, or follow it as it is`);
    }
  }
  const named = (map) => [...map].map(([slug, ids]) => `${slug} (${ids.join(", ")})`).join(", ");
  const line = (map, one, many) => { if (map.size) notes.push(`note  decisions: ${map.size === 1 ? `1 approved story ${one}` : `${map.size} approved stories ${many}`}: ${named(map)}. ${map.size === 1 ? "Its" : "Their"} next version must not.`); };
  line(other, "uses a number for something else", "use a number for something else");
  line(unknown, "cites a number that isn't in the list", "cite a number that isn't in the list");
  return { errors, warnings, notes };
}

// An entry under #decided that is only a number gets the list's words, on the page and in its markdown twin.
export function fillDecided(html, words) {
  const block = blockById(html, "decided");
  if (!block) return html;
  const filled = block.replace(/(<li\b[^>]*>)([\s\S]*?)(<\/li>)/gi, (m, open, inner, close) => {
    const id = inner.replace(/<[^>]+>/g, "").trim().match(/^(D-\d+)[.:]?$/)?.[1];
    const says = id && words.get(id);
    return says ? `${open}<b>${id}</b> ${esc(says)}${close}` : m;
  });
  return filled === block ? html : html.replace(block, () => filled);
}
export const decisionWords = (kitDir) => new Map(readDecisions(kitDir).map((d) => [d.id, without(d.decision)]));

// ---- the question ----

const MOST = 8;
const WORDS_ONLY = "Matched by words, and a decision can touch this in other words: node kit/ask.mjs decisions lists them all";

// The decisions that touch some words and tables, best match first. What a decision is about counts most; among its
// own words a rare one counts more, and from ten decisions up a word that over a third of them use doesn't count.
// says: all the words there are, held against what a decision is about, which somebody chose.
// asked: the words are a short question, so one is enough; a whole story shares a word or two with nearly all.
function touching(list, { words, says = words, tables = [], asked }) {
  const now = [...list.values()].filter((d) => !d.by);
  const own = new Map(now.map((d) => [d.id, wordsOf(d.says, 3)]));
  const seen = new Map();
  const spread = (w) => { if (!seen.has(w)) seen.set(w, now.filter((d) => has(own.get(d.id), w)).length); return seen.get(w); };
  const used = new Set(tables.map((t) => t.toLowerCase()));
  return now.map((d) => {
    const about = d.about.filter((a) => used.has(a.toLowerCase()) || ((w) => w.size > 0 && [...w].every((x) => has(says, x)))(wordsOf(a, 2)));
    const shared = [...own.get(d.id)].filter((w) => has(words, w) && !(now.length >= 10 && spread(w) > now.length / 3));
    const weight = shared.reduce((n, w) => n + Math.log(1 + now.length / Math.max(1, spread(w))), 0);
    const enough = asked ? shared.length > 0 : shared.length >= 2;
    return { d, about, shared, score: about.length * 10 + (asked ? weight : weight / Math.sqrt(own.get(d.id).size)), ok: about.length > 0 || enough };
  }).filter((x) => x.ok).sort((a, b) => b.score - a.score || byNumber(b.d, a.d));
}

// What a story is about: the words of its title and those it keeps coming back to. A word said once is in passing.
function storyWords(st) {
  const said = [st.title, ...(st.lines ?? []).map((l) => l[1])];
  const often = new Map();
  for (const line of said) for (const w of wordsOf(line, 3)) often.set(w, (often.get(w) ?? 0) + 1);
  return { says: new Set(often.keys()), words: new Set([...wordsOf(st.title, 3), ...[...often].filter(([, n]) => n >= 3).map(([w]) => w)]) };
}
// A word without its ending, as the decision writes it.
const written = (says, w) => String(says).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.find((x) => stem(x) === w) ?? w;
const why = (m) => (m.about.length ? `matches ${m.about.join(", ")}` : `shares the words ${m.shared.slice(0, 4).map((w) => written(m.d.says, w)).join(", ")}`);

export const verbs = {
  decisions: {
    use: "decisions [story|table|D-n|words]",
    does: "the decisions that touch a story, a table or some words, and who follows each; without a name, every decision",
    run(args, { data, index, flags }) {
      const { list, stories } = index.following;
      const name = args.join(" ").trim();
      if (!list.size) return { ok: false, answer: "This kit has no decisions yet. They are rows in stories/decisions.md: | ID | Decision | Date | From | About |" };
      const facts = (d, slug = "") => [
        d.about.length && `about ${d.about.join(", ")}`,
        d.from && `from ${d.from}`,
        ...(d.by ? [`replaced by ${d.now ?? d.by}`, ((f) => f.length && `still followed by ${f.join(", ")}`)(d.followers.filter((x) => x !== slug && d.now && !knows(list, stories.get(x), d.id)))] : [
          ((f) => f.length && `followed by ${f.join(", ")}`)(d.followers.filter((x) => x !== slug)),
          ((c) => c.length && `${c.join(", ")} would change it`)(d.changers.filter((x) => x !== slug)),
        ]),
      ].filter(Boolean);
      const shape = (d, slug) => ({ id: d.id, decision: d.says, about: d.about, from: d.from || null, date: d.date, replacedBy: d.by ? d.now ?? d.by : null, followedBy: d.followers.filter((x) => x !== slug), wouldChange: d.changers.filter((x) => x !== slug) });
      const width = Math.max(...[...list.keys()].map((id) => id.length)) + 2;
      const row = (d, { head = null, more = [], slug = "" } = {}) => {
        const at = `${head === null ? "" : head.padEnd(9)}${d.id.padEnd(width)}`;
        const under = [...facts(d, slug), ...more].join(" · ");
        return [`${at}${d.says}`, ...(under ? [`${" ".repeat(at.length)}${under}`] : [])];
      };
      const cap = (found) => (flags.all ? found : found.slice(0, MOST));
      const rest = (found) => (found.length > MOST && !flags.all ? `${found.length - MOST} more: add --all` : "");
      const every = `node kit/ask.mjs decisions lists all ${list.size}`;

      if (!name) {
        const old = [...list.values()].filter((d) => d.by).length;
        const rows = [...list.values()].sort(byNumber);
        return { ok: true, answer: `${s(rows.length, "decision")}${old ? `, ${old} of them replaced` : ""}`, rows: rows.map((d) => row(d)), json: { decisions: rows.map((d) => shape(d)) } };
      }
      const ids = /^(?:D-\d+[\s,]*)+$/i.test(name) ? uniq(name.toUpperCase().match(ID)) : [];
      if (ids.length) {
        const lost = ids.filter((id) => !list.has(id));
        if (lost.length) return { ok: false, answer: `No ${lost.join(", ")} in stories/decisions.md. The next free number is ${next(list)}`, json: { error: "unknown decision", name } };
        const shown = uniq(ids.flatMap((id) => [id, list.get(id).now].filter(Boolean))).map((id) => list.get(id));
        return { ok: true, answer: s(shown.length, "decision"), rows: shown.map((d) => row(d)), json: { decisions: shown.map((d) => shape(d)) } };
      }

      const key = name.toLowerCase().replace(/^flow-/, "").replace(/\.(?:html|brief\.md|md)$/, "");
      const story = index.stories.find((x) => x.slug === key || (/^\d+$/.test(key) && String(x.num) === key) || [x.title, x.short].some((t) => t && t.toLowerCase() === key));
      if (story) {
        const st = stories.get(story.slug);
        const { slug } = story;
        const cited = st ? earlierDecisions(index.following, slug) : [];
        const made = [...list.values()].filter((d) => d.from === slug && !d.by).sort(byNumber);
        const says = { changes: "changes", behind: "old", changed: "changed", follows: "follows", replaced: "replaced" };
        const n = (how) => cited.filter((d) => d.how === how).length;
        const skip = new Set([...cited, ...made].map((d) => d.id));
        const tables = [...(index.model?.used?.get(slug)?.roles?.keys() ?? [])];
        const maybe = touching(list, { ...storyWords(story), tables, asked: false }).filter((m) => !skip.has(m.d.id));
        const total = cited.length + made.length;
        const parts = [n("follows") && `follows ${n("follows")}`, n("changes") && `would change ${n("changes")}`, n("changed") && `changed ${n("changed")}`, n("behind") && `still follows ${n("behind")} that ${n("behind") === 1 ? "was" : "were"} replaced`, n("replaced") && `names ${n("replaced")} already replaced`, made.length && `made ${made.length}`].filter(Boolean);
        const listed = [...cited.map((d) => row(d, { head: says[d.how], slug, more: d.note ? [`here: ${d.note}`] : [] })), ...made.map((d) => row(d, { head: "made", slug }))];
        const shown = cap(maybe).map((m) => row(m.d, { head: "look", slug, more: [why(m)] }));
        if (shown.length && listed.length) shown[0] = ["", `Not in the story yet, and may touch it: ${maybe.length}`, ...shown[0]];
        return {
          ok: true,
          answer: total ? `${total === 1 ? "1 decision touches" : `${total} decisions touch`} this story: it ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}` : maybe.length ? `${slug} cites no decision. ${maybe.length} may touch it` : `${slug} cites no decision, and none shares its words. ${every}`,
          rows: [...listed, ...shown],
          after: [rest(maybe), WORDS_ONLY].filter(Boolean).join("\n"),
          json: { story: slug, decisions: [...cited.map((d) => ({ ...shape(d, slug), how: d.how, note: d.note || null })), ...made.map((d) => ({ ...shape(d, slug), how: "made", note: null }))], maybe: cap(maybe).map((m) => ({ ...shape(m.d, slug), why: why(m) })), more: maybe.length - cap(maybe).length },
        };
      }
      const table = (data.tables ?? []).find((t) => [t.name, t.plain].some((x) => String(x).toLowerCase() === name.toLowerCase()));
      // One word with a dash in it is a story's name, so a slip there gets the closest names, not a search.
      if (!table && args.length === 1 && /^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(name) && !touching(list, { words: wordsOf(name, 3), asked: true }).length) {
        return { ok: false, answer: `No story "${name}". Closest: ${closest(name, index.stories.map((x) => ({ slug: x.slug, names: [x.slug, x.title] }))).map((x) => x.slug).join(", ")}`, json: { error: "unknown story", name } };
      }
      const found = touching(list, { words: wordsOf(table ? `${table.name} ${table.plain}` : name, 3), tables: table ? [table.name, table.plain] : [name], asked: true });
      return {
        ok: true,
        answer: found.length ? `${found.length === 1 ? "1 decision touches" : `${found.length} decisions touch`} "${name}"` : `No decision shares words with "${name}". ${every}`,
        rows: cap(found).map((m) => row(m.d)),
        after: found.length ? [rest(found), WORDS_ONLY].filter(Boolean).join("\n") : "",
        json: { [table ? "table" : "words"]: table ? table.name : name, decisions: cap(found).map((m) => shape(m.d)), more: found.length - cap(found).length },
      };
    },
  },
};
