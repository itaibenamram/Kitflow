#!/usr/bin/env node
// Kitflow build. Inlines kit.css and icons.svg into every src/*.html, writes the self-contained
// pages next to this file (drawing each <pre class="model"> as a data model diagram), a markdown twin of each flow in stories/, and the storybook index.html; then validates.
// Usage: node kit/build.mjs        (exit 1 when validation finds errors)
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { frontmatter, gitFacts, hasOutsideLink, issueList, prList, liveStatus, meta, parseFlow, proofCounts, readBrief, readChecks, readHistory, readProof, readProofs, readTracker, refuseUnknownOptions, report, SETTLED, stylePath, text, validate } from "./validate.mjs";
import { briefOnly, briefSource, renderStorybook, storyIndex, storyNumber } from "./storybook.mjs";
import { drawModels, mermaid } from "./erd.mjs";
import { cssClasses, expandScreens, noteApproved, readScreens, screenPage } from "./screens.mjs";
import { writeMap } from "./map.mjs";
import { arrange, arrangeBrief, reviewRow, settle } from "./story-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
refuseUnknownOptions(process.argv.slice(2), ["--adopt-history"]);
const css = readFileSync(join(here, "kit.css"), "utf8");
const icons = readFileSync(join(here, "icons.svg"), "utf8");
const logo = existsSync(join(here, "logo.svg")) ? readFileSync(join(here, "logo.svg"), "utf8") : "";

// Runs first thing in <head>, before anything paints: inside the storybook the page's own bar and the
// storybook's theme are settled before the first frame, so nothing jumps or flashes while the page loads.
const EMBED = `<script>/* kitflow-embed */(()=>{const P=new URLSearchParams(location.search),s=P.get('scheme');if(!P.has('sb'))return;const r=document.documentElement;r.classList.add('in-storybook');if(['light dark','light','dark'].includes(s))r.style.colorScheme=s})();</script>
<style>html.in-storybook .kit-bar{display:none}.kit-chips{display:none}html.in-storybook .kit-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px}.kit-chips a{text-decoration:none}</style>`;

// Every page gets this runtime: the theme switch, jumping to a check, and the width toggle. Inside the storybook
// (opened as page.html?sb) the page hides its own bar, turns the bar's section links into chips, takes theme and
// width from the storybook, and hands search keys and links to other pages back to it.
const RUNTIME = `<script>/* kitflow-runtime */
(()=>{const P=new URLSearchParams(location.search),inSb=P.has('sb'),SCHEMES=['light dark','light','dark'];
const m=document.querySelector('meta[name="color-scheme"]')||document.head.appendChild(Object.assign(document.createElement('meta'),{name:'color-scheme',content:'light dark'}));
const k='kit-scheme',set=v=>{if(!SCHEMES.includes(v))return;m.content=v;document.documentElement.style.colorScheme=v;document.querySelectorAll('[data-scheme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scheme===v)))};
let first='light dark';try{first=localStorage.getItem(k)||first}catch{}
set(inSb&&SCHEMES.includes(P.get('scheme'))?P.get('scheme'):first);
document.querySelectorAll('[data-scheme]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.scheme;try{v==='light dark'?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}set(v)}));
const jump=id=>{const el=[...document.querySelectorAll('[data-check]')].find(x=>x.dataset.check===id);if(!el)return;for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;el.scrollIntoView({block:'center'});el.style.outline='2px solid var(--sel)';el.style.outlineOffset='2px';setTimeout(()=>{el.style.outline='';el.style.outlineOffset=''},2000)};
const fromHash=()=>{if(location.hash.startsWith('#check-'))jump(decodeURIComponent(location.hash.slice(7)))};
const width=v=>{document.querySelectorAll('.steps').forEach(s=>{s.dataset.width=v;s.style.setProperty('--frame-w',/^[0-9]+$/.test(v)?v+'px':'none')});document.querySelectorAll('[data-width-set]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.widthSet===v)))};
addEventListener('message',e=>{const d=e.data||{};if(SCHEMES.includes(d.kitScheme))set(d.kitScheme);if(d.kitJump)jump(String(d.kitJump));if(d.kitWidth)width(String(d.kitWidth))});
addEventListener('hashchange',fromHash);fromHash();
document.querySelectorAll('.step>.frame.desktop,.steps>.frame.desktop').forEach(f=>{const d=document.createElement('div');d.className='kit-pan';d.tabIndex=0;d.setAttribute('role','region');d.setAttribute('aria-label','Desktop screen');f.replaceWith(d);d.append(f)});
document.querySelectorAll('[data-width-set]').forEach(b=>b.addEventListener('click',()=>width(b.dataset.widthSet)));
if(inSb){document.documentElement.classList.add('in-storybook');
const up=msg=>{try{parent.postMessage(msg,'*')}catch{}};
document.addEventListener('keydown',e=>{const t=e.target,typing=t&&t.closest?t.closest('input,textarea,select,[contenteditable]'):null;
if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();up({kitSearch:true})}
else if(!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key==='/'){e.preventDefault();up({kitSearch:true})}
else if(!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key==='['){e.preventDefault();up({kitFold:true})}});
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const h=(a.getAttribute('href')||'').match(/^((?:(?:flow|screen)-[\\w-]+|kit|index)\\.html)(#.*)?$/);if(h){e.preventDefault();up({kitOpen:h[1],kitHash:h[2]||''})}});}})();
</script>`;

// A story page on a phone: the page never scrolls sideways. Prose, tables and code fit its width, a phone screen
// comes first and shrinks to fit, and a desktop screen keeps its real layout and pans inside its own box. This lives
// here and not in kit.css so that a kit that already exists gets it with the next build.
const PHONE_CSS = `<style>/* kitflow-phone */.kit-pan{display:contents}@media (max-width:640px){
html .page{padding-inline:16px}
html .page :where(:not(.frame,.frame *,svg,svg *)){min-width:0}
html .kit-bar{flex-wrap:wrap;padding-inline:16px}
html .page :where(.step,.step-frames,.steps:not(.row)){grid-template-columns:minmax(0,1fr)}
html .page :where(.step,.step-frames)>:not(.frame,.frame *){max-width:100%}
html .page .module .grid2{grid-template-columns:minmax(0,1fr)}
html .page :where(h1,h2,h3,p,li,td,th,.check,.chip,.mono):not(.frame *,pre *){overflow-wrap:break-word;white-space:normal}
html .page table:not(.frame *){display:block;overflow-x:auto}
html .page :where(.erd-wrap,.diagram,.steps.row):not(.frame *){overflow-x:auto}
html .page :where(.check,.chip):not(.frame *){height:auto;min-height:20px}
html .page .steps.row .step{max-width:100%}
html .steps .kit-pan{display:block;max-width:100%;overflow-x:auto}
html .steps .kit-pan>.frame.desktop{width:1100px;max-width:none;zoom:.7}
html .step>.frame.phone{order:-1}}
@media (max-width:437px){html .page .frame.phone{zoom:.88}}
@media (max-width:389px){html .page .frame.phone{zoom:.8}}
@media (max-width:356px){html .page .frame.phone{zoom:.7}}</style>`;

function withRuntime(page) {
  return page.replace(/<\/head>/i, `${PHONE_CSS}\n</head>`).replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, (close) => `${RUNTIME}\n${close}`);
}

const tracker = readTracker(here);
const issueUrl = tracker?.url ?? null;
// With the tracker on, the only outside links a page may hold are its own issue links.
const ownIssueLink = issueUrl ? new RegExp(`^${issueUrl("\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\u0000", "\\d+")}$`) : null;

// proof: off | show | require in kit.brief.md (missing means show). Under show and require each check chip on a
// page takes its proof state, and the markdown twin ticks a check only when it is proven.
const level = readProof(here);
const proof = level === "show" || level === "require" ? readProofs(here, { level }) : null;
const PROOF_CSS = `<style>/* kitflow-proof */[data-proof="proven"]{background:var(--okb);color:var(--ok);border-color:color-mix(in srgb,var(--ok) 30%,transparent)}[data-proof="failed"]{background:var(--badb);color:var(--bad);border-color:color-mix(in srgb,var(--bad) 30%,transparent)}[data-proof="unproven"]{background:var(--sunk)}</style>`;

// The kit page's renderer. A plugin whose kit is not an HTML page (Kitflow-game: screenshots of the game engine's kit) copies
// kit-render.mjs next to this file, and its renderKit() writes kit.html in place of src/kit.html. Without one,
// src/kit.html is built like every other page.
const kitRender = existsSync(join(here, "kit-render.mjs")) ? await import(pathToFileURL(join(here, "kit-render.mjs")).href) : null;

if (process.argv.includes("--adopt-history")) adoptHistory();

const fail = [];
const built = [];
const stories = [];
const checkRows = readChecks(here);
const facts = proof?.facts ?? gitFacts(here);
const checkWord = (id) => (checkRows.has(id) ? proof?.proofs.get(id)?.state ?? checkRows.get(id).status : undefined);
mkdirSync(join(here, "stories"), { recursive: true });
registerChecks();
const names = storyNames();
const screens = readScreens(here);
const screenUsers = new Map(); // base screen name → the stories drawn with it
const approvedScreens = [];

for (const name of readdirSync(join(here, "src")).filter((n) => n.endsWith(".html") && !(kitRender && n === "kit.html")).sort()) {
  // Full screens and pieces first: from here on, everything reads the finished page. validate() reports what went wrong.
  const { html, uses } = expandScreens(readFileSync(join(here, "src", name), "utf8"), screens);
  // Status words come from the record, whatever the page says: the brief for the story, checks.md for each check.
  const brief = meta(html, "type") === "flow" ? readBrief(here, name.replace(/^flow-|\.html$/g, "")) : null;
  // A story whose pull requests have merged reads as shipped from then on (validate.mjs liveStatus).
  const ids = brief ? [...new Set(parseFlow(html).steps.flatMap((s) => s.checks.map((c) => c.id)))] : [];
  const status = brief && liveStatus({ status: brief.status, prs: prList(brief.prs), ids, checks: checkRows, facts });
  const raw = meta(html, "type") === "flow" ? settle(html, { status: status ?? undefined, version: brief?.version, word: checkWord }) : html;
  if (!raw.includes("/*KIT_CSS*/") || !raw.includes("<!--KIT_ICONS-->")) { fail.push(`src/${name}: missing markers, not built`); continue; }
  let page = drawModels(raw).page.replace("/*KIT_CSS*/", () => css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  if (!page.includes("kitflow-runtime")) page = withRuntime(page);
  if (!page.includes("kitflow-embed")) page = withChips(page.replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`));
  if (meta(raw, "type") === "flow") page = withProof(withIssues(page, raw));
  if (kitRender?.renderPage) { const r = kitRender.renderPage(page, { here, name }); page = r.page; fail.push(...(r.errors ?? [])); }
  page = withNames(page, names);
  if (hasOutsideLink(page, ownIssueLink)) { fail.push(`src/${name}: outside link, not built`); continue; }
  if (meta(raw, "type") === "flow") stories.push({ name, raw, page });
  else writeFileSync(join(here, name), page);
  built.push({ name, raw, uses });
  if (meta(raw, "type") === "flow") for (const u of uses.values()) {
    const slug = name.replace(/^flow-|\.html$/g, "");
    screenUsers.set(u.name, [...(screenUsers.get(u.name) ?? []), { slug, title: parseFlow(raw).title.replace(/^Flow\s*·\s*/, ""), status: meta(raw, "status"), version: u.version }]);
    if (SETTLED.includes(meta(raw, "status"))) approvedScreens.push(u);
  }
  if (meta(raw, "type") === "flow") writeFileSync(join(here, "stories", `${basename(name, ".html").replace(/^flow-/, "")}.md`), twin(raw, name));
  console.log(`built ${name} (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
}

// A kit-render.mjs may also export renderPage(page, { here, name }) → { page, errors? }, run on every built page
// (Kitflow-game fills a screen flow's <img data-part> with the kit's screenshots).
// renderKit({ here, css, icons, logo }) returns { page, errors?, warnings? }: page is the kit's HTML with the usual
// /*KIT_CSS*/ and <!--KIT_ICONS--> markers; the build adds the runtime and the storybook embed as for any page.
const kitWarnings = [];
if (kitRender) {
  const out = await kitRender.renderKit({ here, css, icons, logo });
  fail.push(...(out.errors ?? []));
  if (out.page) {
    let page = out.page.replace("/*KIT_CSS*/", () => css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
    if (!page.includes("kitflow-runtime")) page = withRuntime(page);
    if (!page.includes("kitflow-embed")) page = withChips(page.replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`));
    if (hasOutsideLink(page, ownIssueLink)) fail.push("kit.html: outside link, not built");
    else {
      writeFileSync(join(here, "kit.html"), page);
      built.push({ name: "kit.html", raw: out.page });
      console.log(`built kit.html with kit-render.mjs (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
    }
  }
  kitWarnings.push(...(out.warnings ?? []));
}

// A story that is only a brief so far still belongs in the storybook: its page shows the brief, where the flow
// page will be once it is drawn. No markdown twin and no checks yet, so nothing here can fail the build.
const product = String(frontmatter(join(here, "kit.brief.md"))?.product ?? "").trim() || "Kit";
for (const slug of briefOnly(here)) {
  const name = `flow-${slug}.html`;
  const raw = briefSource(here, slug, { kitTitle: product });
  let page = raw.replace("/*KIT_CSS*/", () => css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  page = withNames(withIssues(withRuntime(page).replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`), raw), names);
  if (hasOutsideLink(page, ownIssueLink)) { fail.push(`stories/${slug}.brief.md: outside link, not built`); continue; }
  stories.push({ name, raw, page });
  built.push({ name, raw });
  console.log(`built ${name} from the brief (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
}

// The app's own screens, one page each in the storybook.
for (const base of new Set([...screens.values()].map((s) => s.name).filter(Boolean))) {
  const name = `screen-${base}.html`;
  if (existsSync(join(here, "src", name))) { fail.push(`src/${name}: a base screen in src/screens/ has the same name; rename one`); continue; }
  const raw = screenPage(screens, base, screenUsers.get(base) ?? [], { kitTitle: product });
  let page = raw.replace("/*KIT_CSS*/", () => css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  page = withRuntime(page).replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`);
  if (hasOutsideLink(page, ownIssueLink)) { fail.push(`src/screens/${base}: outside link, not built`); continue; }
  writeFileSync(join(here, name), page);
  built.push({ name, raw });
  console.log(`built ${name} from src/screens (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
}
noteApproved(here, approvedScreens);

markPastVersions();

const index = storyIndex(here, built, { dates: gitDates(), styleCommit: styleCommit() });
// Story pages last: their header holds facts that need every story read first. A game mechanic keeps its own order,
// because its rule and its numbers are what the owner reads.
const layout = [];
for (const { name, raw, page } of stories) {
  const story = index.stories.find((s) => s.file === name);
  const states = new Map(index.checks.map((c) => [c.id, c.state]));
  const opts = { story, raw, state: (id) => states.get(id) ?? "not started", facts: [{ what: "design review", html: reviewRow(story.review) }] };
  const done = meta(raw, "preset") === "mechanic" ? { page } : meta(raw, "type") === "brief" ? { page: arrangeBrief(page, opts) } : arrange(page, opts);
  if (done.problem) layout.push(`src/${name}: ${done.problem}`);
  writeFileSync(join(here, name), done.page);
}
writeFileSync(join(here, "index.html"), renderStorybook(index, { css, icons, runtime: RUNTIME }));
console.log("built index.html");
// kit/map/map.md: every story and every link, the one file an agent reads instead of every brief.
if (index.stories.length && writeMap(here, index.stories.map((s) => ({ num: s.num, slug: s.slug, title: s.title, status: s.status, epicTitle: s.epicTitle })), index.links)) console.log("built map/map.md");

const parts = partsList();
if (parts) { writeFileSync(join(here, "parts.md"), parts); console.log("built parts.md"); }

const result = validate(here);
result.errors.unshift(...fail);
result.warnings.unshift(...kitWarnings, ...layout);
report(result);
process.exit(result.errors.length ? 1 : 0);

// A new story's checks go into stories/checks.md by themselves: every check a step shows that has no row yet gets one,
// "not started", with the page's words. Only a check the story's brief names, so a mistyped ID still fails the build.
function registerChecks() {
  const have = readChecks(here);
  const rows = [];
  for (const name of readdirSync(join(here, "src")).filter((n) => /^flow-.+\.html$/.test(n)).sort()) {
    const slug = name.replace(/^flow-|\.html$/g, "");
    const briefFile = join(here, "stories", `${slug}.brief.md`);
    if (!existsSync(briefFile)) continue;
    const named = new Set(readFileSync(briefFile, "utf8").match(/\b[A-Z]+\d+\.\d+\b/g));
    for (const c of parseFlow(readFileSync(join(here, "src", name), "utf8")).steps.flatMap((s) => s.checks)) {
      if (have.has(c.id) || !named.has(c.id)) continue;
      const words = c.label.replace(new RegExp(`^${c.id.replace(".", "\\.")}\\s*`), "").replace(/\s*·\s*(?:not started|partly|done)\s*$/, "").trim();
      if (!words) continue;
      have.set(c.id, {});
      rows.push([c.id, words.replaceAll("|", "\\|"), "not started", `flow-${slug}`]);
    }
  }
  if (!rows.length) return;
  const file = join(here, "stories", "checks.md");
  const now = existsSync(file) ? readFileSync(file, "utf8") : "# Checks\n\n| ID | Check | Status | Flow |\n|---|---|---|---|\n";
  const lines = now.replace(/\s*$/, "").split("\n");
  const last = lines.findLastIndex((l) => l.trim().startsWith("|"));
  const wide = lines.some((l) => /^\|\s*(?:id|#)\s*\|.*\bevidence\b/i.test(l));
  lines.splice(last + 1, 0, ...rows.map((r) => `| ${r.join(" | ")} |${wide ? "  |  |" : ""}`));
  writeFileSync(file, `${lines.join("\n")}\n`);
  console.log(`added ${rows.length} new check${rows.length === 1 ? "" : "s"} to stories/checks.md: ${rows.map((r) => r[0]).join(", ")}`);
}

// kit/parts.md: the kit in short, what an agent reads before it draws, in place of all of kit.css and src/kit.html.
// Per figure of the kit page: its caption (the rule) and its markup as a skeleton of tags and classes. Then the
// classes kit.css has that no figure shows, and the icons. Only a kit with an HTML kit page has one.
function partsList() {
  const file = join(here, "src", "kit.html");
  if (kitRender || !existsSync(file)) return "";
  const kit = readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  const VOID = /^(?:area|br|col|hr|img|input|link|meta|source|use|wbr|path|circle|rect|line)$/;
  const tree = (html) => {
    const root = { kids: [] };
    const open = [root];
    for (const [, close, tag, attrs, self] of html.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/gi)) {
      const name = tag.toLowerCase();
      if (close) { const at = open.findLastIndex((n) => n.name === name); if (at > 0) open.length = at; continue; }
      const node = { name, classes: (attrs.match(/\bclass="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean), kids: [] };
      open.at(-1).kids.push(node);
      if (!self && !VOID.test(name)) open.push(node);
    }
    return root;
  };
  // Elements that carry no class and hold none are left out; the same shape several times in a row is written once, "×n".
  const shape = (nodes) => {
    const out = [];
    for (const n of nodes) {
      const inner = n.name === "svg" ? "" : shape(n.kids);
      if (!n.classes.length && !inner) continue;
      const line = `${n.name === "div" && n.classes.length ? "" : n.name}${n.classes.map((c) => `.${c}`).join("")}${inner ? `(${inner})` : ""}`;
      if (out.at(-1)?.line === line) out.at(-1).n++;
      else out.push({ line, n: 1 });
    }
    return out.map((o) => (o.n > 1 ? `${o.line} ×${o.n}` : o.line)).join(" + ");
  };
  const out = [];
  const shown = new Set();
  for (const m of kit.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>|<figure\b[^>]*>([\s\S]*?)<\/figure>/gi)) {
    if (m[1] !== undefined) { out.push("", `## ${text(m[1])}`, ""); continue; }
    const caption = text(m[2].match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] ?? "");
    const body = m[2].replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, "");
    for (const c of body.matchAll(/\bclass="([^"]*)"/g)) c[1].split(/\s+/).forEach((x) => shown.add(x));
    out.push(`- ${caption || "(no caption)"}`, `  \`${shape(tree(body).kids) || "tokens only"}\``);
  }
  // The other classes under the heading kit.css keeps them in, each once, where it comes first.
  const rest = [];
  for (const block of css.split(/(?=\/\* =====)/)) {
    const mine = [...cssClasses(block)].filter((c) => !shown.has(c));
    mine.forEach((c) => shown.add(c));
    if (mine.length) rest.push(`- ${block.match(/^\/\* =+\s*(.*?)\s*=+/)?.[1] || "Other"}: ${mine.map((c) => `\`${c}\``).join(" ")}`);
  }
  const symbols = [...icons.matchAll(/<symbol\b[^>]*\bid="i-([^"]+)"/g)].map((m) => m[1]);
  return `${[
    "<!-- Generated by kit/build.mjs from src/kit.html, kit.css and icons.svg. Don't edit. -->",
    `# ${product}: the kit's parts`,
    "",
    "Each part: its rule, then its markup as tags and classes, `a.b(c + d ×3)` = `<a class=\"b\">` holding a c and three d. A name that starts with a dot is a div. For a part's exact markup search `src/kit.html` for its class; for its CSS, `kit.css`.",
    ...out,
    "",
    "## Classes in kit.css that no figure shows",
    "",
    ...(rest.length ? rest : ["None."]),
    "",
    "## Icons",
    "",
    `\`<svg class="i"><use href="#i-NAME"/></svg>\`: ${symbols.join(", ") || "none"}.`,
  ].join("\n")}\n`;
}

// Past versions live in kit/history/flow-<slug>.v<N>.html. Each one gets a bar saying it is not the current
// version, with a link to the one that is, so nobody builds from an old page.
function markPastVersions() {
  const dir = join(here, "history");
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir).filter((x) => /^flow-.+\.v\d+\.html$/.test(x))) {
    const page = readFileSync(join(dir, n), "utf8");
    if (page.includes("kit-past")) continue;
    const [, slug, v] = n.match(/^flow-(.+)\.v(\d+)\.html$/);
    const bar = `<div class="kit-bar kit-past"><span class="chip warn">past version</span><span class="sm">v${v} · ${meta(page, "status") ?? ""}</span><span class="grow"></span><a class="sm" href="../flow-${slug}.html">Open the current version</a></div>`;
    writeFileSync(join(dir, n), page.replace(/(<body[^>]*>)/i, `$1\n${bar}`));
  }
}

// Writes a ## History row into each brief for every copy in kit/history/ that has none: version, the date the copy
// was made (git, else the file's date), the status it had, the Why the next version gives for it, and its issues.
function adoptHistory() {
  const dir = join(here, "history");
  if (!existsSync(dir)) return;
  const bySlug = new Map();
  for (const n of readdirSync(dir)) {
    const m = n.match(/^flow-(.+)\.v(\d+)\.html$/);
    if (m) bySlug.set(m[1], [...(bySlug.get(m[1]) ?? []), Number(m[2])]);
  }
  for (const [slug, versions] of bySlug) {
    const briefFile = join(here, "stories", `${slug}.brief.md`);
    if (!existsSync(briefFile)) continue;
    const have = new Set(readHistory(here, slug).map((h) => h.version));
    const current = existsSync(join(here, "src", `flow-${slug}.html`)) ? parseFlow(readFileSync(join(here, "src", `flow-${slug}.html`), "utf8")) : null;
    const rows = versions.filter((v) => !have.has(v)).sort((a, b) => a - b).map((v) => {
      const file = join(dir, `flow-${slug}.v${v}.html`);
      const page = readFileSync(file, "utf8");
      const git = spawnSync("git", ["log", "-1", "--format=%cs", "--", file], { cwd: here, encoding: "utf8" });
      const date = (git.status === 0 && git.stdout.trim()) || statSync(file).mtime.toISOString().slice(0, 10);
      const why = current?.changed.slice(1).find((r) => new RegExp(`^v${v}\\b`, "i").test(r[0]))?.[2] ?? "";
      const cell = (x) => text(x).replaceAll("|", "/").slice(0, 160) || "—";
      return `| v${v} | ${date} | ${meta(page, "status") ?? "—"} | ${cell(why)} | ${issueList(meta(page, "issues")).join(", ") || "—"} |`;
    });
    if (!rows.length) continue;
    let brief = readFileSync(briefFile, "utf8");
    if (!/^## History/m.test(brief)) brief = `${brief.replace(/\s*$/, "")}\n\n## History\n\n| Version | Date | Status | Why it changed | Issues |\n|---|---|---|---|---|\n`;
    const head = brief.slice(0, brief.search(/^## History/m));
    const [hist, ...rest] = brief.slice(head.length).split(/(?=^## (?!History))/m);
    writeFileSync(briefFile, head + hist.replace(/\s*$/, "\n") + rows.join("\n") + "\n" + (rest.length ? "\n" + rest.join("") : ""));
    console.log(`adopted ${rows.length} past version(s) into stories/${slug}.brief.md`);
  }
}

// The bar's section links, drawn again as chips at the top of the page. They show only inside the storybook,
// where the bar is hidden; built into the page so they don't appear late and push the page down.
function withChips(page) {
  const nav = (page.match(/<div class="kit-bar[^"]*">[\s\S]*?<nav>([\s\S]*?)<\/nav>/i) || [])[1];
  const links = nav ? [...nav.matchAll(/<a\s+href="(#[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)] : [];
  if (!links.length) return page;
  const chips = `<nav class="kit-chips" aria-label="Sections">${links.map((m) => `<a class="chip line" href="${m[1]}">${m[2]}</a>`).join("")}</nav>`;
  return page.replace(/(<div class="page[^"]*">)/i, `$1\n  ${chips}`);
}

// Story titles by number, so a link the source writes as "Flow 7" (or "Flow 7, step 3") reads as the story's name.
function storyNames() {
  const out = new Map();
  for (const name of readdirSync(join(here, "src")).filter((n) => /^flow-.+\.html$/.test(n))) {
    const raw = readFileSync(join(here, "src", name), "utf8");
    if (meta(raw, "type") !== "flow") continue;
    const num = storyNumber(here, name.replace(/^flow-/, "").replace(/\.html$/, ""), raw);
    const title = parseFlow(raw).title.replace(/^Flow\s*·\s*/, "");
    if (num !== null && title) out.set(num, title);
  }
  for (const slug of briefOnly(here)) {
    const b = frontmatter(join(here, "stories", `${slug}.brief.md`)) ?? {};
    if (/^\d+$/.test(String(b.number ?? "")) && b.title && !out.has(Number(b.number))) out.set(Number(b.number), String(b.title));
  }
  return out;
}

function withNames(page, names) {
  const html = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return page.replace(/(<a\b[^>]*>)\s*Flow\s+(\d+)(\s*,\s*step\s+\d+)?\s*(<\/a>)/gi, (m, open, n, step, close) => (names.has(Number(n)) ? `${open}${html(names.get(Number(n)))}${step ?? ""}${close}` : m));
}

// Created and changed dates for each story, from git: created is the brief's first commit, changed the last commit
// to its brief or page. In a shallow clone only changed is read; created then comes from the brief's created: field.
// Without git, no dates, and the build carries on.
function gitDates() {
  const git = (...args) => {
    const r = spawnSync("git", args, { cwd: here, encoding: "utf8" });
    return r.status === 0 ? r.stdout.trim() : null;
  };
  const top = git("rev-parse", "--show-toplevel");
  if (top === null) return () => ({});
  const shallow = git("rev-parse", "--is-shallow-repository") === "true";
  return (slug) => {
    const brief = join("stories", `${slug}.brief.md`);
    const page = join("src", `flow-${slug}.html`);
    // Author dates: a rebase or merge keeps them, so CI rebuilding after a merge writes the same page. A brief or
    // page with changes not yet committed is changed today, the day its commit will carry.
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; // local, like %as
    const pending = git("status", "--porcelain", "--", brief, page);
    const changed = pending ? today : git("log", "-1", "--format=%as", "--", brief, page) || null;
    const added = (f) => git("log", "--diff-filter=A", "--format=%as", "--", f);
    const created = shallow ? null : (added(brief) || added(page) || (pending ? today : "")).split("\n").pop() || null;
    return { created, changed };
  };
}

// The short sha of the last commit that changed STYLE.md, shown on the Style page; null outside git or before its
// first commit.
function styleCommit() {
  const file = stylePath(here);
  if (!existsSync(file)) return null;
  const r = spawnSync("git", ["log", "-1", "--format=%h", "--", file], { cwd: here, encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

// The flow's epic and issues as chips at the end of its header: links when the tracker is on, plain numbers when it isn't.
function withIssues(page, raw) {
  const epic = issueList(meta(raw, "epic"));
  const issues = issueList(meta(raw, "issues"));
  if (!epic.length && !issues.length) return page;
  const chip = (n, label) => (issueUrl ? `<a class="chip line" href="${issueUrl(n)}" target="_blank" rel="noopener">${label}</a>` : `<span class="chip line">${label}</span>`);
  const chips = [...epic.map((n) => chip(n, `epic ${/^\d+$/.test(n) ? "#" : ""}${n}`)), ...issues.map((n) => chip(n, `#${n}`))].join("");
  return page.replace(/(<div[^>]*class="[^"]*\bflow-head\b[^"]*"[^>]*>[\s\S]*?)(<\/div>)/i, (_, head, close) => `${head}<span class="row kit-issues">${chips}</span>${close}`);
}

// Each check chip on the page gets data-proof (proven, unproven, failed) and the colors that go with it.
function withProof(page) {
  if (!proof) return page;
  const marked = page.replace(/(<[a-z]+\b[^>]*\bdata-check="([^"]+)")/gi, (m, open, id) => {
    const state = proof.proofs.get(id)?.state;
    return ["proven", "unproven", "failed"].includes(state) ? `${open} data-proof="${state}" title="${state}${proof.proofs.get(id).why ? `: ${proof.proofs.get(id).why.replace(/"/g, "&quot;")}` : ""}"` : m;
  });
  return marked === page ? page : marked.replace(/<\/head>/i, `${PROOF_CSS}\n</head>`);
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
    ...(proof ? ["", `Proof: ${proofCounts([...new Set(f.steps.flatMap((s) => s.checks.map((c) => c.id)))], proof.proofs).sentence}`] : []),
    "",
    f.preset === "mechanic" ? "## The rule" : "## Story",
    "",
    f.story,
  ];
  if (f.roles.length) out.push("", "## Roles", "", ...f.roles.map((r) => `- ${r}`));
  out.push("", f.preset === "mechanic" ? "## What the player sees and feels" : f.preset === "screen-flow" ? "## Steps" : "## Screens", "");
  if (f.steps[0]?.from) out.push(`Starts from: ${f.steps[0].from}`, "");
  for (const s of f.steps) {
    out.push(`${s.num}. ${s.title ? `**${s.title}.** ` : ""}${s.text}`);
    if (s.frames?.length) out.push(`   ${s.frames.map((x) => `${x.platform === "pc" ? "PC" : x.platform.charAt(0).toUpperCase() + x.platform.slice(1)}: ${x.input}`).join(" / ")}`);
    for (const c of s.checks) out.push(`   - [${(proof ? proof.proofs.get(c.id)?.state === "proven" : checks.get(c.id)?.status === "done") ? "x" : " "}] \`${c.id}\` ${checks.get(c.id)?.check ?? c.label}${proof && ["unproven", "failed"].includes(proof.proofs.get(c.id)?.state) ? ` (${proof.proofs.get(c.id).state})` : ""}`);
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
  const slug = basename(name, ".html").replace(/^flow-/, "");
  const history = readHistory(here, slug);
  if (history.length) out.push("", "## Past versions", "", table([["Version", "Date", "Status", "Why it changed", "Page"], ...history.map((h) => [`v${h.version}`, h.date, h.status, h.why, `history/flow-${slug}.v${h.version}.html`])]));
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
