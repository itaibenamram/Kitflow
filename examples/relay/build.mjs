#!/usr/bin/env node
// Kitflow build. Inlines kit.css and icons.svg into every src/*.html, writes the self-contained
// pages next to this file (drawing each <pre class="model"> as a data model diagram), a markdown twin of each flow in stories/, and the storybook index.html; then validates.
// Usage: node kit/build.mjs        (exit 1 when validation finds errors)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { issueList, meta, parseFlow, readChecks, readTracker, report, validate } from "./validate.mjs";
import { renderStorybook, storyIndex } from "./storybook.mjs";
import { drawModels, mermaid } from "./erd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "kit.css"), "utf8");
const icons = readFileSync(join(here, "icons.svg"), "utf8");
const logo = existsSync(join(here, "logo.svg")) ? readFileSync(join(here, "logo.svg"), "utf8") : "";

const RUNTIME = `<script>/* kitflow-runtime */
(()=>{const m=document.querySelector('meta[name="color-scheme"]')||document.head.appendChild(Object.assign(document.createElement('meta'),{name:'color-scheme',content:'light dark'}));
const k='kit-scheme',set=v=>{m.content=v;document.documentElement.style.colorScheme=v;document.querySelectorAll('[data-scheme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scheme===v)))};
try{set(localStorage.getItem(k)||'light dark')}catch{}
document.querySelectorAll('[data-scheme]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.scheme;try{v==='light dark'?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}set(v)}));
const jump=id=>{const el=[...document.querySelectorAll('[data-check]')].find(x=>x.dataset.check===id);if(!el)return;el.scrollIntoView({block:'center'});el.style.outline='2px solid var(--sel)';el.style.outlineOffset='2px';setTimeout(()=>{el.style.outline='';el.style.outlineOffset=''},2000)};
const fromHash=()=>{if(location.hash.startsWith('#check-'))jump(decodeURIComponent(location.hash.slice(7)))};
addEventListener('message',e=>{const d=e.data||{};if(['light dark','light','dark'].includes(d.kitScheme))set(d.kitScheme);if(typeof d.kitJump==='string')jump(d.kitJump)});
addEventListener('hashchange',fromHash);fromHash();
document.querySelectorAll('[data-width-set]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.steps').forEach(s=>{const v=b.dataset.widthSet;s.dataset.width=v;s.style.setProperty('--frame-w',/^[0-9]+$/.test(v)?v+'px':'none')});document.querySelectorAll('[data-width-set]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}));})();
</script>`;

const tracker = readTracker(here);
const issueUrl = tracker?.url ?? null;
// With the tracker on, the only outside links a page may hold are its own issue links.
const ownIssueLink = issueUrl ? new RegExp(issueUrl("\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\u0000", "\\d+"), "g") : null;

const fail = [];
const built = [];
mkdirSync(join(here, "stories"), { recursive: true });

for (const name of readdirSync(join(here, "src")).filter((n) => n.endsWith(".html")).sort()) {
  const raw = readFileSync(join(here, "src", name), "utf8");
  if (!raw.includes("/*KIT_CSS*/") || !raw.includes("<!--KIT_ICONS-->")) { fail.push(`src/${name}: missing markers, not built`); continue; }
  let page = drawModels(raw).page.replace("/*KIT_CSS*/", () => css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  if (!page.includes("kitflow-runtime")) page = page.replace(/<\/body>/i, `${RUNTIME}\n</body>`);
  if (meta(raw, "type") === "flow") page = withIssues(page, raw);
  if (/https?:\/\/(?!www\.w3\.org)/i.test(ownIssueLink ? page.replace(ownIssueLink, "") : page)) { fail.push(`src/${name}: outside link, not built`); continue; }
  writeFileSync(join(here, name), page);
  built.push({ name, raw });
  if (meta(raw, "type") === "flow") writeFileSync(join(here, "stories", `${basename(name, ".html").replace(/^flow-/, "")}.md`), twin(raw, name));
  console.log(`built ${name} (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
}

writeFileSync(join(here, "index.html"), renderStorybook(storyIndex(here, built), { css, icons, runtime: RUNTIME }));
console.log("built index.html");

const result = validate(here);
result.errors.unshift(...fail);
report(result);
process.exit(result.errors.length ? 1 : 0);

// The flow's epic and issues as chips at the end of its header: links when the tracker is on, plain numbers when it isn't.
function withIssues(page, raw) {
  const epic = issueList(meta(raw, "epic"));
  const issues = issueList(meta(raw, "issues"));
  if (!epic.length && !issues.length) return page;
  const chip = (n, label) => (issueUrl ? `<a class="chip line" href="${issueUrl(n)}" target="_blank" rel="noopener">${label}</a>` : `<span class="chip line">${label}</span>`);
  const chips = [...epic.map((n) => chip(n, `epic #${n}`)), ...issues.map((n) => chip(n, `#${n}`))].join("");
  return page.replace(/(<div[^>]*class="[^"]*\bflow-head\b[^"]*"[^>]*>[\s\S]*?)(<\/div>)/i, (_, head, close) => `${head}<span class="row kit-issues">${chips}</span>${close}`);
}

function twin(raw, name) {
  const f = parseFlow(raw);
  const checks = readChecks(here);
  const out = [
    `<!-- Generated by kit/build.mjs from src/${name}. Edit the HTML, then rebuild. -->`,
    `# ${f.title}`,
    "",
    `Status: ${f.status} · version ${f.version} · preset ${f.preset}`,
    ...issueLine(f),
    "",
    "## Story",
    "",
    f.story,
  ];
  if (f.roles.length) out.push("", "## Roles", "", ...f.roles.map((r) => `- ${r}`));
  out.push("", "## Screens", "");
  if (f.steps[0]?.from) out.push(`Starts from: ${f.steps[0].from}`, "");
  for (const s of f.steps) {
    out.push(`${s.num}. ${s.title ? `**${s.title}.** ` : ""}${s.text}`);
    for (const c of s.checks) out.push(`   - [${checks.get(c.id)?.status === "done" ? "x" : " "}] \`${c.id}\` ${checks.get(c.id)?.check ?? c.label}`);
    for (const c of s.code) out.push("", fence(c, "   "), "");
  }
  for (const m of f.modules) {
    out.push("", `## ${m.title}`, "", ...m.points.map((p) => `- ${p}`));
    for (const src of m.models) out.push(mermaid(src));
    for (const t of m.tables) out.push("", table(t));
    for (const c of m.code) out.push("", fence(c, ""));
  }
  if (f.needs.length) out.push("", "## What this flow needs", "", table(f.needs));
  if (f.changed.length) out.push("", "## What changed", "", table(f.changed));
  if (f.decided.length) out.push("", "## Decided", "", ...f.decided.map((d) => `- ${d}`));
  if (f.open.length) out.push("", "## Open questions", "", ...f.open.map((q, i) => `${i + 1}. ${q}`));
  return out.join("\n") + "\n";
}

function issueLine(f) {
  const ref = (n) => (issueUrl ? `[#${n}](${issueUrl(n)})` : `#${n}`);
  const epic = issueList(f.epic);
  const issues = issueList(f.issues);
  const parts = [epic.length && `Epic: ${ref(epic[0])}`, issues.length && `Issues: ${issues.map(ref).join(", ")}`].filter(Boolean);
  return parts.length ? ["", parts.join(" · ")] : [];
}

function fence(code, indent) {
  return [`${indent}\`\`\``, ...code.split("\n").map((l) => indent + l), `${indent}\`\`\``].join("\n");
}

function table(rows) {
  const [head, ...body] = rows;
  const esc = (c) => c.replaceAll("|", "\\|");
  return [`| ${head.map(esc).join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map((r) => `| ${r.map(esc).join(" | ")} |`)].join("\n");
}
