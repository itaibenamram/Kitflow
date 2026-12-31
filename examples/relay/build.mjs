#!/usr/bin/env node
// Kitflow build. Inlines kit.css and icons.svg into every src/*.html, writes the self-contained
// pages next to this file (drawing each <pre class="model"> as a data model diagram), a markdown twin of each flow in stories/, and the storybook index.html; then validates.
// Usage: node kit/build.mjs        (exit 1 when validation finds errors)
//        node kit/build.mjs --start-look src/look.css   the kit's values become the app's first style file (look.mjs)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadAdapters, pageSource, projectChecks } from "./adapters.mjs";
import { frontmatter, hasOutsideLink, issueList, meta, parseFlow, proofCounts, readChecks, readHistory, readOutsideLinks, readProofs, readTracker, refuseUnknownOptions, report, SETTLED, stylePath, text, validate } from "./validate.mjs";
import { briefOnly, briefSource, renderStorybook, splitDecision, storyIndex, storyNumber } from "./storybook.mjs";
import { drawModels, mermaid } from "./erd.mjs";
import { cssClasses, noteApproved, noteParts, readParts, readScreens, screenPage } from "./screens.mjs";
import { readPage, srcPages } from "./pages.mjs";
import { codeText, kitPage, kitSource, partNameProblems, placeLine, readKit, skeleton, storyParts } from "./parts.mjs";
import { writeMap } from "./map.mjs";
import { modelNotes, refreshSchema } from "./model.mjs";
import { drawLook, startLook } from "./look.mjs";
import { linkPage, playLines } from "./play.mjs";
import { briefLook, pageBox, standIns } from "./kit-tokens.mjs";
import { pageData } from "./model-page.mjs";
import { decisionWords, earlierDecisions } from "./decisions.mjs";
import { arrange, arrangeBrief, mechanicWithEarlier, reviewRow } from "./story-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// The project's own part first (adapters.mjs): when it can't be loaded, nothing is written.
const unloaded = (await loadAdapters(here)).errors;
if (unloaded.length) { report({ errors: unloaded, warnings: [] }); process.exit(1); }
refuseUnknownOptions(process.argv.slice(2), ["--adopt-history", "--start-look"]);
if (process.argv.includes("--start-look")) {
  try { console.log(startLook(here, process.argv[process.argv.indexOf("--start-look") + 1])); } catch (e) { stop([e.message]); }
}
// The app's look first: a link that no longer holds stops the build before a page is drawn, so none shows an old value.
const look = drawLook(here);
if (look.errors.length) stop(look.errors);
const css = standIns(look.css).css + look.css;
const icons = readFileSync(join(here, "icons.svg"), "utf8");
const logo = existsSync(join(here, "logo.svg")) ? readFileSync(join(here, "logo.svg"), "utf8") : "";

// Runs first thing in <head>, before anything paints: inside the storybook the page's own bar and the
// storybook's theme are settled before the first frame, so nothing jumps or flashes while the page loads.
const EMBED = `<script>/* kitflow-embed */(()=>{const P=new URLSearchParams(location.search),s=P.get('scheme');if(!P.has('sb'))return;const r=document.documentElement;r.classList.add('in-storybook');if(P.has('part'))r.classList.add('kit-one');if(['light dark','light','dark'].includes(s))r.style.colorScheme=s})();</script>
<style>html.in-storybook .kit-bar{display:none}.kit-home{display:inline-flex;align-items:center;gap:5px;flex:none;height:28px;padding:0 9px 0 6px;border:1px solid var(--line2);border-radius:var(--r);color:var(--ink2);font-size:var(--fs-sm);font-weight:500;text-decoration:none;white-space:nowrap}.kit-home:hover{color:var(--ink)}@media (max-width:640px){.kit-home{height:44px}html .kit-bar nav{display:none}}html.kit-one body{visibility:hidden;margin:0;background:var(--bg)}html.kit-one.ready body{visibility:visible}</style>`;

// Every page gets this runtime: the theme switch, jumping to a check, and the width toggle. Inside the storybook
// (opened as page.html?sb) the page hides its own bar, takes theme, width and place from the storybook, tells it how
// far down it is and which kit section is in view, and hands search keys and links to other pages back to it.
// kit.html?sb&part=<id> shows that one part alone, for the storybook's part panel.
const RUNTIME = `<script>/* kitflow-runtime */
(()=>{const P=new URLSearchParams(location.search),inSb=P.has('sb'),SCHEMES=['light dark','light','dark'];
const m=document.querySelector('meta[name="color-scheme"]')||document.head.appendChild(Object.assign(document.createElement('meta'),{name:'color-scheme',content:'light dark'}));
const k='kit-scheme',set=v=>{if(!SCHEMES.includes(v))return;m.content=v;document.documentElement.style.colorScheme=v;document.querySelectorAll('[data-scheme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scheme===v)))};
let first='light dark';try{first=localStorage.getItem(k)||first}catch{}
set(inSb&&SCHEMES.includes(P.get('scheme'))?P.get('scheme'):first);
document.querySelectorAll('[data-scheme]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.scheme;try{v==='light dark'?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}set(v)}));
const jump=id=>{const el=[...document.querySelectorAll('[data-check]')].find(x=>x.dataset.check===id);if(!el)return;for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;el.scrollIntoView({block:'center'});el.style.outline='2px solid var(--sel)';el.style.outlineOffset='2px';setTimeout(()=>{el.style.outline='';el.style.outlineOffset=''},2000)};
const secs=[...document.querySelectorAll('[data-kit-sec]')];let pin=null,tell=()=>{};
const secOf=el=>{const own=secs.find(h=>h.dataset.kitSec===el.id);if(own)return el.id;let s='';for(const h of secs)if(h.compareDocumentPosition(el)&4)s=h.dataset.kitSec;return s};
const go=id=>{const el=document.getElementById(id);if(!el)return;for(let d=el.closest('details');d;d=d.parentElement.closest('details'))d.open=true;el.scrollIntoView({block:'start',behavior:secs.length?'instant':'auto'});pin={id:secOf(el),y:scrollY};tell()};
const fromHash=()=>{if(location.hash.startsWith('#check-'))jump(decodeURIComponent(location.hash.slice(7)))};
const width=v=>{document.querySelectorAll('.steps').forEach(s=>{s.dataset.width=v;s.style.setProperty('--frame-w',/^[0-9]+$/.test(v)?v+'px':'none')});document.querySelectorAll('[data-width-set]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.widthSet===v)))};
addEventListener('message',e=>{const d=e.data||{};if(SCHEMES.includes(d.kitScheme))set(d.kitScheme);if(d.kitJump)jump(String(d.kitJump));if(d.kitWidth)width(String(d.kitWidth));if(d.kitGo)go(String(d.kitGo));if(Number.isFinite(d.kitY))scrollTo({top:d.kitY,behavior:'instant'});if(d.kitHere||Number.isFinite(d.kitY))tell()});
addEventListener('hashchange',fromHash);fromHash();
document.querySelectorAll('.step>.frame.desktop,.steps>.frame.desktop').forEach(f=>{const d=document.createElement('div');d.className='kit-pan';d.tabIndex=0;d.setAttribute('role','region');d.setAttribute('aria-label','Desktop screen');f.replaceWith(d);d.append(f)});
document.querySelectorAll('[data-width-set]').forEach(b=>b.addEventListener('click',()=>width(b.dataset.widthSet)));
if(inSb){document.documentElement.classList.add('in-storybook');
const up=msg=>{try{parent.postMessage(msg,'*')}catch{}};
const one=P.has('part')&&document.getElementById(P.get('part'));
if(P.has('part')){if(one){one.querySelectorAll(':scope > h3:first-child,:scope > figcaption,:scope > .kit-used,:scope > .kit-code').forEach(x=>x.remove());
for(let n=one;n!==document.body;n=n.parentElement){for(const x of n.parentElement.children)if(x!==n&&!x.matches('script,style')&&!(x.matches('svg')&&n.parentElement===document.body))x.style.setProperty('display','none','important');if(n!==one)n.style.cssText='display:block;margin:0;padding:0;border:0;max-width:none;width:auto;background:none'}
one.style.cssText+=';margin:0;padding:0;border:0;box-shadow:none;background:none;width:auto;min-width:0';
const fit=()=>{one.style.zoom=1;const w=one.scrollWidth,z=Math.min(1,innerWidth/w);one.style.zoom=Math.max(.35,z);up({kitPartH:Math.ceil(one.getBoundingClientRect().height)})};fit();addEventListener('resize',fit)}
document.documentElement.classList.add('ready')}
else{let due=false;const secNow=()=>{if(pin&&pin.y===scrollY)return pin.id;let s='';for(const h of secs){if(h.getBoundingClientRect().top<=90)s=h.dataset.kitSec;else break}return s};
tell=()=>up({kitAt:Math.round(scrollY),kitSec:secNow()});
addEventListener('scroll',()=>{if(due)return;due=true;requestAnimationFrame(()=>{due=false;tell()})},{passive:true});
if(secs.length&&location.hash.length>1)go(decodeURIComponent(location.hash.slice(1)));else tell()}
document.addEventListener('keydown',e=>{const t=e.target,typing=t&&t.closest?t.closest('input,textarea,select,[contenteditable]'):null;
if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();up({kitSearch:true})}
else if(!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key==='/'){e.preventDefault();up({kitSearch:true})}
else if(!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key==='['){e.preventDefault();up({kitFold:true})}
else if(!typing&&e.key==='Escape')up({kitEsc:true})});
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
  return page.replace(/<\/head>/i, () => `${pageBox(page)}${PHONE_CSS}\n</head>`).replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, (close) => `${RUNTIME}\n${close}`);
}

const tracker = readTracker(here);
const issueUrl = tracker?.url ?? null;
// With the tracker on, the only outside links a page may hold are its own issue links.
const ownIssueLink = issueUrl ? new RegExp(`^${issueUrl("\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\u0000", "\\d+")}$`) : null;

const listed = readOutsideLinks(here);
const mayLink = { test: (url, tag) => Boolean(ownIssueLink?.test(url)) || listed.test(url, tag) };

// proof: off | show | require in kit.brief.md (missing means show). Under show and require each check chip on a
// page takes its proof state, and the markdown twin ticks a check only when it is proven.
const record = readProofs(here);
const proof = record.level === "off" ? null : record;
const PROOF_CSS = `<style>/* kitflow-proof */[data-proof="proven"]{background:var(--okb);color:var(--ok);border-color:color-mix(in srgb,var(--ok) 30%,transparent)}[data-proof="failed"]{background:var(--badb);color:var(--bad);border-color:color-mix(in srgb,var(--bad) 30%,transparent)}[data-proof="unproven"]{background:var(--sunk)}</style>`;

// The kit page's renderer. A plugin whose kit is not an HTML page (Kitflow-game: screenshots of the game engine's kit) copies
// kit-render.mjs next to this file, and its renderKit() writes kit.html in place of src/kit.html. Without one,
// src/kit.html is built like every other page.
const kitRender = existsSync(join(here, "kit-render.mjs")) ? await import(pathToFileURL(join(here, "kit-render.mjs")).href) : null;

if (process.argv.includes("--adopt-history")) adoptHistory();

const fail = [];
const built = [];
const stories = [];
let kitHtml = ""; // written after the stories are read: it says where each part is used
const checkRows = readChecks(here);
const checkWord = (id) => (checkRows.has(id) ? proof?.proofs.get(id)?.state ?? checkRows.get(id).status : undefined);
// The schema first, so that every page and every check below stands on today's tables.
const reading = refreshSchema(here);
fail.push(...reading.errors);
mkdirSync(join(here, "stories"), { recursive: true });
registerChecks();
const names = storyNames();
const sayings = decisionWords(here);
const kitParts = readParts(here);
const screens = readScreens(here, kitParts);
const screenUsers = new Map(); // base screen name → the stories drawn with it
const approvedScreens = [];
const approvedParts = [];

for (const name of srcPages(here)) {
  // Full screens and pieces first: from here on, everything reads the finished page. validate() reports what went wrong.
  const { raw, uses, parts: placed } = readPage(here, name, { screens, kit: kitParts, record, word: checkWord, decisions: sayings });
  if (!raw.includes("/*KIT_CSS*/") || !raw.includes("<!--KIT_ICONS-->")) { fail.push(`src/${name}: missing markers, not built`); continue; }
  let page = drawModels(raw).page.replace("/*KIT_CSS*/", () => (name === "kit.html" ? css + look.note : css)).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  if (!page.includes("kitflow-runtime")) page = withRuntime(page);
  if (!page.includes("kitflow-embed")) page = withWayHome(page.replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`), name);
  if (meta(raw, "type") === "flow") page = linkPage(withProof(withIssues(page, raw)));
  if (kitRender?.renderPage) { const r = kitRender.renderPage(page, { here, name }); page = r.page; fail.push(...(r.errors ?? [])); }
  page = withNames(page, names);
  if (hasOutsideLink(page, mayLink)) { fail.push(`src/${name}: outside link, not built`); continue; }
  if (meta(raw, "type") === "flow") stories.push({ name, raw, page });
  else if (name === "kit.html") kitHtml = page;
  else writeFileSync(join(here, name), page);
  built.push({ name, raw, uses });
  if (meta(raw, "type") === "flow") for (const u of uses.values()) {
    const slug = name.replace(/^flow-|\.html$/g, "");
    screenUsers.set(u.name, [...(screenUsers.get(u.name) ?? []), { slug, title: parseFlow(raw).title.replace(/^Flow\s*·\s*/, ""), status: meta(raw, "status"), version: u.version }]);
    if (SETTLED.includes(meta(raw, "status"))) approvedScreens.push(u);
  }
  if (meta(raw, "type") === "flow" && SETTLED.includes(meta(raw, "status"))) approvedParts.push([name.replace(/^flow-|\.html$/g, ""), meta(raw, "version"), placed.get("") ?? new Map()]);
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
    if (!page.includes("kitflow-embed")) page = withWayHome(page.replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`), "kit.html");
    if (hasOutsideLink(page, mayLink)) fail.push("kit.html: outside link, not built");
    else {
      kitHtml = page;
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
  let page = raw.replace("/*KIT_CSS*/", () => briefLook(cssClasses(look.css)) + css).replace("<!--KIT_ICONS-->", () => icons).replaceAll("<!--KIT_LOGO-->", () => logo);
  page = withNames(withIssues(withWayHome(withRuntime(page).replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`), name), raw), names);
  if (hasOutsideLink(page, mayLink)) { fail.push(`stories/${slug}.brief.md: outside link, not built`); continue; }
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
  page = withWayHome(withRuntime(page).replace(/<head[^>]*>/i, (h) => `${h}\n${EMBED}`), name);
  if (hasOutsideLink(page, mayLink)) { fail.push(`src/screens/${base}: outside link, not built`); continue; }
  writeFileSync(join(here, name), page);
  built.push({ name, raw });
  console.log(`built ${name} from src/screens (${Math.round(Buffer.byteLength(page) / 1024)} KB)`);
}
noteApproved(here, approvedScreens);
noteParts(here, kitParts, approvedParts, screens);

markPastVersions();

const index = storyIndex(here, built, { dates: gitDates(), styleCommit: styleCommit() });
if (kitHtml) {
  const names = new Map(index.stories.map((s) => [s.slug, s.short || s.title]));
  writeFileSync(join(here, "kit.html"), index.kit ? kitPage(kitHtml, index.kit, (slug) => names.get(slug) ?? slug) : kitHtml);
  if (!kitRender) kitWarnings.push(...partNameProblems(readKit(kitHtml)), ...(index.kit?.said?.warnings ?? []));
}
// Story pages last: their header holds facts that need every story read first. A game mechanic keeps its own order,
// because its rule and its numbers are what the owner reads.
const layout = [];
const nameOf = new Map(index.stories.map((s) => [s.slug, s.short || s.title]));
const model = index.model && !index.model.empty ? index.model : null;
for (const { name, raw, page } of stories) {
  const story = index.stories.find((s) => s.file === name);
  const states = new Map(index.checks.map((c) => [c.id, c.state]));
  const parts = kitRender ? [] : storyParts(index.kit, story.slug);
  if (meta(raw, "type") === "flow") writeFileSync(join(here, "stories", `${story.slug}.md`), twin(raw, name, parts));
  const opts = { story, raw, state: (id) => states.get(id) ?? "not started", facts: [{ what: "design review", html: reviewRow(story.review) }], model, icons, earlier: earlierDecisions(index.following, story.slug).map((d) => ({ ...d, ...splitDecision(d.says), story: nameOf.get(d.from) })), parts };
  const done = meta(raw, "preset") === "mechanic" ? { page: mechanicWithEarlier(page, opts) } : meta(raw, "type") === "brief" ? { page: arrangeBrief(page, opts) } : arrange(page, opts);
  if (done.problem) layout.push(`src/${name}: ${done.problem}`);
  writeFileSync(join(here, name), done.page);
}
// The whole data model once, for every page: the storybook reads it at once, a story page when a table is opened.
if (model) writeFileSync(join(here, "data-model.js"), `window.KIT_DATA=${JSON.stringify(pageData(model))};\n`);
else if (existsSync(join(here, "data-model.js"))) rmSync(join(here, "data-model.js"));
writeFileSync(join(here, "index.html"), renderStorybook(index, { css, icons, runtime: RUNTIME }));
console.log("built index.html");
// kit/map/map.md: every story and every link, the one file an agent reads instead of every brief.
if (index.stories.length && writeMap(here, index.stories.map((s) => ({ num: s.num, slug: s.slug, title: s.title, status: s.status, epicTitle: s.epicTitle })), index.links)) console.log("built map/map.md");

const parts = partsList();
if (parts) { writeFileSync(join(here, "parts.md"), parts); console.log("built parts.md"); }
// How Git treats what the build writes: folded in a pull request, and rebuilt after a merge instead of merged. The two
// registers keep the new rows of both sides. Written once; the project's own file stays as it is.
if (!existsSync(join(here, ".gitattributes"))) {
  const made = "linguist-generated gitlab-generated";
  writeFileSync(join(here, ".gitattributes"), [
    "# Written once by Kitflow's build, yours to change. After a merge, run node kit/build.mjs and commit what it writes.",
    `/*.html ${made} -diff -merge`, `/history/*.html ${made} -diff -merge`, `/data-model.js ${made} -diff -merge`, `/map/map.md ${made} -merge`, `/parts.md ${made} -merge`,
    "/stories/checks.md merge=union", "/stories/decisions.md merge=union", "",
  ].join("\n"));
  console.log("wrote .gitattributes: built pages fold away in a pull request, and two stories' checks merge by themselves");
}

const result = validate(here);
result.errors.unshift(...fail);
result.warnings.unshift(...kitWarnings, ...layout);
const said = await projectChecks(here, index, built);
result.errors.push(...said.errors);
result.warnings.push(...said.warnings);
if (index.model) { result.errors.push(...index.model.errors); result.warnings.push(...reading.warnings, ...index.model.warnings.filter((w) => !(reading.errors.length + reading.warnings.length) || !/ changed since the data model was read/.test(w))); }
for (const line of [...look.lines, ...reading.lines, ...modelNotes(model)]) console.log(line);
if (!kitRender && index.kit?.said?.notes.length) result.notes = [...(result.notes ?? []), ...index.kit.said.notes];
if (index.kit?.findings.length) result.notes = [...(result.notes ?? []), `note  the kit has ${index.kit.findings.length} thing${index.kit.findings.length === 1 ? " that needs" : "s that need"} attention: node kit/ask.mjs attention`];
report(result);
process.exit(result.errors.length ? 1 : 0);

function stop(errors) {
  report({ errors, warnings: [] });
  process.exit(1);
}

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
    for (const c of parseFlow(pageSource(here, name)).steps.flatMap((s) => s.checks)) {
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
  const kit = kitSource(here, readFileSync(file, "utf8"));
  const out = [];
  const { parts: all, sections } = readKit(kit);
  const shown = new Set(all.flatMap((p) => p.classes));
  for (const x of sections) {
    const mine = all.filter((p) => p.at > x.at && p.at < (sections[sections.indexOf(x) + 1]?.at ?? Infinity));
    out.push("", `## ${x.title}`, "", ...mine.flatMap((p) => [`- ${p.key ? `**${p.name}** (\`${p.key}\`): ` : ""}${p.rule || "(no caption)"}`, ...(kitParts.parts.has(p.key) ? [`  \`${placeLine(kitParts.parts.get(p.key))}\``] : []), `  \`${skeleton(p.body) || "tokens only"}\``]));
  }
  // The other classes under the heading kit.css keeps them in, each once, where it comes first.
  const rest = [];
  for (const block of look.css.split(/(?=\/\* =====)/)) {
    const mine = [...cssClasses(block)].filter((c) => !shown.has(c));
    mine.forEach((c) => shown.add(c));
    if (mine.length) rest.push(`- ${block.match(/^\/\* =+\s*(.*?)\s*=+/)?.[1] || "Other"}: ${mine.map((c) => `\`${c}\``).join(" ")}`);
  }
  const symbols = [...icons.matchAll(/<symbol\b[^>]*\bid="i-([^"]+)"/g)].map((m) => m[1]);
  return `${[
    "<!-- Generated by kit/build.mjs from src/kit.html, kit.css and icons.svg. Don't edit. -->",
    `# ${product}: the kit's parts`,
    "",
    "Each part: its name, its rule, then its markup as tags and classes, `a.b(c + d ×3)` = `<a class=\"b\">` holding a c and three d. A name that starts with a dot is a div. For a part's exact markup search `src/kit.html` for its class; for its CSS, `kit.css`.",
    ...(kitParts.parts.size ? ["", 'A part with a `<kit-part use="…">` line is placed in a story by that line, with your words in it, and never typed out: `node kit/ask.mjs part <name>` says which places and looks it has.'] : []),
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
    const current = existsSync(join(here, "src", `flow-${slug}.html`)) ? parseFlow(pageSource(here, `flow-${slug}.html`)) : null;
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

// A page opened as its own file starts its bar with the way to the storybook, on this same page. Inside the storybook
// the whole bar is hidden.
function withWayHome(page, name) {
  const to = name === "kit.html" ? "kit" : name.replace(/\.html$/, "");
  return page.replace(/<div class="kit-bar[^"]*">/i, (bar) => `${bar}<a class="kit-home" href="index.html#${to}"><svg class="i sm"><use href="#i-arrow-left"/></svg>Storybook</a>`);
}

// Story titles by number, so a link the source writes as "Flow 7" (or "Flow 7, step 3") reads as the story's name.
function storyNames() {
  const out = new Map();
  for (const name of readdirSync(join(here, "src")).filter((n) => /^flow-.+\.html$/.test(n))) {
    const raw = pageSource(here, name);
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

function twin(raw, name, parts = []) {
  const f = parseFlow(raw);
  const checks = readChecks(here);
  const play = playLines(raw);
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
  for (const [i, s] of f.steps.entries()) {
    out.push(`${s.num}. ${s.title ? `**${s.title}.** ` : ""}${s.text}`);
    if (play.answers.has(i + 1)) out.push(`   Answers at first sight: ${play.answers.get(i + 1)}`);
    if (s.frames?.length) out.push(`   ${s.frames.map((x) => `${x.platform === "pc" ? "PC" : x.platform.charAt(0).toUpperCase() + x.platform.slice(1)}: ${x.input}`).join(" / ")}`);
    for (const c of s.checks) out.push(`   - [${(proof ? proof.proofs.get(c.id)?.state === "proven" : checks.get(c.id)?.status === "done") ? "x" : " "}] \`${c.id}\` ${checks.get(c.id)?.check ?? c.label}${proof && ["unproven", "failed"].includes(proof.proofs.get(c.id)?.state) ? ` (${proof.proofs.get(c.id).state})` : ""}`);
    for (const c of s.code) out.push("", fence(c, "   "), "");
  }
  if (play.path) out.push("", "## Path", "", "What the owner pressed through, and what the real app must do too.", "", `- ${play.path}`);
  if (parts.length) out.push("", "## Kit parts in the code", "", "Reuse the component a part names. None linked? Look in the code before you build one, then link it.", "", table([["Kit part", "Component", "Steps"], ...parts.map((p) => [`${p.name} (\`${p.key}\`)`, p.code.length ? p.code.map((c) => codeText(c, "`")).join(", ") : "none linked", `${p.steps.join(", ")}${p.estimate ? " (estimate)" : ""}`])]));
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
