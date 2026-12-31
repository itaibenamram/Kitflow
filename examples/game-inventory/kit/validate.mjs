#!/usr/bin/env node
// Kitflow guardrails. Checks every kit/src/*.html against the kit contract.
// Usage: node kit/validate.mjs        (exit 1 when there are errors)
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, isAbsolute, join, basename, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkModel, parseModel } from "./erd.mjs";
import { checkLinks, readLinks } from "./map.mjs";
import { decisionProblems } from "./decisions.mjs";
import { adapterErrors, loadAdapters, pageSource, projectChecks } from "./adapters.mjs";
import { lookProblems } from "./look.mjs";
import { playProblems } from "./play.mjs";
import { readWalks } from "./walk.mjs";
import { namesSet, sayUnknown, standIns, unknownNames } from "./kit-tokens.mjs";
import { copiesIn, menusOf } from "./copies.mjs";
import { captionAt, approvedProblems, baseProblems, cssClasses, expandScreens, partsOfStory, readApproved, readParts, readScreens, screenDebts, screenLook, screenProblems, thinBases, thinSteps, unmarked } from "./screens.mjs";

// A story's life: draft → for approval → approved, written in its brief. From there the build works out the rest
// (storyState): in development → built, not proven → shipped. A change request on an approved or later story makes it
// changed (small) or reopened (a new issue or a redesign), and both lead to the next version, for approval.
// Older briefs say in development or shipped; both read as approved, with the code started.
const WAITING = ["draft", "for approval"]; // the drawing can still change
export const STATUSES = ["draft", "for approval", "approved", "in development", "shipped", "changed", "reopened"];
export const BUILT = "built, not proven";
export const SETTLED = ["approved", "in development", BUILT, "shipped"];
export const PRESETS = ["ux", "blueprint", "delta"];
// Story presets for a game kit (kit.brief.md says engine:). A mechanic is the rules as states and numbers; a screen
// flow is what the player sees and does, on PC and phone side by side.
export const GAME_PRESETS = ["mechanic", "screen-flow"];
// Presets whose page carries modules, Code hygiene among them.
export const MODULE_PRESETS = ["blueprint", "delta", "mechanic", "screen-flow"];
export const CHECK_STATES = ["not started", "partly", "done"];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", rarr: "→", larr: "←", mdash: "—", ndash: "–", hellip: "…", times: "×", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”" };

function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function decode(html = "") {
  return decodeEntities(html.replace(/<[^>]+>/g, ""));
}

export function text(html = "") {
  return decode(html.replace(/<br\s*\/?>/gi, " ")).replace(/\s+/g, " ").trim();
}

export function meta(html, name) {
  const tag = html.match(new RegExp(`<meta[^>]*name="kit:${name}"[^>]*>`, "i"));
  return tag ? (tag[0].match(/content="([^"]*)"/i) || [])[1] : undefined;
}

const isOutsideUrl = (value) => {
  const url = value.trim();
  if (!/^https?:\/\//i.test(url)) return false;
  try { return new URL(url).hostname !== "www.w3.org"; } catch { return true; }
};

// Match CSS URLs while skipping comments and strings such as content: "url(…)".
function hasOutsideCssUrl(css) {
  const urls = /\/\*[\s\S]*?\*\/|\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)|@import(?:\s|\/\*[\s\S]*?\*\/)*(?:"([^"]*)"|'([^']*)')|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/gi;
  for (const [, quoted, single, bare, importQuoted, importSingle] of css.matchAll(urls)) {
    if (isOutsideUrl(quoted ?? single ?? bare ?? importQuoted ?? importSingle ?? "")) return true;
  }
  return false;
}

export function hasOutsideLink(html, allowedHref) {
  const tags = /<!--[\s\S]*?-->|<([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  const attributes = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
  let tag;
  while ((tag = tags.exec(html))) {
    if (!tag[1]) continue;
    const name = tag[1].toLowerCase();
    for (const [, attr, quoted, single, bare] of tag[2].matchAll(attributes)) {
      const key = attr.toLowerCase();
      if (!/^(href|xlink:href|src|srcset|action|formaction|poster|style)$/.test(key)) continue;
      const value = decodeEntities(quoted ?? single ?? bare ?? "").trim();
      if (key === "style") {
        if (hasOutsideCssUrl(value)) return true;
      } else if (key === "srcset") {
        // A candidate's URL can contain commas, but a trailing comma ends it without a descriptor.
        for (const [, url] of value.matchAll(/([^,\s]\S*)(?:(?<!,)\s+[^,]*)?/g)) {
          if (isOutsideUrl(url.replace(/,+$/, ""))) return true;
        }
      } else if (isOutsideUrl(value) && !(key === "href" && allowedHref?.test(value, name))) return true;
    }
    // These elements hold text. Only <style> text can contain a CSS reference.
    if (/^(style|script|title|textarea|iframe|xmp|noembed|noframes)$/.test(name)) {
      const end = new RegExp(`</${name}\\s*>`, "ig");
      end.lastIndex = tags.lastIndex;
      const close = end.exec(html);
      if (name === "style" && hasOutsideCssUrl(html.slice(tags.lastIndex, close?.index))) return true;
      tags.lastIndex = close ? end.lastIndex : html.length;
    }
  }
  return false;
}

const all = (re, s) => [...s.matchAll(re)];
export const blockById = (html, id) => (html.match(new RegExp(`<section[^>]*id="${id}"[^>]*>([\\s\\S]*?)</section>`, "i")) || [])[1];
const codeBlocks = (html = "") =>
  all(/<pre[^>]*class="[^"]*\bcode\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi, html).map((m) => decode(m[1]).replace(/^\n+|\s+$/g, ""));
const items = (html = "") => all(/<li[^>]*>([\s\S]*?)<\/li>/gi, html).map((m) => text(m[1])).filter(Boolean);
const rows = (tableHtml = "") =>
  all(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, tableHtml).map((r) => all(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi, r[1]).map((c) => text(c[1])));

function placedIn(html) {
  const placed = new Map(), own = new Set();
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/gi)) {
    const part = tag.match(/ data-kit-part="([^"]*)"/)?.[1], from = tag.match(/ data-kit-from="([^"]*)"/)?.[1] ?? "";
    if (part) placed.set(`${part} ${from}`, [part, from]);
    else own.add((tag.match(/\sclass="([^"]+)"/i) || [])[1]?.trim());
  }
  return { placed: [...placed.values()], own: [...own].filter(Boolean) };
}

// A page of src/ as finished HTML: screens, pieces and parts drawn in. An approved story draws the parts it was approved
// with, everything else the kit's newest. from: { screens, kit }, read once with readScreens and readParts.
export function drawPage(kitDir, name, { screens, kit }) {
  const source = pageSource(kitDir, name);
  const slug = name.replace(/^flow-|\.html$/g, "");
  const brief = /^flow-/.test(name) ? readBrief(kitDir, slug) : null;
  const status = brief?.status ?? meta(source, "status");
  const parts = SETTLED.includes(status) ? partsOfStory(kit, slug, brief?.version ?? meta(source, "version")) : kit.parts;
  return { brief, ...expandScreens(source, screens, parts, kit.names) };
}

export function parseFlow(html) {
  const parts = html.split(/(<section[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>)/i);
  const steps = parts
    .slice(1)
    .flatMap((part, i) => (i % 2 ? [] : [{ open: part, s: parts[i + 2].split(/<\/section>/i)[0] }]))
    .map(({ open, s }) => {
      const cap = s.slice(Math.max(0, captionAt(s)));
      return {
        num: text((cap.match(/class="num"[^>]*>([\s\S]*?)<\//i) || [])[1]),
        title: text((cap.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) || [])[1]),
        text: all(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi, cap).map((m) => text(m[1])).join(" "),
        checks: all(/<[a-z]+([^>]*\bdata-check="([^"]+)"[^>]*)>([\s\S]*?)<\/[a-z]+>/gi, s).map((m) => ({ id: m[2], label: text(m[3]) })),
        code: codeBlocks(s),
        from: text((open.match(/\bdata-from="([^"]*)"/i) || [])[1]),
        screen: text(s),
        // The class of every element on the step's own screens, caption left out: what says which kit parts it uses.
        drawn: /\bdata-no-screen=/i.test(open) ? [] : [...new Set(all(/\sclass="([^"]+)"/gi, captionAt(s) < 0 ? s : s.slice(0, captionAt(s))).map((m) => m[1].trim()))],
        // The kit's parts the step places by name: [name, the app screen it came with or ""]. And the class of every
        // element that isn't one, so what is still drawn by hand can be told apart.
        screens: [...new Set(all(/ data-screen="([^"]*)"/g, s).map((m) => m[1]))],
        ...placedIn(/\bdata-no-screen=/i.test(open) ? "" : captionAt(s) < 0 ? s : s.slice(0, captionAt(s))),
        // A game screen flow: one .shot-frame per platform, each with the input the player uses there, built from
        // kit part screenshots (<img data-part="bag-grid">).
        frames: all(/<div\b([^>]*\bclass="[^"]*\bshot-frame\b[^"]*"[^>]*)>/gi, s).map((m, i, frames) => ({
          parts: all(/<img\b[^>]*\bdata-part="/gi, s.slice(m.index, frames[i + 1]?.index)).length,
          platform: (m[1].match(/\bdata-platform="([^"]*)"/i) || [])[1] ?? "",
          input: text((m[1].match(/\bdata-input="([^"]*)"/i) || [])[1]),
        })),
        parts: all(/<img\b[^>]*\bdata-part="([^"]*)"/gi, s).map((m) => m[1]),
      };
    });
  const needsHtml = (html.match(/<table[^>]*class="[^"]*\bneeds\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i) || [])[1];
  const changedHtml = blockById(html, "changed");
  return {
    title: text((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]),
    status: meta(html, "status"),
    version: meta(html, "version"),
    preset: meta(html, "preset"),
    epic: meta(html, "epic"),
    issues: meta(html, "issues"),
    story: text((html.match(/<p[^>]*class="[^"]*\bstory\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i) || [])[1]),
    roles: items((html.match(/<ul[^>]*class="[^"]*\broles\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/i) || [])[1]),
    steps,
    needs: needsHtml ? rows(needsHtml) : [],
    open: items(blockById(html, "open")),
    decided: items(blockById(html, "decided")),
    changed: changedHtml ? rows(changedHtml) : [],
    namesTables: /\bdata-(?:tables|col)="[^"]/i.test(html),
    modules: all(/<section[^>]*class="[^"]*\bmodule\b[^"]*"[^>]*>([\s\S]*?)<\/section>/gi, html).map((m) => ({
      id: (m[0].slice(0, m[0].indexOf(">")).match(/\bid="([^"]*)"/i) || [])[1] ?? "",
      title: text((m[1].match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1]),
      points: ((b) => [...all(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi, b), ...all(/<li[^>]*>([\s\S]*?)<\/li>/gi, b)])(m[1].replace(/<table[\s\S]*?<\/table>/gi, "")).map((x) => text(x[1])).filter(Boolean),
      tables: all(/<table[^>]*>([\s\S]*?)<\/table>/gi, m[1]).map((t) => rows(t[1])).filter((r) => r.length > 1),
      code: codeBlocks(m[1]),
      models: all(/<pre[^>]*class="[^"]*\bmodel\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi, m[1]).map((x) => x[1]),
      namesTables: /\bdata-tables="[^"]/i.test(m[0].slice(0, m[0].indexOf(">"))),
      isDataModel: /\bid="data-model"/i.test(m[0].slice(0, m[0].indexOf(">"))) || /data model/i.test(text((m[1].match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1])),
      diagram: /<pre[^>]*class="[^"]*\bmodel\b|<svg[^>]*class="[^"]*\berd\b/i.test(m[1]),
    })),
  };
}

// A markdown table row split into cells. "\|" is a literal bar inside a cell, never a column break.
export const cells = (line) => line.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

// Each registry has four columns; checks.md may add two more, Evidence and Verified, and decisions.md one, About, when
// its header names them.
// A row with more cells than its table (a "|" in the text) keeps its first and last columns, and the extra text is
// joined back into the text column, so nothing is lost; the build warns about it. A shorter row reads as empty cells.
const REGISTRY_WIDTH = 4;
const CHECKS_WIDTH = 6;
const DECISIONS_WIDTH = 5;

function registryTable(kitDir, name) {
  const file = join(kitDir, "stories", name);
  if (!existsSync(file)) return { width: REGISTRY_WIDTH, lines: [] };
  const all = readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .map((line) => {
      const c = cells(line);
      return c.slice(1, c[c.length - 1] === "" ? -1 : undefined);
    });
  const head = all.find((inner) => /^(?:id|#)$/i.test(inner[0] ?? ""));
  const width = name === "checks.md" && head && head.length >= CHECKS_WIDTH && /evidence/i.test(head[4] ?? "") ? CHECKS_WIDTH : name === "decisions.md" && /^about$/i.test(head?.[4] ?? "") ? DECISIONS_WIDTH : REGISTRY_WIDTH;
  const lines = all.filter((inner) => inner.length >= REGISTRY_WIDTH && inner[0] && !/^-+$/.test(inner[0]) && !/^(?:id|#)$/i.test(inner[0]));
  return { width, lines };
}

// In decisions.md with an About column, a row without that cell and with a bar in its text has five cells too. Its date
// is one cell late.
const barInText = (name, width, inner) => name === "decisions.md" && width === DECISIONS_WIDTH && inner.length === width && !/^\d{4}-\d\d/.test(inner[2]) && /^\d{4}-\d\d-\d\d$/.test(inner[3]);

function registryRows(kitDir, name) {
  const { width, lines } = registryTable(kitDir, name);
  return lines.map((inner) => {
    if (barInText(name, width, inner)) return ["", inner[0], `${inner[1]} | ${inner[2]}`, inner[3], inner[4], "", ""];
    const tail = width - 2;
    const fixed = inner.length > width ? [inner[0], inner.slice(1, inner.length - tail).join(" | "), ...inner.slice(inner.length - tail)] : [...inner, ...Array(width - inner.length).fill("")];
    return ["", ...fixed, ""];
  });
}

// Rows of checks.md and decisions.md with more cells than the registry has columns.
export function registryProblems(kitDir) {
  return ["checks.md", "decisions.md"].flatMap((name) => {
    const { width, lines } = registryTable(kitDir, name);
    return lines.filter((inner) => inner.length > width || barInText(name, width, inner)).map((inner) => ({ file: `stories/${name}`, id: inner[0], cells: inner.length, expected: inner.length > width ? width : REGISTRY_WIDTH }));
  });
}

export function readChecks(kitDir) {
  return new Map(registryRows(kitDir, "checks.md").map((c) => [c[1], { check: c[2], status: c[3], flow: c[4], evidence: c[5] ?? "", verified: c[6] ?? "" }]));
}

export function readDecisions(kitDir) {
  return registryRows(kitDir, "decisions.md").map((c) => ({ id: c[1].replace(/[`*[\]]/g, "").trim(), decision: c[2], date: c[3], from: c[4], about: (c[5] ?? "").split(",").map((a) => a.replace(/`/g, "").trim()).filter((a) => a && !/^[-–—]$/.test(a)) }));
}

export const problemText =(p) => `row ${p.id} has ${p.cells} cells, expected ${p.expected}. A "|" in the text splits the row; write it as \\|. The storybook still shows the row, with the extra text joined back in.`;

// Frontmatter: scalars, [a, b] lists and { key: value } maps (a value may be a list) on one line, or a map with its keys indented
// under it. A value in double quotes may hold commas and braces. Comments after " #" are dropped.
function parseValue(raw) {
  const value = raw.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (/^\[.*\]$/.test(value)) return value.slice(1, -1).split(",").map((v) => v.trim()).filter(Boolean);
  if (/^\{.*\}$/.test(value)) {
    const quoted = [];
    const bare = value.slice(1, -1).replace(/(:\s*)"((?:[^"\\]|\\.)*)"(?=\s*(?:,|$))/g, (_, colon, v) => `${colon}\0${quoted.push(v.replace(/\\(["\\])/g, "$1")) - 1}\0`);
    const read = (v) => { const q = v.trim().match(/^\0(\d+)\0$/); return q ? quoted[q[1]] : parseValue(v); };
    return Object.fromEntries(bare.split(/,(?![^[]*\])/).map((pair) => pair.split(":")).filter((kv) => kv.length >= 2).map(([k, ...v]) => [k.trim(), read(v.join(":"))]));
  }
  return value;
}

export function frontmatter(file) {
  if (!existsSync(file)) return null;
  const head = (readFileSync(file, "utf8").match(/^\uFEFF?\s*---\r?\n([\s\S]*?)\r?\n---/) || [])[1];
  if (!head) return {};
  const out = {};
  let key = "";
  for (const line of head.split(/\r?\n/)) {
    const m = line.match(/^(\s*)([a-z_]+):\s*(.*?)\s*(?:\s#.*)?$/i);
    if (!m) continue;
    if (!m[1]) { key = m[2].toLowerCase(); out[key] = parseValue(m[3]); }
    else if (key && (out[key] === "" || out[key]?.constructor === Object)) out[key] = { ...(out[key] || {}), [m[2]]: parseValue(m[3]) };
  }
  return out;
}

// The checks a brief's numbered screens or steps name, of this story only: another story's check may be cited there.
function briefChecks(kitDir, slug, number) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  if (!number || !existsSync(file)) return [];
  const steps = (readFileSync(file, "utf8").match(/^## (?:Screens|Steps)\b[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m) || [])[1] ?? "";
  return [...steps.matchAll(/^\d+\. .*$/gm)].flatMap((l) => l[0].match(/\b[A-Z]+\d+\.\d+\b/g) ?? []).filter((id) => id.replace(/^[A-Z]+|\.\d+$/g, "") === String(number));
}

export const readBrief = (kitDir, slug) => frontmatter(join(kitDir, "stories", `${slug}.brief.md`));

// A brief's "## History" table: one row per past version, kept in kit/history/flow-<slug>.v<N>.html.
//   | Version | Date | Status | Why it changed | Issues |
export function readHistory(kitDir, slug) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  if (!existsSync(file)) return [];
  const body = readFileSync(file, "utf8").split(/^## History[^\n]*$/m)[1]?.split(/^## /m)[0] ?? "";
  return body
    .split("\n")
    .map(cells)
    .filter((c) => c.length >= 6 && /^v?\d+$/i.test(c[1]))
    .map((c) => ({ version: Number(c[1].replace(/^v/i, "")), date: c[2], status: c[3], why: c[4], issues: issueList(c[5]?.replace(/[—–-]/g, "") ?? "") }));
}

// A brief's "## Design review" table: one row per Designer review, newest last.
//   | v | date | STYLE | screens | fixed | deviations | for owner |
// unseen: the screens cell starts with that word, so the review read the markup and nobody saw the screens drawn.
// screens is what shots.mjs printed (reviewedAs below); reviews before 0.29 hold only its first word.
// A row without the screens cell reads as a review of no known screens, so it never counts for today's.
export function readDesignReviews(kitDir, slug) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  if (!existsSync(file)) return [];
  const body = readFileSync(file, "utf8").split(/^## Design review[^\n]*$/m)[1]?.split(/^## /m)[0] ?? "";
  const none = (c = "") => (/^(none|—|-|)$/i.test(c.trim()) ? "" : c.trim());
  return body
    .split("\n")
    .map(cells)
    .filter((c) => c.length >= 8 && /^v?\d+$/i.test(c[1]))
    .map((c) => (c.length >= 9 ? c : [...c.slice(0, 4), "", ...c.slice(4)]))
    .map((c) => ({ version: Number(c[1].replace(/^v/i, "")), date: c[2], style: c[3], screens: none(c[4]).replace(/^unseen\s+/i, ""), unseen: /^unseen\b/i.test(c[4].trim()), fixed: none(c[5]), deviations: none(c[6]), forOwner: none(c[7]) }));
}

// One item per entry of a design review's fixed, deviations or for-owner cell. Entries are joined by " · " and start
// with the rule they are about and the steps they are on, when they name them: "S5 step 2: two primaries show"
// reads as { rule: "S5", steps: "2", text: "two primaries show" }; "Steps 1, 2: plainer words" has no rule.
export function readDeviations(cell = "") {
  return String(cell ?? "")
    .split(/\s+·\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(none|—|-)$/i.test(s))
    .map((item) => {
      const m = item.match(/^(?:(S\d+)\b[\s,]*)?(?:steps?\s+(\d[\d\s,–-]*?(?:\s+and\s+\d+)?))?\s*:\s+([\s\S]+)$/i);
      if (!m || (!m[1] && !m[2])) return { rule: null, steps: "", text: item };
      return { rule: m[1] ? m[1].toUpperCase() : null, steps: (m[2] ?? "").trim(), text: m[3].trim() };
    });
}

// A short fingerprint of a flow page's steps (screens, captions, checks), whitespace aside. A design review names the
// one it looked at, so redrawing a screen makes the review out of date. html is the finished page (screens.mjs
// expandScreens), so a change in a shared base screen counts too; which version drew it does not. shots.mjs prints it
// with the screenshots.
// A check counts as "not started" here whatever word follows it: the build writes that word, and a check's progress
// doesn't change the screen that was reviewed. words: true reads them as written, as reviews before 0.28 did.
const stepsIn = (html) => [...html.matchAll(/<section\b[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>[\s\S]*?<\/section>/gi)].map((m) => m[0]);
const shortHash = (s, n) => createHash("sha256").update(s).digest("hex").slice(0, n);
export function screensOf(html, { words = false } = {}) {
  const steps = stepsIn(html).map((s) => {
    const step = unmarked(s).replace(/ data-(?:screen|go|then|apart|answers)="[^"]*"/g, "").replace(/\s+/g, " ");
    return words ? step : step.replace(/(<span\b[^>]*\bdata-check="[^"]*"[^>]*>(?:(?!<\/?span\b)[\s\S])*?)(?: · (?:not started|partly|done|proven|unproven|failed))? ?(?=<\/span>)/g, "$1 · not started");
  });
  return shortHash(steps.join("\n"), 8);
}

// What a design review writes in its screens cell, printed by shots.mjs: the fingerprint of all the steps, then each
// step as <its title>:<everything else on it>, then each base screen as <name>@<version>=<its look>. That is enough to
// say later which steps changed, so only those are looked at again. A step's number is left out: moving a step isn't
// a change to it.
//   9f3e01c7 1a2b:3c4d 5e6f:7081 room@1=92ab
function stepPrints(html) {
  return stepsIn(html).map((step) => {
    const at = Math.max(captionAt(step), 0);
    const h3 = /<h3[^>]*>([\s\S]*?)<\/h3>/i;
    const cap = step.slice(at);
    const title = text((cap.match(h3) || [])[1]);
    const rest = step.slice(0, at) + cap.replace(h3, "").replace(/(<span[^>]*class="num"[^>]*>)[\s\S]*?(?=<\/span>)/i, "$1");
    return { print: `${shortHash(title, 4)}:${screensOf(rest).slice(0, 4)}`, screens: [...new Set([...step.matchAll(/ data-screen="([^"]*)"/g)].map((m) => m[1]))] };
  });
}
const basePrints = (uses) => new Map([...uses.values()].map((s) => [s.id, `${s.id}=${screenLook(s).slice(0, 4)}`]));
export const reviewedAs = (html, uses = new Map()) => [screensOf(html), ...stepPrints(html).map((s) => s.print), ...[...basePrints(uses).values()].sort()].join(" ");

// The same, for a run that looked at some steps only. A step it didn't look at keeps the fingerprint its last review
// gave it (or none), so the build still asks for a look at it; "partial" stands in for the whole story's fingerprint.
export function partlyReviewedAs(html, uses, looked, last = "") {
  const steps = stepPrints(html);
  const before = String(last).split(/\s+/).slice(1);
  const left = steps.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => !looked.includes(s.n) && !before.includes(s.print));
  const bases = basePrints(uses);
  const onLooked = new Set(steps.filter((_, i) => looked.includes(i + 1)).flatMap((s) => s.screens));
  const unseen = [...bases].filter(([id, p]) => !before.includes(p) && !onLooked.has(id));
  if (!left.length && !unseen.length) return reviewedAs(html, uses);
  const old = left.flatMap((s) => before.filter((p) => p.split(":")[0] === s.print.split(":")[0]).slice(0, 1));
  const seen = steps.filter((s) => !left.some((l) => l.print === s.print)).map((s) => s.print);
  return ["partial", ...seen, ...old, ...[...bases.values()].filter((p) => !unseen.some(([, u]) => u === p)).sort()].join(" ");
}

// What changed on a story's screens since a review: same (nothing), known (the review named its steps), changed (step
// numbers), and fresh: those of them no reviewer has seen, because the step is new or it is drawn on a base screen that
// is new or looks different now. The writer checks a changed step; a fresh step needs a fresh reviewer.
export function sinceReview(html, uses, cell = "") {
  const [all, ...prints] = cell.split(/\s+/);
  const known = prints.some((p) => /^[0-9a-f]{4}:[0-9a-f]{4}$/i.test(p));
  if (all === screensOf(html) || (!known && all === screensOf(html, { words: true }))) return { same: true, known, changed: [], fresh: [], screens: [] };
  if (!known) return { same: false, known, changed: [], fresh: [], screens: [] };
  const titles = new Set(prints.map((p) => p.split(":")[0]));
  const bodies = new Set(prints.map((p) => p.split(":")[1]));
  const bases = basePrints(uses);
  const unseen = new Set([...bases].filter(([, p]) => !prints.includes(p)).map(([id]) => id));
  const changed = [];
  const fresh = [];
  stepPrints(html).forEach(({ print, screens }, i) => {
    const onNew = screens.some((id) => unseen.has(id));
    if (prints.includes(print) && !onNew) return;
    changed.push(i + 1);
    const [title, body] = print.split(":");
    if (onNew || (!titles.has(title) && !bodies.has(body))) fresh.push(i + 1);
  });
  return { same: false, known, changed, fresh, screens: [...unseen] };
}

// Whether the kit's screens run on a phone, so a story draws them there too: a phone platform, or a frame under 500 wide.
export function coversPhone(brief = {}) {
  if (/phone|mobile|responsive/i.test(String(brief?.platform ?? ""))) return true;
  return brief?.engine === undefined && [brief?.frames ?? []].flat().some((f) => Number(String(f).match(/^(\d+)\s*[x×]/)?.[1] ?? Infinity) < 500);
}

// designer: on | off in kit.brief.md (missing means on). On, every story the owner is asked to approve has been
// through the Designer first.
export const DESIGNER_LEVELS = ["on", "off"];
export function readDesigner(kitDir) {
  const v = frontmatter(join(kitDir, "kit.brief.md"))?.designer;
  return v === undefined || v === "" ? "on" : String(v);
}

export const historyFile = (slug, version) => `history/flow-${slug}.v${version}.html`;

// Issue trackers. A kit turns one on in kit.brief.md: tracker: { kind: github, repo: owner/name }
// (GitLab adds host: gitlab.example.com). Off by default. The build stores numbers and never calls the tracker.
export const TRACKERS = {
  github: ({ repo, host = "github.com" }) => (n) => `https://${host}/${repo}/issues/${n}`,
  gitlab: ({ repo, host = "gitlab.com" }) => (n) => `https://${host}/${repo}/-/issues/${n}`,
};

export function readTracker(kitDir) {
  const t = frontmatter(join(kitDir, "kit.brief.md"))?.tracker;
  if (t?.kind === undefined && t?.repo === undefined) return null; // "off", or no tracker line
  const make = TRACKERS[t.kind];
  if (!make || !/^[\w.-]+(?:\/[\w.-]+)+$/.test(t.repo ?? "")) return { ...t, error: `tracker needs kind: ${Object.keys(TRACKERS).join(" | ")} and repo: owner/name` };
  return { ...t, url: make(t) };
}

// Where the schema is: schema: { sql: db/migrations } or schema: { drizzle: drizzle.config.ts } in kit.brief.md, from
// the project's root (the folder the kit is in). The build reads the data model from there (model.mjs). A project with
// its own kit/schema.mjs needs no line, and schema: off says that there is nothing to read.
export const SCHEMA_KINDS = ["sql", "drizzle"];
export function readSchemaSetting(kitDir) {
  const v = frontmatter(join(kitDir, "kit.brief.md"))?.schema;
  if (v === undefined || v === "" || v === "off") return v === "off" ? { off: true } : null;
  const say = "schema needs one of { sql: <folder or file> }, { drizzle: <drizzle config> }, or off";
  const [kind, ...more] = typeof v === "object" && !Array.isArray(v) ? Object.keys(v) : [];
  if (!SCHEMA_KINDS.includes(kind) || more.length || typeof v[kind] !== "string" || !v[kind]) return { error: say };
  const path = v[kind].replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (isAbsolute(path) || path.split("/").includes("..")) return { error: `schema: "${v[kind]}" must be a path inside the project` };
  return { kind, path, ...(existsSync(join(kitDir, "..", path)) ? {} : { error: `schema: there is no ${path} in the project` }) };
}

// The outside addresses a page may link to: outside_links: [https://…] in kit.brief.md, each whole and exact. Only a
// link a person presses (<a href>) counts: a page still loads nothing from outside.
export function readOutsideLinks(kitDir) {
  const v = frontmatter(join(kitDir, "kit.brief.md"))?.outside_links;
  const links = v === undefined || v === "" ? [] : Array.isArray(v) ? v : null;
  const bad = links ? links.find((l) => { try { return !/^https?:$/.test(new URL(l).protocol); } catch { return true; } }) : v;
  const errors = bad === undefined ? [] : [`outside_links needs whole addresses in brackets: outside_links: [https://example.com/page]${links ? `; "${bad}" is none` : ""}`];
  return { errors, test: (url, tag) => tag === "a" && !errors.length && links.includes(url) };
}

// The project's own pages in the sidebar: pages: { Release plan: plan.html } in kit.brief.md, each a file in the kit's
// folder that the project writes itself. The build links to it and never reads, changes or checks it.
export function readOwnPages(kitDir) {
  const v = frontmatter(join(kitDir, "kit.brief.md"))?.pages;
  if (v === undefined || v === "") return { pages: [], errors: [], missing: [] };
  const say = "pages needs a name and a file in the kit's folder for each: pages: { Release plan: plan.html }";
  if (typeof v !== "object" || Array.isArray(v) || !Object.keys(v).length) return { pages: [], errors: [say], missing: [] };
  const pages = [], errors = [], missing = [];
  for (const [title, raw] of Object.entries(v)) {
    const file = String(raw).replaceAll("\\", "/").replace(/^\.\//, "");
    if (!/^[\w./ -]+\.html$/i.test(file) || isAbsolute(file) || file.split("/").includes("..")) { errors.push(`pages: "${raw}" is no page in the kit's folder; ${say}`); continue; }
    if (/^(?:index|kit)\.html$|^(?:flow|screen)-/i.test(file) || existsSync(join(kitDir, "src", file))) { errors.push(`pages: ${file} is a page Kitflow writes and is in the sidebar already`); continue; }
    if (pages.some((p) => p.file === file)) { errors.push(`pages: ${file} is named twice`); continue; }
    if (!existsSync(join(kitDir, file))) missing.push(`pages: there is no ${file} in the kit's folder yet, so its link opens nothing`);
    pages.push({ file, route: `page-${file.replace(/\.html$/i, "")}`, title });
  }
  return { pages, errors, missing };
}

// Proof. A kit sets proof: off | show | require in kit.brief.md; missing means show. Under show, every check gets
// a proof state and the build prints one summary line; under require, a story whose checks are all done or whose
// PR has merged also fails the build while any check is not proven. off is the storybook as it was before.
// STYLE.md, the rulebook: numbered hard rules (S1, S2, …) that every story follows, each citing the comment it came
// from. Rules sit as "- **S7. Title.** text *(source)*" bullets under ## group headings; "## Retired" keeps
// overturned rules with their number; "## Keeping this file short" is prose. kit.brief.md's style: points at it,
// relative to the kit folder (Sunup: style: ../STYLE.md); missing means kit/STYLE.md.
export const STYLE_MAX_LINES = 150;
export const stylePath = (kitDir, brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}) => join(kitDir, String(brief.style || "STYLE.md"));

export function parseStyle(source = "") {
  const lines = source.split(/\r?\n/);
  const rules = [];
  const retired = [];
  let group = null;
  let item = null;
  const close = () => {
    if (!item) return;
    const body = item.text.join(" ").replace(/\s+/g, " ").trim();
    const head = body.match(/^\*\*S(\d+)([.,:])\s*([\s\S]*?)\*\*\s*([\s\S]*)$/);
    if (head) {
      const [, n, mark, title, rest] = head;
      const sources = [...body.matchAll(/\*\(([^)]*(?:\([^)]*\)[^)]*)*)\)\*/g)].map((m) => m[1].trim());
      const entry = { id: `S${n}`, n: Number(n), title: title.replace(/[.:]\s*$/, "").trim(), text: rest.replace(/^[:.]\s*/, "").trim(), sources, group, line: item.line };
      if (group?.toLowerCase() === "retired") retired.push(entry);
      else if (mark === ".") rules.push(entry);
    }
    item = null;
  };
  lines.forEach((l, i) => {
    const h = l.match(/^##\s+(.+?)\s*$/);
    if (h) { close(); group = h[1]; return; }
    if (/^- /.test(l)) { close(); if (group && !/keeping this file short/i.test(group)) item = { line: i + 1, text: [l.slice(2)] }; return; }
    if (item && /^\s+\S/.test(l)) { item.text.push(l.trim()); return; }
    close();
  });
  close();
  return { rules, retired, lines: lines.length - (lines.at(-1) === "" ? 1 : 0) };
}

export function readStyle(kitDir) {
  const file = stylePath(kitDir);
  return existsSync(file) ? { file, ...parseStyle(readFileSync(file, "utf8")) } : null;
}

// What keeps a rulebook usable: one rule per number, a source on every rule, numbers never dropped (an overturned
// rule moves to ## Retired with what replaced it), and short enough to read in full before every story.
export function styleProblems({ rules, retired, lines }) {
  const out = [];
  const ids = rules.map((r) => r.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) out.push(`${id} is used twice; one idea per number, so merge them or give the newer one the next free number`);
  for (const r of rules) if (!r.sources.length) out.push(`${r.id} cites no source; end it with *(who, when, where: "their words")*`);
  const known = new Set([...rules, ...retired].map((r) => r.n));
  const top = Math.max(0, ...known);
  for (let n = 1; n <= top; n++) if (!known.has(n)) out.push(`S${n} is missing; numbers are never reused, so keep an overturned rule under ## Retired with what replaced it`);
  if (lines > STYLE_MAX_LINES) out.push(`${lines} lines, over ${STYLE_MAX_LINES}; merge or retire rules before adding one`);
  return out;
}

export const PROOF_LEVELS = ["off", "show", "require"];
export const PROOF_STATES = ["proven", "unproven", "failed"];

export function readProof(kitDir) {
  const v = frontmatter(join(kitDir, "kit.brief.md"))?.proof;
  return v === undefined || v === "" ? "show" : String(v);
}

// The Verified cell: pass|fail <date> by <who>, and " · ran" when verify.mjs ran it, with what stood in for the real
// thing: "pass 2026-12-30 by agent · ran, stand-ins: bank feed". Without it somebody typed the result.
// Older rows name a commit too (@<sha>); it is read and ignored.
const VERIFIED = /^(pass|fail)\s+(\d{4}-\d{2}-\d{2})(?:\s+@[0-9a-f]{4,40})?\s+by\s+(\S.*?)(?:\s+·\s+(ran)(?:,\s*stand-ins:\s*(\S.*))?)?$/i;
export function parseVerified(cell = "") {
  const v = String(cell).trim();
  if (!v) return null;
  const m = v.match(VERIFIED);
  return m ? { result: m[1].toLowerCase(), date: m[2], by: m[3].trim(), ran: Boolean(m[4]), standIns: (m[5] ?? "").split(",").map((x) => x.trim()).filter(Boolean) } : { error: v };
}

// The Evidence cell: items joined by " · ". "PR #84" is a pull request; "file › test name" (or " > ") is a test;
// "walk 3fa9c1" is the check's line under "## Walks" in the brief, as it was when it ran (walk.mjs); anything else is a file, a screenshot when it ends in an image extension.
export function parseEvidence(cell = "") {
  return String(cell)
    .split(/\s+·\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((label) => {
      const pr = label.match(/^PR\s*#?(\d+)$/i);
      if (pr) return { label, kind: "pr", pr: pr[1] };
      const walk = label.match(/^walk\s+([0-9a-f]{6})$/i);
      if (walk) return { label, kind: "walk", print: walk[1].toLowerCase() };
      const t = label.match(/^(\S+?)\s+(?:›|>)\s+(.+)$/);
      if (t) return { label, kind: "test", file: t[1], name: t[2].trim() };
      return { label, kind: /\.(?:png|jpe?g|webp|gif|avif)$/i.test(label) ? "shot" : "file", file: label };
    });
}

// What git knows, read once per kit: merged pull requests (from merge and squash commit subjects), when a file last
// changed, and since when proof: require has been on. In a shallow clone (CI's usual fetch-depth: 1) older merges are
// missing, and without git there are none to see: see isMerged.
// The pull request a commit merged, as each host writes it: GitHub (merge and squash), GitLab, Bitbucket, Azure DevOps.
export function mergedNumber(message) {
  const [subject = ""] = message.split("\n");
  return (
    subject.match(/^Merge pull request #(\d+)\b/) ||
    subject.match(/\((?:#|!)(\d+)\)\s*$/) ||
    subject.match(/^Merged in .+ \(pull request #(\d+)\)/) ||
    subject.match(/^Merged PR (\d+):/) ||
    message.match(/^See merge request \S*!(\d+)\s*$/m) ||
    []
  )[1];
}

// The pull request a build server is building right now, as GitHub, GitLab, Bitbucket and Azure DevOps say it. It is
// open, whatever the clone can't see.
export function pullRequestHere(env = process.env) {
  return (env.GITHUB_REF?.match(/^refs\/pull\/(\d+)\//)?.[1] || env.CI_MERGE_REQUEST_IID || env.BITBUCKET_PR_ID || env.SYSTEM_PULLREQUEST_PULLREQUESTNUMBER || env.SYSTEM_PULLREQUEST_PULLREQUESTID) ?? null;
}

export function gitFacts(kitDir) {
  const git = (args, input) => {
    // A long history's messages are more than spawnSync's 1 MB, and cut short every merge would read as open.
    const r = spawnSync("git", args, { cwd: kitDir, encoding: "utf8", input, maxBuffer: 1 << 28 });
    return r.status === 0 ? r.stdout : null;
  };
  const top = git(["rev-parse", "--show-toplevel"])?.trim() || null;
  const building = pullRequestHere();
  if (!top) return { top: null, building, shallow: false, merged: new Map(), changedAt: () => null, requireSince: null };
  const shallow = git(["rev-parse", "--is-shallow-repository"])?.trim() === "true";
  const merged = new Map();
  for (const entry of (git(["log", "--format=%cI%x09%B%x00", "HEAD"]) ?? "").split("\0")) {
    const [when, message = ""] = entry.trim().split(/\t([\s\S]*)/);
    const n = mergedNumber(message);
    if (n && !merged.has(n)) merged.set(n, when);
  }
  const changedAt = (...files) => git(["log", "-1", "--format=%cI", "--", ...files])?.trim() || null;
  // When the unbroken run of proof: require began. An edit to that line that keeps it on (a comment, a move) must not
  // restart it, or every older story would be excused again.
  let committed = null;
  for (const line of (git(["log", "--format=%H%x09%cI", "-G^proof:[[:space:]]*require", "--", "kit.brief.md"]) ?? "").trim().split("\n").filter(Boolean)) {
    const [hash, when] = line.split("\t");
    if (!/^proof:\s*require\b/m.test(git(["show", `${hash}:./kit.brief.md`]) ?? "")) break;
    committed = when;
  }
  const now = readProof(kitDir) === "require" && !(git(["show", "HEAD:./kit.brief.md"]) ?? "").match(/^proof:\s*require\b/m);
  return { top, building, shallow, merged, changedAt, requireSince: now ? new Date().toISOString() : committed || null };
}

// Merges can't be seen in a clone without its history, or without git. A named pull request then counts as merged,
// unless it is the one being built.
export const unseen = (facts) => facts.shallow || facts.top === null;
const isMerged = (facts, n) => (unseen(facts) ? String(n) !== facts.building : facts.merged.has(n));

// How a proven check was proven, weakest first. It is shown and never holds anything up:
//   picture     only a screenshot: it shows how a thing looks, never what it does
//   typed       it names a test, and somebody wrote "pass": nothing says that it ran (every record before 0.45)
//   stand-ins   it ran, with something in place of the real thing
//   ran         it ran
export const HOW = { picture: "by picture", typed: "typed", "stand-ins": "on stand-ins", ran: "" };
const howProven = (evidence, verified) => (!evidence.some((e) => ["test", "walk"].includes(e.kind)) ? "picture" : !verified.ran ? "typed" : verified.standIns.length ? "stand-ins" : "ran");

// The proof of one check: failed when its last run failed; proven when it is done, it passed and all its evidence is there; a
// check marked done with neither is unproven. Any other keeps its own status (not started, partly).
export function proofOf(row, { kitDir, facts, slug, id }) {
  const verified = parseVerified(row.verified);
  const evidence = parseEvidence(row.evidence).map((e) => ({ ...e, ...evidenceFound(e, kitDir, facts, { slug, id, ran: verified?.ran }) }));
  const base = { evidence, verified };
  if (verified?.result === "fail") return { ...base, state: "failed", why: `failed on ${verified.date}` };
  const missing = evidence.find((e) => !e.ok);
  const why =
    !evidence.length ? "no evidence named; add a test, a walk or a screenshot"
    : missing ? missing.why
    : !evidence.some((e) => PROVES.includes(e.kind)) ? "no test, walk or screenshot named; another file or a pull request is not proof by itself"
    : verified?.error ? `the Verified cell "${verified.error}" doesn't read as pass|fail <date> by <who>`
    : !verified ? `not verified yet; run node kit/verify.mjs ${slug ?? "<story>"}`
    : "";
  // A check set back to "not started" or "partly" has changed since its last pass, so that pass is no proof of it.
  if (!why && row.status === "done") return { ...base, state: "proven", how: howProven(evidence, verified), why: "" };
  return row.status === "done" ? { ...base, state: "unproven", why } : { ...base, state: row.status, passed: !why, why: "" };
}
const PROVES = ["test", "walk", "shot"];

// Where a test or a file that evidence names is: from the kit, the repository's top, or a game's own folder.
export function evidencePath(e, kitDir, facts) {
  if (!e.file) return null;
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const bases = [kitDir, facts.top, dirname(kitDir), ...(brief.engine !== undefined ? [gameDir(kitDir, brief)] : [])].filter(Boolean);
  return bases.map((b) => join(b, e.file)).find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

// Whether a file's first bytes are those of a picture. A Git LFS pointer stands for one that wasn't fetched.
function isPicture(file) {
  const b = readFileSync(file).subarray(0, 64), t = b.toString("latin1");
  return /^\x89PNG|^\xff\xd8\xff|^GIF8|^RIFF[\s\S]{4}WEBP|^[\s\S]{4}ftyp|^version https:\/\/git-lfs/.test(t);
}

// A test that is switched off, up to the end of its title.
const OFF = /\b(?:(?:test|it|describe)\.(?:skip|todo|fixme)|x(?:it|test|describe))\(\s*(?:(["'`])(?:\\.|(?!\1)[^\\])*\1)?/g;
export const ID = /^[A-Z]+\d+\.\d+$/;
// A check's ID as a test's name holds it: H11.7, or h11_7 and TestH11_7 where a dot can't stand. "H1.1" isn't in "H1.10".
export const idIn = (id) => { const at = id.replace(".", "[._]"); return new RegExp(`(?<![0-9A-Z])${at}(?![0-9])|(?<![0-9A-Za-z])${at.toLowerCase()}(?![0-9])`); };
export const uncommented = (src) => src.replace(/^\s*(?:\/\/|\*|\/\*|#(?!\[)).*$/gm, "");

export function evidenceFound(e, kitDir, facts, { slug, id, ran = false } = {}) {
  if (e.kind === "pr") return isMerged(facts, e.pr) ? { ok: true } : { ok: false, why: `PR #${e.pr} is not merged here` };
  if (e.kind === "walk") {
    const walk = slug && readWalks(kitDir, slug).find((w) => w.id === id);
    return !walk ? { ok: false, why: `the brief has no walk for ${id ?? "it"}` } : walk.print === e.print ? { ok: true, says: walk.text } : { ok: false, why: "its walk changed since it ran" };
  }
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const file = evidencePath(e, kitDir, facts);
  if (!file) return { ok: false, why: `evidence ${e.file} does not exist` };
  if (e.kind === "shot" && !isPicture(file)) return { ok: false, why: `${e.file} is not a picture${statSync(file).size ? "" : ": the file is empty"}` };
  // A test is named as written, or as a function: "stacks merge up to 20" is test_stacks_merge_up_to_20().
  if (e.kind !== "test") return { ok: true };
  const func = `test_${e.name.trim().replace(/\s+/g, "_")}`;
  // Quotes read as they print, and "cart › adds" is the test adds in the suite cart.
  const parts = e.name.split(/\s+(?:›|>)\s+/);
  const live = (src) => src.split("\n").filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l)).join("\n").replace(OFF, "").replace(/\\(["'`])/g, "$1");
  const has = (src) => src.includes(e.name) || parts.every((p) => src.includes(p));
  const written = (src) => has(live(src)) || live(src).includes(`${func}(`);
  // A name in a comment, or on a test that is switched off, is not a test. Without the brief's own command (verify: { <engine>: ... }), which may
  // name tests some other way, only the function counts.
  const inGd = (src) => (typeof brief.verify === "object" ? written(src.replace(/^[ \t]*#.*$/gm, "")) : [...src.matchAll(/^[ \t]*func\s+(test_\w+)\s*\(/gm)].some((m) => m[1] === func));
  const named = /\.gd$/i.test(e.file) ? inGd : written;
  const src = readFileSync(file, "utf8");
  // "tests/a.test.ts › H11.7": every test there with that check's ID in its name, or h11_7 where a dot can't stand.
  if (ID.test(e.name)) return idIn(e.name).test(uncommented(live(src))) ? { ok: true } : { ok: false, why: `${e.file} has no test with ${e.name} in its name` };
  // One that ran may have a name its file never spells out, when the file makes it (test.each), so only its being off counts.
  const made = ran && /\.(?:each|for)\b|\$\{|parametrize|\bfor\b/.test(src);
  if (!named(src) && (!made || has(src))) return { ok: false, why: `${e.file} has no test named "${e.name}"${has(src) ? " that is switched on" : ""}` };
  return { ok: true };
}

// Every check's proof. With proof: off a check's state is its own status.
export function readProofs(kitDir, { level = readProof(kitDir), facts = gitFacts(kitDir) } = {}) {
  const on = ["show", "require"].includes(level);
  const checks = readChecks(kitDir);
  const proofs = new Map();
  for (const [id, row] of checks) proofs.set(id, on ? proofOf(row, { kitDir, facts, id, slug: row.flow?.replace(/^flow-/, "") }) : { state: row.status, evidence: [], verified: null, why: "" });
  return { level: on ? level : "off", facts, checks, proofs };
}

export function proofCounts(ids, proofs) {
  const n = (s) => ids.filter((id) => proofs.get(id)?.state === s).length;
  const proven = n("proven"), unproven = n("unproven"), failed = n("failed");
  const partly = n("partly");
  const todo = ids.length - proven - unproven - failed - partly;
  const by = Object.fromEntries(Object.keys(HOW).map((h) => [h, ids.filter((id) => proofs.get(id)?.how === h).length]));
  const how = ["stand-ins", "picture", "typed"].filter((h) => by[h]).map((h) => `${by[h]} ${HOW[h]}`).join(", ");
  const sentence = [`${proven} of ${ids.length} proven${how ? ` (${how})` : ""}`, unproven && `${unproven} unproven`, failed && `${failed} failed`, partly && `${partly} partly`, todo && `${todo} not started`].filter(Boolean).join(" · ");
  return { total: ids.length, proven, unproven, failed, partly, todo, how: by, sentence };
}

// Where a story stands, from its brief (status, prs), its checks' proof and the merged pull requests. The one place
// that works it out: the pages, the storybook, the map, search and the gate all read this.
//   status    what the story reads. Whatever waits for the owner reads as written; an approved story moves on by itself
//   merged, openPrs   its pull requests, by whether git has their merge
//   toBuild   checks still to build. One done on the word of a pull request alone waits here until that one merges
//   held      checks proof: require holds: marked done and not proven, or failed
//   asksPr    everything is proven and no pull request is named, so nothing says the code is in
//   lenient   why the gate only warns about this story, or ""
export function storyState({ status, prs: named, ids, checks, proofs, facts }) {
  const prs = prList(named);
  const merged = prs.filter((n) => isMerged(facts, n));
  const openPrs = prs.filter((n) => !isMerged(facts, n));
  const state = (id) => proofs.get(id)?.state;
  const row = (id) => checks.get(id);
  // With proof: off a done check's state is "done", and that is enough.
  const good = (id) => ["proven", "done"].includes(state(id));
  const waitsOnPr = (id) => !good(id) && parseEvidence(row(id)?.evidence).some((e) => e.kind === "pr" && !isMerged(facts, e.pr));
  const built = (id) => good(id) || (row(id)?.status === "done" && !waitsOnPr(id));
  const toBuild = ids.filter((id) => !built(id) && state(id) !== "failed");
  const held = ids.filter((id) => state(id) === "failed" || (state(id) === "unproven" && !waitsOnPr(id)));
  const allGood = ids.every(good);
  const out = { status, merged, openPrs, toBuild, held, asksPr: false, lenient: lenient({ prs, named, merged, openPrs, facts }) };
  if (!SETTLED.includes(status) || !ids.length) return out;
  if (!ids.every(built)) return { ...out, status: status === "approved" && !prs.length && !noPrs(named) ? "approved" : "in development" };
  if (openPrs.length) return { ...out, status: "in development" };
  if (!allGood) return { ...out, status: BUILT };
  if (!prs.length && !noPrs(named)) return { ...out, status: "in development", asksPr: true };
  return { ...out, status: "shipped" };
}

// Never asked of a failed check: a test that ran and failed is no gap in the record.
function lenient({ prs, named, merged, openPrs, facts }) {
  // "prs: none" is an answer: nothing will merge later, so the checks are held now.
  if (noPrs(named)) return "";
  if (!prs.length) return "It names no pull request, so this only warns.";
  // A strict gate that can't see enough to excuse a story excuses none.
  if (unseen(facts)) return "";
  // Git dates carry their own time zone, so they are compared as times, never as text.
  const last = Math.max(...merged.map((n) => Date.parse(facts.merged.get(n))));
  return !openPrs.length && facts.requireSince && last < Date.parse(facts.requireSince) ? "It merged before proof: require, so this only warns; its next version must pass." : "";
}

// A story's pull requests in words: "PRs #361 merged, #365 open". Without history nothing is said of a merge.
export function prWords({ merged, openPrs }, facts) {
  const all = [...merged, ...openPrs];
  if (!all.length) return "";
  const list = (xs, word) => (xs.length ? `${xs.map((n) => `#${n}`).join(", ")}${word}` : "");
  return `PR${all.length > 1 ? "s" : ""} ${unseen(facts) ? [list(merged, ""), list(openPrs, " open")].filter(Boolean).join(", ") : [list(merged, " merged"), list(openPrs, " open")].filter(Boolean).join(", ")}`;
}

// "#60, 57" and "60,57" both read as [60, 57]. Anything that isn't a whole number is kept, so the check can name it.
export const issueList = (v) => (v === undefined || v === "" ? [] : (Array.isArray(v) ? v : String(v).split(",")).map((x) => String(x).trim().replace(/^[#!]/, "")).filter(Boolean));

// A story's pull requests. "prs: none" says the project doesn't use them: an empty list, but a stated one.
export const noPrs = (v) => String(v ?? "").trim().toLowerCase() === "none";
export const prList = (v) => (noPrs(v) ? [] : issueList(v));

export function readEpics(kitDir) {
  return new Map(
    existsSync(join(kitDir, "stories", "epics.md"))
      ? readFileSync(join(kitDir, "stories", "epics.md"), "utf8")
          .split("\n")
          .map(cells)
          .filter((c) => c.length >= 5 && c[1] && c[1] !== "#" && !/^-+$/.test(c[1]) && !/^(?:id|epic|number)$/i.test(c[1]))
          .map((c) => [c[1].replace(/^#/, ""), { title: c[2], purpose: c[3] }])
      : [],
  );
}

// The parts of the product stories are grouped by, in the order the owner gave them: stories/sections.md,
// | Section | Title | What it's for | Icon |. Empty when the kit has no such file.
export function readSections(kitDir) {
  const file = join(kitDir, "stories", "sections.md");
  if (!existsSync(file)) return new Map();
  return new Map(
    readFileSync(file, "utf8")
      .split("\n")
      .map(cells)
      .filter((c) => c.length >= 5 && c[1] && !/^:?-+:?$/.test(c[1]) && !/^section$/i.test(c[1]))
      .map((c) => [c[1], { title: c[2] || c[1], purpose: c[3] ?? "", icon: c.length > 5 ? c[4] : "" }]),
  );
}

// What a build says about sections: a story with none, or with one the list doesn't have, and an icon the kit lacks.
// Only ever a warning (D-34): the story shows under "Not yet placed".
export function sectionProblems(kitDir) {
  const out = [];
  const sections = readSections(kitDir);
  const icons = existsSync(join(kitDir, "icons.svg")) ? readFileSync(join(kitDir, "icons.svg"), "utf8") : "";
  const missing = (icon) => icon && !icons.includes(`id="i-${icon}"`);
  for (const [id, x] of sections) if (missing(x.icon)) out.push({ file: "stories/sections.md", message: `section ${id}: no icon "${x.icon}" in icons.svg` });
  const dir = join(kitDir, "stories");
  for (const n of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".brief.md")).sort() : []) {
    const b = frontmatter(join(dir, n)) ?? {};
    const section = String(b.section ?? "").trim();
    const file = `stories/${n}`;
    if (section && !sections.has(section)) out.push({ file, message: `section "${section}" has no row in stories/sections.md, so the story shows under Not yet placed${sections.size ? `; it has ${[...sections.keys()].join(", ")}` : `; add | ${section} | title | what it's for | icon |`}` });
    else if (!section && sections.size) out.push({ file, message: `no section, so the story shows under Not yet placed; add section: with one of ${[...sections.keys()].join(", ")}` });
    if (missing(String(b.icon ?? "").trim())) out.push({ file, message: `no icon "${b.icon}" in icons.svg` });
  }
  return out;
}

// A module counts as one of the required sections by its id, or by an older title agents have used.
export const SECTIONS = {
  "data-model": { ids: ["data-model"], title: /^data model$/i },
  "code-hygiene": { ids: ["code-hygiene", "code", "files"], title: /code hygiene|files touched|^files$|file layout|implementation areas/i },
  values: { ids: ["values"], title: /^values$/i },
  states: { ids: ["states"], title: /^states$/i },
  edges: { ids: ["edges", "edge-cases"], title: /^edge cases$/i },
};

// Where a game kit's game lives: game_dir in kit.brief.md, relative to the kit folder (default "..": kit/ sits in
// the game's root, next to the engine's project file).
export const gameDir = (kitDir, brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}) => join(kitDir, String(brief.game_dir ?? ".."));

// A Values row's "Lives in" cell: path, or path:SYMBOL. The path is read from the game folder.
export function livesIn(cell, dir) {
  const [path, symbol] = String(cell).trim().replace(/`/g, "").replace(/^res:\/\//, "").split(/:(?=[A-Za-z_]\w*$)/);
  const file = path ? join(dir, path) : "";
  if (!path || !existsSync(file)) return { path, symbol, ok: false, why: "missing" };
  if (symbol && !new RegExp(`\\b${symbol}\\b`).test(readFileSync(file, "utf8"))) return { path, symbol, ok: false, why: "symbol" };
  return { path, symbol, ok: true };
}

const head = (t) => (t[0] ?? []).map((c) => c.toLowerCase());
export const valuesTable = (flow) => section(flow, "values")?.tables.find((t) => ["name", "value", "unit", "lives in"].every((h) => head(t).includes(h))) ?? null;

// How long a frame is for its width, the same held sideways or upright (20:9 is 2.22 either way).
const elongation = (f) => Math.max(...size(f)) / Math.min(...size(f));

// Which platform each frame in a game brief stands for: with pc+phone the most elongated frame (20:9) is
// the phone, landscape or portrait (the brief check makes sure exactly one has it). Capture, drift and stories all read it from here.
export function framePlatforms(brief) {
  const frames = (Array.isArray(brief.frames) ? brief.frames : [brief.frames]).filter(Boolean).map(String);
  const platform = String(brief.platform ?? "pc");
  if (platform === "phone") return frames.map((f) => [f, "phone"]);
  if (platform !== "pc+phone" || !frames.length) return frames.map((f) => [f, "pc"]);
  const valid = frames.filter((f) => size(f));
  if (!valid.length) return frames.map((f) => [f, "pc"]);
  const widest = valid.reduce((a, b) => (elongation(b) > elongation(a) ? b : a));
  return frames.map((f) => [f, f === widest ? "phone" : "pc"]);
}

// The platforms a game story draws: pc+phone means both, every step.
// console-later draws as pc for now, the same way capture labels its frames.
export const gamePlatforms = (kitBrief) => {
  const p = String(kitBrief?.platform ?? "pc");
  return p === "pc+phone" ? ["pc", "phone"] : p === "phone" ? ["phone"] : ["pc"];
};

// The parts a game kit has, from its screenshots (kit/shots/manifest.json), or null before the first capture.
export function kitParts(kitDir) {
  const f = join(kitDir, "shots", "manifest.json");
  if (!existsSync(f)) return null;
  try {
    return new Set((JSON.parse(readFileSync(f, "utf8")).parts ?? []).map((p) => p.part));
  } catch {
    return null;
  }
}

// The screen-flow preset's own rules: every step names the input on each platform the brief draws, is drawn only
// from kit parts, and any "see G1.4" points at a check that exists. Returns messages.
export function screenFlowProblems(flow, { slug, platforms, parts, pageIds, checks }) {
  const out = [];
  if (!parts) out.push(`${slug}: no kit screenshots (kit/shots/manifest.json); run node kit/capture.mjs`);
  flow.steps.forEach((st, i) => {
    const n = i + 1;
    if (!st.frames.length) out.push(`${slug} step ${n}: no frames; draw each platform in <div class="shot-frame" data-platform="pc|phone" data-input="…">`);
    for (const p of platforms) {
      const fr = st.frames.find((x) => x.platform === p);
      if (st.frames.length && (!fr || !fr.input)) out.push(`${slug} step ${n}: no ${p} input named`);
    }
    for (const fr of st.frames) if (!platforms.includes(fr.platform)) out.push(`${slug} step ${n}: platform "${fr.platform}" is not in the kit brief (${platforms.join("+")})`);
    for (const fr of st.frames) if (platforms.includes(fr.platform) && st.parts.length && !fr.parts) out.push(`${slug} step ${n}: the ${fr.platform} frame shows no kit part`);
    if (st.frames.length && !st.parts.length) out.push(`${slug} step ${n}: shows no kit part; place screenshots with <img data-part="<part>">`);
    if (parts) for (const id of new Set(st.parts)) if (!parts.has(id)) out.push(`${slug} step ${n}: part ${id} is not in the kit (kit/shots/manifest.json)`);
    for (const m of `${st.title} ${st.text}`.matchAll(/\bsee ([A-Z]\d+\.\d+)\b/g)) if (!pageIds.has(m[1]) && !checks.has(m[1])) out.push(`${slug} step ${n}: "see ${m[1]}" points at a check that is not in stories/checks.md`);
  });
  return out;
}

// The mechanic preset's own rules: a Values table whose every row points at the game's rules files, a States
// table, Edge cases that each name a check, and Code hygiene (checked with blueprint and delta). Returns messages.
export function mechanicProblems(flow, { slug, dir, pageIds, checks }) {
  const out = [];
  const vt = valuesTable(flow);
  if (!vt) out.push(`a mechanic needs a Values section (<section class="module" id="values">) with a table Name | Value | Unit | Lives in`);
  else {
    const at = (h) => head(vt).indexOf(h);
    if (vt.length < 2) out.push(`${slug}: the Values table has no rows`);
    for (const row of vt.slice(1)) {
      const name = row[at("name")];
      const where = livesIn(row[at("lives in")] ?? "", dir);
      if (!row[at("value")]) out.push(`${slug}: Values row ${name} has no value`);
      if (where.why === "missing") out.push(`${slug}: Values row ${name} points at ${where.path || "(nothing)"}, which does not exist`);
      if (where.why === "symbol") out.push(`${slug}: Values row ${name} names ${where.symbol}, which ${where.path} doesn't define`);
    }
  }
  const states = section(flow, "states");
  if (!states || !(states.tables.some((t) => t.length >= 3) || states.models.length)) out.push(`a mechanic needs a States section (<section class="module" id="states">) with a table of at least two states and what moves each on`);
  const edges = section(flow, "edges");
  const et = edges?.tables.find((t) => head(t).some((h) => /^checks?$/.test(h)));
  if (!edges || !et || et.length < 2) out.push(`a mechanic needs an Edge cases section (<section class="module" id="edges">) with a table Edge case | What happens | Check`);
  else {
    const col = head(et).findIndex((h) => /^checks?$/.test(h));
    for (const row of et.slice(1)) {
      const ids = (row[col] ?? "").match(/\b[A-Z]\d+\.\d+\b/g) ?? [];
      if (!ids.length) out.push(`${slug}: edge case "${row[0]}" has no check; every edge case names the check that proves it`);
      for (const id of ids) if (!pageIds.has(id) && !checks.has(id)) out.push(`${slug}: edge case "${row[0]}" names ${id}, which is not in stories/checks.md`);
    }
  }
  return out;
}
export const section = (flow, name) => flow.modules.find((m) => SECTIONS[name].ids.includes(m.id) || SECTIONS[name].title.test(m.title));

// Words a person would type for a thing: "API key" is found in "API keys" and "api key".
const mentions = (haystack, name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?:s|es)?\\b`, "i").test(haystack);

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|lch)\(/i;

function lintColors(raw) {
  const scoped = raw.replace(/<!--\s*drift:start\s*-->[\s\S]*?<!--\s*drift:end\s*-->/gi, "").replace("/*KIT_CSS*/", "");
  const found = [];
  for (const m of scoped.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) if (COLOR.test(m[1])) found.push(`<style>: ${m[1].match(COLOR)[0]}`);
  for (const m of scoped.matchAll(/style="([^"]*)"/gi)) if (COLOR.test(m[1])) found.push(`style="${m[1].slice(0, 60)}"`);
  return found;
}

// A game brief (kitflow-game) says engine: and names one of the plugin's engine adapters. Its keys and values differ
// from a web brief's; a brief without engine: is a web brief and none of these rules apply to it.
export const GAME = {
  platforms: ["pc", "phone", "pc+phone", "console-later"],
  scales: ["integer", "fractional"],
  ui_scales: ["base", "native"],
  orientations: ["landscape", "portrait", "both"],
  motions: ["none", "state", "juicy"],
  starting_points: ["fresh", "existing"],
  families: ["base", "items", "inventory", "hud", "touch", "menus", "drift_audit"],
  required: ["product", "one_liner", "engine", "starting_point", "platform", "base", "scale", "ui_scale", "frames", "orientation", "input", "brand", "accent_means", "palette", "tiers", "motion", "include", "stories"],
  // The colours every engine's generator draws the parts with; each tier adds its own.
  palette: ["sheet", "panel", "slot", "edge", "ink", "mute", "accent", "good", "bad"],
};
const SIZE = /^(\d+)\s*[x×]\s*(\d+)$/;
export const size = (v) => { const m = String(v ?? "").trim().match(SIZE); return m ? [Number(m[1]), Number(m[2])] : null; };

// The whole-number rule: a frame shows the base size scaled by a whole number k. In landscape k comes from the
// height and the frame may be wider (a 20:9 phone shows extra world at the sides); in portrait, from the width.
export function frameScale(base, frame, orientation = "landscape") {
  const [bw, bh] = size(base) ?? [];
  const [fw, fh] = size(frame) ?? [];
  if (!bw || !fw) return null;
  const fit = (k, room) => (Number.isInteger(k) && k >= 1 && room ? k : null);
  const land = fit(fh / bh, fw >= bw * (fh / bh));
  const port = fit(fw / bw, fh >= bh * (fw / bw));
  return orientation === "portrait" ? port : orientation === "both" ? land ?? port : land;
}

// The phone frame's pixels per point, safe-area inset (screen px, each side along the long edge) and smallest tap
// target in points. 2.625 is a common 2400x1080 phone (914x411 pt).
export const PHONE_DEFAULTS = { dpr: 2.625, safe_inset: 48, min_tap_pt: 44 };
export function phoneMetrics(b = {}) {
  const p = typeof b.phone === "object" && b.phone ? b.phone : {};
  return Object.fromEntries(Object.entries(PHONE_DEFAULTS).map(([k, d]) => [k, p[k] !== undefined && Number(p[k]) > 0 ? Number(p[k]) : d]));
}

// The engines this copy can build for: one folder per engine adapter under engines/ next to this file. Kitflow-game
// carries them; the web plugin has none.
export function knownEngines() {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "engines");
  return existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(join(dir, n, "engine.mjs"))).sort() : [];
}

// The verify skill's name in the plugin that built this kit: only Kitflow-game's kits carry engine adapters.
export const verifySkill = () => (knownEngines().length ? "kitflow-game:verify" : "kitflow:verify");

// An engine's own brief rules (engines/<engine>/brief.json next to this file), or none.
export function engineBrief(engine) {
  if (!knownEngines().includes(String(engine ?? ""))) return {};
  const f = join(dirname(fileURLToPath(import.meta.url)), "engines", String(engine), "brief.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
}

export function gameBriefProblems(b = {}) {
  const errors = [];
  const warnings = [];
  const list = (v) => (Array.isArray(v) ? v : v === undefined || v === "" ? [] : [v]);
  const one = (key, allowed) => { if (b[key] !== undefined && !allowed.includes(String(b[key]))) errors.push(`${key}: "${b[key]}" must be one of: ${allowed.join(", ")}`); };
  for (const k of GAME.required) if (b[k] === undefined || b[k] === "") errors.push(`game brief needs ${k}:`);
  one("engine", knownEngines());
  // Keys only one engine has, from engines/<engine>/brief.json: { required: [...], values: { key: [...] },
  // warnings: { "key=value": "..." } }. JSON, so this file reads it without importing engine code.
  const own = engineBrief(b.engine);
  for (const k of own.required ?? []) if (b[k] === undefined || b[k] === "") errors.push(`game brief needs ${k}: (engine: ${b.engine})`);
  for (const [k, allowed] of Object.entries(own.values ?? {})) one(k, allowed);
  for (const [kv, w] of Object.entries(own.warnings ?? {})) { const [k, v] = kv.split("="); if (String(b[k]) === v) warnings.push(w); }
  one("platform", GAME.platforms);
  one("scale", GAME.scales);
  one("ui_scale", GAME.ui_scales);
  one("orientation", GAME.orientations);
  one("motion", GAME.motions);
  one("starting_point", GAME.starting_points);
  if (b.base !== undefined && !size(b.base)) errors.push(`base: "${b.base}" must be a size like 960x540`);
  const frames = list(b.frames);
  for (const f of frames) {
    if (!size(f)) { errors.push(`frames: "${f}" must be a size like 1920x1080`); continue; }
    if (!size(b.base)) continue;
    if (frameScale(b.base, f, b.orientation ?? "landscape") === null) {
      const say = `frames: ${f} is not a whole-number scale of base ${b.base}`;
      if (String(b.scale) === "fractional") warnings.push(`${say}; with scale: fractional its pixels will be uneven`);
      else errors.push(`${say}; with scale: integer each frame must be the base times a whole number (wider in landscape is fine, e.g. ${size(b.base)[0] * 2}x${size(b.base)[1] * 2})`);
    }
  }
  const platform = String(b.platform ?? "");
  if (platform === "pc+phone" && frames.length < 2) errors.push("frames: pc+phone needs a PC frame and a phone frame");
  if (new Set(frames).size < frames.length) errors.push("frames: each frame is listed once (shots are saved by frame size)");
  if (platform === "pc+phone" && frames.length >= 2 && frames.every((f) => size(f))) {
    const widest = Math.max(...frames.map(elongation));
    if (frames.filter((f) => elongation(f) === widest).length > 1) errors.push(`frames: with pc+phone the phone frame is the most elongated one (20:9), and only one frame may be; ${frames.filter((f) => elongation(f) === widest).join(" and ")} tie`);
  }
  const input = typeof b.input === "object" && b.input ? b.input : {};
  if (b.input !== undefined) {
    if (/pc/.test(platform) && !input.pc) errors.push("input: the PC platform needs input.pc (e.g. mouse+keyboard)");
    if (/phone/.test(platform) && !input.phone) errors.push("input: the phone platform needs input.phone (e.g. touch)");
  }
  const include = typeof b.include === "object" && b.include ? b.include : {};
  for (const k of Object.keys(include)) if (!GAME.families.includes(k)) errors.push(`include.${k} is not a game part family; use: ${GAME.families.join(", ")}`);
  if (b.include !== undefined && String(include.base) !== "true") errors.push("include.base must be true: every game kit has the Base family");
  if (String(include.inventory) === "true" && String(include.items) !== "true") errors.push("include.inventory needs include.items: true (the bag shows items)");
  if (/phone/.test(platform) && b.include !== undefined && include.touch === undefined) warnings.push("include.touch is not set; a phone game usually needs the Touch family once it has a fight screen");
  if (b.tiers !== undefined && list(b.tiers).length < 2) errors.push("tiers: list at least two rarity tiers, lowest first");
  if (b.phone !== undefined) {
    const p = typeof b.phone === "object" && b.phone ? b.phone : {};
    for (const [k, v] of Object.entries(p)) {
      if (!(k in PHONE_DEFAULTS)) errors.push(`phone.${k} is not known; use: ${Object.keys(PHONE_DEFAULTS).join(", ")}`);
      else if (!(Number(v) > 0)) errors.push(`phone.${k}: "${v}" must be a positive number`);
    }
  }
  for (const k of ["palette", "sizes"]) if (b[k] !== undefined && b[k] !== "" && (typeof b[k] !== "object" || Array.isArray(b[k]))) errors.push(`${k}: "${b[k]}" must be a list of names and values, ${k}: { ${k === "palette" ? "sheet: 14121a, …" : "font: 8, …"} }`);
  const palette = typeof b.palette === "object" && b.palette && !Array.isArray(b.palette) ? b.palette : null;
  if (palette) {
    for (const [k, v] of Object.entries(palette)) if (!/^[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(String(v))) errors.push(`palette.${k}: "${v}" must be hex without # (e8b04a), so the brief's parser doesn't read it as a comment`);
    for (const k of GAME.palette) if (!palette[k]) errors.push(`palette.${k} is missing; kit-gen draws the parts with it`);
    for (const t of list(b.tiers)) if (!palette[t]) errors.push(`palette has no colour for the tier ${t}`);
  }
  if (b.sizes !== undefined) for (const [k, v] of Object.entries(typeof b.sizes === "object" && b.sizes ? b.sizes : {})) if (!/^\d+$/.test(String(v))) errors.push(`sizes.${k}: "${v}" must be a whole number of base pixels`);
  const brand = typeof b.brand === "object" && b.brand ? b.brand : {};
  if (b.brand !== undefined) for (const k of ["font", "panel"]) if (!brand[k]) errors.push(`brand.${k} is missing (brand: { font: <file>, panel: wood | stone | flat | <file>, accent: <color> })`);
  if (brand.panel && String(brand.panel) !== "flat" && !brand.panel_art) errors.push(`brand.panel is "${brand.panel}": give brand.panel_art (the artist's 9-slice PNG), or set panel: flat until there is one`);
  const st = typeof b.stories === "object" && b.stories ? b.stories : {};
  if (b.stories !== undefined && !/^[A-Z]$/.test(String(st.check_prefix ?? ""))) errors.push("stories.check_prefix must be one capital letter");
  return { errors, warnings };
}

export function validate(kitDir) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const err = (f, m) => errors.push(`${f}: ${m}`);
  const warn = (f, m) => warnings.push(`${f}: ${m}`);
  const srcDir = join(kitDir, "src");

  if (!existsSync(join(kitDir, "kit.brief.md"))) err("kit", "missing kit.brief.md (run the kit interview first)");
  const kitBrief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  // Read as empty, every setting would fall back to its default, and proof: require would be off without a word.
  if (existsSync(join(kitDir, "kit.brief.md")) && !Object.keys(kitBrief).length) err("kit.brief.md", "its settings can't be read: they go at the top, between two lines of ---");
  const game = kitBrief.engine !== undefined;
  if (game) {
    const g = gameBriefProblems(kitBrief);
    g.errors.forEach((m) => err("kit.brief.md", m));
    g.warnings.forEach((m) => warn("kit.brief.md", m));
  }
  if (!existsSync(join(kitDir, "kit.css"))) err("kit", "missing kit.css");
  if (!existsSync(join(kitDir, "icons.svg"))) err("kit", "missing icons.svg");
  if (!existsSync(srcDir)) return { errors: [...errors, "kit: missing src/"], warnings, notes };

  const checks = readChecks(kitDir);
  const tracker = readTracker(kitDir);
  if (tracker?.error) err("kit.brief.md", tracker.error);
  const schema = existsSync(join(kitDir, "schema.mjs")) ? null : readSchemaSetting(kitDir);
  if (schema?.error) err("kit.brief.md", schema.error);
  const outside = readOutsideLinks(kitDir);
  outside.errors.forEach((m) => err("kit.brief.md", m));
  const own = readOwnPages(kitDir);
  own.errors.forEach((m) => err("kit.brief.md", m));
  own.missing.forEach((m) => warn("kit.brief.md", m));
  for (const p of lookProblems(kitDir)) err(p.file, p.message);
  const epics = readEpics(kitDir);
  const level = readProof(kitDir);
  if (!PROOF_LEVELS.includes(level)) err("kit.brief.md", `proof: "${level}" must be one of: ${PROOF_LEVELS.join(", ")} (missing means show)`);
  const record = readProofs(kitDir, { level });
  const proof = record.level === "off" ? null : record;
  const facts = record.facts;
  const builtNotProven = [];
  const mergedToBuild = [];
  let namesPrs = false;
  const twice = (ids, file) => ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => err(file, `${id} is used twice; give the newer one the next free number`));
  twice(readDecisions(kitDir).map((d) => d.id), "stories/decisions.md");
  twice(registryRows(kitDir, "checks.md").map((c) => c[1]), "stories/checks.md");
  for (const p of registryProblems(kitDir)) warn(p.file, problemText(p));
  for (const p of sectionProblems(kitDir)) warn(p.file, p.message);
  const designer = readDesigner(kitDir);
  const styleFacts = { top: spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: kitDir }).status === 0, shallow: spawnSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: kitDir, encoding: "utf8" }).stdout?.trim() === "true" };
  if (!DESIGNER_LEVELS.includes(designer)) err("kit.brief.md", `designer: "${designer}" must be on or off (missing means on)`);
  const style = readStyle(kitDir);
  const styleFile = relative(kitDir, stylePath(kitDir, kitBrief)).replaceAll("\\", "/");
  if (style) for (const m of styleProblems(style)) warn(styleFile, m);
  else if (kitBrief.style) err("kit.brief.md", `style: ${kitBrief.style} not found`);
  else notes.push(`style: no ${styleFile} yet; kit-build, or the next story, starts it from the brief's house rules.`);
  const pages = readdirSync(srcDir).filter((n) => n.endsWith(".html")).sort();
  if (!pages.includes("kit.html") && !game) err("kit", "missing src/kit.html");

  // The app's full screens, which stories are drawn from.
  const kit = readParts(kitDir);
  const screens = readScreens(kitDir, kit);
  for (const m of new Set(kit.problems)) err("src/kit.html", m);
  const kitCss = existsSync(join(kitDir, "kit.css")) ? readFileSync(join(kitDir, "kit.css"), "utf8") : "";
  const known = cssClasses(kitCss);
  // A var() that nothing sets is drawn as nothing: no background, no line. Said here, because the build can't see it.
  const names = namesSet(kitCss.replace(/\/\*[\s\S]*?\*\//g, ""));
  const lacks = kitCss ? standIns(kitCss).missing : [];
  if (lacks.length) warn("kit.css", `:root doesn't set ${lacks.join(", ")}. Kitflow's own blocks (the storybook, a story's header, the data drawer) are drawn with ${lacks.length === 1 ? "it, so it gets a stand-in" : "these, so they get stand-ins"}; set each from the kit's own values, such as --panel: var(--surface);`);
  // A value a page gives one element (style="--in: 7ch") is set by that page.
  const setByPages = pages.map((n) => readFileSync(join(srcDir, n), "utf8")).concat([...screens.values()].map((s) => s.source)).join("\n");
  const inCss = unknownNames(kitCss, new Set([...names, ...namesSet(setByPages)]));
  if (inCss.length) warn("kit.css", `uses ${sayUnknown(inCss)}, which nothing sets, so it is drawn as nothing`);
  for (const p of [...baseProblems(screens, { known, brief: kitBrief }), ...approvedProblems(screens, readApproved(kitDir))]) err(p.file, p.message);
  for (const p of thinBases(screens, { brief: kitBrief, lock: readApproved(kitDir) })) warn(p.file, p.message);
  for (const s of screens.values()) {
    if (hasOutsideLink(s.source, outside)) err(`src/screens/${s.file}`, "outside link found; pages must be self-contained");
    for (const c of lintColors(s.source)) err(`src/screens/${s.file}`, `raw color (${c}); use a token`);
  }
  const drawnBefore = [];
  // What a story that waits for approval types again, or a base screen no approved story holds.
  const nav = Object.values({ desktop: "side", phone: "tabbar", ...(kitBrief.app_layout ?? {}) });
  const { menus } = menusOf(screens, nav);
  if (!game) {
    const drawing = pages.filter((n) => /^flow-/.test(n)).map((n) => {
      const source = pageSource(kitDir, n);
      return { file: n, source, open: WAITING.includes(readBrief(kitDir, n.replace(/^flow-|\.html$/g, ""))?.status ?? meta(source, "status")) };
    });
    for (const p of copiesIn({ pages: drawing, screens, lock: readApproved(kitDir), skip: nav })) err(p.file, p.message);
  }

  for (const name of pages) {
    const f = `src/${name}`;
    const { html: raw, errors: screenErrors, warnings: screenWarnings, uses, copies, lost: dropped } = drawPage(kitDir, name, { screens, kit });
    for (const m of screenErrors) err(f, m);
    for (const m of screenWarnings) warn(f, m);
    const type = meta(raw, "type");
    for (const marker of ["/*KIT_CSS*/", "<!--KIT_ICONS-->"]) if (!raw.includes(marker)) err(f, `missing marker ${marker}`);
    if (!["kit", "flow", "screen"].includes(type)) err(f, 'needs <meta name="kit:type" content="kit|flow|screen">');
    if (hasOutsideLink(raw, outside)) err(f, "outside link found; pages must be self-contained");
    if (/<link[^>]+stylesheet|<script[^>]+src=/i.test(raw)) err(f, "external stylesheet or script; use kit.css only");
    for (const c of lintColors(raw)) err(f, `raw color outside kit.css (${c}); use a token, or wrap a drift sample in <!-- drift:start --> … <!-- drift:end -->`);
    const blank = unknownNames(raw, names, { page: true });
    if (blank.length) warn(f, `uses ${sayUnknown(blank)}, which kit.css doesn't set, so it is drawn as nothing (a drawer with no background, a line that isn't there); use a name the kit has`);

    if (type === "kit" && !meta(raw, "version")) err(f, 'needs <meta name="kit:version">');
    if (type === "kit" || type === "screen") {
      const figs = all(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, raw);
      const bare = figs.filter((m) => !/<figcaption/i.test(m[1])).length;
      if (bare) err(f, `${bare} figure(s) without a figcaption`);
      if (type === "kit" && !figs.length) err(f, "no figures, so the kit has no parts to draw stories from");
      else if (type === "kit" && figs.length < 6) warn(f, `only ${figs.length} figures; a kit usually has 15+`);
    }

    if (type === "flow") {
      const flow = parseFlow(raw);
      const slug = basename(name, ".html").replace(/^flow-/, "");
      // The brief holds the status and version; the build writes them on the page. A page may still name them.
      const brief = readBrief(kitDir, slug);
      flow.status ??= brief?.status;
      flow.version ??= brief?.version;
      if (!STATUSES.includes(flow.status)) err(f, `kit:status must be one of: ${STATUSES.join(", ")}`);
      const presets = game ? GAME_PRESETS : PRESETS;
      if (!presets.includes(flow.preset)) err(f, `kit:preset must be one of: ${presets.join(", ")}${GAME_PRESETS.includes(flow.preset) ? " (mechanic and screen-flow are game presets; this kit's brief has no engine:)" : ""}`);
      const version = Number(flow.version);
      if ((flow.version !== undefined || !brief) && (!Number.isInteger(version) || version < 1)) err(f, "kit:version must be a whole number (1, 2, …)");
      if (flow.preset === "mechanic") { if (!flow.story) err(f, 'a mechanic opens with the rule in one sentence (<p class="story">)'); }
      else if (!/^As an? /i.test(flow.story)) err(f, 'story (<p class="story">) must start with "As a" or "As an"');
      if (!flow.steps.length) err(f, "no steps; a story has 3–9");
      else if (flow.steps.length < 3 || flow.steps.length > 9) warn(f, `${flow.steps.length} step${flow.steps.length === 1 ? "" : "s"}; a story has 3–9, ${flow.steps.length > 9 ? "so it can be read in one go: split it in two" : "so it shows what comes before and after"}`);
      flow.steps.forEach((s, i) => {
        if (!s.num) err(f, `step ${i + 1} has no caption number (.cap .num)`);
        if (!s.text) err(f, `step ${i + 1} caption has no <p> saying what happens`);
        if (!s.checks.length) err(f, `step ${i + 1} has no check (data-check)`);
      });
      if (flow.needs.length < 2) err(f, 'missing "What this flow needs" (<table class="needs"> with a header and rows)');
      if (!flow.open.length && !flow.decided.length) err(f, 'missing <section id="open"> or <section id="decided"> with <li> items');
      if ((version > 1 || flow.preset === "delta") && flow.changed.length < 2) err(f, 'version > 1 needs <section id="changed"> with a table of what changed');
      if (MODULE_PRESETS.includes(flow.preset) && !flow.modules.length) warn(f, 'blueprint/delta with no <section class="module">');
      for (const m of flow.modules.filter((x) => x.isDataModel)) {
        if ((!m.diagram && !m.namesTables) || m.code.length) err(f, `Data model must be a diagram: name its tables in data-tables="…" on the section, or write things and links in <pre class="model"> (see story-anatomy.md), not text or <pre class="code">`);
        for (const src of m.models) for (const e of checkModel(src)) err(f, `data model: ${e}`);
      }

      // Story rules added in 0.3.0. An approved flow written before them gets a warning; its next version must pass.
      const settled = SETTLED.includes(flow.status);
      const story = storyState({ status: flow.status, prs: brief?.prs, ids: [...new Set(flow.steps.flatMap((s) => s.checks.map((c) => c.id)))], checks, proofs: record.proofs, facts });
      const rule = settled ? warn : err;
      const later = settled ? " (fix it in the next version)" : "";
      if (!brief) warn(f, `no story brief at stories/${slug}.brief.md`);
      else {
        const b = `stories/${slug}.brief.md`;
        if (brief.version === undefined) err(b, `needs version: ${flow.version ?? 1}${flow.version === undefined ? "" : " to match the page"}`);
        else if (String(brief.version) !== String(flow.version)) err(b, `version ${brief.version} doesn't match the page (kit:version ${flow.version}); the brief and page always change together`);
        if (brief.created !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(brief.created))) warn(b, `created: "${brief.created}" is not a date; write it as YYYY-MM-DD, or leave it out and the build takes it from git`);
        if (brief.status !== flow.status) err(b, `status "${brief.status ?? ""}" doesn't match the page (kit:status "${flow.status ?? ""}"); the brief and page always change together`);
        for (const w of readWalks(kitDir, slug)) {
          if (w.error) err(b, `line ${w.line}, ${w.id ? `the walk of ${w.id}` : "under ## Walks"}: ${w.error}`);
          else if (checks.get(w.id)?.flow !== `flow-${slug}`) err(b, `line ${w.line}: a walk for ${w.id}, which is not a check of this story`);
        }
        // The Designer reviews a drawn story before its owner does. A review names the STYLE.md commit it judged
        // against, so a rule added later is easy to tell from one the review missed.
        const reviews = readDesignReviews(kitDir, slug);
        for (const r of reviews) {
          if (r.version > version) warn(b, `design review v${r.version} is newer than the story (v${version})`);
          if (!/^(none|[0-9a-f]{4,40})$/i.test(r.style)) warn(b, `design review v${r.version}: STYLE "${r.style}" is not a commit; write STYLE.md's short sha, or none when it isn't committed yet`);
          else if (style && /^[0-9a-f]+$/i.test(r.style) && !styleFacts.shallow && styleFacts.top && !shortSha(kitDir, r.style)) warn(b, `design review v${r.version}: STYLE commit ${r.style} doesn't resolve here`);
        }
        // Fresh reviewers look at the first drawing, at a screen nobody reviewed, and once more before the code. What
        // changes in between is the writer's to check, so a story revised many times isn't reviewed in full each time.
        flow.status = story.status;
        if (designer === "on" && style && ["for approval", "approved", "in development"].includes(flow.status)) {
          const last = reviews.at(-1);
          const now = last && sinceReview(raw, uses, last.screens);
          const waiting = flow.status === "for approval";
          const steps = (list) => `step${list.length === 1 ? "" : "s"} ${list.join(", ")}`;
          if (now?.same && last.unseen) warn(b, `v${last.version}'s design review had no pictures, so nobody has seen these screens drawn; run the Designer again where Playwright works, or say so to the owner`);
          if (now?.known ? now.same : !waiting) { /* reviewed as it is, or settled before reviews named their steps */ }
          else if (!last || (!now.known && last.version !== version)) warn(b, `v${version} is for approval with no design review; run the Designer on it before the owner sees it (designer: off in kit.brief.md skips it)`);
          else if (!now.known) { if (!now.same) warn(b, `v${version}'s screens changed after its design review; run the Designer on it again before the owner sees it`); }
          else if (waiting && now.fresh.length) warn(b, `${steps(now.fresh)} ${now.fresh.length === 1 ? "is" : "are"} new since the design review${now.screens.length ? ` (${now.screens.join(", ")} is new or looks different)` : ""}; have a fresh story reviewer and Designer look at ${now.fresh.length === 1 ? "it" : "them"} before the owner does`);
          else if (now.changed.length) {
            const what = `${steps(now.changed)} changed since the last design review`;
            if (flow.status === "in development") warn(b, `${what}; have a fresh story reviewer and Designer look at ${now.changed.length === 1 ? "it" : "them"} before the code is written`);
            else notes.push(`${b}: ${what}. ${waiting ? "The writer checks those; fresh reviewers look once more before the code." : "Fresh reviewers look at them before the code starts."}`);
          }
        }
      }

      // Full, real screens. An approved story whose page uses no base screen was drawn before this rule: it is counted
      // in one line below, and its next version must pass. A page that does use one is held to it, approved or not.
      if (!game) {
        const partial = screenProblems(raw, { known, platform: kitBrief.platform, phone: coversPhone(kitBrief) });
        if (settled && !uses.size && partial.length) drawnBefore.push(slug);
        else for (const m of partial) err(f, m);
        if (!settled) for (const m of thinSteps(raw, screens)) warn(f, m);
        const play = playProblems(raw, { settled });
        for (const m of play.errors) err(f, m);
        for (const m of play.warnings) warn(f, m);
        if (WAITING.includes(brief?.status ?? flow.status)) for (const m of [...copies, ...dropped.filter((x) => !menus.get(x.screen)?.has(x.slot)).map((x) => x.message)]) err(f, m);
        // The base screens are brought up to date in the pull request that ships the code, so ask once every check is done.
        const shipping = ["in development", BUILT, "shipped"].includes(flow.status) && !story.toBuild.length;
        for (const m of screenDebts(uses, screens, { status: flow.status, settled, shipping, after: brief?.screens_after })) warn(shipping ? `stories/${slug}.brief.md` : f, m);
      }

      if (tracker || flow.epic !== undefined || flow.issues !== undefined || brief?.epic !== undefined || brief?.issues !== undefined) {
        const b = `stories/${slug}.brief.md`;
        const pageEpic = issueList(flow.epic);
        const pageIssues = issueList(flow.issues);
        const briefEpic = issueList(brief?.epic);
        const briefIssues = issueList(brief?.issues);
        for (const n of [...(tracker ? [...pageEpic, ...briefEpic] : []), ...pageIssues, ...briefIssues]) if (!/^\d+$/.test(n)) err(f, `"${n}" is not an issue number; ${tracker ? "epic and issues hold" : "issues hold"} numbers only`);
        if (pageEpic.length > 1 || briefEpic.length > 1) err(f, "a flow belongs to one epic");
        if (tracker && !pageEpic.length) err(f, `needs <meta name="kit:epic" content="<issue number>">: the tracker is on, so every flow names its epic`);
        if (tracker && !pageIssues.length) err(f, `needs <meta name="kit:issues" content="<n>, <n>">: the tracker is on, so every flow names the issues it covers (no issue, no story)`);
        if (brief && pageEpic.join() !== briefEpic.join()) err(b, `epic ${briefEpic.join() || "(none)"} doesn't match the page (kit:epic ${pageEpic.join() || "(none)"})`);
        if (brief && [...pageIssues].sort().join() !== [...briefIssues].sort().join()) err(b, `issues [${briefIssues.join(", ")}] don't match the page (kit:issues ${pageIssues.join(", ") || "(none)"})`);
        if (epics.size && pageEpic.length && !epics.has(pageEpic[0])) warn(f, `epic ${pageEpic[0]} has no row in stories/epics.md; add | ${pageEpic[0]} | title | what it's for |`);
      }

      // History and the lifecycle past approval.
      const history = readHistory(kitDir, slug);
      const b = `stories/${slug}.brief.md`;
      for (const h of history) if (!existsSync(join(kitDir, historyFile(slug, h.version)))) err(b, `history row v${h.version} has no copy at ${historyFile(slug, h.version)}`);
      for (const n of (existsSync(join(kitDir, "history")) ? readdirSync(join(kitDir, "history")) : []).filter((x) => x.startsWith(`flow-${slug}.v`) && x.endsWith(".html"))) {
        const v = Number((n.match(/\.v(\d+)\.html$/) || [])[1]);
        if (v && !history.some((h) => h.version === v)) rule(b, `history/${n} has no row in the brief's ## History table (run node kit/build.mjs --adopt-history)${later}`);
      }
      if (["changed", "reopened"].includes(flow.status)) {
        if (!history.some((h) => h.version === version)) err(b, `a ${flow.status} flow keeps the version it reopens: copy kit/flow-${slug}.html to ${historyFile(slug, version)} and add its row to ## History`);
        if (flow.changed.length < 2) err(f, `a ${flow.status} flow needs <section id="changed"> with a row whose Why names the request`);
        if (flow.status === "reopened" && tracker) {
          const before = [...history].reverse().find((h) => SETTLED.includes(h.status));
          const fresh = issueList(flow.issues).filter((n) => !before?.issues.includes(n));
          if (!fresh.length) err(f, `reopened, but every issue in kit:issues was already in v${before?.version ?? "?"}; add the issue that reopens it`);
        }
      }
      const storesData = brief?.stores_data;
      const contractData = flow.modules.some((m) => /contract/i.test(m.title) && m.code.some((c) => /\b(?:GET|POST|PUT|PATCH|DELETE) \/|CREATE TABLE|\bmigration/i.test(c)));
      const dataModel = section(flow, "data-model");
      if (brief && !["yes", "no"].includes(storesData)) rule(`stories/${slug}.brief.md`, `needs stores_data: yes or no (does this flow store or read data?)${later}`);
      if ((storesData === "yes" || (storesData === undefined && contractData)) && !dataModel && !flow.namesTables) rule(f, `stores or reads data but has no Data model diagram and names no table: put data-tables="orders, order_items" on its steps, or add the diagram (<section class="module" id="data-model"> with <pre class="model">)${later}`);
      for (const src of dataModel?.models ?? []) {
        const { things } = parseModel(src);
        const screens = flow.steps.map((st) => `${st.title} ${st.text} ${st.screen}`).join(" ");
        const unseen = things.filter((t) => t.key && !mentions(screens, t.name)).map((t) => t.name);
        if (!things.some((t) => t.key)) rule(f, `data model: mark the thing the screens are built on with * (for example *${things[0]?.name ?? "Goal"})${later}`);
        if (unseen.length) rule(f, `data model: ${unseen.join(", ")} never appears on a screen; name things in the screens' words${later}`);
      }

      if (MODULE_PRESETS.includes(flow.preset)) {
        const hygiene = section(flow, "code-hygiene");
        const body = hygiene ? [...hygiene.points, ...hygiene.code, ...hygiene.tables.flat(2)].join("\n") : "";
        if (!hygiene) rule(f, `blueprint/delta needs a Code hygiene section (<section class="module" id="code-hygiene">): the files it adds, changes and removes, migrations, and the tests${later}`);
        else {
          if (!/[\w-]+\/[\w.-]|\b[\w-]+\.(?:[jt]sx?|mjs|py|kt|swift|go|rs|rb|sql|css|html|gd|tscn|tres|cs)\b/i.test(body)) rule(f, `Code hygiene names no files; list the files this flow adds, changes and removes${later}`);
          if (!/\btests?\b/i.test(body)) rule(f, `Code hygiene says nothing about tests; say which tests prove the checks${later}`);
          if (storesData === "yes" && !/migration|schema|no (?:database|schema|storage) change/i.test(body)) rule(f, `Code hygiene: the flow stores data, so say what the migration is, or "no schema change"${later}`);
        }
      }

      if (flow.preset === "screen-flow" && game) {
        const pageIds = new Set(all(/\bdata-check="([^"]+)"/g, raw).map((m) => m[1]));
        for (const m of screenFlowProblems(flow, { slug, platforms: gamePlatforms(kitBrief), parts: kitParts(kitDir), pageIds, checks })) err(f, m);
      }

      if (flow.preset === "mechanic") {
        const dir = gameDir(kitDir, kitBrief);
        const pageIds = new Set(all(/\bdata-check="([^"]+)"/g, raw).map((m) => m[1]));
        for (const m of mechanicProblems(flow, { slug, dir, pageIds, checks })) err(f, m);
        if (brief?.rules_source && !livesIn(brief.rules_source, dir).ok) err(`stories/${slug}.brief.md`, `rules_source ${brief.rules_source} does not exist in the game (game_dir: ${kitBrief.game_dir ?? ".."})`);
      }

      if (flow.steps.length && !flow.steps[0].from) rule(f, `step 1 needs data-from="<screen> › <control>": where the person starts, so a reader knows how they got here${later}`);
      const ids = new Set(flow.steps.flatMap((s) => s.checks.map((c) => c.id)));
      if (!checks.size && ids.size) err(f, "stories/checks.md is missing; every check needs a row there");
      for (const id of ids) {
        const row = checks.get(id);
        if (checks.size && !row) err(f, `check ${id} is not in stories/checks.md`);
        else if (row && !CHECK_STATES.includes(row.status)) err("stories/checks.md", `${id} status "${row.status}" must be one of: ${CHECK_STATES.join(", ")}`);
      }
      // What a story counts comes from its page, so a check the page lost would leave it looking complete.
      const lost = [...new Set([...briefChecks(kitDir, slug, brief?.number), ...[...checks].filter(([, row]) => row.flow === `flow-${slug}`).map(([id]) => id)])].filter((id) => !ids.has(id));
      // Strict proof would otherwise lose the check with the page.
      if (lost.length) (level === "require" ? err : rule)(f, `no step shows ${lost.join(", ")}, which the brief or stories/checks.md gives this story; draw ${lost.length > 1 ? "them" : "it"}, or take ${lost.length > 1 ? "them" : "it"} out of both${level === "require" ? "" : later}`);

      if (prList(brief?.prs).length) namesPrs = true;
      if (story.asksPr) warn(b, `every check is ${proof ? "proven" : "done"} and no pull request is named; add prs: [<number>] and the story ships once it merges (prs: none when the project has no pull requests)`);
      if (settled && story.merged.length && !story.openPrs.length && story.toBuild.length && !unseen(facts)) mergedToBuild.push(`${slug} (${prWords(story, facts)} · ${story.toBuild.length} to build)`);
      if (story.status === BUILT) builtNotProven.push(`${slug}${story.merged.length ? ` (${prWords(story, facts)})` : ""}`);
      if (level === "require" && story.held.length) {
        const failing = story.held.some((id) => record.proofs.get(id).state === "failed");
        const done = story.held.every((id) => checks.get(id).status === "done");
        const say = [
          `${slug}: ${story.held.length === 1 ? "1 check is" : `${story.held.length} checks are`} ${done ? "marked done and " : ""}not proven:`,
          ...story.held.map((id) => `  ${id}  ${record.proofs.get(id).why}`),
          `Fix them and run node kit/verify.mjs ${slug}.`,
          story.toBuild.length ? `Still to build: ${story.toBuild.join(", ")}.` : "",
          failing ? "" : story.lenient,
          prList(brief?.prs).length && unseen(facts) ? `Merges can't be seen here, so no story is excused for having merged before proof: require.${facts.top ? " Check out with fetch-depth: 0." : ""}` : "",
        ].filter(Boolean).join("\n    ");
        if (story.lenient && !failing) warnings.push(say);
        else errors.push(say);
      }
    }
  }
  if (namesPrs && unseen(facts)) warnings.unshift(`${facts.top ? "this clone has no history" : "there is no git history here"}, so merges can't be seen. Named pull requests are taken as merged.${facts.top ? " Fetch with fetch-depth: 0 to check them." : ""}`);
  if (mergedToBuild.length) notes.push(`merged, with checks still to build: ${mergedToBuild.join(", ")}.\n       Record the checks that are done, or add the next pull request to prs.`);
  if (proof) {
    const unproven = [...proof.proofs].filter(([, p]) => p.state === "unproven");
    const failed = [...proof.proofs].filter(([, p]) => p.state === "failed").map(([id]) => id);
    if (unproven.length) notes.push(`proof: ${unproven.length === 1 ? "1 check is" : `${unproven.length} checks are`} marked done and not proven.\n       Run node kit/verify.mjs <story> to prove them, story by story.`);
    const unmarked = [...proof.proofs].filter(([, p]) => p.passed).map(([id]) => id);
    if (unmarked.length) warnings.push(`stories/checks.md: ${unmarked.join(", ")} passed and ${unmarked.length === 1 ? "is" : "are"} not marked done, so ${unmarked.length === 1 ? "it reads" : "they read"} as still to build.\n    Run node kit/verify.mjs <story> again: a pass marks a check done.`);
    if (failed.length) notes.push(`proof: ${failed.length === 1 ? "1 check failed" : `${failed.length} checks failed`}: ${failed.join(", ")}.`);
    if (builtNotProven.length) notes.push(`proof: ${builtNotProven.length === 1 ? "1 story" : `${builtNotProven.length} stories`} built, not proven: ${builtNotProven.join(", ")}.`);
  }
  // Links between stories (map.mjs): errors under ## Connects to, warnings in depends_on.
  {
    const storyDir = join(kitDir, "stories");
    const briefs = existsSync(storyDir) ? readdirSync(storyDir).filter((n) => n.endsWith(".brief.md")).map((n) => n.replace(/\.brief\.md$/, "")) : [];
    const pages = existsSync(srcDir) ? readdirSync(srcDir).filter((n) => /^flow-.+\.html$/.test(n)).map((n) => n.replace(/^flow-|\.html$/g, "")) : [];
    // A story the registries name (its checks or decisions are there) is known, even with no brief or page here.
    const checkRows = readChecks(kitDir);
    const decisionRows = readDecisions(kitDir);
    const named = [...[...checkRows.values()].map((c) => c.flow), ...decisionRows.map((d) => d.from)].filter((f) => /^flow-/.test(f ?? "")).map((f) => f.replace(/^flow-/, ""));
    const linked = checkLinks(readLinks(kitDir), { stories: new Set([...briefs, ...pages, ...named]), checks: new Set(checkRows.keys()), decisions: new Set(decisionRows.map((d) => d.id)) });
    errors.push(...linked.errors);
    warnings.push(...linked.warnings);
  }
  // Decisions (decisions.mjs): a number that means two things, a change nobody is asked about, a lost replacement.
  {
    const found = decisionProblems(kitDir);
    errors.push(...found.errors);
    warnings.push(...found.warnings);
    notes.push(...found.notes);
  }
  if (drawnBefore.length) notes.push(`screens: ${drawnBefore.length === 1 ? "1 story was" : `${drawnBefore.length} stories were`} approved before every step had to show a full screen: ${drawnBefore.join(", ")}. The next version of each must.`);
  errors.push(...adapterErrors(kitDir));
  return { errors, warnings, notes };
}

export function report({ errors, warnings, notes = [] }) {
  for (const n of notes) console.log(n);
  for (const w of warnings) console.log(`warn  ${w}`);
  for (const e of errors) console.log(`ERROR ${e}`);
  console.log(errors.length ? `\n${errors.length} error(s), ${warnings.length} warning(s)` : `\nvalid · ${warnings.length} warning(s)`);
}

// Writes one check's Evidence and Verified cells, and marks it done on a pass: what the verify skill and an agent
// that builds a story call after running a check's evidence. A failed run leaves the status as it is.
// Widens checks.md to six columns when it has four (the header and divider only; other rows read their new cells
// as empty). A pass needs a test or a screenshot that is there. A pull request number or another file may stand
// beside it, never alone.
// ran and standIns are verify.mjs's to say: a typed result never carries them.
export function recordVerified(kitDir, id, { result, evidence = "", by = "agent", ran = false, standIns = [], date = new Date().toISOString().slice(0, 10) } = {}) {
  if (!["pass", "fail"].includes(result)) throw new Error(`result must be pass or fail, not "${result}"`);
  const file = join(kitDir, "stories", "checks.md");
  if (!existsSync(file)) throw new Error("stories/checks.md is missing");
  if (result === "pass") {
    const items = parseEvidence(evidence).filter((e) => e.kind !== "pr");
    if (!items.some((e) => PROVES.includes(e.kind))) throw new Error(`${id}: a pass names its evidence, a test, a walk or a screenshot; nothing was recorded`);
    const facts = gitFacts(kitDir);
    const slug = readChecks(kitDir).get(id)?.flow?.replace(/^flow-/, "");
    const bad = items.map((e) => evidenceFound(e, kitDir, facts, { slug, id, ran })).find((e) => !e.ok);
    if (bad) throw new Error(`${id}: ${bad.why}; nothing was recorded`);
  }
  const esc = (v) => String(v).replace(/\|/g, "\\|");
  const how = ran ? ` · ran${standIns.length ? `, stand-ins: ${standIns.map((x) => x.replace(/[,·|\s]+/g, " ").trim()).join(", ")}` : ""}` : "";
  let found = false;
  const before = readFileSync(file, "utf8"), eol = before.includes("\r\n") ? "\r\n" : "\n";
  const out = before.split(/\r?\n/).map((line) => {
    if (!line.trim().startsWith("|")) return line;
    const c = cells(line);
    const inner = c.slice(1, c[c.length - 1] === "" ? -1 : undefined);
    if (/^(?:id|#)$/i.test(inner[0] ?? "") && inner.length < CHECKS_WIDTH) return `${line.replace(/\s*$/, "")} Evidence | Verified |`;
    if (/^-+$/.test(inner[0] ?? "") && inner.length < CHECKS_WIDTH) return `${line.replace(/\s*$/, "")}---|---|`;
    if (inner[0] !== id) return line;
    found = true;
    const keep = line.split(/(?<!\\)\|/).slice(1, 5).map((x) => x.trim());
    if (result === "pass") keep[2] = "done";
    return `| ${keep.join(" | ")} | ${esc(evidence)} | ${result} ${date} by ${by}${how} |`;
  });
  if (!found) throw new Error(`${id} is not in stories/checks.md`);
  writeFileSync(file, out.join(eol));
  return `${result} ${date} by ${by}${how}${result === "pass" ? " · marked done" : ""}`;
}

// Engine tests (Kitflow-game). Evidence "tests/inventory_test.gd › stacks merge up to 20" names a test that the
// game's engine runs. The engine adapter (engines/<engine>/engine.mjs) gives the runner:
//   matches(e)                 whether this evidence is one of its tests
//   command(kitDir, e, brief)  { bin, args, func, ambiguous, env, noTest, tool } for one test (ambiguous: other tests
//                              the command would run too; env: the environment to run it in, when not this one;
//                              noTest: why the test can't exist, for a runner that passes when nothing matches, so
//                              the check fails without a run; tool: { name, installed } for a runner the game installs)
//   available(bin)             whether the runner is installed here
//   prepare(kitDir, brief, run, bin)  anything to do once before the first test (a fresh clone's import)
//   crashed(output, e)         output that is never a pass, even with exit code 0 (true, or the reason as text)
//   label, ambiguousFix        words for the log
// verifyTests runs every such test of one story's checks and records pass or fail for each check. A check whose
// evidence holds anything else is left for the agent (screenshots are looked at, not run). Without the runner,
// nothing is recorded and the checks stay as they are: unproven, never failed.
function runEngineTest(runner, e, cmd, run = spawnSync) {
  if (cmd.noTest) return { ok: false, why: cmd.noTest };
  const r = run(cmd.bin, cmd.args, { encoding: "utf8", timeout: 120000, ...(cmd.env ? { env: cmd.env } : {}) });
  const said = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const crashed = runner.crashed?.(said, e) ?? false;
  if (r.status === 0 && !crashed) return { ok: true };
  return { ok: false, why: r.status !== 0 ? `exit ${r.status}` : typeof crashed === "string" ? crashed : "script error", lines: said.split("\n").filter((l) => /FAIL|ERROR|passed|failed/.test(l)).slice(0, 8) };
}

// The same for verify.mjs, one test at a time: answers { ok: true }, { ok: false, why } or { missing: true, why }.
export function engineTest(kitDir, runner, brief) {
  let ready = null;
  return (e) => {
    const cmd = runner.command(kitDir, e, brief);
    if (ready === null) {
      ready = "";
      if (cmd.tool?.installed === false || !runner.available(cmd.bin)) ready = `${cmd.tool?.installed === false ? cmd.tool.name : cmd.bin} not found; run it on a machine with ${runner.label}`;
      else try { runner.prepare?.(kitDir, brief, spawnSync, cmd.bin); } catch (x) { ready = x.message; }
    }
    if (ready) return { missing: true, why: ready };
    if (cmd.ambiguous?.length) return { missing: true, why: `${cmd.func} would also run ${cmd.ambiguous.join(", ")}; ${runner.ambiguousFix}` };
    const r = runEngineTest(runner, e, cmd);
    return r.ok ? r : { ok: false, why: [r.why, r.lines?.find((l) => /FAIL|ERROR/.test(l))?.trim()].filter(Boolean).join(": ") };
  };
}

export function verifyTests(kitDir, slug, runner, { by = "agent", run = spawnSync, log = console.log } = {}) {
  const rows = [...readChecks(kitDir).entries()].filter(([, c]) => c.flow === `flow-${slug}`);
  if (!rows.length) return { ran: 0, skipped: [], error: `no checks in stories/checks.md for flow-${slug}` };
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const tests = rows.map(([id, c]) => ({ id, c, ev: parseEvidence(c.evidence) }));
  const runnable = runner ? tests.filter((t) => t.ev.length && t.ev.every((e) => runner.matches(e))) : [];
  const skipped = tests.filter((t) => !runnable.includes(t)).map((t) => t.id);
  if (!runnable.length) return { ran: 0, results: [], skipped };
  const { bin, tool } = runner.command(kitDir, runnable[0].ev[0], brief);
  if (!runner.available(bin) || tool?.installed === false) {
    log(`${tool?.installed === false ? tool.name : bin} not found; run ${verifySkill()} on a machine with ${runner.label}. ${runnable.length} check(s) stay as they are.`);
    return { ran: 0, skipped, missing: true };
  }
  try {
    runner.prepare?.(kitDir, brief, run, bin);
  } catch (e) {
    log(`${e.message}\n${runnable.length} check(s) stay as they are.`);
    return { ran: 0, skipped, missing: true };
  }
  const results = [];
  for (const t of runnable) {
    const cmds = t.ev.map((e) => ({ e, cmd: runner.command(kitDir, e, brief) }));
    const unclear = cmds.find(({ cmd }) => cmd.ambiguous?.length);
    if (unclear) {
      log(`${t.id}  not recorded: ${unclear.cmd.func} would also run ${unclear.cmd.ambiguous.join(", ")}; ${runner.ambiguousFix}`);
      skipped.push(t.id);
      continue;
    }
    const pass = cmds.every(({ e, cmd }) => {
      const r = runEngineTest(runner, e, cmd, run);
      if (!r.ok) log(`${t.id}  ${e.label}: ${r.why}${r.lines?.length ? `\n${r.lines.join("\n")}` : ""}`);
      return r.ok;
    });
    const verified = recordVerified(kitDir, t.id, { result: pass ? "pass" : "fail", evidence: t.c.evidence, by, ran: true });
    log(`${t.id}  ${verified}`);
    results.push({ id: t.id, pass });
  }
  return { ran: results.length, results, skipped };
}

// The exit code of --verify. 0 is only for a story whose every check ran and passed, so a script or an agent can't
// take a run that proved nothing for a pass:
//   0  every check ran and passed
//   1  a check failed, or none ran (no runner here, no engine evidence, an unknown story)
//   2  incomplete: what ran passed, but some checks were not run
export function verifyExitCode({ error, results = [], skipped = [] }) {
  if (error || !results.length || results.some((x) => !x.pass)) return 1;
  return skipped.length ? 2 : 0;
}

// Stops a script on an option it doesn't know: a mistyped one must not be skipped while the run reports success.
export function refuseUnknownOptions(argv, known = []) {
  const bad = argv.find((a) => a.startsWith("-") && !known.includes(a));
  if (!bad) return;
  console.log(`ERROR unknown option ${bad}; ${known.length ? `use ${known.join(", ")}, or no option` : "this script takes none"}`);
  process.exit(1);
}

// A commit's short sha, or null when it doesn't resolve here.
function shortSha(kitDir, ref) {
  if (!/^[\w./~^-]+$/.test(ref) || ref.startsWith("-")) return null;
  const r = spawnSync("git", ["rev-parse", "--short", "--verify", "--quiet", `${ref}^{commit}`], { cwd: kitDir, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() || null : null;
}

// The arguments after --record: <ID> pass|fail "<evidence>", and the flag --by <who>. --sha <commit> is
// still taken, from scripts written when proof named a commit, and ignored.
export function recordArgs(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--(by|sha)(?:=(.*))?$/);
    if (!m) rest.push(argv[i]);
    else if (m[2] !== undefined) flags[m[1]] = m[2];
    else flags[m[1]] = argv[++i] ?? "";
  }
  const [id, result, evidence = ""] = rest;
  return { id, opts: { result, evidence, by: flags.by || "agent" }, sha: flags.sha !== undefined };
}

const script = fileURLToPath(import.meta.url);
const isMain = process.argv[1] && existsSync(process.argv[1]) && realpathSync(script) === realpathSync(process.argv[1]);
if (isMain && process.argv[2] === "--record") {
  // node kit/validate.mjs --record <ID> pass|fail "<evidence>" [--by <who>]
  // For a picture somebody looked at, a fail, or a test whose runner Kitflow doesn't know: any other pass is run.
  const { id, opts, sha } = recordArgs(process.argv.slice(3));
  import("./verify.mjs").then(async ({ typedPassRefused }) => {
    const no = opts.result === "pass" ? await typedPassRefused(dirname(script), id, opts.evidence) : "";
    if (no) throw new Error(no);
    console.log(`${id}  ${recordVerified(dirname(script), id, opts)}`);
    if (sha) console.log("--sha isn't needed: proof names no commit, so it was ignored");
  }).catch((e) => {
    console.log(`ERROR ${e.message}`);
    process.exit(1);
  });
} else if (isMain && /^--verify(?:-[\w-]+)?$/.test(process.argv[2] ?? "")) {
  // node kit/validate.mjs --verify <slug> [--by <who>]: run the story's engine tests and record each check.
  // Exit codes: see verifyExitCode.
  // The runner comes from the kit's engine adapter (engines/<engine>/engine.mjs next to this file). The adapter
  // imports this file, so it is loaded once this file has finished (no top-level await, which would deadlock).
  const by = process.argv.includes("--by") ? process.argv[process.argv.indexOf("--by") + 1] : "agent";
  const kitDir = dirname(script);
  const engine = String((frontmatter(join(kitDir, "kit.brief.md")) ?? {}).engine ?? "");
  const adapter = engine && knownEngines().includes(engine) ? import(pathToFileURL(join(kitDir, "engines", engine, "engine.mjs")).href) : Promise.resolve({});
  adapter.then(({ runner }) => {
    if (!runner) {
      console.log(`ERROR kit.brief.md has no engine with a test runner here (engine: "${engine}"; known: ${knownEngines().join(", ") || "none"})`);
      process.exit(1);
    }
    const r = verifyTests(kitDir, process.argv[3] ?? "", runner, { by });
    if (r.error) console.log(`ERROR ${r.error}`);
    if (r.skipped?.length) console.log(`not run here (evidence is not a ${runner.label} test): ${r.skipped.join(", ")}`);
    if (r.ran) console.log(`${r.results.filter((x) => x.pass).length} of ${r.ran} passed`);
    else if (!r.error) console.log("no check ran, so nothing was proven");
    const code = verifyExitCode(r);
    if (code === 2) console.log(`incomplete: ${r.skipped.length} check(s) not run`);
    process.exit(code);
  });
} else if (isMain && process.argv[2] === "--brief") {
  // node <plugin>/assets/validate.mjs --brief <kit.brief.md>: a game brief alone, before there is a kit folder to check.
  const brief = frontmatter(process.argv[3] ?? "");
  const r = !brief ? { errors: [`${process.argv[3] ?? "no file named"}: not a brief that can be read`], warnings: [] }
    : brief.engine === undefined ? { errors: ["kit.brief.md: no engine:, so this is not a game brief"], warnings: [] }
    : gameBriefProblems(brief);
  report(r);
  process.exit(r.errors.length ? 1 : 0);
} else if (isMain && process.argv.length > 2) {
  // A mistyped option must not run the plain check and print "valid".
  console.log(`ERROR unknown option ${process.argv[2]}; use --verify <slug>, --record <ID> pass|fail "<evidence>", --brief <file>, or nothing to check the kit`);
  process.exit(1);
} else if (isMain) {
  const kitDir = dirname(script);
  // The data model's own problems and the project's checks need every story read, which other files do with functions of
  // this one; so not awaited here.
  loadAdapters(kitDir).then(async (own) => {
    const result = validate(kitDir);
    if (own.check || (["map/schema.json", "src/model"].some((f) => existsSync(join(kitDir, f))) && existsSync(join(kitDir, "model.mjs")))) {
      const [{ readPages }, { storyIndex }] = await Promise.all([import("./pages.mjs"), import("./storybook.mjs")]);
      const pages = readPages(kitDir), index = storyIndex(kitDir, pages), said = await projectChecks(kitDir, index, pages);
      result.errors.push(...(index.model?.errors ?? []), ...said.errors);
      result.warnings.push(...(index.model?.warnings ?? []), ...said.warnings);
    }
    report(result);
    process.exit(result.errors.length ? 1 : 0);
  });
}
