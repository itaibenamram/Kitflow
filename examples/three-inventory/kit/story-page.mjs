// Kitflow story page. Puts a story page in the order its owner reads it, whatever order it was written in:
//   name and facts · the story · a strip of small screens · what needs you · every screen in full ·
//   what changed, what was decided, what is left out · one closed row for each part only builders need
// and writes every status word from the record: the story's from its brief, each check's from stories/checks.md.
// It works on the finished HTML, so a story written before this gets the page with the next build.
// Imported by build.mjs and storybook.mjs; copied from the plugin, don't edit.
import { parseModel } from "./erd.mjs";
import { dataToggle, MODEL_CSS, numberFields, stepData, storyData, storyScript } from "./model-page.mjs";
import { codeHtml } from "./parts.mjs";
import { choicesOf, PLAY_CSS, PLAY_SCRIPT, playButton, playSteps, stepAsk } from "./play.mjs";
import { BUILT, meta, STATUSES, text } from "./validate.mjs";

const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TONE = { approved: "ok", shipped: "ok", "in development": "acc", [BUILT]: "acc", "for approval": "warn", changed: "warn", reopened: "warn" };
export const NEEDS_OWNER = ["for approval", "changed", "reopened"];

// ---- reading HTML ----

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const CLOSES_P = new Set(["address", "article", "aside", "blockquote", "details", "div", "dl", "figure", "footer", "form", "h1", "h2", "h3", "h4", "header", "hr", "main", "nav", "ol", "p", "pre", "section", "table", "ul"]);
const TAG = /<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

// The elements directly inside html, in order, and any text between them: { tag, open, html }. It stops at a closing
// tag that nothing here opened, and end says where that was, so it also finds where an element ends.
export function childrenOf(html, from = 0) {
  const kids = [];
  const stack = [];
  const tags = new RegExp(TAG.source, TAG.flags);
  tags.lastIndex = from;
  let at = from; // the end of the last whole child
  let first = null;
  const loose = (to) => { if (html.slice(at, to).replace(/<!--[\s\S]*?-->/g, "").trim()) kids.push({ tag: "", open: "", html: html.slice(at, to) }); };
  const finish = (end) => { kids.push({ tag: first.tag, open: first.open, html: html.slice(first.at, end) }); at = end; first = null; };
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    const end = m.index + m[0].length;
    const tag = (m[1] ?? m[3] ?? "").toLowerCase();
    if (!tag) continue; // a comment
    if (m[2]) {
      const k = stack.lastIndexOf(tag);
      if (k < 0) {
        if (stack.length) continue; // a stray closing tag inside a child
        loose(m.index);
        return { kids, end: m.index };
      }
      stack.length = k;
      if (!k) finish(end);
      continue;
    }
    if (stack.at(-1) === "p" && CLOSES_P.has(tag)) {
      stack.pop();
      if (!stack.length) finish(m.index);
    }
    if (!stack.length) {
      loose(m.index);
      first = { tag, open: m[0], at: m.index };
    }
    if (m[1] || VOID.has(tag) || m[4].endsWith("/")) { if (!stack.length) finish(end); }
    else stack.push(tag);
  }
  if (first) finish(html.length);
  else loose(html.length);
  return { kids, end: html.length };
}

const classes = (open) => (open.match(/\bclass="([^"]*)"/i)?.[1] ?? "").split(/\s+/);
const idOf = (open) => open.match(/\bid="([^"]*)"/i)?.[1] ?? "";
const attr = (open, name) => open.match(new RegExp(`\\b${name}="([^"]*)"`, "i"))?.[1];
const innerOf = (el) => el.html.slice(el.open.length).replace(/<\/[a-z][\w:-]*\s*>\s*$/i, "");
const H2 = /<h2\b[^>]*>([\s\S]*?)<\/h2>\s*/i;

// ---- status words ----

const WORDS = "not started|partly|done|proven|unproven|failed";
const WORD_TONE = { done: "ok", proven: "ok", partly: "warn", failed: "bad" };
const TAIL = new RegExp(`\\s*·\\s*((?:<[^>]+>\\s*)*)(?:${WORDS})((?:\\s|<\\/[a-z]+>)*)$`, "i");

// Every status word on a story's page, from the record. status and version come from the brief; word(id) is what
// the checks list says of a check, or undefined when it isn't there. The page keeps whatever the record can't answer.
export function settle(html, { status, version, word }) {
  let page = html;
  for (const [name, value] of [["version", version], ["status", status]]) {
    if (value === undefined || value === "") continue;
    const tag = `<meta name="kit:${name}" content="${esc(value)}">`;
    if (meta(page, name) === undefined) page = page.replace(/(<meta\b[^>]*name="kit:type"[^>]*>)/i, (m) => `${m}\n${tag}`);
    else page = page.replace(new RegExp(`<meta\\b[^>]*name="kit:${name}"[^>]*>`, "i"), () => tag);
  }
  if (status) page = page.replace(/(<div[^>]*class="[^"]*\bflow-head\b[^"]*"[^>]*>)([\s\S]*?)(<\/div>)/i, (_, open, head, close) =>
    open + head.replace(new RegExp(`<span\\b[^>]*class="chip[^"]*"[^>]*>\\s*(?:${[...STATUSES, BUILT].join("|")})(\\s*·\\s*v\\d+)?\\s*</span>`, "gi"), (_m, v) => `<span class="chip ${TONE[status] ?? ""}">${esc(status)}${v ? ` · v${esc(version ?? "")}` : ""}</span>`) + close);
  return needsWords(checkWords(page, word), word);
}

function checkWords(html, word) {
  let out = "";
  let at = 0;
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\bdata-check="([^"]+)"[^>]*>/gi)) {
    const now = word(m[1]);
    const from = m.index + m[0].length;
    if (now === undefined || from < at) continue;
    const { end } = childrenOf(html, from);
    const label = html.slice(from, end);
    let next = label;
    if (TAIL.test(label)) next = label.replace(TAIL, (_, open, close) => ` · ${open}${now}${close}`);
    else if (classes(m[0]).includes("check")) next = `${label.trimEnd()} · ${now}`;
    out += html.slice(at, from) + next;
    at = end;
  }
  return out + html.slice(at);
}

// The Today column of "What the screens need": a row that names checks says how they stand together.
function needsWords(html, word) {
  return html.replace(/<table[^>]*class="[^"]*\bneeds\b[^"]*"[^>]*>[\s\S]*?<\/table>/i, (table) => table.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (row) => {
    const words = [...new Set(row.replace(/<[^>]+>/g, " ").match(/\b[A-Z]{1,4}\d+\.\d+\b/g) ?? [])].map(word).filter((w) => w !== undefined);
    if (!words.length) return row;
    const now = new Set(words).size === 1 ? words[0] : words.includes("failed") ? "failed" : words.every((w) => ["proven", "unproven", "done"].includes(w)) ? "unproven" : "partly";
    return row.replace(new RegExp(`<span\\b[^>]*class="chip[^"]*"[^>]*>\\s*(?:${WORDS})(?:\\s+in\\s+([^<]*?))?\\s*</span>(?![\\s\\S]*<span\\b[^>]*class="chip)`, "i"), (_, since) => `<span class="chip${WORD_TONE[now] ? ` ${WORD_TONE[now]}` : ""}">${now}${since && ["done", "proven"].includes(now) ? ` · ${since}` : ""}</span>`);
  }));
}

// ---- the page's parts ----

// The name and the facts under it. story is an entry of the storybook's index, with its connections in story.conn;
// rows are extra lines a story may have. A line with nothing to say isn't drawn. facts are extra facts, { what, html },
// that end the facts line (the design review, reviewRow). On a phone only the status, the proof and the rows show,
// and one button opens the rest, so the screens stay on the first view.
export function storyHead(story, { rows = [], facts: extra = [], play = "" } = {}) {
  const link = (href, label) => (href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label));
  const facts = [`<span class="sp-state"><i class="sp-tone ${TONE[story.status] ?? ""}" aria-hidden="true"></i><b>${esc(story.status.replace(/^./, (c) => c.toUpperCase()))}</b>, version ${esc(story.version)}</span>`];
  if (story.brief) facts.push(`<span>Brief, no screens yet${story.planned?.screens ? ` · ${count(story.planned.screens, "screen", "screens")} planned` : ""}</span>`);
  else if (story.proof) facts.push(`<span class="sp-proof"><i class="sp-meter" aria-hidden="true"><i style="width:${story.proof.total ? Math.round((100 * story.proof.proven) / story.proof.total) : 0}%"></i></i>${esc(story.proof.sentence)}</span>`);
  else facts.push(`<span>${story.checksDone} of ${count(story.checkCount, "check", "checks")} done</span>`);
  const more = [];
  const about = [];
  const say = (what, html) => { about.push(what); more.push(`<span class="sp-x">${html}</span>`); };
  if (story.epic) say("epic", `Epic ${link(story.epicUrl, story.epicTitle || `#${story.epic}`)}`);
  if (story.issueLinks?.length) say(story.issueLinks.length === 1 ? "issue" : "issues", `${story.issueLinks.length === 1 ? "Issue" : "Issues"} ${story.issueLinks.map((i) => link(i.url, `#${i.n}`)).join(", ")}`);
  if (story.prs?.length) say(story.prs.length === 1 ? "pull request" : "pull requests", esc(story.prWords));
  if (story.history?.length) say("past versions", `Past versions ${story.history.map((h) => `<a href="${esc(h.file)}" target="_blank" title="${esc(h.status + (h.why ? ` · ${h.why}` : ""))}">v${esc(h.version)}</a>`).join(" ")}`);
  for (const f of extra) if (f?.html) say(f.what, f.html);
  const linked = [...(story.conn ?? "").matchAll(/class="sb-cn\b/g)].length;
  if (linked) about.push(count(linked, "connected story", "connected stories"));
  const button = about.length ? `<button type="button" class="sp-more" aria-expanded="false">${about.join(", ").replace(/^./, (c) => c.toUpperCase())}</button>` : "";
  return `<header class="sp-head">\n<div class="sp-name">${play}<h1>${esc(story.title)}</h1></div>\n<div class="sp-facts">${facts.join("")}${more.join("")}${button}</div>${linked ? `\n<div class="sp-facts sp-x">${story.conn}</div>` : ""}${rows.filter(Boolean).map((r) => `\n<div class="sp-facts">${r}</div>`).join("")}\n</header>`;
}

// The story's newest design review as one row of chips under its facts: Designer, what it fixed, the rules it let
// the story bend, its questions for the owner and the STYLE.md commit it judged against. The row opens the three
// lists. Once the screens changed after the review, the row only says the review is out of date, in grey. review is
// a story's entry from the storybook's index (storybook.mjs designReview); none, and there is no row.
export function reviewRow(review) {
  if (!review) return "";
  if (review.stale) return `<span class="sp-review"><span class="chip">Designer</span><span class="chip line">review out of date</span></span>`;
  const { fixed, deviations, forOwner } = review;
  const steps = (s) => (s ? `step${/\D/.test(s) ? "s" : ""} ${esc(s)}: ` : "");
  const item = (d) => `<li>${d.rule ? `<span class="mono">${esc(d.rule)}</span> ` : ""}${steps(d.steps)}${esc(d.text)}</li>`;
  const list = (title, items) => (items.length ? `<b>${title}</b><ul>${items.map(item).join("")}</ul>` : "");
  const chips = [
    `<span class="chip">Designer</span>`,
    `<span class="chip">${fixed.length} fixed</span>`,
    `<span class="chip">${count(deviations.length, "deviation", "deviations")}</span>`,
    forOwner.length ? `<span class="chip warn">${forOwner.length} for you</span>` : "",
    /^[0-9a-f]{4,40}$/i.test(review.style) ? `<span class="chip line mono">STYLE @${esc(review.style)}</span>` : "",
  ].join("");
  const body = list("Fixed", fixed) + list("Deviations", deviations) + list("For you", forOwner);
  return body ? `<details class="sp-review"><summary>${chips}</summary><div class="sp-review-in">${body}</div></details>` : `<span class="sp-review">${chips}</span>`;
}

const STEP = /<section\b[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>/gi;

// One card for each step: its number, title and checks, linked to the step. The page's script draws the step's own
// screen into it, small; without scripts it is a numbered list of links.
function stripOf(stepsHtml, story, state) {
  const found = [...stepsHtml.matchAll(STEP)];
  const cards = found.map(({ 0: open, index }, i) => {
    const step = story.steps[i] ?? { num: i + 1, title: "", checks: [] };
    const states = step.checks.map(state);
    const good = states.filter((s) => s === (story.proof ? "proven" : "done")).length;
    const failed = states.filter((s) => s === "failed").length;
    const judged = !NEEDS_OWNER.includes(story.status) && story.status !== "draft";
    const checks = judged ? `${good} of ${count(states.length, "check", "checks")} ${story.proof ? "proven" : "done"}${failed ? `, ${failed} failed` : ""}` : count(states.length, "check", "checks");
    const why = attr(open, "data-no-screen");
    const body = stepsHtml.slice(index, found[i + 1]?.index);
    const drawn = /\bclass="[^"]*\b(?:shot-)?frame\b/i.test(body);
    return `<a class="sp-card" href="#${esc(stepId(open, i))}"><span class="sp-shot${drawn ? "" : " none"}">${drawn ? "" : esc(why ? `No screen: ${text(why)}` : "This step shows no screen")}</span><span class="sp-t"><span class="sp-n">${esc(step.num || i + 1)}</span><b>${esc(step.title)}</b></span><span class="sp-c">${checks}</span></a>`;
  });
  return `<nav class="sp-strip" id="screens" aria-label="Screens" tabindex="0">\n${cards.join("\n")}\n</nav>`;
}

const stepId = (open, i) => idOf(open) || `step-${i + 1}`;

function stepsOf(html, story, model, icons) {
  let i = -1;
  const named = html.replace(STEP, (open) => { i++; return idOf(open) ? open : open.replace(/^<section\b/i, `<section id="step-${i + 1}"`); });
  const links = [...html.matchAll(STEP)].map((m, k) => `<a href="#${esc(stepId(m[0], k))}"${story.steps[k]?.title ? ` title="${esc(story.steps[k].title)}"` : ""}>${esc(story.steps[k]?.num || k + 1)}</a>`);
  // The fields of each screen: numbered on the screen and listed under it, before the step's words.
  const opens = [...named.matchAll(STEP)];
  const steps = opens.length && model?.used?.has(story.slug) ? named.slice(0, opens[0].index) + opens.map((m, k) => withData(named.slice(m.index, opens[k + 1]?.index), m[0], model, story.slug, k, icons)).join("") : named;
  const marked = model?.used?.get(story.slug)?.steps.some((s) => s.fields.some((f) => f.n));
  // What each main screen answers, and the ways it is drawn, above its frames.
  const asks = playSteps(html).map(stepAsk);
  let j = -1;
  const asked = steps.replace(STEP, (open) => { j++; return `${open}${asks[j] ? `\n${asks[j]}` : ""}`; });
  return `<div class="sp-steps">\n<nav class="sp-bar" aria-label="Go to a screen"><a class="sp-up" href="#screens">Screens</a>${links.join("")}${marked ? dataToggle : ""}</nav>\n${asked}\n</div>`;
}

function withData(part, open, model, slug, k, icons) {
  const list = stepData(model, slug, k, icons);
  const html = numberFields(part, model, slug, k);
  if (!list) return html;
  const { kids, end } = childrenOf(html, open.length);
  const last = kids.findLast((x) => classes(x.open).includes("cap")) ?? kids.findLast((x) => /<h3\b/i.test(x.html));
  const at = last ? html.lastIndexOf(last.html, end) : end;
  return `${html.slice(0, at)}${list}\n${html.slice(at)}`;
}

// What the owner is asked: the approval while the story waits for one, and its open questions.
function forYou(open, status, choices = []) {
  const ask = NEEDS_OWNER.includes(status) ? `${choices.map((c) => `<li>Step ${c.n} is drawn in ${c.names.length} ways: ${esc(c.names.join(", or "))}. Play the story and keep one.</li>`).join("")}<li>Approve this story, or mark changes on it.</li>` : "";
  const rest = open ? innerOf(open).replace(H2, "").replace(/<li\b[^>]*>[\s\S]*?<\/li>\s*/gi, (li) => (/^approve/i.test(text(li)) ? "" : li)) : "";
  if (!ask && !text(rest)) return "";
  const list = /<ol\b[^>]*>/i.test(rest) ? rest.replace(/<ol\b[^>]*>/i, (m) => m + ask) : `${ask ? `<ol class="open-q">${ask}</ol>` : ""}${rest}`;
  return `<section class="sp-you" id="open">\n<h2>For you</h2>\n${list.trim()}\n</section>`;
}

// What the story follows and would change among the decisions made before it, in the main list's words. Open while the
// owner has the story to approve. earlier: decisions.mjs earlierDecisions, each with its headline and its story's name.
const HOW = { follows: ["follows"], changes: ["would change", "warn"], behind: ["follows the old one", "warn"], changed: ["changed"], replaced: ["replaced"] };
function earlierFold(earlier, status) {
  if (!earlier.length) return "";
  const n = (how) => earlier.filter((d) => d.how === how).length;
  const sum = [n("follows") && `follows ${n("follows")}`, n("changes") && `would change ${n("changes")}`, n("changed") && `changed ${n("changed")}`, n("behind") && `follows ${n("behind")} already replaced`].filter(Boolean).join(" · ");
  const row = (d) => {
    const [word, tone] = HOW[d.how];
    const gone = ["behind", "changed", "replaced"].includes(d.how) && (d.now ?? d.by);
    const of = [d.from && `From ${d.story ? `<a href="flow-${esc(d.from)}.html">${esc(d.story)}</a>` : esc(d.from)}`, d.note && `This story: ${esc(d.note)}`].filter(Boolean);
    return `<div class="sp-dec${d.how === "changed" || d.how === "replaced" ? " old" : ""}"><span class="id">${esc(d.id)}</span><span class="hl">${esc(d.headline)}</span><span class="dt">${tone ? `<i class="sp-dot ${tone}" aria-hidden="true"></i>` : ""}${word}${gone ? `, now ${esc(gone)}` : ""}</span>${d.why ? `<span class="why">${esc(d.why)}</span>` : ""}${of.length ? `<span class="of">${of.map((x) => `<span>${x}</span>`).join("")}</span>` : ""}</div>`;
  };
  return `<details class="sp-earlier" id="earlier"${NEEDS_OWNER.includes(status) ? " open" : ""}><summary><b>Earlier decisions</b><span>${sum}</span></summary>\n${earlier.map(row).join("\n")}\n</details>`;
}

// The same list on a game mechanic, whose page keeps its own order: above its open questions.
export function mechanicWithEarlier(page, { story, earlier = [] }) {
  const fold = earlierFold(earlier, story.status);
  return fold ? page.replace(/(?=<section\b[^>]*id="(?:open|decided)")/i, () => `<style>${EARLIER_CSS}</style>\n${fold}\n`) : page;
}

// The files a line of a file list starts with: "NEW core/a.mjs  why", "README.md", "kit/kit.css, kit/src/kit.html".
const PART = "[\\w@.*()[\\]{}-]+";
const FILE = `(?:${PART}(?:\\/${PART})+|[\\w@-][\\w@.-]*\\.[a-z]{1,8})(?![\\w/])`;
const FILES = new RegExp(`^\\s*(?:(?:NEW|ADDED|CHANGED|REMOVED|MOVED|EDIT|[+~*-])\\s+)?(${FILE}(?:,\\s*${FILE})*)`, "i");

// What a closed row holds, in a few words, so it can be skipped without opening it.
function gist(part) {
  const { html } = part;
  const rows = [...html.matchAll(/<tr\b/gi)].length - [...html.matchAll(/<table\b/gi)].length;
  if (part.kind === "roles") return count([...html.matchAll(/<li\b/gi)].length, "role", "roles");
  if (part.kind === "ops") return count(childrenOf(innerOf(part)).kids.length, "choice", "choices");
  if (part.kind === "needs") return count(rows, "row", "rows");
  if (part.id === "edges" || /^edge cases/i.test(part.title)) {
    const cases = rows > 0 ? rows : [...html.matchAll(/<li\b/gi)].length;
    return cases ? count(cases, "case", "cases") : "";
  }
  if (part.things) return count(part.things, "thing", "things");
  if (part.id === "code-hygiene" || /^(?:code hygiene|files?\b)/i.test(part.title)) {
    const files = [...html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi)].flatMap((m) => m[1].replace(/<[^>]+>/g, "").split("\n")).reduce((n, l) => n + (l.match(FILES)?.[1].split(",").length ?? 0), 0);
    return files ? count(files, "file", "files") : "";
  }
  return "";
}

const kindOf = (el) => {
  const c = classes(el.open);
  const id = idOf(el.open);
  if (c.includes("flow-head")) return "head";
  if (c.includes("story")) return "story";
  if (c.includes("steps")) return "steps";
  if (id === "open") return "open";
  if (["changed", "decided", "left-out"].includes(id)) return id;
  if (c.includes("roles")) return "roles";
  if (c.includes("needs")) return "needs";
  if (id === "decisions" || c.includes("ops")) return "ops";
  return el.tag === "section" ? "module" : "other";
};
const TITLES = { roles: "Roles", ops: "Key decisions", needs: "What the screens need", other: "Notes" };

// raw is the page as it was written (its data models are drawn by now, and a drawing can't be counted).
const thingsIn = (raw, id) => {
  const block = raw.match(new RegExp(`<section[^>]*id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>([\\s\\S]*?)</section>`, "i"))?.[1] ?? "";
  return [...block.matchAll(/<pre[^>]*class="[^"]*\bmodel\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi)].reduce((n, m) => n + parseModel(m[1]).things.length, 0);
};

// The kit parts the story's screens draw, each with its component in the code, as the first closed row for builders.
const REUSE = "Reuse a linked component. For one that isn't linked, look in the code before you build it, then link it.";
function partsRow(list) {
  if (!list.length) return "";
  const line = (p) => `<div class="sp-part"><b>${esc(p.name)}</b><span class="c">${p.code.length ? p.code.map(codeHtml).join(", ") : "none linked yet"}</span><span class="n">${p.steps.length === 1 ? "step" : "steps"} ${esc(p.steps.join(", "))}${p.estimate ? ' · <span title="Found by its class on the story\'s screens">estimate</span>' : ""}</span></div>`;
  return `<details class="sp-row" id="kit-parts"><summary><b>Kit parts in the code</b><span>${count(list.length, "part", "parts")} · ${list.filter((p) => p.code.length).length} linked</span></summary>\n<div class="sp-in">${list.map(line).join("\n")}\n<p class="sm mute">${esc(REUSE)}</p></div></details>`;
}

// The page in its owner's order. story is its entry in the storybook's index, state(id) how a check stands, and rows
// the extra lines under its facts. A page this can't read (no .page, story or steps) comes back as it was, with why.
export function arrange(page, { story, state, raw = page, rows = [], facts = [], model = null, icons = "", earlier = [], parts: kitParts = [] }) {
  const open = page.match(/<(?:div|main)\b[^>]*class="(?:[^"]*\s)?page(?:\s[^"]*)?"[^>]*>/i);
  if (!open) return { page, problem: 'has no <div class="page">, so it keeps its old layout' };
  const from = open.index + open[0].length;
  const { kids, end } = childrenOf(page, from);

  const parts = [];
  let heading = null;
  for (const el of kids) {
    if (el.tag === "h2") { if (heading) parts.push({ kind: "other", title: text(heading.html), html: "", open: "", id: "" }); heading = el; continue; }
    const kind = el.tag === "script" || el.tag === "style" ? "code" : kindOf(el);
    const last = parts.at(-1);
    // Loose parts that follow each other under one heading stay together.
    if (kind === "other" && !heading && last?.kind === "other") { last.html += `\n${el.html}`; continue; }
    parts.push({ ...el, kind, id: idOf(el.open), heading, title: text(heading ? innerOf(heading) : el.html.match(H2)?.[1] ?? "") });
    heading = null;
  }
  if (heading) parts.push({ kind: "other", title: text(heading.html), html: "", open: "", id: "" });

  const all = (kind) => parts.filter((p) => p.kind === kind);
  const [head] = all("head");
  const [said] = all("story");
  const [steps, ...moreSteps] = all("steps");
  if (!head || !said || !steps) return { page, problem: `has no ${!head ? ".flow-head" : !said ? 'class="story"' : 'class="steps"'} directly inside .page, so it keeps its old layout` };

  // Anything in the header besides its name and chips is kept with the notes.
  const extra = childrenOf(innerOf(head)).kids.filter((k) => !["h1", "a"].includes(k.tag) && !classes(k.open).some((c) => ["chip", "grow", "row"].includes(c)));
  const kept = (kind) => all(kind).map((p) => `${p.heading ? `${p.heading.html}\n` : ""}${p.html}`);
  // The real tables take the place of a hand-drawn data model once the build found all it shows.
  const used = model?.used?.get(story.slug);
  const modules = all("module").flatMap((p) => {
    if (!used?.replaces || !(p.id === "data-model" || /^data model$/i.test(p.title))) return [p];
    const html = p.html.replace(/<div class="erd-wrap">[\s\S]*?<\/svg>\s*<\/div>/gi, "");
    return text(html.replace(H2, "")) ? [{ ...p, html }] : [];
  });
  const builder = [...all("roles"), ...all("ops"), ...modules, ...all("needs"), ...parts.filter((p) => p.kind === "other" && p.title)];
  const notes = [...extra, ...parts.filter((p) => p.kind === "other" && !p.title)];
  const row = (p) => {
    const sum = gist({ ...p, things: p.kind === "module" && p.id ? thingsIn(raw, p.id) : 0 });
    return `<details class="sp-row"><summary><b>${esc(p.title && p.kind !== "roles" ? p.title : TITLES[p.kind] ?? p.id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()))}</b>${sum ? `<span>${sum}</span>` : ""}</summary>\n<div class="sp-in">${p.heading ? p.html : p.html.replace(H2, "")}</div>\n</details>`;
  };
  const closed = [partsRow(kitParts), ...builder.map(row)].filter(Boolean);
  if (notes.length) closed.push(row({ kind: "other", title: "", id: "", html: notes.map((n) => n.html).join("\n") }));

  const play = playButton(story, steps.html);
  const body = [
    storyHead(story, { rows, facts, play }),
    said.html,
    stripOf(steps.html, story, state),
    storyData(model, story, icons),
    forYou(all("open")[0], story.status, choicesOf(steps.html)),
    earlierFold(earlier, story.status),
    stepsOf(steps.html, story, model, icons),
    ...moreSteps.map((p) => p.html),
    ...kept("changed"), ...kept("decided"), ...kept("left-out"),
    closed.length ? `<section class="sp-builders" id="builders">\n<h2 class="sec-hd">For builders</h2>\n${closed.join("\n")}\n</section>` : "",
    ...all("code").map((p) => p.html),
  ].filter(Boolean);
  return { page: withParts(`${page.slice(0, from)}\n${body.join("\n")}\n${page.slice(end)}`, used && story.slug) };
}

// A story that is only a brief gets the same name and facts above the brief itself.
export function arrangeBrief(page, { story, rows = [], model = null, icons = "", earlier = [] }) {
  return withParts(page.replace(/<div[^>]*class="[^"]*\bflow-head\b[^"]*"[^>]*>[\s\S]*?<\/div>/i, () => `${storyHead(story, { rows })}\n${storyData(model, story, icons)}${earlierFold(earlier, story.status)}`), model?.used?.has(story.slug) && story.slug);
}

const played = (page) => page.includes('class="pl-open"');
const withParts = (page, slug) => page.replace(/<\/head>/i, () => `${CSS}${played(page) ? `\n<style>/* kitflow-play */\n${PLAY_CSS}</style>` : ""}${slug ? `\n<style>${MODEL_CSS}</style>` : ""}\n</head>`).replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, (close) => `${SCRIPT}${played(page) ? `\n${PLAY_SCRIPT}` : ""}${slug ? `\n${storyScript(slug)}` : ""}\n${close}`);

const EARLIER_CSS = `.sp-earlier{max-width:860px;margin:18px 0;border:1px solid var(--line);border-radius:var(--r);background:var(--panel);overflow:hidden}
.sp-earlier>summary{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 14px;box-sizing:border-box;list-style:none;cursor:pointer;color:var(--ink)}
.sp-earlier>summary::-webkit-details-marker{display:none}
.sp-earlier>summary::before{content:"";flex:none;width:6px;height:6px;border:solid var(--mute);border-width:0 1.5px 1.5px 0;transform:rotate(-45deg)}
.sp-earlier[open]>summary::before{transform:rotate(45deg)}
.sp-earlier>summary b{font-weight:600}.sp-earlier>summary span{margin-left:auto;color:var(--mute);font-size:var(--fs-sm)}
.sp-dec{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:3px 12px;padding:10px 14px;border-top:1px solid var(--line)}
.sp-dec .id{min-width:4ch;padding-top:2px;font-family:var(--mono);font-size:var(--fs-xs);color:var(--faint)}
.sp-dec .hl{font-weight:600;color:var(--ink)}.sp-dec.old .hl{color:var(--mute);text-decoration:line-through;text-decoration-color:var(--line2)}
.sp-dec .dt{font-size:var(--fs-xs);color:var(--mute);white-space:nowrap}
.sp-dec .why,.sp-dec .of{grid-column:2/-1;font-size:var(--fs-sm);color:var(--ink2)}
.sp-dec .of{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:var(--fs-xs);color:var(--mute)}.sp-dec .of a{color:var(--acc)}
.sp-dot{display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:50%;background:var(--line2)}.sp-dot.warn{background:var(--warn)}
`;

// Drawn with the kit's own tokens, and kept here rather than in kit.css so a kit that already exists gets it too.
const CSS = `<style>/* kitflow-story */
.sp-name{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.sp-name .pl-open{order:1}
.sp-head h1{margin:0;font-size:24px;line-height:1.25;letter-spacing:-.015em}
.sp-facts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin-top:8px;font-size:var(--fs-sm);color:var(--mute)}
.sp-facts a{color:var(--acc)}
.sp-state{color:var(--ink2)}.sp-state b{color:var(--ink);font-weight:600}
.sp-tone{display:inline-block;width:3px;height:13px;margin-right:8px;border-radius:2px;background:var(--line2);vertical-align:-2px}
.sp-tone.ok{background:var(--ok)}.sp-tone.warn{background:var(--warn)}.sp-tone.acc{background:var(--acc)}
.sp-meter{display:inline-block;width:56px;height:5px;margin-right:8px;border-radius:3px;background:var(--line2);vertical-align:2px;overflow:hidden}
.sp-meter>i{display:block;height:100%;background:var(--ok)}
.sp-more{display:none}
.sp-x:has(>.sp-review[open]){flex-basis:100%}.sp-review{display:block}.sp-review>summary,span.sp-review{display:flex;flex-wrap:wrap;align-items:center;gap:6px;list-style:none;cursor:pointer}
span.sp-review{cursor:default}.sp-review>summary::-webkit-details-marker{display:none}
.sp-review>summary:hover .chip{border-color:var(--acc)}
.sp-review-in{display:grid;gap:4px;max-width:860px;margin-top:8px;padding:12px 14px;border:1px solid var(--line);border-radius:var(--r);background:var(--panel);color:var(--ink2)}
.sp-review-in b{color:var(--ink);font-weight:600}.sp-review-in ul{margin:0 0 6px;padding-left:18px}.sp-review-in li{margin:2px 0}
.sp-review-in .mono{font-size:var(--fs-xs);color:var(--faint)}
.sb-conn{display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px 14px}
.sb-conn>b{font-weight:500;color:var(--ink2)}
.sb-cn{display:inline-flex;align-items:center;gap:4px}
.sb-cite{font-family:var(--mono);font-size:11px}
.sb-conn.warn>b,.sp-facts .sb-conn.warn a{color:var(--warn)}
.sb-morebtn{border:0;background:none;padding:0;font:inherit;color:var(--mute);text-decoration:underline dotted;cursor:pointer}
.sb-conn:not(.open) .sb-x5,.sb-conn .sb-m3,.sb-conn.open .sb-morebtn{display:none}
.sp-strip{display:flex;align-items:flex-start;gap:14px;margin:18px -2px 6px;padding:4px 2px 10px;overflow-x:auto;scroll-margin-top:calc(var(--sp-top,0px) + 12px)}
.sp-card{flex:none;display:grid;width:180px;color:var(--ink);text-decoration:none}
.sp-card.phone{width:142px}.sp-card.desktop{width:378px}
.sp-shot{position:relative;display:none;height:var(--sp-h,236px);border:1px solid var(--line2);border-radius:var(--r);background:var(--bg);overflow:hidden}
.sp-on .sp-shot{display:block}
.sp-shot.none{padding:14px;font-size:var(--fs-xs);color:var(--mute);background:var(--sunk)}
.sp-shot>div{position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none}
.sp-card:hover .sp-shot{border-color:var(--acc)}
.sp-t{display:flex;gap:7px;margin-top:8px;font-size:var(--fs-sm);line-height:1.35}.sp-t b{font-weight:600}
.sp-n{min-width:8px;color:var(--mute);font-variant-numeric:tabular-nums}
.sp-c{margin:2px 0 0 15px;font-size:var(--fs-xs);color:var(--mute)}.sp-card:nth-child(n+10) .sp-c{margin-left:23px}
.sp-you{max-width:860px;margin:14px 0 0}
.sp-you h2{margin:0 0 8px;font-size:15px}
${EARLIER_CSS}.sp-steps{margin-top:26px}
.sp-bar{position:sticky;top:var(--sp-top,0px);z-index:15;display:flex;align-items:center;gap:2px;margin:0 -4px 4px;padding:6px 4px;overflow-x:auto;background:var(--bg);border-bottom:1px solid var(--line)}
.sp-bar a{flex:none;display:grid;place-items:center;min-width:32px;height:32px;border-radius:var(--r-sm);color:var(--mute);font-size:var(--fs-sm);text-decoration:none;font-variant-numeric:tabular-nums}
.sp-bar a:hover{background:var(--sunk);color:var(--ink)}.sp-bar a.on{background:var(--sunk);color:var(--ink);font-weight:600}
.sp-bar .sp-up{padding:0 10px 0 0;margin-right:4px;color:var(--ink);font-weight:600}.sp-bar .sp-up:hover{background:none}
.sp-steps .step{scroll-margin-top:calc(var(--sp-top,0px) + 58px)}
.sp-builders{margin-top:44px}.sp-builders>h2{margin:0;border-bottom:0}
.sp-row{border-top:1px solid var(--line)}.sp-row:last-child{border-bottom:1px solid var(--line)}
.sp-row>summary{display:flex;align-items:center;gap:12px;min-height:44px;padding:4px 2px;box-sizing:border-box;list-style:none;cursor:pointer;color:var(--ink)}
.sp-row>summary::-webkit-details-marker{display:none}
.sp-row>summary b{font-weight:600}.sp-row>summary span{color:var(--mute);font-size:var(--fs-sm)}
.sp-row>summary::after{content:"";flex:none;width:7px;height:7px;margin:0 6px 0 auto;border:solid var(--mute);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.sp-row[open]>summary::after{transform:rotate(225deg)}
.sp-in{padding:4px 0 22px}
.sp-part{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;padding:9px 0;border-top:1px solid var(--line);font-size:var(--fs-sm)}.sp-part:first-child{border-top:0}.sp-part>b{font-weight:600}.sp-part .c{flex:1;min-width:0;color:var(--mute);overflow-wrap:anywhere}.sp-part .c b,.sp-part .c span{font-family:var(--mono);font-size:var(--fs-xs)}.sp-part .c b{margin-right:4px;font-weight:600;color:var(--ink)}.sp-part .n{color:var(--mute);font-size:var(--fs-xs)}.sp-in>.sp-part+p{margin:12px 0 0}
.sp-in>:first-child,.sp-in>.module>:first-child{margin-top:0}
@media (max-width:640px){
.sp-head h1{font-size:21px}
.sp-card.desktop{width:304px}
.sp-bar a{min-width:44px;height:44px}
.sp-part>*{flex:0 0 100%}
.sp-more{display:block;min-height:44px;padding:0;border:0;background:none;font:inherit;color:var(--acc);text-align:left;cursor:pointer}
.sp-on .sp-head:not(.open) .sp-x,.sp-head.open .sp-more,html:not(.sp-on) .sp-more{display:none}
.sp-review>summary,span.sp-review{min-height:44px}
.sp-dec{grid-template-columns:auto minmax(0,1fr)}.sp-dec .dt{grid-column:2}.sp-dec .of{row-gap:0}.sp-dec .of a{line-height:32px;padding:6px 0}
.sp-facts a{display:inline-block;line-height:44px}.sp-head.open .sp-facts{gap:0 16px;margin-top:0}
.sb-conn{display:block}.sb-conn>b{margin-right:8px}
.sb-cn,.sb-morebtn{display:inline-block;line-height:44px;margin-right:10px}.sb-cn a{display:inline-block;line-height:44px}
.sb-conn:not(.open) .sb-x3,.sb-conn .sb-m5{display:none}.sb-conn:not(.open) .sb-m3{display:inline-block}}
@media print{.sp-bar,.sp-strip{display:none}}
</style>`;

const SCRIPT = `<script>/* kitflow-story */
(()=>{const all=(s,r=document)=>[...r.querySelectorAll(s)],root=document.documentElement,small=matchMedia('(max-width:640px)');
// The small screens are the steps' own, copied and scaled, so they can't differ from them. On a phone they are the phone's.
const FRAMES='.frame,.shot-frame';
const draw=()=>{const cards=all('.sp-card'),sizes=[];all('.sp-steps .step').forEach((step,i)=>{
const box=cards[i]&&cards[i].querySelector('.sp-shot'),frames=all(FRAMES,step).filter(f=>!f.parentElement.closest(FRAMES)&&!f.dataset.sentBack);if(!box||!frames.length)return;
const phone=f=>f.matches('.phone,[data-platform="phone"]');
const f=frames.find(x=>phone(x)===small.matches)||frames[0],isPhone=phone(f);
cards[i].classList.toggle('phone',isPhone);cards[i].classList.toggle('desktop',!isPhone);
const shot=f.classList.contains('shot-frame'),w=shot?Math.max(f.scrollWidth,1):isPhone?406:1280,hold=document.createElement('div'),copy=f.cloneNode(true);
[copy,...all('*',copy)].forEach(e=>['id','name','data-check','data-kd-n','autofocus','tabindex'].forEach(a=>e.removeAttribute(a)));
copy.style.width=w+'px';copy.style.maxWidth='none';copy.style.margin='0';copy.style.zoom='1';copy.style.border='0';copy.style.borderRadius='0';copy.style.boxShadow='none';
hold.style.width=w+'px';hold.inert=true;hold.setAttribute('aria-hidden','true');hold.append(copy);
root.classList.add('sp-on');box.replaceChildren(hold);const k=box.clientWidth/w;hold.style.transform='scale('+k+')';sizes.push({isPhone,h:copy.offsetHeight*k})});
// One height for the whole strip, no taller than its tallest screen.
if(sizes.length){const cap=small.matches?(sizes.some(s=>s.isPhone)?300:190):sizes.every(s=>s.isPhone)?300:236;document.querySelector('.sp-strip').style.setProperty('--sp-h',Math.round(Math.min(cap,Math.max(...sizes.map(s=>s.h))))+'px')}};
root.classList.add('sp-on');
const top=()=>{const b=document.querySelector('.kit-bar'),s=b&&getComputedStyle(b);root.style.setProperty('--sp-top',(b&&s.display!=='none'&&s.position==='sticky'?b.offsetHeight:0)+'px')};
const start=()=>{top();draw()};start();small.addEventListener('change',start);addEventListener('resize',top);
// A link to something inside a closed row opens the row; printing opens them all.
const reveal=el=>{for(let d=el&&el.closest('details');d;d=d.parentElement&&d.parentElement.closest('details'))d.open=true};
const go=id=>{const el=id&&document.getElementById(id);if(!el)return false;reveal(el);el.scrollIntoView({block:'start',inline:'start'});return true};
document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
const more=t.closest('.sb-morebtn');if(more){more.closest('.sb-conn').classList.add('open');return}
const facts=t.closest('.sp-more');if(facts){facts.closest('.sp-head').classList.add('open');const next=facts.closest('.sp-head').querySelector('.sp-x a');if(next)next.focus();return}
const a=t.closest('a[href^="#"]');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&go(decodeURIComponent(a.getAttribute('href').slice(1)))){e.preventDefault();const s=document.getElementById(a.getAttribute('href').slice(1));if(s&&s.matches('.step')){s.tabIndex=-1;s.focus({preventScroll:true})}}});
const hash=()=>{if(location.hash&&!location.hash.startsWith('#check-'))go(decodeURIComponent(location.hash.slice(1)))};
addEventListener('hashchange',hash);hash();
let shut=[];addEventListener('beforeprint',()=>{shut=all('.sp-row:not([open])');shut.forEach(d=>{d.open=true})});addEventListener('afterprint',()=>shut.forEach(d=>{d.open=false}));
// The bar marks the screen being read.
const links=all('.sp-bar a:not(.sp-up)'),steps=all('.sp-steps .step');
const mark=()=>{let k=-1;steps.forEach((s,i)=>{if(s.getBoundingClientRect().top<innerHeight*.4)k=i});links.forEach((l,i)=>{l.classList.toggle('on',i===k);if(i===k)l.setAttribute('aria-current','step');else l.removeAttribute('aria-current')});
const on=links[k],bar=on&&on.parentElement;if(bar&&bar.scrollWidth>bar.clientWidth)bar.scrollLeft=on.offsetLeft-(bar.clientWidth-on.offsetWidth)/2};
let due=0;addEventListener('scroll',()=>{if(!due)due=requestAnimationFrame(()=>{due=0;mark()})},{passive:true});mark();
})();
</script>`;
