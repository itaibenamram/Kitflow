// Kitflow storybook. Turns the built pages and the registries into kit/index.html:
// a sidebar with the kit, every story and the registries, and the chosen page beside it.
// Imported by build.mjs; copied from the plugin, don't edit.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { issueList, meta, parseFlow, readChecks, readDecisions, text } from "./validate.mjs";

export function storyIndex(kitDir, built) {
  const kitPage = built.find((p) => p.name === "kit.html");
  const kit = kitPage
    ? { title: text((kitPage.raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]).replace(/\s*·\s*v[\d.]+$/, "") || "Kit", version: meta(kitPage.raw, "version") ?? "" }
    : null;

  const stories = built
    .filter((p) => meta(p.raw, "type") === "flow")
    .map(({ name, raw }) => {
      const f = parseFlow(raw);
      const slug = name.replace(/^flow-/, "").replace(/\.html$/, "");
      const steps = f.steps.map((s) => ({ num: s.num, title: s.title, checks: [...new Set(s.checks.map((c) => c.id))] }));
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
        checkCount: new Set(steps.flatMap((s) => s.checks)).size,
        steps,
      };
    })
    .sort((a, b) => (a.num ?? Infinity) - (b.num ?? Infinity) || a.file.localeCompare(b.file));

  const byFile = new Map(stories.map((s) => [s.file, s]));
  const checks = [...readChecks(kitDir)].map(([id, row]) => {
    const owner = byFile.get(`${row.flow}.html`) ?? null;
    const cites = (s) => s.steps.find((st) => st.checks.includes(id)) ?? null;
    const story = owner && cites(owner) ? owner : stories.find(cites) ?? owner;
    const step = story ? cites(story) : null;
    return { id, check: row.check, status: row.status, flow: row.flow, file: story?.file ?? null, num: story?.num ?? null, step: step?.num ?? null, stepTitle: step?.title ?? null };
  });

  const decisions = readDecisions(kitDir).map((d) => ({ ...d, file: byFile.has(`${d.from}.html`) ? `${d.from}.html` : null }));

  return { kit, stories, checks, decisions };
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
function show(){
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
  const a=e.target.closest('a[data-jump]');
  if(a){jump=a.dataset.jump;if(location.hash===a.getAttribute('href')){e.preventDefault();show()}}
  if(e.target.closest('#sb-results a.mi')){input.value='';close()}
  else if(!e.target.closest('.sb-search,#sb-results'))close();
});
addEventListener('hashchange',show);
show();
})();`;

export function renderStorybook(index, { css, icons, runtime = "", client = CLIENT, builtAt = new Date() }) {
  const { kit, stories, checks, decisions } = index;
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

  const side = [
    `<label class="input sm sb-search">${icon("search")}<input id="sb-search" type="search" placeholder="Search" autocomplete="off" aria-label="Search stories or checks"><span class="kbd">/</span></label>`,
    `<div id="sb-results" class="menu sb-results" hidden></div>`,
    `<a class="nav on" href="#home" data-route="home">${icon("home")}Home</a>`,
    `<div class="sb-h">Kit</div>`,
    kit ? `<a class="nav" href="#kit" data-route="kit" data-file="kit.html">${icon("list")}${esc(kit.title)}<span class="grow"></span><span class="xs mute">v${esc(kit.version)}</span></a>` : `<div class="xs faint sb-none">No kit page</div>`,
    `<div class="sb-h">Stories</div>`,
    ...(stories.length
      ? stories.map((s) => `<a class="nav sb-story" href="#${route(s)}" data-route="${route(s)}" data-file="${esc(s.file)}"><span class="mono xs faint">${esc(s.num ?? "")}</span><span class="grow"><span>${esc(s.title)}</span><span class="row xs"><span class="mute">v${esc(s.version)}</span>${chip(s.status)}</span></span></a>`)
      : [`<div class="xs faint sb-none">None yet</div>`]),
    `<div class="sb-h">Registries</div>`,
    `<a class="nav" href="#checks" data-route="checks">${icon("check")}Checks<span class="grow"></span><span class="xs mute">${checks.length}</span></a>`,
    `<a class="nav" href="#decisions" data-route="decisions">${icon("info")}Decisions<span class="grow"></span><span class="xs mute">${decisions.length}</span></a>`,
  ].join("\n");

  const home = stories.length
    ? [
        `<div class="row"><b>Waiting for your approval</b><span class="chip warn">${waiting.length}</span></div>`,
        waiting.length
          ? `<div class="surface">${waiting.map((s) => `<a class="list-row" href="#${route(s)}"><span class="mono xs faint">${esc(s.num ?? "")}</span><span class="grow"><span>${esc(s.title)}</span><br><span class="xs mute">v${esc(s.version)} · ${esc(s.preset)} · ${s.screens} screens · ${s.checkCount} checks</span></span>${chip(s.status)}${icon("right")}</a>`).join("")}</div>`
          : `<p class="xs mute">Nothing waits for your approval.</p>`,
        `<b>All stories</b>`,
        `<table class="tbl"><tr><th>#</th><th>Story</th><th>Preset</th><th>Version</th><th class="num">Screens</th><th class="num">Checks</th><th>Status</th></tr>`,
        ...stories.map((s) => `<tr><td class="mono">${esc(s.num ?? "")}</td><td><a href="#${route(s)}">${esc(s.title)}</a></td><td>${esc(s.preset)}</td><td>v${esc(s.version)}</td><td class="num">${s.screens}</td><td class="num">${s.checkCount}</td><td>${chip(s.status)}</td></tr>`),
        `</table>`,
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
<div class="top"><span id="sb-num" class="mono xs faint"></span><h3 id="sb-title">${esc(kitName)} storybook</h3><span id="sb-meta" class="xs mute">${esc(summary)}</span><span id="sb-chips" class="row"></span><span class="grow"></span><span id="sb-pager" class="row" hidden><a id="sb-prev" class="ib" title="Previous story"><svg class="i"><use href="#i-arrow-left"/></svg></a><span id="sb-pos" class="xs mute"></span><a id="sb-next" class="ib" title="Next story"><svg class="i"><use href="#i-arrow-right"/></svg></a><a id="sb-own" class="ib" title="Open on its own" target="_blank"><svg class="i"><use href="#i-external"/></svg></a></span><span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span></div>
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
