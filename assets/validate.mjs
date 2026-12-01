#!/usr/bin/env node
// Kitflow guardrails. Checks every kit/src/*.html against the kit contract.
// Usage: node kit/validate.mjs        (exit 1 when there are errors)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { checkModel } from "./erd.mjs";

export const STATUSES = ["draft", "for approval", "approved", "decided"];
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
  const steps = html
    .split(/<section[^>]*class="[^"]*\bstep\b[^"]*"[^>]*>/i)
    .slice(1)
    .map((chunk) => chunk.split(/<\/section>/i)[0])
    .map((s) => {
      const cap = s.slice(Math.max(0, s.search(/class="cap"/i)));
      return {
        num: text((cap.match(/class="num"[^>]*>([\s\S]*?)<\//i) || [])[1]),
        title: text((cap.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) || [])[1]),
        text: all(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi, cap).map((m) => text(m[1])).join(" "),
        checks: all(/<[a-z]+([^>]*\bdata-check="([^"]+)"[^>]*)>([\s\S]*?)<\/[a-z]+>/gi, s).map((m) => ({ id: m[2], label: text(m[3]) })),
        code: codeBlocks(s),
      };
    });
  const needsHtml = (html.match(/<table[^>]*class="[^"]*\bneeds\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i) || [])[1];
  const changedHtml = blockById(html, "changed");
  return {
    title: text((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]),
    status: meta(html, "status"),
    version: meta(html, "version"),
    preset: meta(html, "preset"),
    story: text((html.match(/<p[^>]*class="[^"]*\bstory\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i) || [])[1]),
    roles: items((html.match(/<ul[^>]*class="[^"]*\broles\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/i) || [])[1]),
    steps,
    needs: needsHtml ? rows(needsHtml) : [],
    open: items(blockById(html, "open")),
    decided: items(blockById(html, "decided")),
    changed: changedHtml ? rows(changedHtml) : [],
    modules: all(/<section[^>]*class="[^"]*\bmodule\b[^"]*"[^>]*>([\s\S]*?)<\/section>/gi, html).map((m) => ({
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

function registryRows(kitDir, name) {
  const file = join(kitDir, "stories", name);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.split("|").map((c) => c.trim()))
    .filter((cells) => cells.length >= 5 && cells[1] && !/^-+$/.test(cells[1]) && cells[1].toLowerCase() !== "id");
}

export function readChecks(kitDir) {
  return new Map(registryRows(kitDir, "checks.md").map((c) => [c[1], { check: c[2], status: c[3], flow: c[4] }]));
}

export function readDecisions(kitDir) {
  return registryRows(kitDir, "decisions.md").map((c) => ({ id: c[1], decision: c[2], date: c[3], from: c[4] }));
}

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
  const twice = (ids, file) => ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => err(file, `${id} is used twice; give the newer one the next free number`));
  twice(readDecisions(kitDir).map((d) => d.id), "stories/decisions.md");
  twice(registryRows(kitDir, "checks.md").map((c) => c[1]), "stories/checks.md");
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
      if (flow.preset !== "ux" && flow.modules.some((m) => /contract/i.test(m.title) && m.code.some((c) => /\b(?:GET|POST|PUT|PATCH|DELETE) \/|CREATE TABLE|\bmigration/i.test(c))) && !flow.modules.some((m) => m.isDataModel)) warn(f, 'stores or reads data but has no Data model diagram (<section class="module" id="data-model">)');
      const ids = new Set(flow.steps.flatMap((s) => s.checks.map((c) => c.id)));
      if (!checks.size && ids.size) err(f, "stories/checks.md is missing; every check needs a row there");
      for (const id of ids) {
        const row = checks.get(id);
        if (checks.size && !row) err(f, `check ${id} is not in stories/checks.md`);
        else if (row && !CHECK_STATES.includes(row.status)) err("stories/checks.md", `${id} status "${row.status}" must be one of: ${CHECK_STATES.join(", ")}`);
      }
      if (!existsSync(join(kitDir, "stories", `${slug}.brief.md`))) warn(f, `no story brief at stories/${slug}.brief.md`);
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
