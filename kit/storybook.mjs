// Kitflow storybook. Turns the built pages and the registries into kit/index.html: the story of the app,
// a chapter per epic, what needs you and what is being built, and each story with its facts and past versions.
// Imported by build.mjs; copied from the plugin, don't edit.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { issueList, meta, parseFlow, readBrief, readChecks, readDecisions, readEpics, readHistory, readTracker, text } from "./validate.mjs";

export function storyIndex(kitDir, built) {
  const kitPage = built.find((p) => p.name === "kit.html");
  const kit = kitPage
    ? { title: text((kitPage.raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]).replace(/\s*·\s*v[\d.]+$/, "") || "Kit", version: meta(kitPage.raw, "version") ?? "" }
    : null;

  const checkRows = readChecks(kitDir);
  const tracker = readTracker(kitDir);
  const issueUrl = tracker?.url ?? null;
  const stories = built
    .filter((p) => meta(p.raw, "type") === "flow")
    .map(({ name, raw }) => {
      const f = parseFlow(raw);
      const slug = name.replace(/^flow-/, "").replace(/\.html$/, "");
      const steps = f.steps.map((s) => ({ num: s.num, title: s.title, checks: [...new Set(s.checks.map((c) => c.id))] }));
      const ids = [...new Set(steps.flatMap((s) => s.checks))];
      const brief = readBrief(kitDir, slug) ?? {};
      return {
        slug,
        file: name,
        num: storyNumber(kitDir, slug, raw),
        title: f.title.replace(/^Flow\s*·\s*/, ""),
        status: f.status ?? "",
        version: f.version ?? "",
        preset: f.preset ?? "",
        epic: issueList(f.epic)[0] ?? null,
        issues: issueList(f.issues),
        screens: steps.length,
        checkCount: ids.length,
        checksDone: ids.filter((id) => checkRows.get(id)?.status === "done").length,
        open: f.open.filter((q) => !/^approve|^approved\.?$/i.test(q)).length,
        prs: issueList(brief.prs),
        history: readHistory(kitDir, slug).map((h) => ({ version: h.version, status: h.status, why: h.why, file: `history/flow-${slug}.v${h.version}.html` })),
        steps,
      };
    })
    .sort((a, b) => (a.num ?? Infinity) - (b.num ?? Infinity) || a.file.localeCompare(b.file));

  const byFile = new Map(stories.map((s) => [s.file, s]));
  const checks = [...checkRows].map(([id, row]) => {
    const owner = byFile.get(`${row.flow}.html`) ?? null;
    const cites = (s) => s.steps.find((st) => st.checks.includes(id)) ?? null;
    const story = owner && cites(owner) ? owner : stories.find(cites) ?? owner;
    const step = story ? cites(story) : null;
    return { id, check: row.check, status: row.status, flow: row.flow, file: story?.file ?? null, num: story?.num ?? null, step: step?.num ?? null, stepTitle: step?.title ?? null };
  });

  const decisions = readDecisions(kitDir).map((d) => ({ ...d, file: byFile.has(`${d.from}.html`) ? `${d.from}.html` : null }));

  // Chapters follow stories/epics.md; a story whose epic isn't there, or that has none, is "Not yet placed".
  const epics = readEpics(kitDir);
  const chapters = [...epics].map(([id, e]) => ({ id, title: e.title, purpose: e.purpose, url: issueUrl && /^\d+$/.test(id) ? issueUrl(id) : null, stories: stories.filter((s) => s.epic === id).map((s) => s.file) }));
  const unplaced = stories.filter((s) => !s.epic || !epics.has(s.epic)).map((s) => s.file);
  for (const s of stories) s.issueLinks = s.issues.map((n) => ({ n, url: issueUrl ? issueUrl(n) : null }));

  return { kit, stories, checks, decisions, chapters, unplaced };
}

const TONE = { approved: "ok", "in development": "ok", shipped: "ok", "for approval": "warn", changed: "warn", reopened: "warn", partly: "warn", done: "ok" };
const NEEDS_YOU = ["for approval", "changed", "reopened"];

const SHELL_CSS = `
html:has(body.sb), body.sb { height: 100%; }
body.sb { overflow: hidden; }
.sb-app { height: 100vh; }
.app > .side.sb-side { overflow-y: auto; overflow-x: hidden; }
.sb-side a.nav { color: var(--ink2); text-decoration: none; }
.sb-side a.nav.on { color: var(--ink); }
.sb-side .nav.sb-story { align-items: flex-start; }
.sb-story .grow { display: grid; gap: 2px; }
.sb-h { font-size: var(--fs-xs); color: var(--faint); padding: 10px 8px 4px; }
.sb-none { padding: 4px 8px; }
.sb-search { margin-bottom: 6px; }
.sb-search input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: inherit; color: inherit; padding: 0; }
.sb-results { position: fixed; left: 8px; top: 50px; width: min(440px, calc(100vw - 16px)); max-height: calc(100vh - 66px); overflow: auto; z-index: 30; }
.sb-results .grp { font-size: var(--fs-xs); color: var(--faint); padding: 6px 8px 2px; }
.sb-results .none { font-size: var(--fs-xs); color: var(--mute); padding: 4px 8px 6px; }
.sb-main { min-width: 0; }
.app > .main > .body.sb-body { overflow: auto; }
.app > .main > .body.sb-body.framed { display: block; padding: 0; overflow: hidden; }
.sb-body > section { display: grid; gap: 14px; align-content: start; }
.sb-body.framed > [data-view="page"] { display: block; height: 100%; }
#sb-frame { display: block; width: 100%; height: 100%; border: 0; background: var(--bg); }
.sb a.list-row { color: inherit; text-decoration: none; }
#sb-pager .dis { opacity: .35; pointer-events: none; }
[hidden] { display: none !important; }
.app > .main.sb-main { grid-template-rows: auto auto 1fr; }
.sb-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 8px 20px; border-bottom: 1px solid var(--line); }
.sb-facts a { color: inherit; }
.sb-ch { display: grid; gap: 6px; }
.sb-ch-h { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.sb-ch-h a { color: inherit; text-decoration: none; }
.sb-row-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.sb-row-meta a { color: inherit; }
#sb-menu { display: none; }
@media (max-width: 720px) {
  body.sb { overflow: hidden; }
  .app.sb-app { grid-template-columns: 1fr; }
  .app > .side.sb-side { display: none; position: fixed; inset: 0 auto 0 0; width: min(300px, 86vw); z-index: 40; box-shadow: var(--sh); }
  body.sb-nav .app > .side.sb-side { display: grid; }
  #sb-menu { display: inline-grid; }
  .app > .main > .top { flex-wrap: wrap; padding: 10px 16px; gap: 8px; }
  .app > .main > .top .seg button { padding: 3px 8px; }
  .app > .main > .body.sb-body { padding: 14px 16px; }
  .sb-facts { padding: 8px 16px; }
  .sb-results { top: 8px; }
}
`;

const CLIENT = `(()=>{
const D=JSON.parse(document.getElementById('sb-data').textContent);
const $=id=>document.getElementById(id);
const frame=$('sb-frame'),body=document.querySelector('.sb-body'),input=$('sb-search'),res=$('sb-results');
const views=[...document.querySelectorAll('[data-view]')],navs=[...document.querySelectorAll('.sb-side [data-route]')];
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const tone={approved:'ok','in development':'ok',shipped:'ok','for approval':'warn',changed:'warn',reopened:'warn'};
const chip=s=>s?'<span class="chip '+(tone[s]||'')+'">'+esc(s)+'</span>':'';
const SCHEMES=['light dark','light','dark'];
let jump=null,cur='',scheme='light dark';
try{scheme=localStorage.getItem('kit-scheme')||'light dark'}catch{}
const post=()=>{try{frame.contentWindow.postMessage({kitScheme:scheme},'*')}catch{}};
frame.addEventListener('load',post);
document.querySelectorAll('[data-scheme]').forEach(b=>b.addEventListener('click',()=>{if(SCHEMES.includes(b.dataset.scheme)){scheme=b.dataset.scheme;post()}}));
function pager(a,s){if(s){a.href='#flow-'+s.slug;a.classList.remove('dis');a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.classList.add('dis');a.setAttribute('aria-disabled','true')}}
const menu=$('sb-menu');
if(menu)menu.addEventListener('click',()=>{const on=document.body.classList.toggle('sb-nav');menu.setAttribute('aria-expanded',String(on))});
const facts=$('sb-facts');
const link=(href,label)=>href?'<a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(label)+'</a>':esc(label);
function fill(s){
  if(!s){facts.hidden=true;facts.innerHTML='';return}
  const bits=[];
  if(s.prs&&s.prs.length)bits.push('<span>Built in '+s.prs.map(n=>'PR #'+esc(n)).join(', ')+'</span>');
  bits.push('<span>'+esc(s.checksDone)+' of '+esc(s.checkCount)+' checks done</span>');
  if(s.open)bits.push('<span>'+esc(s.open)+' open '+(s.open===1?'question':'questions')+'</span>');
  if(s.issueLinks&&s.issueLinks.length)bits.push('<span>Issues '+s.issueLinks.map(i=>link(i.url,'#'+i.n)).join(', ')+'</span>');
  if(s.history&&s.history.length)bits.push('<span>Past versions '+s.history.map(h=>'<a href="'+esc(h.file)+'" target="_blank" title="'+esc(h.status+(h.why?' · '+h.why:''))+'">v'+esc(h.version)+'</a>').join(' ')+'</span>');
  facts.innerHTML=bits.join('');facts.hidden=false;
}
function show(){
  document.body.classList.remove('sb-nav');if(menu)menu.setAttribute('aria-expanded','false');
  let r=decodeURIComponent(location.hash.slice(1))||'home';
  const i=D.stories.findIndex(x=>'flow-'+x.slug===r),s=D.stories[i];
  const kit=r==='kit'&&D.kit;
  if(!s&&!kit&&!['home','checks','decisions'].includes(r)){r='home';history.replaceState(null,'','#home')}
  const page=s||kit;
  navs.forEach(n=>n.classList.toggle('on',n.dataset.route===r));
  views.forEach(v=>{v.hidden=v.dataset.view!==(page?'page':r)});
  body.classList.toggle('framed',!!page);
  $('sb-pager').hidden=!s;
  $('sb-num').textContent=s&&s.num!=null?s.num:'';
  if(page){
    const file=s?s.file:'kit.html';
    if(file!==cur){cur=file;frame.contentWindow.location.replace(new URL(file+(jump?'#check-'+encodeURIComponent(jump):''),location.href).href)}
    else if(jump){try{frame.contentWindow.postMessage({kitJump:jump},'*')}catch{}}
    jump=null;
    $('sb-own').href=file;
  }
  fill(s);
  if(s){
    $('sb-title').textContent=s.title;$('sb-meta').textContent='';
    $('sb-chips').innerHTML='<span class="chip line">v'+esc(s.version)+' · '+esc(s.preset)+'</span>'+chip(s.status);
    $('sb-pos').textContent=(i+1)+' of '+D.stories.length;
    pager($('sb-prev'),D.stories[i-1]);pager($('sb-next'),D.stories[i+1]);
  }else{
    $('sb-chips').innerHTML='';
    $('sb-title').textContent=kit?D.kit.title:r==='checks'?'Checks':r==='decisions'?'Decisions':D.kitName+' storybook';
    $('sb-meta').textContent=kit?'v'+D.kit.version:r==='checks'?D.checks.length+' · from stories/checks.md':r==='decisions'?'from stories/decisions.md':D.summary;
  }
}
function close(){res.hidden=true;res.innerHTML=''}
function search(){
  const q=input.value.trim().toLowerCase();
  if(!q){close();return}
  const cs=D.checks.filter(c=>c.id.toLowerCase().includes(q)).slice(0,8);
  const ss=D.stories.filter(s=>s.title.toLowerCase().includes(q)||String(s.num)===q).slice(0,8);
  const ci=c=>{const s=D.stories.find(x=>x.file===c.file);const where=c.file?'Flow '+esc(c.num)+(c.step?' · step '+esc(c.step)+(c.stepTitle?', '+esc(c.stepTitle):''):''):esc(c.flow)+' · not in this kit';
    const inner='<span class="mono xs">'+esc(c.id)+'</span><span class="grow"><span class="sm">'+esc(c.check)+'</span><br><span class="xs mute">'+where+'</span></span>';
    return s?'<a class="mi" href="#flow-'+esc(s.slug)+'" data-jump="'+esc(c.id)+'">'+inner+'</a>':'<div class="mi">'+inner+'</div>'};
  const si=s=>'<a class="mi" href="#flow-'+esc(s.slug)+'"><span class="mono xs faint">'+esc(s.num==null?'':s.num)+'</span><span class="grow sm">'+esc(s.title)+'</span>'+chip(s.status)+'</a>';
  const shown=esc(input.value.trim());
  res.innerHTML='<div class="grp">Checks · '+cs.length+'</div>'+(cs.length?cs.map(ci).join(''):'<div class="none">No check ID has "'+shown+'".</div>')+'<div class="ms"></div><div class="grp">Stories · '+ss.length+'</div>'+(ss.length?ss.map(si).join(''):'<div class="none">No story title has "'+shown+'".</div>');
  const first=res.querySelector('a.mi');if(first)first.classList.add('hi');
  res.hidden=false;
}
function move(d){const items=[...res.querySelectorAll('a.mi')];if(!items.length)return;let k=items.findIndex(x=>x.classList.contains('hi'));items.forEach(x=>x.classList.remove('hi'));k=(k+d+items.length)%items.length;items[k].classList.add('hi');items[k].scrollIntoView({block:'nearest'})}
input.addEventListener('input',search);
input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1)}
  else if(e.key==='Enter'){const hi=res.querySelector('a.mi.hi');if(hi){e.preventDefault();hi.click()}}
  else if(e.key==='Escape'){input.value='';close();input.blur()}
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement!==input&&!e.metaKey&&!e.ctrlKey){e.preventDefault();input.focus();input.select()}});
document.addEventListener('click',e=>{
  if(e.target.closest('.sb-side a')){document.body.classList.remove('sb-nav');if(menu)menu.setAttribute('aria-expanded','false')}
  const a=e.target.closest('a[data-jump]');
  if(a){jump=a.dataset.jump;if(location.hash===a.getAttribute('href')){e.preventDefault();show()}}
  if(e.target.closest('#sb-results a.mi')){input.value='';close()}
  else if(!e.target.closest('.sb-search,#sb-results'))close();
});
addEventListener('hashchange',show);
show();
})();`;

export function renderStorybook(index, { css, icons, runtime = "", client = CLIENT, builtAt = new Date() }) {
  const { kit, stories, checks, decisions, chapters = [], unplaced = stories.map((x) => x.file) } = index;
  const kitName = kit?.title.replace(/\s+design kit$/i, "") || "Kit";
  const chip = (status) => (status ? `<span class="chip ${TONE[status] ?? ""}">${esc(status)}</span>` : "");
  const icon = (id) => `<svg class="i sm"><use href="#i-${id}"/></svg>`;
  const route = (s) => `flow-${s.slug}`;
  const waiting = stories.filter((s) => NEEDS_YOU.includes(s.status));
  const hhmm = `${String(builtAt.getHours()).padStart(2, "0")}:${String(builtAt.getMinutes()).padStart(2, "0")}`;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const summary = [count(stories.length, "story", "stories"), count(checks.length, "check", "checks"), count(decisions.length, "decision", "decisions")].join(" · ");
  const storyLink = (file, num, step) => {
    const s = stories.find((x) => x.file === file);
    return `<a href="#${route(s)}">${esc(`Flow ${num ?? s.num ?? s.slug}${step ? `, step ${step}` : ""}`)}</a>`;
  };

  const byFile = new Map(stories.map((s) => [s.file, s]));
  const pick = (files) => files.map((f) => byFile.get(f)).filter(Boolean);
  const groups = chapters.length
    ? [...chapters.map((c) => ({ ...c, stories: pick(c.stories) })), { id: null, title: "Not yet placed", purpose: "", url: null, stories: pick(unplaced) }].filter((g) => g.id !== null || g.stories.length)
    : [{ id: null, title: "Stories", purpose: "", url: null, stories }];
  const navItem = (s) => `<a class="nav sb-story" href="#${route(s)}" data-route="${route(s)}" data-file="${esc(s.file)}"><span class="mono xs faint">${esc(s.num ?? "")}</span><span class="grow"><span>${esc(s.title)}</span><span class="row xs"><span class="mute">v${esc(s.version)}</span>${chip(s.status)}</span></span></a>`;
  const facts = (s) =>
    [
      `v${esc(s.version)} · ${esc(s.preset)}`,
      `${s.checksDone} of ${s.checkCount} checks done`,
      s.open ? count(s.open, "open question", "open questions") : "",
      s.issues.length ? `issues ${s.issues.map((n) => `#${esc(n)}`).join(", ")}` : "",
      s.prs.length ? `PR ${s.prs.map((n) => `#${esc(n)}`).join(", ")}` : "",
      s.history.length ? `${count(s.history.length, "past version", "past versions")}` : "",
    ].filter(Boolean).join(" · ");
  const row = (s) => `<a class="list-row" href="#${route(s)}"><span class="mono xs faint">${esc(s.num ?? "")}</span><span class="grow"><span>${esc(s.title)}</span><br><span class="xs mute">${facts(s)}</span></span>${chip(s.status)}${icon("right")}</a>`;
  const list = (items, none) => (items.length ? `<div class="surface">${items.map(row).join("")}</div>` : `<p class="xs mute">${none}</p>`);
  const building = stories.filter((x) => x.status === "in development");
  const shipped = stories.filter((x) => x.status === "shipped");

  const side = [
    `<label class="input sm sb-search">${icon("search")}<input id="sb-search" type="search" placeholder="Search" autocomplete="off" aria-label="Search stories or checks"><span class="kbd">/</span></label>`,
    `<div id="sb-results" class="menu sb-results" hidden></div>`,
    `<a class="nav on" href="#home" data-route="home">${icon("home")}Home</a>`,
    `<div class="sb-h">Kit</div>`,
    kit ? `<a class="nav" href="#kit" data-route="kit" data-file="kit.html">${icon("list")}${esc(kit.title)}<span class="grow"></span><span class="xs mute">v${esc(kit.version)}</span></a>` : `<div class="xs faint sb-none">No kit page</div>`,
    ...(stories.length
      ? groups.flatMap((g) => [`<div class="sb-h">${esc(g.title)}</div>`, ...g.stories.map(navItem)])
      : [`<div class="sb-h">Stories</div>`, `<div class="xs faint sb-none">None yet</div>`]),
    `<div class="sb-h">Registries</div>`,
    `<a class="nav" href="#checks" data-route="checks">${icon("check")}Checks<span class="grow"></span><span class="xs mute">${checks.length}</span></a>`,
    `<a class="nav" href="#decisions" data-route="decisions">${icon("info")}Decisions<span class="grow"></span><span class="xs mute">${decisions.length}</span></a>`,
  ].join("\n");

  const home = stories.length
    ? [
        `<div class="sb-ch" id="sb-needs"><div class="row"><b>Needs you</b><span class="chip warn">${waiting.length}</span></div>`,
        list(waiting, "Nothing needs you: no story waits for approval, and none is changed or reopened."),
        `</div>`,
        building.length || shipped.length
          ? `<div class="sb-ch" id="sb-flight"><b>Being built</b>${list(building, "Nothing is in development.")}${shipped.length ? `<span class="xs mute">Shipped</span>${list(shipped, "")}` : ""}</div>`
          : "",
        ...groups.map(
          (g) =>
            `<div class="sb-ch sb-chapter"${g.id ? ` data-epic="${esc(g.id)}"` : ""}><div class="sb-ch-h">${g.id && /^\d+$/.test(g.id) ? `<span class="mono xs faint">${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">#${esc(g.id)}</a>` : `#${esc(g.id)}`}</span>` : ""}<b>${esc(g.title)}</b><span class="xs mute">${count(g.stories.length, "story", "stories")}</span></div>${g.purpose ? `<p class="xs mute">${esc(g.purpose)}</p>` : ""}${list(g.stories, g.id ? "No stories yet." : "")}</div>`,
        ),
      ].join("\n")
    : `<div class="empty">${icon("list")}<b>No stories yet</b><span>The kit is ready. Write the first story with <span class="mono">/story &lt;what a user does&gt;</span>.</span>${kit ? `<a class="btn" href="#kit">Open the kit</a>` : ""}</div>`;

  const checksView = [
    `<table class="tbl"><tr><th>ID</th><th>Check</th><th>Status</th><th>Story</th></tr>`,
    ...checks.map((c) => `<tr><td class="mono">${esc(c.id)}</td><td>${esc(c.check)}</td><td>${chip(c.status) || `<span class="chip">${esc(c.status)}</span>`}</td><td>${c.file ? storyLink(c.file, c.num, c.step).replace("<a ", `<a data-jump="${esc(c.id)}" `) : `<span class="mute">${esc(c.flow)} · not in this kit</span>`}</td></tr>`),
    checks.length ? "" : `<tr><td colspan="4" class="mute">No checks yet. Stories add them to stories/checks.md.</td></tr>`,
    `</table>`,
  ].join("\n");

  const decisionsView = [
    `<table class="tbl"><tr><th>ID</th><th>Decision</th><th>Date</th><th>Story</th></tr>`,
    ...decisions.map((d) => `<tr><td class="mono">${esc(d.id)}</td><td>${esc(d.decision)}</td><td class="mono">${esc(d.date)}</td><td>${d.file ? storyLink(d.file) : `<span class="mute">${esc(d.from)} · not in this kit</span>`}</td></tr>`),
    decisions.length ? "" : `<tr><td colspan="4" class="mute">No decisions yet. Answered open questions land in stories/decisions.md.</td></tr>`,
    `</table>`,
  ].join("\n");

  const data = JSON.stringify({ kitName, summary, kit, stories: stories.map(({ steps: _steps, ...s }) => s), checks }).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(kitName)} · storybook</title>
<style>${css}${SHELL_CSS}</style>
</head>
<body class="sb">
${icons}
<div class="app sb-app">
<nav class="side sb-side">
${side}
</nav>
<div class="main sb-main">
<div class="top"><button id="sb-menu" class="ib" type="button" aria-label="Stories" aria-expanded="false"><svg class="i"><use href="#i-menu"/></svg></button><span id="sb-num" class="mono xs faint"></span><h3 id="sb-title">${esc(kitName)} storybook</h3><span id="sb-meta" class="xs mute">${esc(summary)}</span><span id="sb-chips" class="row"></span><span class="grow"></span><span id="sb-pager" class="row" hidden><a id="sb-prev" class="ib" title="Previous story"><svg class="i"><use href="#i-arrow-left"/></svg></a><span id="sb-pos" class="xs mute"></span><a id="sb-next" class="ib" title="Next story"><svg class="i"><use href="#i-arrow-right"/></svg></a><a id="sb-own" class="ib" title="Open on its own" target="_blank"><svg class="i"><use href="#i-external"/></svg></a></span><span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span></div>
<div id="sb-facts" class="sb-facts xs mute" hidden></div>
<div class="body sb-body">
<section data-view="home">
${home}
<p class="xs faint">Built by kit/build.mjs at ${hhmm}. The next build replaces this page; edit the stories, not this file.</p>
</section>
<section data-view="checks" hidden>
${checksView}
</section>
<section data-view="decisions" hidden>
${decisionsView}
</section>
<section data-view="page" hidden><iframe id="sb-frame" title="Story"></iframe></section>
</div>
</div>
</div>
<script type="application/json" id="sb-data">${data}</script>
${runtime}
${client ? `<script>${client}</script>` : ""}
</body>
</html>
`;
}

function esc(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function storyNumber(kitDir, slug, raw) {
  const head = (raw.match(/class="[^"]*\bflow-head\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] ?? "";
  const fromHead = text(head).match(/\bflow (\d+)\b/i);
  if (fromHead) return Number(fromHead[1]);
  const brief = join(kitDir, "stories", `${slug}.brief.md`);
  const fromBrief = existsSync(brief) && readFileSync(brief, "utf8").match(/^number:\s*(\d+)/m);
  return fromBrief ? Number(fromBrief[1]) : null;
}
