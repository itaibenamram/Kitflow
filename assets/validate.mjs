#!/usr/bin/env node
// Kitflow guardrails. Checks every kit/src/*.html against the kit contract.
// Usage: node kit/validate.mjs        (exit 1 when there are errors)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { checkModel, parseModel } from "./erd.mjs";

// A story's life: draft → for approval → approved → in development → shipped. A change request on an
// approved, in-development or shipped story makes it changed (small) or reopened (a new issue or a redesign),
// and both lead to the next version, for approval.
export const STATUSES = ["draft", "for approval", "approved", "in development", "shipped", "changed", "reopened"];
export const SETTLED = ["approved", "in development", "shipped"];
export const PRESETS = ["ux", "blueprint", "delta"];
export const CHECK_STATES = ["not started", "partly", "done"];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", rarr: "→", larr: "←", mdash: "—", ndash: "–", hellip: "…", times: "×", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”" };

function decode(html = "") {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

export function text(html = "") {
  return decode(html.replace(/<br\s*\/?>/gi, " ")).replace(/\s+/g, " ").trim();
}

export function meta(html, name) {
  const tag = html.match(new RegExp(`<meta[^>]*name="kit:${name}"[^>]*>`, "i"));
  return tag ? (tag[0].match(/content="([^"]*)"/i) || [])[1] : undefined;
}

const all = (re, s) => [...s.matchAll(re)];
const blockById = (html, id) => (html.match(new RegExp(`<section[^>]*id="${id}"[^>]*>([\\s\\S]*?)</section>`, "i")) || [])[1];
const codeBlocks = (html = "") =>
  all(/<pre[^>]*class="[^"]*\bcode\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi, html).map((m) => decode(m[1]).replace(/^\n+|\s+$/g, ""));
const items = (html = "") => all(/<li[^>]*>([\s\S]*?)<\/li>/gi, html).map((m) => text(m[1])).filter(Boolean);
const rows = (tableHtml = "") =>
  all(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, tableHtml).map((r) => all(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi, r[1]).map((c) => text(c[1])));

export function parseFlow(html) {
  const parts = html.split(/(<section[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>)/i);
  const steps = parts
    .slice(1)
    .flatMap((part, i) => (i % 2 ? [] : [{ open: part, s: parts[i + 2].split(/<\/section>/i)[0] }]))
    .map(({ open, s }) => {
      const cap = s.slice(Math.max(0, s.search(/class="cap"/i)));
      return {
        num: text((cap.match(/class="num"[^>]*>([\s\S]*?)<\//i) || [])[1]),
        title: text((cap.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) || [])[1]),
        text: all(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi, cap).map((m) => text(m[1])).join(" "),
        checks: all(/<[a-z]+([^>]*\bdata-check="([^"]+)"[^>]*)>([\s\S]*?)<\/[a-z]+>/gi, s).map((m) => ({ id: m[2], label: text(m[3]) })),
        code: codeBlocks(s),
        from: text((open.match(/\bdata-from="([^"]*)"/i) || [])[1]),
        screen: text(s),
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
    modules: all(/<section[^>]*class="[^"]*\bmodule\b[^"]*"[^>]*>([\s\S]*?)<\/section>/gi, html).map((m) => ({
      id: (m[0].slice(0, m[0].indexOf(">")).match(/\bid="([^"]*)"/i) || [])[1] ?? "",
      title: text((m[1].match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1]),
      points: ((b) => [...all(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi, b), ...all(/<li[^>]*>([\s\S]*?)<\/li>/gi, b)])(m[1].replace(/<table[\s\S]*?<\/table>/gi, "")).map((x) => text(x[1])).filter(Boolean),
      tables: all(/<table[^>]*>([\s\S]*?)<\/table>/gi, m[1]).map((t) => rows(t[1])).filter((r) => r.length > 1),
      code: codeBlocks(m[1]),
      models: all(/<pre[^>]*class="[^"]*\bmodel\b[^"]*"[^>]*>([\s\S]*?)<\/pre>/gi, m[1]).map((x) => x[1]),
      isDataModel: /\bid="data-model"/i.test(m[0].slice(0, m[0].indexOf(">"))) || /data model/i.test(text((m[1].match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1])),
      diagram: /<pre[^>]*class="[^"]*\bmodel\b|<svg[^>]*class="[^"]*\berd\b/i.test(m[1]),
    })),
  };
}

// A markdown table row split into cells. "\|" is a literal bar inside a cell, never a column break.
export const cells = (line) => line.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

// Each registry has four columns. A row with more cells (a "|" in the text) keeps its first and last columns,
// and the extra text is joined back into the text column, so nothing is lost; the build warns about it.
const REGISTRY_WIDTH = 4;

function registryLines(kitDir, name) {
  const file = join(kitDir, "stories", name);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .map((line) => {
      const all = cells(line);
      return all.slice(1, all[all.length - 1] === "" ? -1 : undefined);
    })
    .filter((inner) => inner.length >= REGISTRY_WIDTH && inner[0] && !/^-+$/.test(inner[0]) && !/^(?:id|#)$/i.test(inner[0]));
}

function registryRows(kitDir, name) {
  return registryLines(kitDir, name).map((inner) => {
    const tail = REGISTRY_WIDTH - 2;
    const fixed = inner.length > REGISTRY_WIDTH ? [inner[0], inner.slice(1, inner.length - tail).join(" | "), ...inner.slice(inner.length - tail)] : inner;
    return ["", ...fixed, ""];
  });
}

// Rows of checks.md and decisions.md with more cells than the registry has columns.
export function registryProblems(kitDir) {
  return ["checks.md", "decisions.md"].flatMap((name) =>
    registryLines(kitDir, name)
      .filter((inner) => inner.length > REGISTRY_WIDTH)
      .map((inner) => ({ file: `stories/${name}`, id: inner[0], cells: inner.length, expected: REGISTRY_WIDTH })),
  );
}

export function readChecks(kitDir) {
  return new Map(registryRows(kitDir, "checks.md").map((c) => [c[1], { check: c[2], status: c[3], flow: c[4] }]));
}

export function readDecisions(kitDir) {
  return registryRows(kitDir, "decisions.md").map((c) => ({ id: c[1], decision: c[2], date: c[3], from: c[4] }));
}

export const problemText =(p) => `row ${p.id} has ${p.cells} cells, expected ${p.expected}. A "|" in the text splits the row; write it as \\|. The storybook still shows the row, with the extra text joined back in.`;

// Frontmatter: scalars, [a, b] lists and { key: value } maps on one line. Comments after " #" are dropped.
function parseValue(raw) {
  const value = raw.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (/^\[.*\]$/.test(value)) return value.slice(1, -1).split(",").map((v) => v.trim()).filter(Boolean);
  if (/^\{.*\}$/.test(value))
    return Object.fromEntries(
      value.slice(1, -1).split(",").map((pair) => pair.split(":")).filter((kv) => kv.length >= 2).map(([k, ...v]) => [k.trim(), parseValue(v.join(":"))]),
    );
  return value;
}

export function frontmatter(file) {
  if (!existsSync(file)) return null;
  const head = (readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1];
  if (!head) return {};
  const out = {};
  for (const line of head.split(/\r?\n/)) {
    const m = line.match(/^([a-z_]+):\s*(.*?)\s*(?:\s#.*)?$/i);
    if (m) out[m[1]] = parseValue(m[2]);
  }
  return out;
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

// "#60, 57" and "60,57" both read as [60, 57]. Anything that isn't a whole number is kept, so the check can name it.
export const issueList = (v) => (v === undefined || v === "" ? [] : (Array.isArray(v) ? v : String(v).split(",")).map((x) => String(x).trim().replace(/^#/, "")).filter(Boolean));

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

// A module counts as one of the required sections by its id, or by an older title agents have used.
export const SECTIONS = {
  "data-model": { ids: ["data-model"], title: /^data model$/i },
  "code-hygiene": { ids: ["code-hygiene", "code", "files"], title: /code hygiene|files touched|^files$|file layout|implementation areas/i },
};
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

export function validate(kitDir) {
  const errors = [];
  const warnings = [];
  const err = (f, m) => errors.push(`${f}: ${m}`);
  const warn = (f, m) => warnings.push(`${f}: ${m}`);
  const srcDir = join(kitDir, "src");

  if (!existsSync(join(kitDir, "kit.brief.md"))) err("kit", "missing kit.brief.md (run the kit interview first)");
  if (!existsSync(join(kitDir, "kit.css"))) err("kit", "missing kit.css");
  if (!existsSync(join(kitDir, "icons.svg"))) err("kit", "missing icons.svg");
  if (!existsSync(srcDir)) return { errors: [...errors, "kit: missing src/"], warnings };

  const checks = readChecks(kitDir);
  const tracker = readTracker(kitDir);
  if (tracker?.error) err("kit.brief.md", tracker.error);
  const epics = readEpics(kitDir);
  const twice = (ids, file) => ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => err(file, `${id} is used twice; give the newer one the next free number`));
  twice(readDecisions(kitDir).map((d) => d.id), "stories/decisions.md");
  twice(registryRows(kitDir, "checks.md").map((c) => c[1]), "stories/checks.md");
  for (const p of registryProblems(kitDir)) warn(p.file, problemText(p));
  const pages = readdirSync(srcDir).filter((n) => n.endsWith(".html")).sort();
  if (!pages.includes("kit.html")) err("kit", "missing src/kit.html");

  for (const name of pages) {
    const raw = readFileSync(join(srcDir, name), "utf8");
    const f = `src/${name}`;
    const type = meta(raw, "type");
    for (const marker of ["/*KIT_CSS*/", "<!--KIT_ICONS-->"]) if (!raw.includes(marker)) err(f, `missing marker ${marker}`);
    if (!["kit", "flow", "screen"].includes(type)) err(f, 'needs <meta name="kit:type" content="kit|flow|screen">');
    if (/https?:\/\/(?!www\.w3\.org)/i.test(raw)) err(f, "outside link found; pages must be self-contained");
    if (/<link[^>]+stylesheet|<script[^>]+src=/i.test(raw)) err(f, "external stylesheet or script; use kit.css only");
    for (const c of lintColors(raw)) err(f, `raw color outside kit.css (${c}); use a token, or wrap a drift sample in <!-- drift:start --> … <!-- drift:end -->`);

    if (type === "kit") {
      if (!meta(raw, "version")) err(f, 'needs <meta name="kit:version">');
      const figs = all(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, raw);
      const bare = figs.filter((m) => !/<figcaption/i.test(m[1])).length;
      if (bare) err(f, `${bare} figure(s) without a figcaption`);
      if (figs.length < 6) warn(f, `only ${figs.length} figures; a kit usually has 15+`);
    }

    if (type === "flow") {
      const flow = parseFlow(raw);
      const slug = basename(name, ".html").replace(/^flow-/, "");
      if (!STATUSES.includes(flow.status)) err(f, `kit:status must be one of: ${STATUSES.join(", ")}`);
      if (!PRESETS.includes(flow.preset)) err(f, `kit:preset must be one of: ${PRESETS.join(", ")}`);
      const version = Number(flow.version);
      if (!Number.isInteger(version) || version < 1) err(f, "kit:version must be a whole number (1, 2, …)");
      if (!/^As an? /i.test(flow.story)) err(f, 'story (<p class="story">) must start with "As a" or "As an"');
      if (flow.steps.length < 3 || flow.steps.length > 9) err(f, `${flow.steps.length} steps; a story has 3–9`);
      flow.steps.forEach((s, i) => {
        if (!s.num) err(f, `step ${i + 1} has no caption number (.cap .num)`);
        if (!s.text) err(f, `step ${i + 1} caption has no <p> saying what happens`);
        if (!s.checks.length) err(f, `step ${i + 1} has no check (data-check)`);
      });
      if (flow.needs.length < 2) err(f, 'missing "What this flow needs" (<table class="needs"> with a header and rows)');
      if (!flow.open.length && !flow.decided.length) err(f, 'missing <section id="open"> or <section id="decided"> with <li> items');
      if ((version > 1 || flow.preset === "delta") && flow.changed.length < 2) err(f, 'version > 1 needs <section id="changed"> with a table of what changed');
      if (flow.preset !== "ux" && !flow.modules.length) warn(f, 'blueprint/delta with no <section class="module">');
      for (const m of flow.modules.filter((x) => x.isDataModel)) {
        if (!m.diagram || m.code.length) err(f, `Data model must be a diagram: write things and links in <pre class="model"> (see story-anatomy.md), not text or <pre class="code">`);
        for (const src of m.models) for (const e of checkModel(src)) err(f, `data model: ${e}`);
      }

      // Story rules added in 0.3.0. An approved flow written before them gets a warning; its next version must pass.
      const brief = readBrief(kitDir, slug);
      const settled = SETTLED.includes(flow.status);
      const rule = settled ? warn : err;
      const later = settled ? " (fix it in the next version)" : "";
      if (!brief) warn(f, `no story brief at stories/${slug}.brief.md`);
      else {
        const b = `stories/${slug}.brief.md`;
        if (brief.version === undefined) err(b, `needs version: ${flow.version ?? "N"} to match the page`);
        else if (String(brief.version) !== String(flow.version)) err(b, `version ${brief.version} doesn't match the page (kit:version ${flow.version}); the brief and page always change together`);
        if (brief.created !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(brief.created))) warn(b, `created: "${brief.created}" is not a date; write it as YYYY-MM-DD, or leave it out and the build takes it from git`);
        if (brief.status !== flow.status) err(b, `status "${brief.status ?? ""}" doesn't match the page (kit:status "${flow.status ?? ""}"); the brief and page always change together`);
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
      if (["in development", "shipped"].includes(flow.status) && !issueList(brief?.prs).length) err(b, `a flow that is ${flow.status} names its pull requests: prs: [<number>, …]`);

      const storesData = brief?.stores_data;
      const contractData = flow.modules.some((m) => /contract/i.test(m.title) && m.code.some((c) => /\b(?:GET|POST|PUT|PATCH|DELETE) \/|CREATE TABLE|\bmigration/i.test(c)));
      const dataModel = section(flow, "data-model");
      if (brief && !["yes", "no"].includes(storesData)) rule(`stories/${slug}.brief.md`, `needs stores_data: yes or no (does this flow store or read data?)${later}`);
      if ((storesData === "yes" || (storesData === undefined && contractData)) && !dataModel) rule(f, `stores or reads data but has no Data model diagram (<section class="module" id="data-model"> with <pre class="model">)${later}`);
      for (const src of dataModel?.models ?? []) {
        const { things } = parseModel(src);
        const screens = flow.steps.map((st) => `${st.title} ${st.text} ${st.screen}`).join(" ");
        const unseen = things.filter((t) => t.key && !mentions(screens, t.name)).map((t) => t.name);
        if (!things.some((t) => t.key)) rule(f, `data model: mark the thing the screens are built on with * (for example *${things[0]?.name ?? "Goal"})${later}`);
        if (unseen.length) rule(f, `data model: ${unseen.join(", ")} never appears on a screen; name things in the screens' words${later}`);
      }

      if (flow.preset !== "ux") {
        const hygiene = section(flow, "code-hygiene");
        const body = hygiene ? [...hygiene.points, ...hygiene.code, ...hygiene.tables.flat(2)].join("\n") : "";
        if (!hygiene) rule(f, `blueprint/delta needs a Code hygiene section (<section class="module" id="code-hygiene">): the files it adds, changes and removes, migrations, and the tests${later}`);
        else {
          if (!/[\w-]+\/[\w.-]|\b[\w-]+\.(?:[jt]sx?|mjs|py|kt|swift|go|rs|rb|sql|css|html)\b/i.test(body)) rule(f, `Code hygiene names no files; list the files this flow adds, changes and removes${later}`);
          if (!/\btests?\b/i.test(body)) rule(f, `Code hygiene says nothing about tests; say which tests prove the checks${later}`);
          if (storesData === "yes" && !/migration|schema|no (?:database|schema|storage) change/i.test(body)) rule(f, `Code hygiene: the flow stores data, so say what the migration is, or "no schema change"${later}`);
        }
      }

      if (flow.steps.length && !flow.steps[0].from) rule(f, `step 1 needs data-from="<screen> › <control>": where the person starts, so a reader knows how they got here${later}`);
      const ids = new Set(flow.steps.flatMap((s) => s.checks.map((c) => c.id)));
      if (!checks.size && ids.size) err(f, "stories/checks.md is missing; every check needs a row there");
      for (const id of ids) {
        const row = checks.get(id);
        if (checks.size && !row) err(f, `check ${id} is not in stories/checks.md`);
        else if (row && !CHECK_STATES.includes(row.status)) err("stories/checks.md", `${id} status "${row.status}" must be one of: ${CHECK_STATES.join(", ")}`);
      }
    }
  }
  return { errors, warnings };
}

export function report({ errors, warnings }) {
  for (const w of warnings) console.log(`warn  ${w}`);
  for (const e of errors) console.log(`ERROR ${e}`);
  console.log(errors.length ? `\n${errors.length} error(s), ${warnings.length} warning(s)` : `\nvalid · ${warnings.length} warning(s)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = validate(dirname(fileURLToPath(import.meta.url)));
  report(result);
  process.exit(result.errors.length ? 1 : 0);
}
