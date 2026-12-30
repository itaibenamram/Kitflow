// Kitflow storybook. Turns the built pages and the registries into kit/index.html: one calm shell with one bar
// and one theme switch, a sidebar that folds to a rail, one search over stories, checks, decisions and rules, a home
// with numbers, filters and folding epics, checks and decisions grouped by the story they belong to, and the
// STYLE.md rules with the stories that bent them.
// Imported by build.mjs; copied from the plugin, don't edit.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readFollowing, stillFollowing } from "./decisions.mjs";
import { connections, connectionsHtml, openConflict, readLinks, mapHtml, statusWord } from "./map.mjs";
import { BUILT, frontmatter, issueList, noPrs, prList, prWords, meta, parseFlow, problemText, proofCounts, readBrief, readDecisions, readDesigner, readDesignReviews, readDeviations, readEpics, readHistory, readOwnPages, readProofs, readSections, readStyle, readTracker, registryProblems, SETTLED, sinceReview, storyState, text, unseen } from "./validate.mjs";
import { compareLook } from "./look.mjs";
import { codeLinks, ESTIMATE, kitUse, PAGE_PARTS, readKit } from "./parts.mjs";
import { readApproved, readParts } from "./screens.mjs";
import { KINDS, PAGE_SEARCH } from "./search.mjs";
import { loadModel, modelStories } from "./model.mjs";
import { dataViews, MODEL_CSS, PAGE_MODEL, pageData } from "./model-page.mjs";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// The Kitflow release these assets ship with, shown at the far right of the storybook's top bar (at the foot of the
// drawer on a phone) so an owner can tell which Kitflow a project's kit/ was built with. Bump it with the plugin manifests; a test holds them equal.
export const KITFLOW_VERSION = "0.44.1";

// The Kitflow mark (brand/icon-minimal.svg, trimmed to its shapes), inlined so the storybook stays one offline file.
// It is the browser tab's icon and sits before the version tag; the title stays the product's own.
const KITFLOW_MARK = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="t" x1="8%" y1="6%" x2="94%" y2="96%"><stop offset="0" stop-color="#191B24"/><stop offset="1" stop-color="#0D0E12"/></linearGradient><linearGradient id="p" x2="0" y2="1"><stop offset="0" stop-color="#B8A6FF"/><stop offset="1" stop-color="#6D69EF"/></linearGradient><linearGradient id="l" x1="12%" y1="8%" x2="90%" y2="95%"><stop offset="0" stop-color="#5A57D6"/><stop offset=".52" stop-color="#6D69EF"/><stop offset="1" stop-color="#FFB38A"/></linearGradient><linearGradient id="u" x1="90%" y1="5%" x2="10%" y2="95%"><stop offset="0" stop-color="#C8BAFF"/><stop offset=".48" stop-color="#9B92FF"/><stop offset="1" stop-color="#6D69EF"/></linearGradient></defs><rect x="12" y="12" width="488" height="488" rx="122" fill="url(#t)" stroke="#282934" stroke-width="2"/><rect x="112" y="108" width="72" height="296" rx="24" fill="url(#p)"/><path d="M232 235C258 226 288 236 306 256L394 372A20 20 0 0 1 378 404L342 404A28 28 0 0 1 320 393L226 269A22 22 0 0 1 226 243Z" fill="url(#l)"/><path d="M320 119A28 28 0 0 1 342 108L378 108A20 20 0 0 1 394 140L306 256C278 282 244 286 226 269A22 22 0 0 1 226 243Z" fill="url(#u)"/></svg>`)}`;
const kitflowTag = (id) => `<span${id ? ` id="${id}"` : ""} class="sb-kitflow" title="Built with Kitflow ${KITFLOW_VERSION}"><img src="${KITFLOW_MARK}" alt="" width="14" height="14">Kitflow ${KITFLOW_VERSION}</span>`;

// dates(slug) gives { created, changed } as YYYY-MM-DD; build.mjs reads them from git. The brief's created: wins.
// proof is the kit's proof setting; under off, checks keep their plain status and nothing about proof is shown.
// A flow in built may carry uses, the base screens it was drawn with, so a design review can tell it is out of date.
// styleCommit is the short sha of STYLE.md's last commit, when build.mjs could read it from git.
export function storyIndex(kitDir, built, { dates = () => ({}), facts, styleCommit = null } = {}) {
  const kitPage = built.find((p) => p.name === "kit.html");
  const flows = built.filter((p) => meta(p.raw, "type") === "flow").map((p) => ({ slug: p.name.replace(/^flow-|\.html$/g, ""), settled: SETTLED.includes(meta(p.raw, "status")), steps: parseFlow(p.raw).steps }));
  const kit = kitPage
    ? {
        title: text((kitPage.raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]).replace(/\s*·\s*v[\d.]+$/, "") || "Kit",
        version: meta(kitPage.raw, "version") ?? "",
        // Problems the kit page itself names (a game kit's capture: a tap target too small, a part under the notch).
        // The parts, where each is used, and what in the kit needs attention (parts.mjs).
        ...kitUse(kitPage.raw, flows, existsSync(join(kitDir, "kit.css")) ? readFileSync(join(kitDir, "kit.css"), "utf8") : "", { marked: readParts(kitDir).parts, locked: readApproved(kitDir), look: compareLook(kitDir), code: codeLinks(kitDir, readKit(kitPage.raw)) }),
        ...((needs) => (needs.length ? { needs } : {}))([...kitPage.raw.matchAll(/<li\b[^>]*\bdata-kit-need="([^"]*)"/g)].map((m) => text(m[1]))),
      }
    : null;
  const screens = built
    .filter(({ raw }) => meta(raw, "type") === "screen")
    .map(({ name, raw }) => {
      const slug = name.replace(/^screen-|\.html$/g, "");
      const title = text(raw.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]) || text(raw.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
      const version = meta(raw, "version");
      return { file: name, route: `screen-${slug}`, title: title || slug, ...(version ? { version } : {}) };
    });

  const record = readProofs(kitDir, facts ? { facts } : {});
  const { level, checks: checkRows, proofs } = record;
  const proofOn = level !== "off";
  const tracker = readTracker(kitDir);
  const issueUrl = tracker?.url ?? null;
  const epics = readEpics(kitDir);
  const sectionRows = readSections(kitDir);
  const designerOn = readDesigner(kitDir) !== "off";
  const stories = built
    .filter((p) => ["flow", "brief"].includes(meta(p.raw, "type")))
    .map(({ name, raw, uses }) => {
      const isBrief = meta(raw, "type") === "brief";
      const f = parseFlow(raw);
      const slug = name.replace(/^flow-/, "").replace(/\.html$/, "");
      const steps = f.steps.map((s) => ({ num: s.num, title: s.title, screens: s.screens, drawn: s.drawn.some((c) => /(?:^|\s)frame(?:\s|$)/.test(c)), placed: s.placed, checks: [...new Set(s.checks.map((c) => c.id))] }));
      const ids = [...new Set(steps.flatMap((s) => s.checks))];
      const brief = readBrief(kitDir, slug) ?? {};
      f.status ??= brief.status;
      f.version ??= brief.version;
      const git = dates(slug) ?? {};
      const epic = issueList(f.epic)[0] ?? null;
      const story = {
        slug,
        file: name,
        num: storyNumber(kitDir, slug, raw),
        title: f.title.replace(/^Flow\s*·\s*/, ""),
        short: String(brief.short ?? "").trim(),
        status: f.status ?? "",
        version: f.version ?? "",
        preset: f.preset ?? "",
        platform: String(brief.platform ?? "").trim(),
        epic,
        epicTitle: epic && epics.has(epic) ? epics.get(epic).title : null,
        epicUrl: epic && issueUrl && /^\d+$/.test(epic) ? issueUrl(epic) : null,
        section: sectionRows.has(String(brief.section ?? "").trim()) ? String(brief.section).trim() : null,
        icon: String(brief.icon ?? "").trim(),
        lines: isBrief ? briefLines(kitDir, slug) : [["Story", f.story], ...f.steps.map((s) => [`Step ${s.num}`, `${s.title}. ${s.text}`, s.num])].filter((l) => l[1]),
        issues: issueList(f.issues),
        created: DAY.test(String(brief.created ?? "")) ? String(brief.created) : DAY.test(git.created ?? "") ? git.created : null,
        changed: DAY.test(git.changed ?? "") ? git.changed : null,
        widths: [...new Set([...raw.matchAll(/data-width-set="([^"]+)"/g)].map((m) => m[1]))],
        screens: steps.length,
        checkCount: ids.length,
        checksDone: ids.filter((id) => checkRows.get(id)?.status === "done").length,
        open: f.open.filter((q) => !/^approve|^approved\.?$/i.test(q)).length,
        prs: prList(brief.prs),
        history: readHistory(kitDir, slug).map((h) => ({ version: h.version, status: h.status, why: h.why, file: `history/flow-${slug}.v${h.version}.html` })),
        steps,
        brief: isBrief,
      };
      if (designerOn && !isBrief) story.review = designReview(kitDir, slug, raw, uses, story.version);
      if (isBrief) {
        story.planned = { screens: Number(meta(raw, "screens")) || 0, checks: Number(meta(raw, "checks")) || 0 };
        story.open = Number(meta(raw, "open")) || 0;
      }
      if (proofOn && !isBrief) story.proof = proofCounts(ids, proofs);
      const now = storyState({ status: f.status, prs: brief.prs, ids, ...record });
      story.prWords = prWords(now, record.facts);
      story.noPr = !story.prs.length && !noPrs(brief.prs);
      // What is left, by what has to happen (work.mjs): a failed check to fix, a done one to prove, the rest to build.
      const failed = (id) => proofs.get(id)?.state === "failed";
      story.left = { fix: now.held.filter(failed), prove: now.held.filter((id) => !failed(id)), build: now.toBuild };
      story.openPrs = now.openPrs;
      story.asksPr = now.asksPr;
      // Every named pull request merged, with checks still to build: more is coming, or somebody forgot to say so.
      story.leftToBuild = now.merged.length && !now.openPrs.length && !unseen(record.facts) ? now.toBuild.length : 0;
      return story;
    })
    .sort((a, b) => (a.num ?? Infinity) - (b.num ?? Infinity) || a.file.localeCompare(b.file));

  const byFile = new Map(stories.map((s) => [s.file, s]));
  const checks = [...checkRows].map(([id, row]) => {
    const owner = byFile.get(`${row.flow}.html`) ?? null;
    const cites = (s) => s.steps.find((st) => st.checks.includes(id)) ?? null;
    const story = owner && cites(owner) ? owner : stories.find(cites) ?? owner;
    const step = story ? cites(story) : null;
    const p = proofs.get(id);
    const proof = proofOn ? { state: p.state, how: p.how ?? "", why: p.why, evidence: p.evidence.map((e) => ({ label: e.kind === "walk" && e.says ? `walk: ${e.says}` : e.label, kind: e.kind, ok: e.ok, why: e.why ?? "" })), verified: p.verified } : null;
    return { id, check: row.check, status: row.status, state: proofOn ? p.state : row.status, proof, flow: row.flow, file: story?.file ?? null, num: story?.num ?? null, step: step?.num ?? null, stepTitle: step?.title ?? null };
  });

  // Who follows each decision, who would change it and what replaced it (decisions.mjs).
  const following = readFollowing(kitDir);
  const decisions = readDecisions(kitDir).map((d) => ({ ...(({ by, now, replaces, followers, changers }) => ({ by, now, replaces, followers, changers }))(following.list.get(d.id)), ...d, ...splitDecision(d.decision), file: byFile.has(`${d.from}.html`) ? `${d.from}.html` : null }));

  // Chapters follow stories/epics.md; a story whose epic isn't there, or that has none, is "Not yet placed".
  const chapters = [...epics].map(([id, e]) => ({ id, title: e.title, purpose: e.purpose, url: issueUrl && /^\d+$/.test(id) ? issueUrl(id) : null, stories: stories.filter((s) => s.epic === id).map((s) => s.file) }));
  const unplaced = stories.filter((s) => !s.epic || !epics.has(s.epic)).map((s) => s.file);
  const sections = [...sectionRows].map(([id, x]) => ({ id, ...x, stories: stories.filter((s) => s.section === id).map((s) => s.file) }));
  for (const s of stories) s.sectionTitle = s.section ? sectionRows.get(s.section).title : null;
  for (const s of stories) s.issueLinks = s.issues.map((n) => ({ n, url: issueUrl ? issueUrl(n) : null }));

  // Connections: each story's links both ways, written once in the brief they start from (map.mjs).
  const { links } = readLinks(kitDir);
  const conn = connections(links, new Set(stories.map((s) => s.slug)));
  const names = new Map(stories.map((s) => [s.slug, s.short || s.title]));
  const checkStory = new Map(checks.filter((c) => c.file).map((c) => [c.id, c.file.replace(/^flow-|\.html$/g, "")]));
  for (const s of stories) {
    const c = conn.get(s.slug);
    s.conn = connectionsHtml(c, { names, checkStory });
    s.buildsOn = c.out.filter((l) => l.type === "depends_on").map((l) => l.slug);
    s.builtOnBy = c.in.filter((l) => l.type === "depends_on").map((l) => l.slug);
    s.conflicts = c.out.filter(openConflict).map((l) => ({ slug: l.slug, name: names.get(l.slug), why: l.why }));
  }

  const style = styleIndex(kitDir, stories, { commit: styleCommit });
  // The data model (model.mjs): null for a kit with no schema and no planned table, which then looks as it always did.
  const raws = new Map(built.map((p) => [p.name, p.raw]));
  const model = loadModel(kitDir, modelStories(kitDir, stories.map((s) => ({ ...s, tone: STRIP[s.status] ?? "" })), (s) => raws.get(s.file) ?? ""), { said: (id) => checkRows.get(id)?.check ?? decisions.find((d) => d.id === id)?.headline ?? "" });

  return { model, kit, stories, screens, ownPages: readOwnPages(kitDir).pages, checks, decisions, following, sections, chapters, unplaced, links, style, problems: registryProblems(kitDir), proof: level, mergesUnseen: unseen(record.facts) };
}

// What search reads of a story that is only a brief: its story sentence and each screen it plans.
function briefLines(kitDir, slug) {
  const body = readFileSync(join(kitDir, "stories", `${slug}.brief.md`), "utf8");
  const part = (h) => (body.split(new RegExp(`^## ${h}[^\\n]*$`, "m"))[1] ?? "").split(/^## /m)[0].trim();
  const plain = (t) => t.replace(/[*`]/g, "").replace(/\s*\((?:[A-Z]{1,3}\d+\.\d+(?:, )?)+\)/g, "").replace(/\s+/g, " ").trim();
  const planned = part("Screens").split(/\n(?=\d+\.\s)/).filter((l) => /^\d+\.\s/.test(l)).map((l) => [`Screen ${parseInt(l, 10)}, planned`, plain(l.replace(/^\d+\.\s+/, ""))]);
  return [["Story", plain(part("Story"))], ...planned].filter((l) => l[1]);
}

// A story's newest design review, read for the owner: what the Designer fixed, the rules it let the story bend and
// its questions, each an item of readDeviations. stale: the screens changed since, so the counts say nothing now.
function designReview(kitDir, slug, raw, uses = new Map(), version) {
  const last = readDesignReviews(kitDir, slug).at(-1);
  if (!last) return null;
  const stale = String(last.version) !== String(version) || !sinceReview(raw, uses, last.screens).same;
  return { version: last.version, date: last.date, style: last.style, fixed: readDeviations(last.fixed), deviations: readDeviations(last.deviations), forOwner: readDeviations(last.forOwner), stale };
}

// The Style page's data: STYLE.md's rules in the file's own groups, each with its sources, the stories a source
// names, and where a story's newest design review bent it; then the retired rules. null when the kit has no STYLE.md
// or the file holds no rule, so the storybook shows no Style entry at all.
function styleIndex(kitDir, stories, { commit }) {
  const style = readStyle(kitDir);
  if (!style || !(style.rules.length || style.retired.length)) return null;
  // A slug is lowercase words and dashes, so it goes into the pattern as it is.
  const named = (source) => stories.filter((s) => new RegExp(`(?<![\\w-])(?:flow[- ])?${s.slug}(?![\\w-])`, "i").test(source)).map((s) => s.slug);
  const bent = new Map();
  for (const s of stories) for (const d of s.review?.deviations ?? []) if (d.rule) bent.set(d.rule, [...(bent.get(d.rule) ?? []), { slug: s.slug, version: s.review.version, steps: d.steps, why: d.text }]);
  const rule = (r) => {
    const body = r.sources.reduce((t, src) => t.replace(`*(${src})*`, ""), r.text).replace(/\s+/g, " ").trim();
    return { id: r.id, n: r.n, title: r.title, text: body, sources: r.sources.map((src) => ({ text: src, stories: named(src) })), bent: bent.get(r.id) ?? [] };
  };
  const groups = [...new Set(style.rules.map((r) => r.group))].map((name) => ({ name, rules: style.rules.filter((r) => r.group === name).map(rule) }));
  return { file: relative(kitDir, style.file).replaceAll("\\", "/"), commit, count: style.rules.length, groups, retired: style.retired.map(rule) };
}

// A decision leads with its headline, its first sentence (or the part before ";"); the rest is the reasoning.
export function splitDecision(decision) {
  const clean = String(decision).replace(/\s*[,;]?\s*[([]?\s*\bsuperseded by D-\d+\b\s*[)\]]?/gi, "").trim();
  // A sentence ends at ". ", "! " or "? " before a capital, or at "; ". Never at ":", which is often a field name.
  const m = clean.match(/^((?:\S+\s+){2,}?\S*?(?:[.!?](?=\s+[A-Z"“])|;))\s+(\S[\s\S]*)$/);
  if (!m) return { headline: clean.replace(/\.$/, ""), why: "" };
  return { headline: m[1].replace(/[.;]$/, ""), why: m[2] };
}

const TONE = { approved: "ok", "in development": "acc", [BUILT]: "acc", shipped: "ok", "for approval": "warn", changed: "warn", reopened: "warn", partly: "warn", done: "ok" };
const STRIP = { approved: "ok", shipped: "ok", "in development": "acc", [BUILT]: "acc", "for approval": "warn", changed: "warn", reopened: "warn" };
const NEEDS_YOU = ["for approval", "changed", "reopened"];
const WHY = { "for approval": "waits for your approval", changed: "changed, waits for your approval", reopened: "reopened, waits for your approval" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CHECK_ORDER = ["not started", "partly", "done"];
const PROOF_ORDER = ["proven", "unproven", "failed", "partly", "not started"];

// How far a group of stories is: its share of each status, in the order the bar draws them, and the same in words.
const MIX = [["ok", "approved or shipped"], ["acc", "being built or to prove"], ["warn", "waits on you"], ["", "draft"]];
const SAY = [[["shipped"], "shipped"], [["approved"], "approved"], [["in development"], "being built"], [[BUILT], "to prove"], [NEEDS_YOU, "for you"], [["draft", ""], "draft"]];
const sayMix = (list) => SAY.map(([st, word]) => [list.filter((s) => st.includes(s.status)).length, word]).filter(([n]) => n).map((x) => x.join(" ")).join(", ");

// What the storybook's page and ask.mjs both know: every story, check, decision, rule, section and kit part.
export function storybookData(index) {
  const { kit, stories, screens = [], ownPages = [], checks, decisions, sections = [], style = null, proof = "off", model = null } = index;
  const say = (s) => (s.proof ? `${s.proof.proven} of ${s.proof.total} proven` : `${s.checksDone} of ${s.checkCount} checks done`);
  return {
    proof,
    kit: kit && { title: kit.title, version: kit.version, sections: kit.sections, ...(kit.linked ? { linked: kit.linked } : {}), loose: kit.loose, findings: kit.findings, reach: kit.reach, ...(kit.needs ? { needs: kit.needs } : {}) },
    screens,
    ...(ownPages.length ? { ownPages } : {}),
    stories: stories.map(({ steps: _steps, conn: _conn, issueLinks: _issueLinks, review: _review, prWords: _prWords, noPr: _noPr, leftToBuild: _toBuild, left: _left, openPrs: _open, asksPr: _asks, ...s }) => ({ ...s, say: say(s), tone: STRIP[s.status] ?? "", word: statusWord(s.status) })),
    checks: checks.map(({ proof: _proof, ...c }) => c),
    decisions: decisions.map(({ id, decision, headline, from, file, about }) => ({ id, decision, headline, from, file, ...(about.length ? { about } : {}) })),
    sections: sections.map((x) => ({ ...x, say: sayMix(stories.filter((s) => s.section === x.id)) })),
    parts: kit?.parts ?? [],
    // Not written into index.html: the page reads the same tables from data-model.js.
    ...(model && !model.empty ? { model, tables: tableList(pageData(model)) } : model ? { model } : {}),
    style: style ? { file: style.file, rules: style.groups.flatMap((g) => g.rules).map(({ id, title, text }) => ({ id, title, text })) } : null,
  };
}

// The tables as search reads them. The storybook's page makes the same list from data-model.js.
function tableList(data) {
  return Object.values(data.tables).map((t) => ({ name: t.name, plain: t.plain, about: t.about, area: data.areas[t.area].name, icon: data.areas[t.area].icon, columns: t.columns.map((c) => ({ name: c.name, label: c.label })) }));
}

const SHELL_CSS = `
html:has(body.sb), body.sb { height: 100%; }
body.sb { overflow: hidden; margin: 0; }
[hidden] { display: none !important; }
.sb a { text-decoration: none; }
.sb-app { --sb-w: min(var(--sb-side, 248px), 60vw); position: relative; display: grid; grid-template-columns: var(--sb-w) minmax(0, 1fr); height: 100vh; height: 100dvh; }
body.sb-folded .sb-app { grid-template-columns: 56px minmax(0, 1fr); }
/* The sidebar and its rail share one column that slides between its width (248px, or what the reader dragged it to) and 56px; one fades out as the other fades in. */
.sb-navcol { position: relative; min-width: 0; overflow: hidden; background: var(--sunk); border-right: 1px solid var(--line); }
.sb-side, .sb-rail { position: absolute; inset: 0 auto 0 0; overflow-y: auto; overflow-x: hidden; }
.sb-side { width: var(--sb-w); display: flex; flex-direction: column; gap: 1px; padding: 10px 8px; }
.sb-rail { width: 56px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 0; opacity: 0; visibility: hidden; }
/* The sidebar's edge, dragged to make it wider or narrower. It stands just outside, clear of the scrollbar. */
.sb-grip { position: absolute; z-index: 7; top: 0; bottom: 0; left: calc(var(--sb-w) - 1px); width: 9px; cursor: col-resize; touch-action: none; outline: none; }
.sb-grip::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--sel); opacity: 0; transition: opacity .12s ease; }
.sb-grip:hover::before, .sb-grip:focus-visible::before, body.sb-drag .sb-grip::before { opacity: 1; }
body.sb-folded .sb-grip { display: none; }
body.sb-drag { cursor: col-resize; user-select: none; -webkit-user-select: none; }
body.sb-drag.sb-anim .sb-app { transition: none; }
body.sb-drag iframe { pointer-events: none; }
body.sb-folded .sb-side { opacity: 0; visibility: hidden; }
body.sb-folded .sb-rail { opacity: 1; visibility: visible; }
body.sb-anim .sb-app { transition: grid-template-columns .22s cubic-bezier(.2, .8, .2, 1); }
body.sb-anim .sb-side, body.sb-anim .sb-rail { transition: opacity .16s ease, visibility 0s linear .16s; }
body.sb-anim.sb-folded .sb-rail, body.sb-anim:not(.sb-folded) .sb-side { transition: opacity .16s ease .06s, visibility 0s; }
@media (prefers-reduced-motion: reduce) { body.sb-anim .sb-app, body.sb-anim .sb-side, body.sb-anim .sb-rail { transition: none; } }
.sb-find { display: flex; align-items: center; gap: 8px; flex: none; height: var(--h-control); padding: 0 8px 0 10px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: var(--r); background: var(--panel); color: var(--faint); font: inherit; font-size: var(--fs-sm); text-align: left; cursor: pointer; }
.sb-find .kbd { margin-left: auto; }
.sb-srow { position: relative; display: flex; align-items: center; gap: 8px; flex: none; min-height: 30px; padding: 4px 8px 4px 12px; border-radius: var(--r-sm); color: var(--ink2); font-size: var(--fs-sm); white-space: nowrap; min-width: 0; }
.sb-srow::before { content: ""; position: absolute; left: 2px; top: 7px; bottom: 7px; width: 3px; border-radius: 2px; background: var(--line2); }
.sb-srow.link { padding-left: 8px; }
.sb-srow.link::before { content: none; }
.sb-srow > .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.sb-srow > .n { font-family: var(--mono); font-size: var(--fs-xs); color: var(--faint); }
.sb-srow:hover { background: var(--panel); color: var(--ink); }
.sb-srow.on { background: var(--selb); color: var(--sel); font-weight: 500; }
.sb-srow.s-ok::before { background: var(--ok); }
.sb-srow.s-warn::before { background: var(--warn); }
.sb-srow.s-acc::before { background: var(--acc); }
.sb-srow.s-bad::before { background: var(--bad); }
.sb-side-head { display: flex; align-items: center; gap: 6px; flex: none; width: 100%; padding: 12px 8px 4px; border: 0; background: none; font: inherit; font-size: var(--fs-xs); font-weight: 500; color: var(--mute); text-align: left; cursor: pointer; }
.sb-side-head .t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-side-head .n { margin-left: auto; font-family: var(--mono); color: var(--faint); }
.sb-sgroup-body { display: flex; flex-direction: column; gap: 1px; }
.sb-sgroup.shut > .sb-sgroup-body { display: none; }
.sb-side-head .i, .sb-fh .sb-chev, #sb-fold .i { transition: transform .15s ease; }
.shut > .sb-side-head .i, .shut > .sb-fh .sb-chev { transform: rotate(-90deg); }
.sb-side-foot { display: flex; flex-wrap: wrap; gap: 4px 10px; flex: none; margin-top: auto; padding: 10px 8px 2px; border-top: 1px solid var(--line); font-size: var(--fs-xs); color: var(--mute); }
.sb-side-foot span { display: inline-flex; align-items: center; gap: 5px; }
.sb-side-foot .sb-kitflow { display: none; flex-basis: 100%; }
.sb-none { padding: 4px 8px; font-size: var(--fs-xs); color: var(--faint); }
.sb-rail-btn { display: grid; place-items: center; flex: none; width: 40px; height: 32px; border: 0; border-radius: var(--r-sm); background: none; color: var(--mute); cursor: pointer; }
.sb-rail-btn:hover { background: var(--panel); color: var(--ink); }
.sb-rail-btn.on { background: var(--selb); color: var(--sel); }
.sb-rail-dots { display: grid; justify-items: center; gap: 2px; width: 100%; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--line); }
.sb-rail-dots a { display: grid; place-items: center; width: 40px; height: 20px; border-radius: var(--r-sm); }
.sb-rail-dots a:hover { background: var(--panel); }
.sb-rail-dots a.on { background: var(--selb); }
.sb-rail .dot { width: 8px; height: 8px; background: var(--line2); }
.sb-rail .dot.ok { background: var(--ok); } .sb-rail .dot.warn { background: var(--warn); } .sb-rail .dot.acc { background: var(--acc); }
.sb-strip { display: inline-block; flex: none; width: 3px; height: 12px; border-radius: 2px; background: var(--line2); }
.sb-strip.ok { background: var(--ok); } .sb-strip.warn { background: var(--warn); } .sb-strip.acc { background: var(--acc); } .sb-strip.bad { background: var(--bad); }

.sb-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
.sb-top { display: flex; align-items: center; gap: 10px; flex: none; min-width: 0; padding: 9px 16px; border-bottom: 1px solid var(--line); background: var(--panel); }
.sb-top h3 { margin: 0; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.sb-top .seg, .sb-top #sb-pager { flex: none; }
body.sb-folded #sb-fold .i { transform: rotate(180deg); }
.sb-crumb { color: var(--mute); font-size: var(--fs-sm); white-space: nowrap; }
.sb-state { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; }
#sb-meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
#sb-menu { display: none; }
#sb-pager .dis { opacity: .35; pointer-events: none; }
.sb-body { flex: 1; min-height: 0; overflow: auto; padding: 18px 20px 40px; }
.sb-body.framed { padding: 0; overflow: hidden; }
.sb-body > section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-content: start; max-width: 1180px; }
.sb-kitflow { display: inline-flex; align-items: center; gap: 5px; flex: none; font-family: var(--mono); font-size: var(--fs-xs); color: var(--faint); white-space: nowrap; }
.sb-top button.ib { border: 0; background: none; padding: 0; font: inherit; }
.sb-top button.ib:hover { background: var(--sunk); }
.sb-body.framed > [data-view="page"] { display: block; height: 100%; max-width: none; }
.sb-frames { position: relative; height: 100%; }
.sb-frames iframe { position: absolute; inset: 0; }
#sb-frame { display: block; width: 100%; height: 100%; border: 0; background: var(--bg); }
.sb-frames iframe.off { visibility: hidden; width: 100%; height: 100%; border: 0; }
.sb-stage { position: relative; flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
/* The kit inside the storybook (story 15): its sections under its row, the way back, and a part beside the page. */
.sb-ksecs { display: none; }
body.sb-kit .sb-ksecs { display: grid; gap: 1px; }
.sb-ksecs .sb-srow { padding-left: 33px; min-height: 26px; }
.sb-ksecs .sb-srow::before { content: none; }
.sb-back { display: inline-flex; align-items: center; gap: 5px; flex: none; max-width: 220px; height: 26px; padding: 0 9px 0 6px; border: 1px solid var(--line2); border-radius: var(--r); color: var(--ink2); font-size: var(--fs-sm); font-weight: 500; white-space: nowrap; }
.sb-back:hover { background: var(--sunk); color: var(--ink); }
.sb-back span { overflow: hidden; text-overflow: ellipsis; }
.sb-part { position: absolute; inset: 0 0 0 auto; z-index: 6; width: min(420px, 100%); display: flex; flex-direction: column; background: var(--panel); border-left: 1px solid var(--line2); box-shadow: var(--sh); outline: none; }
.sb-part-h { display: flex; align-items: center; gap: 8px; flex: none; padding: 9px 10px 9px 16px; border-bottom: 1px solid var(--line); }
.sb-part-h b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-part-h button { margin-left: auto; border: 0; background: none; padding: 0; font: inherit; }
.sb-part-b { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 12px; padding: 14px 16px; }
.sb-part-b p { margin: 0; font-size: var(--fs-sm); color: var(--ink2); }
.sb-live { padding: 14px; border: 1px solid var(--line); border-radius: var(--r); background: var(--bg); }
.sb-live iframe { display: block; width: 100%; height: 60px; border: 0; background: none; }
.sb-code p { margin: 4px 0 0; font-size: var(--fs-sm); color: var(--mute); overflow-wrap: anywhere; } .sb-code p b, .sb-code p span { font-family: var(--mono); font-size: var(--fs-xs); } .sb-code p b { margin-right: 4px; font-weight: 600; color: var(--ink); }
.sb-uses-t { display: flex; align-items: baseline; gap: 8px; } .sb-uses-t .xs { margin-left: auto; }
.sb-uses .h { padding: 8px 0 2px; font-size: var(--fs-xs); color: var(--mute); }
.sb-use { display: flex; align-items: center; gap: 8px; min-height: 30px; min-width: 0; font-size: var(--fs-sm); }
.sb-use > .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-use > .s { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; max-width: 60%; }
.sb-use .s a { display: grid; place-items: center; min-width: 26px; height: 26px; border-radius: var(--r-sm); background: var(--sunk); color: var(--acc); font-family: var(--mono); font-size: var(--fs-xs); }
.sb-use .s a:hover { background: var(--selb); }
.sb-reach { display: grid; grid-template-columns: minmax(0, 1fr); } .sb-reach + .sb-reach { margin-top: 12px; }
.sb-reach summary { padding: 6px 0; font-size: var(--fs-sm); color: var(--acc); cursor: pointer; }
.sb-part-f { display: flex; align-items: center; gap: 8px; flex: none; padding: 9px 16px; border-top: 1px solid var(--line); background: var(--sunk); font-size: var(--fs-xs); color: var(--mute); }
.sb-part-f span:last-child { margin-left: auto; }
.sb-scrim { display: none; }

.sb-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.sb-kpi { display: grid; gap: 2px; min-width: 0; padding: 10px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-lg); }
.sb-kpi .k { font-size: var(--fs-xs); color: var(--mute); }
.sb-kpi .v { font-size: 22px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.sb-kpi .v small { font-size: var(--fs-sm); font-weight: 400; letter-spacing: 0; color: var(--mute); }
.sb-kpi.warn .v { color: var(--warn); }
.sb-box { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-lg); overflow: hidden; }
.sb-box-h { display: flex; align-items: center; gap: 8px; padding: 8px 14px; font-size: var(--fs-xs); color: var(--mute); }
.sb-box-h b { color: var(--ink); font-size: var(--fs-sm); }
.sb-need { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 9px 14px; border-top: 1px solid var(--line); color: var(--ink2); }
.sb-need:hover { background: var(--sunk); }
.sb-need .sb-strip { height: 16px; }
.sb-nm { font-weight: 500; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.sb-why { font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.sb-need > .sb-nm { flex-shrink: 0; max-width: 60%; }
.sb-need .btn { flex: none; margin-left: auto; height: 26px; }
.sb-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.sb-fchip { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: 99px; border: 1px solid var(--line2); background: none; color: var(--ink2); font: inherit; font-size: var(--fs-xs); font-weight: 500; white-space: nowrap; cursor: pointer; }
.sb-fchip:hover { background: var(--panel); }
.sb-fchip.on { background: var(--selb); border-color: color-mix(in srgb, var(--sel) 35%, transparent); color: var(--sel); }
.sb-fchip .n { font-family: var(--mono); color: var(--faint); }
.sb-bar .lbl { font-size: var(--fs-xs); color: var(--mute); margin-left: auto; }
.sb-bar .seg button { font-size: var(--fs-xs); }
.sb-bar .input { width: 240px; max-width: 100%; height: 28px; margin-left: auto; }
.sb-bar .input input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: inherit; color: inherit; padding: 0; }
.sb-fold { background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-lg); overflow: hidden; }
.sb-fh { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 9px 14px; background: var(--sunk); font-weight: 600; cursor: pointer; user-select: none; }
.sb-fh > b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.sb-fh .sb-chev { color: var(--mute); flex: none; }
.sb-fh a { color: var(--mute); font-family: var(--mono); font-size: var(--fs-xs); font-weight: 400; }
.sb-fh .sb-meta { margin-left: auto; font-weight: 400; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.sb-fold.shut > .sb-fh { background: var(--panel); }
.sb-fold.shut > :not(.sb-fh) { display: none; }
.sb-fold-body > p { margin: 0; padding: 10px 14px; border-top: 1px solid var(--line); font-size: var(--fs-xs); color: var(--mute); }
.sb-sline { display: grid; grid-template-columns: 3px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 9px 14px; border-top: 1px solid var(--line); color: var(--ink2); }
.sb-sline:hover { background: var(--sunk); }
.sb-sline > .sb-strip { height: 100%; min-height: 30px; }
.sb-sl { display: grid; gap: 2px; min-width: 0; }
.sb-fx { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: var(--fs-xs); color: var(--mute); }
.sb-dt { display: grid; text-align: right; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; font-variant-numeric: tabular-nums; }
.sb-reg { width: 100%; border-collapse: collapse; font-size: var(--fs-sm); background: var(--panel); }
.sb-reg th { padding: 8px 12px; border-bottom: 1px solid var(--line); text-align: left; font-weight: 500; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; }
.sb-reg td { padding: 9px 12px; border-bottom: 1px solid var(--line); color: var(--ink2); vertical-align: top; }
.sb-reg tr:last-child td { border-bottom: 0; }
.sb-reg .fit { width: 1%; white-space: nowrap; }
.sb-reg .id { font-family: var(--mono); font-size: var(--fs-xs); color: var(--mute); padding-top: 11px; }
.sb-reg .where a, .sb-reg .where span { display: inline-block; max-width: 260px; overflow: hidden; text-overflow: ellipsis; vertical-align: top; }
.sb-reg .where a { color: var(--acc); }
.sb-warnbox { display: flex; gap: 10px; padding: 10px 14px; border-radius: var(--r-lg); background: var(--warnb); color: var(--ink2); font-size: var(--fs-sm); }
.sb-warnbox .i { color: var(--warn); flex: none; margin-top: 2px; }
.sb-warnbox b { color: var(--ink); }
.sb-warnbox p { margin: 2px 0 0; font-size: var(--fs-xs); }
.sb-dec { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 3px 12px; padding: 10px 14px; border-top: 1px solid var(--line); }
.sb-dec .id { min-width: 4ch; font-family: var(--mono); font-size: var(--fs-xs); color: var(--faint); padding-top: 2px; }
.sb-dec .hl { font-weight: 600; color: var(--ink); }
.sb-dec .why, .sb-dec .by { grid-column: 2; font-size: var(--fs-sm); color: var(--ink2); }
.sb-dec .by { font-size: var(--fs-xs); color: var(--mute); }
.sb-dec .of { grid-column: 2 / -1; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--fs-xs); color: var(--mute); }
.sb-dec .of a { color: var(--acc); }
.sb-dec .dt { font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; font-variant-numeric: tabular-nums; }
.sb-dec.old .hl { color: var(--mute); text-decoration: line-through; text-decoration-color: var(--line2); }
.sb-flash { outline: 2px solid var(--sel); outline-offset: -2px; }
.sb-groups[data-sby]:not([hidden]) { display: grid; gap: 14px; }
.sb-bar .sb-sq { margin-left: 0; flex: 1; width: auto; max-width: 360px; }
.sb-rule .why, .sb-rule .by, .sb-rule .sb-bents { grid-column: 2 / -1; }
.sb-rule .by a { color: var(--acc); }
.sb-rule.bent { cursor: pointer; }
.sb-rule .dt .chip { cursor: pointer; font: inherit; font-size: var(--fs-xs); }
.sb-bents:not([hidden]) { display: grid; gap: 3px; padding-top: 4px; }
.sb-bents .by { color: var(--ink2); }
.sb-proof { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--sunk); color: var(--ink2); font: inherit; font-size: var(--fs-xs); font-weight: 500; white-space: nowrap; cursor: pointer; }
.sb-how { margin-left: 8px; font-size: var(--fs-xs); color: var(--mute); }
.sb-proof.proven { background: var(--okb); color: var(--ok); border-color: color-mix(in srgb, var(--ok) 28%, transparent); }
.sb-proof.failed { background: var(--badb); color: var(--bad); border-color: color-mix(in srgb, var(--bad) 28%, transparent); }
.sb-proof[aria-expanded="true"] { box-shadow: 0 0 0 2px var(--selb); }
.sb-ev { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 6px; font-size: var(--fs-xs); color: var(--mute); }
.sb-ev[hidden] { display: none; }
.sb-evid { display: inline-flex; align-items: center; gap: 4px; font-family: var(--mono); color: var(--acc); }
.sb-evid.no { color: var(--faint); text-decoration: line-through; }
.sb-evwhy { flex-basis: 100%; color: var(--ink2); }
.sb-roll > summary { list-style: none; cursor: pointer; }
.sb-roll > summary::-webkit-details-marker { display: none; }
.sb-rollchev { flex: none; margin-left: auto; color: var(--mute); transition: transform .15s ease; }
.sb-roll[open] > summary .sb-rollchev { transform: rotate(180deg); }
.sb-roll > a.sb-need { padding-left: 28px; }

/* Sections (story 14): an icon and a bar of how far the stories are, never a color of their own. */
.sb-srow.ic { padding-left: 14px; }
.sb-srow.ic > .i { flex: none; color: var(--faint); } .sb-srow.ic.on > .i { color: var(--sel); }
.sb-mix { display: inline-flex; flex: none; gap: 1px; width: 26px; height: 4px; }
.sb-mix i { min-width: 3px; border-radius: 2px; background: var(--line2); }
.sb-mix .ok { background: var(--ok); } .sb-mix .acc { background: var(--acc); } .sb-mix .warn { background: var(--warn); }
.sb-side-head .sb-mix { margin-left: auto; } .sb-side-head .sb-mix + .n { margin-left: 2px; min-width: 16px; text-align: right; }
.sb-secs .sb-fh .sb-meta { flex: 1; margin-left: 0; }
.sb-say { display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: center; gap: 10px; flex: none; min-width: 320px; font-weight: 400; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; }
.sb-say .sb-mix { width: 72px; height: 6px; }
.sb-by:not([hidden]) { display: grid; gap: 14px; }
.sb-pick { display: inline-flex; align-items: center; gap: 6px; } .sb-pick .lbl { margin-left: 0; } .sb-pick:first-of-type { margin-left: auto; }
.sb-name { display: contents; }
a.sb-crumb[href]:hover { color: var(--ink); text-decoration: underline; }

.sb-pal-wrap { position: fixed; inset: 0; z-index: 50; display: flex; justify-content: center; align-items: flex-start; padding: 12vh 16px 16px; background: color-mix(in srgb, var(--ink) 28%, transparent); }
.sb-pal { width: min(680px, 100%); max-height: 100%; display: flex; flex-direction: column; background: var(--panel); border: 1px solid var(--line2); border-radius: var(--r-lg); box-shadow: var(--sh); overflow: hidden; }
.sb-q { display: flex; align-items: center; gap: 10px; flex: none; padding: 12px 14px; border-bottom: 1px solid var(--line); font-size: 15px; color: var(--mute); }
.sb-q input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: inherit; color: var(--ink); padding: 0; }
.sb-hits { overflow: auto; min-height: 0; }
.sb-grp { padding: 8px 8px 4px; }
.sb-grp > .h { padding: 2px 8px 4px; font-size: var(--fs-xs); color: var(--mute); }
.sb-hit { align-items: center; min-width: 0; padding: 7px 8px; border-radius: var(--r-sm); color: var(--ink2); font-size: var(--fs-sm); cursor: pointer; }
.sb-hit .t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-hit .id { flex: none; font-family: var(--mono); font-size: var(--fs-xs); color: var(--faint); }
.sb-hit .w { flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-xs); color: var(--mute); }
.sb-hit.hi { background: var(--selb); color: var(--ink); }
.sb-hit { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 1px 10px; }
.sb-hit .t b { font-weight: 500; color: var(--ink); }
.sb-hit .w { max-width: 190px; }
.sb-hit .snip { grid-column: 2 / -1; font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sb-hit .snip em { font-style: normal; color: var(--ink2); }
.sb-scope { display: flex; flex-wrap: wrap; gap: 6px; flex: none; padding: 8px 12px; border-bottom: 1px solid var(--line); }
.sb-more { margin: 2px 8px 6px; }
.sb-hits .sb-none { display: grid; justify-items: start; gap: 8px; }
.sb-q .btn { display: none; }
.sb-hit mark { background: none; color: var(--acc); font-weight: 600; }
.sb-hits .sb-none { padding: 14px 16px; }
.sb-ft { display: flex; gap: 14px; flex: none; padding: 8px 14px; border-top: 1px solid var(--line); background: var(--sunk); font-size: var(--fs-xs); color: var(--mute); }

/* Map (story 6): lanes of cards on desktop, a timeline per epic on a phone. Kit reference: kit.css, Map. */
.sb-map-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 10px; }
.sb-msel { position: relative; width: auto; padding-right: 7px; }
.sb-msel select { appearance: none; width: auto; min-width: 0; height: auto; min-height: 0; margin: 0; border: 0; border-radius: 0; box-shadow: none; background: none; color: inherit; font: inherit; padding: 0 2px 0 0; cursor: pointer; outline: none; }
.sb-msel:focus-within { box-shadow: 0 0 0 3px var(--selb); }
.sb-map-find { display: inline-flex; align-items: center; gap: 8px; width: 260px; max-width: 100%; height: 30px; padding: 0 8px 0 10px; border: 1px solid var(--line2); border-radius: var(--r); background: var(--panel); color: var(--faint); font: inherit; font-size: var(--fs-sm); cursor: pointer; }
.sb-map-find .kbd { margin-left: auto; }
.sb-map-key { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-bottom: 14px; font-size: var(--fs-xs); color: var(--mute); }
.sb-map-key i { display: inline-block; width: 18px; height: 2px; margin-right: 6px; vertical-align: 3px; background: var(--ink2); }
.sb-map-key i.from { background: var(--acc); }
.sb-map { position: relative; display: grid; gap: 14px; padding-bottom: 120px; }
.sb-lane { display: grid; gap: 8px; }
.sb-lane > h4 { margin: 0; font-size: var(--fs-sm); font-weight: 600; color: var(--ink2); }
.sb-lane > h4 .n { margin-left: 6px; font-family: var(--mono); font-weight: 400; color: var(--faint); }
.sb-mcards { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 18px 2.4%; }
.sb-mcard { position: relative; display: grid; align-content: start; gap: 2px; height: 62px; padding: 6px 9px 6px 12px; border: 1px solid var(--line); border-radius: var(--r); background: var(--panel); color: var(--ink); font-size: 12.5px; line-height: 1.3; overflow: hidden; text-decoration: none; transition: opacity .15s; }
.sb-mcard::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--line2); }
.sb-mcard.s-ok::before { background: var(--ok); } .sb-mcard.s-acc::before { background: var(--acc); } .sb-mcard.s-warn::before { background: var(--warn); }
.sb-mcard > .t { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sb-mcard > .by { font-size: var(--fs-xs); color: var(--mute); white-space: nowrap; }
.sb-mcard:hover { border-color: var(--line2); }
.sb-mcard.on { border-color: var(--sel); box-shadow: 0 0 0 1px var(--sel); }
.sb-mcard.on-to { border-color: var(--ink2); }
.sb-mcard.on-from { border-color: var(--acc); }
.sb-map.picked .sb-mcard:not(.on, .on-to, .on-from), .sb-mcard.fade { opacity: .35; }
.sb-map-lines { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.sb-map-lines path { fill: none; stroke-width: 1.5; }
.sb-map-lines .to { stroke: var(--ink2); } .sb-map-lines .from { stroke: var(--acc); }
@media (prefers-reduced-motion: reduce) { .sb-mcard { transition: none; } }
.sb-map-panel { position: fixed; right: 24px; bottom: 20px; z-index: 5; width: 340px; display: grid; gap: 6px; padding: 14px 16px; background: var(--panel); border: 1px solid var(--line2); border-radius: var(--r-lg); box-shadow: var(--sh); }
.sb-map-panel b { font-size: var(--fs); }
.sb-map-panel .sb-strip { margin-right: 7px; vertical-align: -2px; }
.sb-map-panel .btn { justify-self: start; margin-top: 4px; }
.sb-map-phone, .sb-topfind, .sb-map-panel[hidden], .sb-tl[hidden] { display: none; }
.sb-tl-epics { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.sb-tl-epics .sb-fchip { height: 34px; padding: 0 12px; position: relative; }
.sb-tl-epics .sb-fchip::after { content: ""; position: absolute; inset: -5px 0; }
.sb-tl { position: relative; display: grid; gap: 8px; padding-left: 20px; }
.sb-tl::before { content: ""; position: absolute; left: 5px; top: 8px; bottom: 8px; width: 2px; background: var(--line); }
.sb-tl-item { position: relative; display: grid; border: 1px solid var(--line); border-radius: var(--r); background: var(--panel); }
.sb-tl-item::before { content: ""; position: absolute; left: -19px; top: 15px; width: 10px; height: 10px; border-radius: 50%; background: var(--line2); box-shadow: 0 0 0 3px var(--bg); }
.sb-tl-item.s-ok::before { background: var(--ok); } .sb-tl-item.s-acc::before { background: var(--acc); } .sb-tl-item.s-warn::before { background: var(--warn); }
.sb-tl-head { display: grid; gap: 2px; min-height: 44px; padding: 9px 12px; color: var(--ink); text-decoration: none; }
.sb-tl-head > .t { font-weight: 500; }
.sb-tl-head > .by { font-size: var(--fs-xs); color: var(--mute); }
.sb-tl-links { display: none; padding: 0 12px 12px; }
.sb-tl-item.open { border-color: var(--sel); box-shadow: 0 0 0 1px var(--sel); }
.sb-tl-item.open .sb-tl-head > .t { font-weight: 600; }
.sb-tl-item.open .sb-tl-links { display: grid; }
.sb-tl-grp { display: grid; }
.sb-tl-grp > .h { margin-top: 4px; padding-bottom: 4px; font-size: var(--fs-xs); color: var(--mute); }
.sb-tl-row { display: flex; align-items: center; gap: 8px; min-height: 44px; border: 0; border-top: 1px solid var(--line); background: none; padding: 0; color: var(--ink); font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
.sb-tl-row > .t { flex: 1; min-width: 0; }
.sb-tl-row > .xs { color: var(--mute); white-space: nowrap; }
.sb-tl-more > .t { color: var(--mute); }
.sb-tl-grp:not(.more) .sb-x3, .sb-tl-grp.more .sb-tl-more { display: none; }
.sb-tl-links > .btn { justify-self: start; margin-top: 8px; min-height: 44px; }

@media (max-width: 720px) {
  .sb-app, body.sb-folded .sb-app { grid-template-columns: minmax(0, 1fr); }
  .sb-navcol { display: contents; }
  .sb-grip { display: none; }
  .sb-side, body.sb-folded .sb-side { display: none; position: fixed; inset: 0 auto 0 0; width: min(300px, 86vw); z-index: 40; box-shadow: var(--sh); background: var(--sunk); opacity: 1; visibility: visible; }
  body.sb-nav .sb-side { display: flex; }
  body.sb-nav .sb-scrim { display: block; position: fixed; inset: 0; z-index: 39; background: color-mix(in srgb, var(--ink) 22%, transparent); }
  .sb-rail, body.sb-folded .sb-rail { display: none; }
  #sb-menu { display: inline-grid; }
  #sb-fold, #sb-width, .sb-crumb, #sb-meta, #sb-pos, #sb-kitflow, #sb-state { display: none; }
  .sb-side-foot .sb-kitflow { display: flex; }
  .sb-srow, .sb-side-head { min-height: 44px; }
  .sb-top { flex-wrap: wrap; gap: 6px 8px; padding: 8px 12px; }
  .sb-top h3 { flex: 1; }
  .sb-body { padding: 14px 12px 32px; }
  .sb-kpis { grid-template-columns: 1fr 1fr; }
  .sb-purpose { display: none; }
  .sb-need { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 1px 10px; min-height: 44px; }
  .sb-need > * { grid-column: 2; }
  .sb-need > .sb-strip { grid-column: 1; grid-row: 1 / 3; }
  .sb-need > .sb-why:only-child { grid-column: 1 / -1; }
  .sb-need > .sb-rollchev { grid-column: 3; grid-row: 1 / 3; }
  .sb-need > .sb-nm { max-width: none; }
  .sb-need > .sb-nm, .sb-need > .sb-why { white-space: normal; }
  .sb-need > .chip, .sb-need > .btn { display: none; }
  .sb-need > .btn[data-play] { display: inline-flex; grid-column: 3; grid-row: 1 / 3; align-self: center; height: 44px; }
  .sb-bar .sb-sq { flex: 1 1 100%; max-width: none; height: 36px; }
  [data-view="style"] .sb-fh { min-height: 44px; }
  .sb-sline { grid-template-columns: 3px minmax(0, 1fr); }
  .sb-sline > .sb-dt { grid-column: 2; display: flex; gap: 10px; text-align: left; }
  .sb-bar .lbl, .sb-bar .input { margin-left: 0; }
  .sb-bar .input { width: 100%; }
  .sb-reg thead { display: none; }
  .sb-reg, .sb-reg tbody { display: block; }
  .sb-reg tr { display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: center; gap: 4px 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  .sb-reg tr:last-child { border-bottom: 0; }
  .sb-reg td { display: block; padding: 0; border: 0; }
  .sb-reg .fit { width: auto; }
  .sb-reg td.id { grid-area: 1 / 1; padding: 0; }
  .sb-reg td.st { grid-area: 1 / 2; }
  .sb-reg td.where { grid-area: 1 / 3; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-xs); }
  .sb-reg .where a, .sb-reg .where span { max-width: 100%; }
  .sb-reg td.txt { grid-area: 2 / 1 / 3 / 4; }
  .sb-dec { grid-template-columns: auto minmax(0, 1fr); }
  .sb-dec .dt { grid-column: 2; }
  .sb-dec .of { row-gap: 0; }
  .sb-dec .of a { line-height: 32px; padding: 6px 0; }
  .sb-name { display: grid; flex: 1 1 190px; min-width: 0; }
  .sb-name h3 { min-width: 0; }
  a.sb-crumb[href] { display: block; justify-self: start; max-width: 100%; overflow: hidden; text-overflow: ellipsis; position: relative; }
  a.sb-crumb[href]::after { content: ""; position: absolute; inset: -14px 0 -4px; }
  .sb-secs .sb-fh { flex-wrap: wrap; } .sb-secs .sb-fh .sb-meta { text-align: right; } .sb-say { width: 100%; min-width: 0; padding-left: 46px; white-space: normal; }
  .sb-pick:first-of-type { margin-left: 0; }
  .sb-pick .seg button { min-height: 40px; }
  .sb-pal-wrap { padding: 8px; }
  .sb-hits .sb-hit { min-height: 44px; }
  .sb-hit .snip { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .sb-hit .w { max-width: 120px; }
  .sb-scope .sb-fchip, .sb-more, .sb-hits .sb-none .btn { height: 40px; padding: 0 12px; }
  .sb-q .btn { display: inline-flex; min-height: 40px; } .sb-q .kbd, .sb-ft { display: none; }
  .sb-ksecs .sb-srow { min-height: 44px; }
  .sb-back { height: 44px; max-width: 45%; border: 0; padding: 0 4px 0 0; color: var(--acc); } .sb-back:hover { background: none; color: var(--acc); }
  .sb-part { position: fixed; inset: 0; z-index: 40; width: auto; border: 0; }
  .sb-part-h button { width: 44px; height: 44px; }
  .sb-use { min-height: 44px; } .sb-reach summary { min-height: 44px; box-sizing: border-box; padding-top: 12px; } .sb-use .s a { min-width: 44px; height: 40px; }
  .sb-part-f .btn { height: 44px; } .sb-part-f .esc, .sb-part-f:not(:has(.btn)) { display: none; }
  .sb-map-desk { display: none; }
  .sb-map-phone { display: block; }
  .sb-topfind { display: inline-grid; }
}
`;

const CLIENT = `(()=>{
${"/*search*/"}
const D=JSON.parse(document.getElementById('sb-data').textContent),KD=window.KIT_DATA||null;
if(KD)D.tables=tableList(KD);
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const load=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const body=document.querySelector('.sb-body'),menu=$('sb-menu'),pal=$('sb-pal'),q=$('sb-q'),hits=$('sb-hits');
const views=[...document.querySelectorAll('[data-view]')],navs=[...document.querySelectorAll('[data-route]')];
const strip=t=>'<span class="sb-strip '+esc(t||'')+'"></span>';
const nameOf=s=>s.short||s.title;
const SCHEMES=['light dark','light','dark'];
let frame=$('sb-frame'),scheme='light dark',route='home',jump=null,stepJump=null,playJump=false,decJump=null,ruleJump=null,scope='',width=null,lastFocus=null;
try{scheme=localStorage.getItem('kit-scheme')||'light dark'}catch{}
const post=(el,m)=>{try{el.contentWindow.postMessage(m,'*')}catch{}},toFrame=m=>post(frame,m);
// The last three pages stay loaded, so going back to one shows it as it was: its place, its opened rows.
const frames=[{el:frame,file:'',used:0}];
let used=0;
const ready=f=>f.el.addEventListener('load',()=>{if(!f.file)return;post(f.el,{kitScheme:scheme});if(here.part&&tableOf(here.part))post(f.el,{kitShown:tableOf(here.part).name});if(width)post(f.el,{kitWidth:width});if(f.y)post(f.el,{kitY:f.y});f.y=0});
ready(frames[0]);
const curFile=()=>frames.find(f=>f.el===frame).file;
function openFile(file,hash,y){
  let f=frames.find(x=>x.file===file);
  const fresh=!f;
  if(!f)f=frames.find(x=>!x.file);
  if(!f&&frames.length<3){const el=document.createElement('iframe');el.title='Story';f={el,file:'',used:0};ready(f);frames.push(f);frame.parentNode.append(el)}
  if(!f)f=frames.filter(x=>x.el!==frame).sort((a,b)=>a.used-b.used)[0];
  f.used=++used;
  if(f.el!==frame){frame.removeAttribute('id');frame.classList.add('off');frame=f.el;frame.classList.remove('off');frame.id='sb-frame'}
  if(!fresh)return false;
  f.file=file;f.y=y||0;
  const u=new URL(file,location.href);u.search='?sb&scheme='+encodeURIComponent(scheme);u.hash=hash;frame.contentWindow.location.replace(u.href);
  return true;
}
document.querySelectorAll('.sb-top [data-scheme]').forEach(b=>b.addEventListener('click',()=>{if(SCHEMES.includes(b.dataset.scheme)){scheme=b.dataset.scheme;frames.forEach(f=>post(f.el,{kitScheme:scheme}));if(live)post(live,{kitScheme:scheme})}}));

// Where the reader is, and the way back. here is the page shown now; each entry of the browser's history keeps its
// number (n) and where it came from, and places keeps how far down each one was read.
const PAGES=['kit','map','data','checks','decisions','style'];
const places=new Map();
let here={n:0,hash:'#home',r:'home',slug:'',from:null,framed:false},seq=Date.now(),goingBack=null,again=false,fromPart=null,live=null,lens=0;
const trim=(f,d)=>f&&d?{...f,from:trim(f.from,d-1)}:null;
body.addEventListener('scroll',()=>{if(!here.framed)places.set(here.n,body.scrollTop)},{passive:true});
function wayBack(){const b=$('sb-back'),f=here.from;b.hidden=!f;if(f){b.href=f.hash;b.lastElementChild.textContent=f.name;b.title='Back to '+f.name}}

// A part of the kit beside the page: #<page>~<part>, or ~.<class> for one the kit doesn't explain.
const panel=$('sb-part');
const tableOf=id=>KD&&id.startsWith('t:')&&KD.tables[id.slice(2)]?KD.tables[id.slice(2)]:null;
const partOf=id=>tableOf(id)?{id,name:tableOf(id).plain}:D.parts.find(p=>p.id===id)||(id[0]==='.'&&D.kit?(l=>l&&{id,name:l.cls,key:'',cls:l.cls,uses:l.uses})(D.kit.loose.find(l=>'.'+l.cls===id)):null);
// A table of the data model in the same panel: #<page>~t:<table>. A name pressed inside it opens in its place, and one
// press back, or the browser's, returns to the one before.
let trail=[],tab='why';
function drawTable(top){const b=panel.querySelector('.kd-pb'),y=b&&!top?b.scrollTop:0,n=trail[trail.length-1],f=panel.contains(document.activeElement)&&document.activeElement,k=f&&(f.dataset.kdTab?'[data-kd-tab="'+f.dataset.kdTab+'"]':f.dataset.kdMode?'[data-kd-mode="'+f.dataset.kdMode+'"]':'');
  const same=panel.dataset.open===n;panel.dataset.open=n;
  panel.innerHTML=kdPanel(KD,n,{tab,tech:wire.tech(),back:trail[trail.length-2],slug:here.slug});
  if(same&&y)panel.querySelector('.kd-pb').scrollTop=y;
  const to=k&&panel.querySelector(k);if(to)to.focus({preventScroll:true});else if(f)panel.focus({preventScroll:true})}
const openTable=(name,el)=>{if(!KD||!KD.tables[name])return;if(panel.hidden){tab='why';trail=[]}if(el&&el.dataset&&el.dataset.field)tab='cols';location.hash=here.hash+'~t:'+encodeURIComponent(name)};
const wire=kdWire({open:openTable,onMode:v=>{frames.forEach(f=>post(f.el,{kitMode:v}));if(here.part&&tableOf(here.part))drawTable()},onTab:t=>{tab=t;drawTable(true)},onBack:()=>history.back()});
function showPart(id){
  const p=id&&partOf(id),table=p&&tableOf(id);
  wire.mark(table?table.name:'');frames.forEach(f=>post(f.el,{kitShown:table?table.name:''}));
  here.part=p?id:'';
  if(!p){panel.hidden=true;panel.innerHTML='';live=null;trail=[];return}
  panel.className=table?'sb-part kd-panel kd-c'+KD.areas[table.area].color:'sb-part';
  panel.setAttribute('aria-label',table?'Table':'Kit part');
  if(table){
    live=null;
    // The way here is kept with the browser's own history, so its back and the panel's always agree.
    const st=history.state||{};
    if(st.trail&&st.trail[st.trail.length-1]===table.name)trail=st.trail;
    else{if(trail[trail.length-1]!==table.name)trail=trail.concat(table.name);history.replaceState({...st,trail},'')}
    drawTable();
    if(panel.hidden){panel.hidden=false;panel.focus({preventScroll:true})}
    return;
  }
  const n=useCount(p.uses),steps=u=>u.steps.map(x=>'<a href="#flow-'+esc(u.story.slug)+'" data-step="'+esc(x)+'" data-from-part title="Open step '+esc(x)+'">'+esc(x)+'</a>').join('');
  const row=u=>'<div class="sb-use">'+strip(u.story.tone)+'<span class="t" title="'+esc(u.story.title)+'">'+esc(nameOf(u.story))+'</span><span class="s">'+steps(u)+'</span></div>';
  const guess='<span class="xs mute" title="'+D.estimate+'">estimate</span>';
  // A part placed by name says what a change to it does to each story; the others only list who draws them.
  const reach=g=>{const rows=g.uses.map(([slug,steps])=>({story:D.stories.find(s=>s.slug===slug),steps})).filter(u=>u.story).map(row),few=rows.length>4?3:rows.length;
    return '<div class="sb-reach"><div class="sb-uses-t"><b>'+esc(g.title)+'</b>'+(g.estimate?guess:'')+'</div>'+(g.note?'<p class="xs mute">'+esc(g.note)+'</p>':'')+'<div class="sb-uses">'+rows.slice(0,few).join('')+(rows.length>few?'<details><summary>Show '+(rows.length-few)+' more</summary>'+rows.slice(few).join('')+'</details>':'')+'</div></div>'};
  const like=(p.like||[]).map(partOf).filter(Boolean).map(x=>'<a href="'+esc(here.hash+'~'+encodeURIComponent(x.id))+'">'+esc(x.name)+'</a>').join(', ');
  panel.innerHTML='<div class="sb-part-h"><b title="'+esc(p.name)+'">'+esc(p.name)+'</b>'+(p.key?'<span class="mono xs faint">'+esc(p.key)+'</span>':'')+'<button class="ib" type="button" data-part-close aria-label="Close" title="Close (Esc)"><svg class="i"><use href="#i-close"/></svg></button></div>'
    +'<div class="sb-part-b">'+(p.cls?'<p>A class from kit.css that stories draw and no part of the kit explains.</p>':'<div class="sb-live"></div>'+(p.rule?'<p>'+esc(p.rule)+'</p>':''))+(like?'<p>Looks like '+like+'</p>':'')
    +(D.kit&&D.kit.linked&&!p.cls&&(p.code||!p.foundation)?'<div class="sb-code"><b>In the code</b>'+(p.code?p.code.map(c=>'<p>'+codeHtml(c)+'</p>').join(''):'<p>none linked yet</p>')+'</div>':'')
    +'<div><div class="sb-uses-t"><b>'+(p.key||p.cls?p.uses.length?'Used in '+useText(p.uses):'No story uses it':'No name yet')+'</b>'+(p.uses.length&&!p.exact&&!p.groups?guess:'')+'</div>'+(p.groups&&p.uses.length?'<p>If you change it:</p>':'')
    +(p.key||p.cls?'':'<p>Its uses can be counted once its figure says which class is the part.</p>')
    +(p.groups?'</div>'+(p.uses.length?'<div>'+p.groups.map(reach).join('')+'</div>':'')+'</div>':'<div class="sb-uses">'+usesBySection(p.uses,D).map(g=>'<div class="h">'+esc(g.title)+'</div>'+g.list.map(row).join('')).join('')+'</div></div></div>')
    +'<div class="sb-part-f">'+(here.r!=='kit'&&!p.cls?'<a class="btn" href="#kit-'+esc(encodeURIComponent(p.id))+'">Open in the kit</a>':'')+'<span class="esc"><span class="kbd">esc</span> '+(here.slug?'back to the story':'close')+'</span></div>';
  live=null;
  if(!p.cls){live=document.createElement('iframe');live.title=p.name;live.src='kit.html?sb&scheme='+encodeURIComponent(scheme)+'&part='+encodeURIComponent(p.id);panel.querySelector('.sb-live').append(live)}
  if(panel.hidden){panel.hidden=false;panel.focus({preventScroll:true})}
}
// Closing goes back when opening it was the last thing that happened, so the browser's back never opens it again.
function closePart(){
  if(panel.hidden)return false;
  if(history.state&&history.state.over&&history.length===lens)history.back();
  else{history.replaceState({n:here.n,from:here.from},'',here.hash);show()}
  return true;
}

// The sidebar folds to a rail, remembered.
const foldBtn=$('sb-fold');
function fold(on){document.body.classList.toggle('sb-folded',on);save('kit-sb-folded',on);foldBtn.setAttribute('aria-pressed',String(on));foldBtn.title=on?'Unfold the sidebar ( [ )':'Fold the sidebar ( [ )'}
fold(load('kit-sb-folded',false)===true);
requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('sb-anim')));
foldBtn.addEventListener('click',()=>fold(!document.body.classList.contains('sb-folded')));

// Its width is dragged, or moved with the arrow keys, and remembered. A small window shows it narrower and keeps the number.
const grip=$('sb-grip'),SIDE=248,room=()=>Math.max(180,Math.min(600,Math.floor(innerWidth*.6)));
let side=SIDE;
function sideTo(w,keep){side=Math.round(Math.max(180,Math.min(keep?room():600,Number(w)||SIDE)));grip.parentNode.style.setProperty('--sb-side',side+'px');grip.setAttribute('aria-valuenow',String(side));if(keep){save('kit-sb-width',side);dispatchEvent(new Event('resize'))}}
sideTo(load('kit-sb-width',SIDE));
let drag=null;
grip.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();grip.setPointerCapture(e.pointerId);drag={x:e.clientX,w:Math.min(side,room()),was:side};document.body.classList.add('sb-drag')});
grip.addEventListener('pointermove',e=>{if(drag)sideTo(Math.min(drag.w+e.clientX-drag.x,room()))});
const drop=()=>{if(!drag)return;const moved=side!==drag.was;drag=null;document.body.classList.remove('sb-drag');if(moved)sideTo(side,true)};
grip.addEventListener('pointerup',drop);grip.addEventListener('pointercancel',drop);grip.addEventListener('lostpointercapture',drop);
grip.addEventListener('dblclick',()=>sideTo(SIDE,true));
grip.addEventListener('keydown',e=>{const to={ArrowLeft:Math.min(side,room())-16,ArrowRight:side+16,Home:180,End:600,Enter:SIDE}[e.key];if(to===undefined||e.metaKey||e.ctrlKey||e.altKey)return;e.preventDefault();sideTo(to,true)});

// Groups fold (sidebar epics, home epics, checks, decisions, rules), remembered. A group may start folded
// (data-fold-default="shut"), or start folded on a phone only ("phone"); for those the ones opened are remembered.
const shut=new Set(load('kit-sb-shut',[])),opened=new Set(load('kit-sb-open',[]));
const narrow=matchMedia('(max-width: 720px)');
const startsShut=el=>el.dataset.foldDefault==='shut'||(el.dataset.foldDefault==='phone'&&narrow.matches);
const isShut=el=>startsShut(el)?!opened.has(el.dataset.fold):shut.has(el.dataset.fold);
function applyFold(el){const s=isShut(el);el.classList.toggle('shut',s);const h=el.querySelector('[data-fold-head]');if(h)h.setAttribute('aria-expanded',String(!s))}
document.querySelectorAll('[data-fold]').forEach(applyFold);
function toggleGroup(el){const k=el.dataset.fold,set=startsShut(el)?opened:shut;if(set.has(k))set.delete(k);else set.add(k);if(set===opened)save('kit-sb-open',[...opened]);else save('kit-sb-shut',[...shut]);applyFold(el)}

// Home: filter chips narrow the list; sort by changed, created or number.
const F=load('kit-sb-filter',{});
const DIMS=['status','epic','preset','platform'];
const groupBy=v=>{const bs=[...document.querySelectorAll('[data-hby]')];if(!bs.some(b=>b.dataset.hby===v))v=bs.length?bs[0].dataset.hby:'';bs.forEach(b=>{b.hidden=b.dataset.hby!==v});document.querySelectorAll('[data-hg]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hg===v)))};
groupBy(load('kit-sb-group','section'));
const numOf=el=>el.dataset.num===''?1e9:Number(el.dataset.num);
const cmp=(a,b,k)=>k==='number'?numOf(a)-numOf(b):String(b.dataset[k]||'').localeCompare(String(a.dataset[k]||''))||numOf(a)-numOf(b);
function filterHome(){
  document.querySelectorAll('[data-f]').forEach(c=>{const on=(F[c.dataset.f]||[]).includes(c.dataset.v);c.classList.toggle('on',on);c.setAttribute('aria-pressed',String(on))});
  const any=DIMS.some(k=>(F[k]||[]).length);
  document.querySelectorAll('.sb-sline').forEach(l=>{l.hidden=!DIMS.every(k=>{const w=F[k]||[];return !w.length||w.includes(l.dataset[k]||'')})});
  const key=F.sort||D.sort;
  document.querySelectorAll('[data-sort]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sort===key)));
  document.querySelectorAll('.sb-chapter').forEach(g=>{
    const box=g.querySelector('.sb-fold-body'),ls=[...g.querySelectorAll('.sb-sline')],vis=ls.filter(l=>!l.hidden).length;
    ls.sort((a,b)=>cmp(a,b,key)).forEach(x=>box.appendChild(x));
    g.hidden=any&&!vis;
    const c=g.querySelector('.sb-count');if(c)c.textContent=(any&&vis!==ls.length?vis+' of ':'')+ls.length+(ls.length===1?' story':' stories');
  });
}
filterHome();

// Checks: status chips and group by story or status.
const C=load('kit-sb-checks',{status:[],by:'story'});
function filterChecks(){
  document.querySelectorAll('[data-cf]').forEach(c=>{const on=C.status.includes(c.dataset.cf);c.classList.toggle('on',on);c.setAttribute('aria-pressed',String(on))});
  document.querySelectorAll('[data-by]').forEach(b=>{b.hidden=b.dataset.by!==C.by});
  document.querySelectorAll('[data-gb]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gb===C.by)));
  document.querySelectorAll('[data-view="checks"] tr[data-status]').forEach(r=>{r.hidden=C.status.length>0&&!C.status.includes(r.dataset.status)});
  document.querySelectorAll('[data-view="checks"] .sb-fold').forEach(g=>{g.hidden=!g.querySelector('tr[data-status]:not([hidden])')});
}
filterChecks();

// Decisions: by epic, hide superseded, search.
const R=load('kit-sb-decisions',{epic:'',hide:false});
const dq=$('sb-dq');
function filterDecisions(){
  const t=(dq?dq.value:'').trim().toLowerCase();
  document.querySelectorAll('[data-df]').forEach(c=>{const on=c.dataset.df==='hide'?!!R.hide:(c.dataset.df||'')===(R.epic||'');c.classList.toggle('on',on);c.setAttribute('aria-pressed',String(on))});
  document.querySelectorAll('.sb-dec').forEach(d=>{d.hidden=(R.epic&&d.dataset.epic!==R.epic)||(R.hide&&d.classList.contains('old'))||(t&&!d.dataset.text.includes(t))});
  document.querySelectorAll('[data-view="decisions"] .sb-fold').forEach(g=>{g.hidden=!g.querySelector('.sb-dec:not([hidden])')});
}
filterDecisions();
if(dq)dq.addEventListener('input',filterDecisions);

// Map: #map/<slug> picks a story and draws its builds-on links in the gaps between cards; filters fade the rest.
// On a phone the same pick opens the story in place in its epic's timeline.
const map=$('sb-map'),mapPanel=$('sb-map-panel'),mapLines=map?map.querySelector('.sb-map-lines'):null;
const bySlug={};D.stories.forEach(s=>{bySlug[s.slug]=s});
const M=load('kit-sb-map',{tone:'',lane:'',epic:''});
let picked='',tlEpic=null;
const sel=k=>'[data-story="'+CSS.escape(k)+'"]';
function filterMap(){
  if(!map)return;
  document.querySelectorAll('[data-mf]').forEach(s=>{s.value=M[s.dataset.mf]||'';if(s.value!==(M[s.dataset.mf]||''))M[s.dataset.mf]='';s.closest('.sb-msel').classList.toggle('on',!!s.value)});
  map.querySelectorAll('.sb-mcard').forEach(c=>c.classList.toggle('fade',!!((M.tone&&c.dataset.tone!==M.tone)||(M.lane&&c.dataset.lane!==M.lane)||(M.epic&&c.dataset.epic!==M.epic))));
}
function drawLines(){
  if(!mapLines)return;
  mapLines.innerHTML='';
  const s=bySlug[picked],a=s&&map.querySelector(sel(picked));
  if(!a||!a.offsetParent)return;
  const o=map.getBoundingClientRect(),g=getComputedStyle(a.parentNode),cg=parseFloat(g.columnGap)||8,rg=parseFloat(g.rowGap)||8;
  const box=el=>{const r=el.getBoundingClientRect();return{x:r.left-o.left,y:r.top-o.top,w:r.width,h:r.height}};
  const A=box(a),n=v=>Math.round(v*10)/10;
  const line=(k,cls)=>{const el=map.querySelector(sel(k));if(!el)return'';const B=box(el),up=B.y<A.y-2,x1=A.x+A.w/2,y1=up?A.y:A.y+A.h,gy=up?y1-rg/2:y1+rg/2,gx=B.x-cg/2,ym=B.y+B.h/2;return'<path class="'+cls+'" d="M'+n(x1)+' '+n(y1)+'L'+n(x1)+' '+n(gy)+'L'+n(gx)+' '+n(gy)+'L'+n(gx)+' '+n(ym)+'L'+n(B.x)+' '+n(ym)+'"/>'};
  mapLines.innerHTML=(s.buildsOn||[]).map(k=>line(k,'to')).join('')+(s.builtOnBy||[]).map(k=>line(k,'from')).join('');
}
function showEpic(){
  const tls=[...document.querySelectorAll('[data-tl]')];if(!tls.length)return;
  if(tlEpic===null||!tls.some(t=>t.dataset.tl===tlEpic))tlEpic=tls[0].dataset.tl;
  tls.forEach(t=>{t.hidden=t.dataset.tl!==tlEpic});
  document.querySelectorAll('[data-tl-epic]').forEach(b=>{const on=b.dataset.tlEpic===tlEpic;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
}
// A name too long for its card's two lines is cut in the middle at word breaks, so its start and end both show; the card's title holds it whole.
const midCut=(f,k)=>{const h=Math.ceil(k*.6),zi=f.length-(k-h);let a=f.slice(0,h),z=f.slice(zi);if(f[h]!==' '&&a.includes(' '))a=a.slice(0,a.lastIndexOf(' '));if(f[zi-1]!==' '&&z.includes(' '))z=z.slice(z.indexOf(' ')+1);return a.trimEnd()+' … '+z.trimStart()};
function fitNames(){
  if(!map||!map.offsetParent)return;
  map.querySelectorAll('.sb-mcard > .t').forEach(t=>{
    const f=t.dataset.full||(t.dataset.full=t.textContent),max=parseFloat(getComputedStyle(t).lineHeight)*2+1,fits=()=>t.scrollHeight<=max;
    t.textContent=f;if(fits())return;
    let lo=2,hi=f.length-1;
    while(lo<hi){const k=(lo+hi+1)>>1;t.textContent=midCut(f,k);if(fits())lo=k;else hi=k-1}
    t.textContent=midCut(f,lo);
  });
}
function pickMap(slug){
  if(!map)return;
  picked=bySlug[slug]?slug:'';
  const s=bySlug[picked],to=s?s.buildsOn||[]:[],by=s?s.builtOnBy||[]:[];
  map.classList.toggle('picked',!!s);
  map.querySelectorAll('.sb-mcard').forEach(c=>{const k=c.dataset.story;c.classList.toggle('on',k===picked);c.classList.toggle('on-to',to.includes(k));c.classList.toggle('on-from',by.includes(k))});
  mapPanel.hidden=!s;
  if(s)mapPanel.innerHTML='<b>'+esc(s.title)+'</b><span class="xs mute">'+strip(s.tone)+esc([s.word,to.length?'builds on '+to.length:'',by.length?'built on by '+by.length:''].filter(Boolean).join(' · '))+'</span><a class="btn" href="#flow-'+esc(s.slug)+'">Open story</a>';
  const item=s&&document.querySelector('.sb-tl-item'+sel(picked));
  document.querySelectorAll('.sb-tl-item').forEach(it=>it.classList.toggle('open',it===item));
  if(item)tlEpic=item.closest('[data-tl]').dataset.tl;
  showEpic();drawLines();
  const el=item&&item.offsetParent?item:s?map.querySelector(sel(picked)):null;
  if(el&&el.offsetParent)el.scrollIntoView({block:'nearest'});
}
filterMap();
addEventListener('resize',()=>{if(route==='map'){fitNames();drawLines()}});
document.addEventListener('change',e=>{const s=e.target.closest&&e.target.closest('[data-mf]');if(s){M[s.dataset.mf]=s.value;save('kit-sb-map',M);filterMap()}});

// Style: by group or most bent first, and a filter over each rule's number, words and source.
const SS=load('kit-sb-style',{by:'group'});
const sq=$('sb-sq');
function filterStyle(){
  const t=(sq?sq.value:'').trim().toLowerCase();
  document.querySelectorAll('[data-sby]').forEach(b=>{b.hidden=b.dataset.sby!==SS.by});
  document.querySelectorAll('[data-ss]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ss===SS.by)));
  document.querySelectorAll('.sb-rule').forEach(r=>{r.hidden=!!t&&!r.dataset.text.includes(t)});
  document.querySelectorAll('[data-view="style"] .sb-fold').forEach(g=>{g.hidden=!g.querySelector('.sb-rule:not([hidden])');if(t)g.classList.remove('shut');else applyFold(g)});
}
filterStyle();
if(sq)sq.addEventListener('input',filterStyle);

// The phone drawer.
function closeNav(){document.body.classList.remove('sb-nav');if(menu)menu.setAttribute('aria-expanded','false')}
if(menu)menu.addEventListener('click',()=>{const on=document.body.classList.toggle('sb-nav');menu.setAttribute('aria-expanded',String(on))});

// Where a story's full name doesn't fit the bar, its short one does the job (S1).
function fitTitle(s){const t=$('sb-title');t.textContent=s.title;t.title=s.title;if(s.short&&t.scrollWidth>t.clientWidth+1)t.textContent=s.short}
addEventListener('resize',()=>{const s=bySlug[here.slug];if(s)fitTitle(s)});
function crumb(t,href){const c=$('sb-crumb');c.textContent=t?t+' ›':'';if(href)c.setAttribute('href',href);else c.removeAttribute('href')}
function pager(a,s,dir){if(s){a.href='#flow-'+s.slug;a.title=dir+': '+s.title;a.setAttribute('aria-label',dir+': '+s.title);a.classList.remove('dis');a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.title=dir;a.classList.add('dis');a.setAttribute('aria-disabled','true')}}
function widths(s){
  const w=$('sb-width'),list=s&&s.widths?s.widths:[];
  w.hidden=!list.length;
  w.innerHTML=list.map(v=>'<button type="button" data-w="'+esc(v)+'" aria-pressed="'+(v===width)+'">'+esc(v==='full'?'Full':v)+'</button>').join('');
}
function show(){
  closeNav();closePal(true);
  const [hash,part]=[...(location.hash||'#home').split('~'),''];
  const st=history.state,back=goingBack,over=!!part&&hash===here.hash&&!stepJump&&!jump;
  // Only the part panel opened or closed: the page under it isn't touched.
  if(hash===here.hash&&!stepJump&&!jump&&!again&&!back&&here.n&&(over||!panel.hidden)){
    if(!(st&&st.n)){history.replaceState({n:here.n,from:here.from,over:over&&panel.hidden},'');lens=history.length}
    else if(st.n!==here.n){here.n=st.n;here.from=st.from;wayBack()}
    showPart(decodeURIComponent(part));
    return;
  }
  if(!here.framed)places.set(here.n,body.scrollTop);
  let r=decodeURIComponent(hash.slice(1))||'home',mp='',at='',sec='',area='';
  if((r==='data'||r.startsWith('data/'))&&D.dataMeta){area=r.slice(5);r='data';if(area&&!D.dataAreas.includes(area)){area='';history.replaceState(st,'','#data'+(part?'~'+part:''))}}
  if(r.startsWith('map/')){mp=r.slice(4);r='map'}
  if(r.startsWith('kit-')&&D.kit){at=r.slice(4);r='kit'}
  if(r.startsWith('section-')){sec=r.slice(8);r='home'}
  if(r.startsWith('decisions-')){decJump=r.slice(10);r='decisions';history.replaceState(st,'','#decisions')}
  if(r.startsWith('style-')&&D.style){ruleJump=r.slice(6);r='style';history.replaceState(st,'','#style')}
  const i=D.stories.findIndex(x=>'flow-'+x.slug===r),s=D.stories[i];
  const kit=r==='kit'&&D.kit;
  const screen=D.screens.concat(D.ownPages||[]).find(x=>x.route===r);
  const page=s||kit||screen;
  if(!page&&!['home','checks','decisions'].concat(map?['map']:[],D.dataMeta?['data']:[],D.style?['style']:[]).includes(r)){r='home';history.replaceState(st,'','#home')}
  // A place already read comes back as it was; a new one starts at its top, or where its address points.
  const was=here,n=back?back.n:st&&st.n?st.n:++seq,y=again||!(back||st&&st.n)?undefined:places.get(n);
  const named=x=>x.slug?nameOf(bySlug[x.slug]):'';
  const from=back?back.from:st&&st.n?st.from:(s||r!==was.r)&&(fromPart||was.part&&tableOf(was.part))?{hash:was.hash+'~'+encodeURIComponent(fromPart||was.part),name:partOf(fromPart||was.part).name,n:was.n,from:was.from}:was.n&&was.r===r&&r!=='data'?was.from:r==='data'&&was.r==='data'?was.from:!PAGES.includes(r)?null:was.slug?{hash:was.hash,name:named(was),n:was.n,from:was.from}:PAGES.includes(was.r)?was.from:null;
  here={n,hash:location.hash.split('~')[0]||'#home',r,slug:s?s.slug:'',from:trim(from,4),framed:!!page};
  history.replaceState({n,from:here.from,...(part&&st&&st.trail?{trail:st.trail}:{})},'');
  goingBack=fromPart=null;again=false;
  document.body.classList.toggle('sb-kit',!!kit);
  route=page?'page':r;
  navs.forEach(n=>n.classList.toggle('on',n.dataset.route===r));
  views.forEach(v=>{v.hidden=v.dataset.view!==(page?'page':r)});
  body.classList.toggle('framed',!!page);
  if(r==='map'){fitNames();pickMap(mp)}
  if(r==='data')document.querySelectorAll('[data-kd-view]').forEach(v=>{v.hidden=v.dataset.kdView!==area});
  $('sb-pager').hidden=!s;
  widths(s);
  if(page){
    const file=page.file||'kit.html',other=file!==curFile(),to=playJump?'play':jump?'check-'+encodeURIComponent(jump):stepJump?'step-'+stepJump:y===undefined?at:'';
    if(!openFile(file,to,y)){
      if(playJump)toFrame({kitPlay:true});
      else if(jump)toFrame({kitJump:jump});
      else if(to)toFrame({kitGo:stepJump?'step-'+stepJump:at});
      else if(y!==undefined||other)toFrame({kitY:y||0});
      if(other)toFrame({kitHere:true});
    }
    jump=stepJump=null;playJump=false;
    $('sb-own').href=file;
  }
  wayBack();
  if(s){
    if(here.from)crumb('','');else crumb(s.sectionTitle||s.epicTitle,s.section?'#section-'+encodeURIComponent(s.section):'');
    const g=[...document.querySelectorAll('.sb-side [data-route]')].find(x=>x.dataset.route===r).closest('[data-fold]');if(g){g.classList.remove('shut');g.querySelector('.on').scrollIntoView({block:'nearest'})}
    save('kit-sb-recent',[s.slug,...load('kit-sb-recent',[]).filter(x=>x!==s.slug)].slice(0,9));
        $('sb-state').innerHTML=strip(s.tone)+esc(s.status);
    $('sb-meta').textContent='';
    $('sb-pos').textContent=(i+1)+' of '+D.stories.length;
    pager($('sb-prev'),D.stories[i-1],'Previous');pager($('sb-next'),D.stories[i+1],'Next');
    fitTitle(s);
  }else{
    $('sb-state').innerHTML='';$('sb-title').title=screen?screen.title:'';
    crumb(screen?(D.screens.includes(screen)?'Screens':'More pages'):'','');
    $('sb-title').textContent=screen?screen.title:kit?D.kit.title:r==='map'?'Map':r==='data'?'Data model':r==='checks'?'Checks':r==='decisions'?'Decisions':r==='style'?'Style':D.kitName+' storybook';
    $('sb-meta').textContent=screen?(screen.version?'v'+screen.version:''):kit?'v'+D.kit.version+' · '+D.parts.length+(D.parts.length===1?' part':' parts')+(D.kit.linked?' · '+D.kit.linked+' linked to the code':''):r==='map'?D.mapMeta:r==='data'?D.dataMeta:r==='checks'?D.checks.length+(D.proof!=='off'?' · '+D.checks.filter(c=>c.state==='proven').length+' proven':' · from stories/checks.md'):r==='decisions'?D.decisions.length+' · from stories/decisions.md':r==='style'?D.style.meta:D.summary;
  }
  if(!page&&(y!==undefined||was.r!==r||was.hash!==here.hash&&r==='data'))body.scrollTop=y||0;
  showPart(decodeURIComponent(part));
  if(sec){
    const el=document.querySelector('[data-section="'+CSS.escape(sec)+'"]');
    if(el){groupBy('section');el.classList.remove('shut');el.hidden=false;el.scrollIntoView({block:'start'});el.classList.add('sb-flash');setTimeout(()=>el.classList.remove('sb-flash'),2000)}
  }
  if(r==='decisions'&&decJump){
    const el=document.querySelector('[data-dec-id="'+decJump.replace(/"/g,'')+'"]');decJump=null;
    if(el){const g=el.closest('[data-fold]');if(g)g.classList.remove('shut');el.hidden=false;if(g)g.hidden=false;el.scrollIntoView({block:'center'});el.classList.add('sb-flash');setTimeout(()=>el.classList.remove('sb-flash'),2000)}
  }
  if(r==='style'&&ruleJump){
    const id=ruleJump.replace(/"/g,'');ruleJump=null;
    if(sq&&sq.value){sq.value='';filterStyle()}
    const el=document.querySelector('[data-sby]:not([hidden]) [data-rule-id="'+id+'"]');
    if(el){const g=el.closest('[data-fold]');if(g&&g.classList.contains('shut'))toggleGroup(g);el.scrollIntoView({block:'center'});el.classList.add('sb-flash');setTimeout(()=>el.classList.remove('sb-flash'),2000)}
  }
}

// One search over everything the storybook knows (search.mjs matches and orders; this only draws).
let entries=null;
function openPal(){if(!pal.hidden)return;lastFocus=document.activeElement;pal.hidden=false;q.value='';scope='';find();q.focus()}
function closePal(quiet){if(pal.hidden)return;pal.hidden=true;q.blur();if(!quiet&&lastFocus&&lastFocus.focus&&lastFocus.offsetParent)lastFocus.focus()}
function find(){
  entries=entries||searchEntries(D);
  const raw=q.value.trim(),W=searchWords(raw),any=W.length>0;
  const mk=t=>{t=String(t==null?'':t);const at=[];for(const w of W){const m=w.re.exec(t);if(m){const a=m.index+m[1].length;at.push([a,a+(t.slice(a).toLowerCase().startsWith(w.word)?w.word.length:m[2].length)])}}at.sort((a,b)=>a[0]-b[0]);let o='',p=0;for(const [a,b] of at){if(a<p)continue;o+=esc(t.slice(p,a))+'<mark>'+esc(t.slice(a,b))+'</mark>';p=b}return o+esc(t.slice(p))};
  const seen=load('kit-sb-recent',[]),open=here.slug;
  const last=seen.filter(x=>x!==open||route!=='page');
  const found=any?searchFind(entries,raw):entries.filter(e=>e.kind==='story'&&!(route==='page'&&e.id===open)).sort((a,b)=>(last.indexOf(a.id)+1||1e9)-(last.indexOf(b.id)+1||1e9)).map(entry=>({entry}));
  // The story being read has its own tables first.
  const own=h=>KD&&here.slug&&(h.entry.kind==='table'||h.entry.kind==='field')&&KD.tables[h.entry.table||h.entry.id].stories.some(x=>x.slug===here.slug)?0:1;
  const kinds=KINDS.map(k=>({...k,hits:found.filter(h=>h.entry.kind===k.kind).sort((a,b)=>own(a)-own(b))}));
  const chip=(k,l,n)=>'<button class="sb-fchip'+(scope===k?' on':'')+'" type="button" data-scope="'+k+'" aria-pressed="'+(scope===k)+'">'+l+(any&&n!=null?' <span class="n">'+n+'</span>':'')+'</button>';
  $('sb-scope').innerHTML=chip('','Everything')+kinds.filter(k=>entries.some(e=>e.kind===k.kind)).map(k=>chip(k.kind,k.many,k.hits.length)).join('');
  const link=e=>({section:()=>['#section-'+encodeURIComponent(e.id),''],story:l=>['#'+(route==='map'?'map/':'flow-')+e.id,l&&l[2]?'data-step="'+esc(l[2])+'"':''],check:()=>e.story?['#flow-'+e.story,'data-jump="'+esc(e.id)+'"']:['',''],decision:()=>['#decisions','data-dec="'+esc(e.id)+'"'],rule:()=>['#style','data-rule="'+esc(e.id)+'"'],part:()=>[here.hash+'~'+encodeURIComponent(e.id),''],table:()=>[here.hash+'~t:'+encodeURIComponent(e.id),'data-table="'+esc(e.id)+'"'],field:()=>[here.hash+'~t:'+encodeURIComponent(e.table),'data-table="'+esc(e.table)+'" data-field="1"']})[e.kind];
  const row=({entry:e,line})=>{
    const [href,attrs]=link(e)(line),story=e.kind==='story',byId=e.kind==='check'||e.kind==='decision';
    const lead=story?strip(e.tone):byId||e.kind==='rule'?'<span class="id">'+mk(e.id)+'</span>':'<svg class="i sm"><use href="#i-'+(e.icon&&$('i-'+e.icon)?esc(e.icon):'list')+'"/></svg>';
    const data=e.kind==='table'||e.kind==='field',text=data?null:line||(any&&(byId||e.kind==='part')?e.lines[0]:null);
    const t=byId?'<b>'+mk(e.where.split(' · ')[0])+'</b>'+esc(e.where.includes(' · ')?' · '+e.where.split(' · ').slice(1).join(' · '):''):e.kind==='rule'?'<b>'+mk(e.second)+'</b>':'<b>'+mk(e.name)+'</b>'+(story&&e.second&&e.second!==e.name?' · '+mk(e.second):e.kind==='part'&&e.n?' · used in '+e.n+(e.n===1?' story':' stories'):'');
    const where=byId?'':data?'<span class="mono">'+mk(e.second)+'</span>':e.kind==='section'?e.n+(e.n===1?' story':' stories'):mk(e.where);
    const inner=lead+'<span class="t">'+(byId&&!e.where?'<b>'+esc((e.flow||'')+' · not in this kit')+'</b>':t)+'</span><span class="w">'+where+'</span>'+(text?'<span class="snip">'+(text[0]?'<em>'+esc(text[0])+'</em> · ':'')+mk(searchExcerpt(text[1],W))+'</span>':'');
    return href?'<a class="sb-hit" href="'+esc(href)+'" '+attrs+'>'+inner+'</a>':'<div class="sb-hit">'+inner+'</div>';
  };
  const html=kinds.filter(k=>k.hits.length&&(!scope||scope===k.kind)).map(k=>{
    const cap=scope?100:!any?8:k.kind==='story'?7:4;
    return '<div class="sb-grp"><div class="h">'+(any?k.many:last.length?'Stories, last opened first':'Stories')+'</div>'+k.hits.slice(0,cap).map(row).join('')+(any&&k.hits.length>cap?scope?'<div class="sb-none">'+(k.hits.length-cap)+' more. Add a word to narrow them down.</div>':'<button class="sb-fchip sb-more" type="button" data-scope="'+k.kind+'">All '+k.hits.length+' '+k.many.toLowerCase()+'</button>':'')+'</div>';
  }).join('');
  const name=(KINDS.find(k=>k.kind===scope)||{}).many;
  hits.innerHTML=html||(scope&&(found.length||!any)?'<div class="sb-none"><span>'+(any?'Nothing in '+name+' has "'+esc(raw)+'".':'Type a word to search '+name.toLowerCase()+'.')+'</span>'+(any?'<button class="btn" type="button" data-scope="">Search everything</button>':'')+'</div>':'<div class="sb-none">Nothing has "'+esc(raw)+'". Try fewer words, or the start of one.</div>');
  hits.scrollTop=0;
  const first=hits.querySelector('a.sb-hit');if(first)first.classList.add('hi');
}
function move(d){const items=[...hits.querySelectorAll('a.sb-hit')];if(!items.length)return;let k=items.findIndex(x=>x.classList.contains('hi'));items.forEach(x=>x.classList.remove('hi'));k=(k+d+items.length)%items.length;items[k].classList.add('hi');items[k].scrollIntoView({block:'nearest'})}
q.addEventListener('input',find);
pal.addEventListener('click',e=>{if(e.target===pal)closePal()});

document.addEventListener('keydown',e=>{
  const t=e.target,typing=t&&t.closest?t.closest('input,textarea,select,[contenteditable]'):null;
  if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();if(pal.hidden)openPal();else closePal();return}
  if(!pal.hidden){
    if(e.key==='Escape'){e.preventDefault();closePal()}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1)}
    else if(e.key==='Enter'&&!t.closest('button')){const hi=hits.querySelector('a.sb-hit.hi');if(hi){e.preventDefault();hi.click()}}
    return;
  }
  if(t&&t.matches&&t.matches('[data-fold-head][role="button"]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();toggleGroup(t.closest('[data-fold]'));return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='/'){e.preventDefault();openPal()}
  else if((e.key==='n'||e.key==='N')&&route==='page')toFrame({kitFlip:true});
  else if(e.key==='['){e.preventDefault();fold(!document.body.classList.contains('sb-folded'))}
  else if(e.key==='Escape'&&closePart())e.preventDefault();
  else if(e.key==='Escape'){if(document.body.classList.contains('sb-nav'))closeNav();else if(route==='map'&&picked)location.hash='#map'}
});

document.addEventListener('click',e=>{
  const el=e.target;
  if(el.closest('[data-find]')){openPal();return}
  if(el.closest('[data-close]')){e.preventDefault();closePal();return}
  // A hit that is open already changes no address, so nothing else would close the search.
  const same=el.closest('a.sb-hit');
  if(same&&same.getAttribute('href')===location.hash&&(same.dataset.table||!Object.keys(same.dataset).length)){e.preventDefault();closePal();return}
  const sc=el.closest('[data-scope]');
  if(sc){scope=sc.dataset.scope;find();q.focus();return}
  const hg=el.closest('[data-hg]');
  if(hg){save('kit-sb-group',hg.dataset.hg);groupBy(hg.dataset.hg);return}
  if(el.closest('.sb-scrim')){closeNav();return}
  if(el.closest('[data-part-close]')){closePart();return}
  const head=el.closest('[data-fold-head]');
  if(head&&!el.closest('a')){toggleGroup(head.closest('[data-fold]'));return}
  const f=el.closest('[data-f]');
  if(f){const k=f.dataset.f,v=f.dataset.v,list=F[k]||[];F[k]=list.includes(v)?list.filter(x=>x!==v):[...list,v];save('kit-sb-filter',F);filterHome();return}
  const so=el.closest('[data-sort]');
  if(so){F.sort=so.dataset.sort;save('kit-sb-filter',F);filterHome();return}
  const ev=el.closest('[data-ev]');
  if(ev){const box=$('ev-'+ev.dataset.ev),on=ev.getAttribute('aria-expanded')!=='true';if(box)box.hidden=!on;ev.setAttribute('aria-expanded',String(on));return}
  const cf=el.closest('[data-cf]');
  if(cf){const v=cf.dataset.cf;C.status=C.status.includes(v)?C.status.filter(x=>x!==v):[...C.status,v];save('kit-sb-checks',C);filterChecks();return}
  const gb=el.closest('[data-gb]');
  if(gb){C.by=gb.dataset.gb;save('kit-sb-checks',C);filterChecks();return}
  const df=el.closest('[data-df]');
  if(df){if(df.dataset.df==='hide')R.hide=!R.hide;else R.epic=df.dataset.df||'';save('kit-sb-decisions',R);filterDecisions();return}
  const te=el.closest('[data-tl-epic]');
  if(te){tlEpic=te.dataset.tlEpic;showEpic();return}
  const more=el.closest('.sb-tl-more');
  if(more){more.closest('.sb-tl-grp').classList.add('more');return}
  const th=el.closest('.sb-tl-head');
  if(th&&th.closest('.sb-tl-item').classList.contains('open')){e.preventDefault();location.hash='#map';return}
  if(route==='map'&&picked&&el.closest('[data-view="map"]')&&!el.closest('a,button,select,label,.sb-map-panel,.sb-tl-item')){location.hash='#map';return}
  const ss=el.closest('[data-ss]');
  if(ss){SS.by=ss.dataset.ss;save('kit-sb-style',SS);filterStyle();return}
  // A bent rule's whole row opens the stories that bent it, so a phone needn't hit the small chip.
  const rb=el.closest('.sb-rule.bent');
  if(rb&&!el.closest('a')){const b=rb.querySelector('[data-bent]'),box=rb.querySelector('.sb-bents'),on=b.getAttribute('aria-expanded')!=='true';box.hidden=!on;b.setAttribute('aria-expanded',String(on));return}
  const w=el.closest('#sb-width [data-w]');
  if(w){width=w.dataset.w;toFrame({kitWidth:width});document.querySelectorAll('#sb-width [data-w]').forEach(b=>b.setAttribute('aria-pressed',String(b===w)));return}
  const a=el.closest('a[href^="#"]');
  if(!a)return;
  if(a.closest('.sb-side'))closeNav();
  if(a.dataset.jump)jump=a.dataset.jump;
  if(a.dataset.step)stepJump=a.dataset.step;
  if(e.target.closest('[data-play]'))playJump=true;
  if(a.dataset.table!==undefined)return;
  if(a.dataset.fromPart!==undefined)fromPart=decodeURIComponent((location.hash.split('~')[1]||''));
  if(a.id==='sb-back')goingBack=here.from;
  if(a.dataset.dec)decJump=a.dataset.dec;
  if(a.dataset.rule)ruleJump=a.dataset.rule;
  if(location.hash===a.getAttribute('href')){e.preventDefault();again=true;show()}
});

// Pages inside the frame hand keys and links to the storybook.
addEventListener('message',e=>{
  const d=e.data||{},inPart=live&&e.source===live.contentWindow;
  if(inPart&&d.kitPartH>0)live.style.height=Math.min(d.kitPartH,420)+'px';
  if(e.source!==frame.contentWindow&&!inPart)return;
  if(typeof d.kitAt==='number'&&!inPart){
    places.set(here.n,d.kitAt);
    if(here.r==='kit')document.querySelectorAll('[data-ksec]').forEach(a=>{const on=a.dataset.ksec===d.kitSec;if(on&&!a.classList.contains('on'))a.scrollIntoView({block:'nearest'});a.classList.toggle('on',on)});
  }
  if(d.kitEsc)closePart();
  if(d.kitTable)openTable(String(d.kitTable));
  if(d.kitMode){wire.mode(d.kitMode==='tech'?'tech':'simple');frames.forEach(f=>post(f.el,{kitMode:d.kitMode}));if(here.part&&tableOf(here.part))drawTable()}
  if(typeof d.kitMarks==='boolean')frames.forEach(f=>post(f.el,{kitMarks:d.kitMarks}));
  if(d.kitSearch)openPal();
  if(d.kitFold)fold(!document.body.classList.contains('sb-folded'));
  if(d.kitOpen){
    const f=String(d.kitOpen),h=String(d.kitHash||'');
    if(f==='index.html'){location.hash=h;return}
    const s=D.stories.find(x=>x.file===f),screen=D.screens.concat(D.ownPages||[]).find(x=>x.file===f);
    const next=s?'#flow-'+s.slug:screen?'#'+encodeURIComponent(screen.route):f==='kit.html'?'#kit':'';
    if(!next)return;
    if(h.startsWith('#check-'))jump=decodeURIComponent(h.slice(7));
    if(location.hash===next){again=true;show()}else location.hash=next;
  }
});
addEventListener('hashchange',show);
show();
})();`;

// The client with the search functions and the list of kinds written in, the same ones ask.mjs imports.
const withSearch = (client) => client.replace("/*search*/", () => [`const KINDS=${JSON.stringify(KINDS)};`, ...PAGE_SEARCH.map(String), ...PAGE_PARTS.map(String), ...PAGE_MODEL.map(String), String(tableList)].join("\n"));

export function renderStorybook(index, { css, icons, runtime = "", client = CLIENT, builtAt = new Date() }) {
  const { kit, stories, screens = [], ownPages = [], checks, decisions, sections = [], chapters = [], unplaced = stories.map((x) => x.file), style = null, problems = [], proof = "off", model = null, following = null } = index;
  const proofOn = proof !== "off";
  const proven = (s) => (s.proof ? `${s.proof.proven} of ${s.proof.total} proven` : `${s.checksDone} of ${s.checkCount} checks done`);
  const kitName = kit?.title.replace(/\s+design kit$/i, "") || "Kit";
  const chip = (status) => (status ? `<span class="chip ${TONE[status] ?? ""}">${esc(status)}</span>` : "");
  const icon = (id, cls = "sm") => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
  const strip = (s) => `<span class="sb-strip ${STRIP[s.status] ?? ""}"></span>`;
  const route = (s) => `flow-${s.slug}`;
  const nameOf = (s) => s.short || s.title;
  // Dates in the newest story's year leave the year off. Taken from the stories, not the clock, so the page
  // doesn't change on New Year's Day.
  const years = stories.flatMap((s) => [s.changed, s.created]).filter((d) => DAY.test(d ?? "")).map((d) => Number(d.slice(0, 4)));
  const year = years.length ? Math.max(...years) : builtAt.getFullYear();
  const day = (iso) => {
    if (!DAY.test(iso ?? "")) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return `${MONTHS[m - 1]} ${d}${y === year ? "" : `, ${y}`}`;
  };
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const dataPage = model && !model.empty ? dataViews(model, { product: kitName, icons }) : null;
  const dataIcon = icons.includes('id="i-copy"') ? "copy" : "list";
  const summary = [count(stories.length, "story", "stories"), count(checks.length, "check", "checks"), count(decisions.length, "decision", "decisions")].join(" · ");
  const byFile = new Map(stories.map((s) => [s.file, s]));
  const pick = (files) => files.map((f) => byFile.get(f)).filter(Boolean);
  const epicGroups = chapters.length
    ? [...chapters.map((c) => ({ ...c, stories: pick(c.stories) })), { id: null, title: "Not yet placed", purpose: "", url: null, stories: pick(unplaced) }].filter((g) => g.id !== null || g.stories.length)
    : [{ id: null, title: "Stories", purpose: "", url: null, stories }];
  // Sections when the kit has them, else epics as before. Many stories start folded, except what waits on the owner.
  const sectioned = sections.length > 0;
  const groups = sectioned
    ? [...sections.map((x) => ({ ...x, section: true, url: null, stories: pick(x.stories) })), { id: null, section: true, title: "Not yet placed", purpose: "", icon: "", url: null, stories: stories.filter((s) => !s.section) }].filter((g) => g.id !== null || g.stories.length)
    : epicGroups;
  const long = stories.length > 30;
  const startShut = (g) => (g.section && long && !g.stories.some((s) => NEEDS_YOU.includes(s.status)) ? ` data-fold-default="shut"` : "");
  const mix = (list) => {
    const parts = MIX.map(([tone, word]) => [tone, word, list.filter((s) => (STRIP[s.status] ?? "") === tone).length]).filter((x) => x[2]);
    return `<span class="sb-mix" title="${esc(parts.map((x) => `${x[2]} ${x[1]}`).join(", "))}">${parts.map(([tone, , n]) => `<i${tone ? ` class="${tone}"` : ""} style="flex:${n}"></i>`).join("")}</span>`;
  };
  const key = (g) => esc(g.id ?? (g.title === "Stories" ? "all" : "none"));
  const waiting = stories.filter((s) => NEEDS_YOU.includes(s.status));
  const building = stories.filter((s) => s.status === "in development");
  const dated = stories.some((s) => s.changed || s.created);
  const sort = stories.some((s) => s.changed) ? "changed" : stories.some((s) => s.created) ? "created" : "number";

  // Sidebar, and the rail it folds to.
  const legend = [["ok", "approved"], ["warn", "waits on you"], ["acc", "building"], ["", "draft"]];
  const storyTip = (s) => `${s.title} · ${s.status}${s.brief ? " · brief, no screens yet" : ""}`;
  const navRoute = (path) => `href="#${esc(encodeURIComponent(path))}" data-route="${esc(path)}"`;
  const navRow = (cls, path, label, tip = label, n = "") => `<a class="sb-srow ${cls}" ${navRoute(path)} title="${esc(tip)}"><span class="t">${esc(label)}</span>${n ? `<span class="n">${esc(n)}</span>` : ""}</a>`;
  // Under sections a story shows its icon (its own, else its section's), its short name and its number.
  const hasIcon = (id) => id && icons.includes(`id="i-${id}"`);
  const iconOf = (s) => [s.icon, sections.find((x) => x.id === s.section)?.icon, "list"].find(hasIcon);
  const storyRow = (s) => sectioned
    ? `<a class="sb-srow ic s-${STRIP[s.status] ?? "none"}" ${navRoute(route(s))} title="${esc(storyTip(s))}">${iconOf(s) ? icon(iconOf(s)) : ""}<span class="t">${esc(nameOf(s))}</span><span class="n">${s.num ?? ""}</span></a>`
    : navRow(`s-${STRIP[s.status] ?? "none"}`, route(s), s.title, storyTip(s));
  const screenRow = (screen) => navRow("link", screen.route, screen.title, screen.title, screen.version && `v${screen.version}`);
  const sideGroup = (title, id, rows, { bar = "", shut = "" } = {}) => `<div class="sb-sgroup" data-fold="${id}"${shut}><button class="sb-side-head" type="button" data-fold-head aria-expanded="true">${icon("down")}<span class="t" title="${esc(title)}">${esc(title)}</span>${bar}<span class="n">${rows.length}</span></button><div class="sb-sgroup-body">${rows.join("") || `<div class="sb-none">None yet</div>`}</div></div>`;
  const railDot = (path, label, tip, tone) => `<a ${navRoute(path)} title="${esc(tip)}" aria-label="${esc(label)}"><span class="dot${tone ? ` ${tone}` : ""}"></span></a>`;
  const railDots = (dots) => dots.length ? `<div class="sb-rail-dots">${dots.join("")}</div>` : "";
  const searches = ["stories", "checks", "decisions", style && "rules", kit?.parts?.length && "kit parts", dataPage && "tables"].filter(Boolean).join(", ").replace(/, ([^,]+)$/, " and $1");
  const side = [
    `<button class="sb-find" type="button" data-find aria-label="Search ${esc(searches)}">${icon("search")}<span>Search</span><span class="kbd">⌘K</span></button>`,
    `<a class="sb-srow link" href="#home" data-route="home">${icon("home")}<span class="t">Home</span></a>`,
    stories.length ? `<a class="sb-srow link" href="#map" data-route="map">${icon("link")}<span class="t">Map</span><span class="n">${stories.length}</span></a>` : "",
    dataPage ? `<a class="sb-srow link" href="#data" data-route="data">${icon(dataIcon)}<span class="t">Data model</span><span class="n">${model.tables.size}</span></a>` : "",
    kit ? `<a class="sb-srow link" href="#kit" data-route="kit">${icon("list")}<span class="t">${esc(kit.title)}</span><span class="n">v${esc(kit.version)}</span></a>${kit.sections?.length ? `<div class="sb-ksecs">${kit.sections.map((x) => `<a class="sb-srow" href="#kit-${esc(encodeURIComponent(x.id))}" data-ksec="${esc(x.id)}" title="${esc(x.title)}"><span class="t">${esc(x.title)}</span>${x.parts ? `<span class="n">${x.parts}</span>` : ""}</a>`).join("")}</div>` : ""}` : `<div class="sb-none">No kit page</div>`,
    `<a class="sb-srow link" href="#checks" data-route="checks">${icon("check")}<span class="t">Checks</span><span class="n">${checks.length}</span></a>`,
    `<a class="sb-srow link" href="#decisions" data-route="decisions">${icon("info")}<span class="t">Decisions</span><span class="n">${decisions.length}</span></a>`,
    style ? `<a class="sb-srow link" href="#style" data-route="style">${icon("edit")}<span class="t">Style</span><span class="n">${style.count}</span></a>` : "",
    ...(stories.length
      ? groups.map((g) => sideGroup(g.title, `side-${g.section ? "section-" : ""}${key(g)}`, g.stories.map(storyRow), g.section ? { bar: g.stories.length ? mix(g.stories) : `<span class="sb-mix"></span>`, shut: startShut(g) } : {}))
      : [`<div class="sb-side-head">Stories</div>`, `<div class="sb-none">None yet</div>`]),
    ...(screens.length ? [sideGroup("Screens", "screens", screens.map(screenRow))] : []),
    ...(ownPages.length ? [sideGroup("More pages", "own-pages", ownPages.map(screenRow))] : []),
    `<div class="sb-side-foot">${legend.map(([t, l]) => `<span><span class="sb-strip ${t}"></span>${l}</span>`).join("")}${kitflowTag()}</div>`,
  ].join("\n");
  const rail = [
    `<button class="sb-rail-btn" type="button" data-find title="Search (/ or ⌘K)" aria-label="Search">${icon("search", "")}</button>`,
    `<a class="sb-rail-btn" href="#home" data-route="home" title="Home" aria-label="Home">${icon("home", "")}</a>`,
    stories.length ? `<a class="sb-rail-btn" href="#map" data-route="map" title="Map" aria-label="Map">${icon("link", "")}</a>` : "",
    dataPage ? `<a class="sb-rail-btn" href="#data" data-route="data" title="Data model" aria-label="Data model">${icon(dataIcon, "")}</a>` : "",
    kit ? `<a class="sb-rail-btn" href="#kit" data-route="kit" title="${esc(kit.title)}" aria-label="${esc(kit.title)}">${icon("list", "")}</a>` : "",
    `<a class="sb-rail-btn" href="#checks" data-route="checks" title="Checks" aria-label="Checks">${icon("check", "")}</a>`,
    `<a class="sb-rail-btn" href="#decisions" data-route="decisions" title="Decisions" aria-label="Decisions">${icon("info", "")}</a>`,
    style ? `<a class="sb-rail-btn" href="#style" data-route="style" title="Style" aria-label="Style">${icon("edit", "")}</a>` : "",
    railDots(groups.flatMap((g) => g.stories).map((s) => railDot(route(s), s.title, storyTip(s), STRIP[s.status]))),
    railDots([...screens, ...ownPages].map((screen) => railDot(screen.route, screen.title, screen.title))),
  ].filter(Boolean).join("\n");

  // Home: numbers, what needs you, what is being built, filters, then the epics.
  const planned = (s) => [s.planned?.screens ? count(s.planned.screens, "screen", "screens") : "", s.planned?.checks ? count(s.planned.checks, "check", "checks") : ""].filter(Boolean).join(", ");
  const facts = (s) =>
    [
      s.status,
      [s.brief ? "brief" : s.preset, s.version && `v${s.version}`].filter(Boolean).join(" · "),
      s.brief ? `no screens yet${planned(s) ? `, ${planned(s)} planned` : ""}` : s.proof ? `${s.proof.proven} of ${s.proof.total} proven` : `${s.checksDone} of ${s.checkCount} checks`,
      s.open ? count(s.open, "open question", "open questions") : "",
      s.issues.length ? s.issues.map((n) => `#${n}`).join(" ") : "",
      s.prWords,
      s.history.length ? count(s.history.length, "past version", "past versions") : "",
    ].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("");
  const dates = (s) => `<span class="sb-dt">${s.changed ? `<span>changed ${day(s.changed)}</span>` : ""}${s.created ? `<span>created ${day(s.created)}</span>` : ""}</span>`;
  const sline = (s) =>
    `<a class="sb-sline" href="#${route(s)}" data-status="${esc(s.status)}" data-epic="${esc(s.epic ?? "")}" data-preset="${esc(s.preset)}" data-platform="${esc(s.platform)}" data-num="${esc(s.num ?? "")}" data-changed="${esc(s.changed ?? "")}" data-created="${esc(s.created ?? "")}">${strip(s)}<span class="sb-sl"><span class="sb-nm">${esc(s.title)}</span><span class="sb-fx">${facts(s)}</span></span>${dates(s)}</a>`;
  // A story that waits for the owner opens playing.
  const plays = (s) => NEEDS_YOU.includes(s.status) && !s.brief && s.steps.some((x) => x.drawn);
  const need = (s, why, status = chip(s.status)) => `<a class="sb-need" href="#${route(s)}">${strip(s)}<span class="sb-nm">${esc(s.title)}</span><span class="sb-why">${esc(why)}</span>${status}<span class="btn"${plays(s) ? " data-play" : ""}>${plays(s) ? "Play" : "Open"}</span></a>`;
  // The Designer's open questions ride on the story's own line, so a story still waits once (D-27).
  const asks = (s) => (s.review?.forOwner ?? []).map((q) => `Designer asks: ${q.text}`);
  const done = checks.filter((c) => (proofOn ? c.state === "proven" : c.status === "done")).length;
  // Built, not proven: one rolled-up line that opens to the stories, never one line per story or per check.
  const unproven = proofOn ? stories.filter((s) => s.status === BUILT) : [];
  const toProve = unproven.reduce((n, s) => n + s.proof.total - s.proof.proven, 0);
  // How far a story is and what became of its pull requests: "1 of 5 proven · PR #232 merged · 4 to build".
  const standing = (s) => [proven(s), s.proof?.failed ? `${s.proof.failed} failed` : "", s.leftToBuild && s.prs.length > 1 ? "its PRs merged" : s.prWords || (s.noPr ? "no PR named" : ""), s.leftToBuild ? `${s.leftToBuild} to build` : ""].filter(Boolean).join(" · ");
  const roll = unproven.length
    ? `<details class="sb-roll"><summary class="sb-need"><span class="sb-strip acc"></span><span class="sb-nm">${count(unproven.length, "story", "stories")} built, not proven</span><span class="sb-why">${count(toProve, "check has", "checks have")} no test or screenshot that passed</span>${icon("down", "sm sb-rollchev")}</summary>${unproven.map((s) => need(s, standing(s), "")).join("")}</details>`
    : "";
  const kitNeeds = kit?.needs ?? [];
  const kitNeed = (why) => `<a class="sb-need" href="#kit"><span class="sb-strip bad"></span><span class="sb-nm">${esc(kit.title)}</span><span class="sb-why">${esc(why)}</span><span class="btn">Open</span></a>`;
  // An open conflict between two stories is one line on the story it starts from, until a decision is cited on it.
  const conflicts = stories.flatMap((s) => (s.conflicts ?? []).map((c) => need(s, `conflicts with ${c.name}${c.why ? `: ${c.why}` : ""}`)));
  // Approved stories that still follow a replaced decision: one line, or one that opens when several follow the same.
  const behind = following ? stillFollowing(following) : { groups: [], waiting: new Map() };
  const bySlug = new Map(stories.map((s) => [s.slug, s]));
  const said = (b) => `follows ${b.id}, which ${b.now} replaced`;
  const old = behind.groups.map((g) => ({ ...g, stories: g.stories.map((x) => bySlug.get(x)).filter(Boolean) })).filter((g) => g.stories.length).map((g) => {
    const why = `${said(g)}: ${splitDecision(g.says).headline}`;
    return g.stories.length === 1
      ? need(g.stories[0], why)
      : `<details class="sb-roll"><summary class="sb-need"><span class="sb-strip warn"></span><span class="sb-nm">${count(g.stories.length, "story", "stories")} still follow ${esc(g.id)}</span><span class="sb-why">${esc(`${g.now} replaced it: ${splitDecision(g.says).headline}`)}</span>${icon("down", "sm sb-rollchev")}</summary>${g.stories.map((s) => need(s, said(g), "")).join("")}</details>`;
  });
  const needCount = waiting.length + (roll ? 1 : 0) + kitNeeds.length + conflicts.length + old.length;
  const openQs = stories.reduce((n, s) => n + s.open, 0);
  const kpi = (k, v, small = "", cls = "") => `<div class="sb-kpi${cls ? ` ${cls}` : ""}"><span class="k">${k}</span><span class="v">${v}${small ? ` <small>${small}</small>` : ""}</span></div>`;
  const values = (k, label) => {
    const seen = new Map();
    for (const s of stories) if (s[k]) seen.set(s[k], (seen.get(s[k]) ?? 0) + 1);
    return [...seen].map(([v, n]) => `<button class="sb-fchip" type="button" data-f="${k}" data-v="${esc(v)}" aria-pressed="false">${esc(label(v))} <span class="n">${n}</span></button>`);
  };
  const epicLabel = (id) => epicGroups.find((g) => g.id === id)?.title ?? `#${id}`;
  const dims = [values("status", (v) => v.charAt(0).toUpperCase() + v.slice(1)), values("epic", epicLabel), values("preset", (v) => v), values("platform", (v) => v)].filter((d) => d.length > 1);
  const sorts = [...(dated ? [["changed", "Changed"], ["created", "Created"]] : []), ["number", "Number"]];
  const chapter = (g) => {
    const meta = [count(g.stories.length, "story", "stories"), g.purpose].filter(Boolean).join(" · ");
    return `<div class="sb-fold sb-chapter"${g.id ? ` data-epic="${esc(g.id)}"` : ""} data-fold="${g.section ? "section" : "epic"}-${key(g)}"${g.section ? ` data-section="${key(g)}"${startShut(g)}` : ""}><div class="sb-fh" data-fold-head role="button" tabindex="0" aria-expanded="true">${icon("down", "sm sb-chev")}${g.section && hasIcon(g.icon) ? icon(g.icon) : ""}<b>${esc(g.title)}</b>${!g.section && g.id && /^\d+$/.test(g.id) ? (g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">#${esc(g.id)}</a>` : `<span class="mono xs faint">#${esc(g.id)}</span>`) : ""}<span class="sb-meta" title="${esc(meta)}"><span class="sb-count">${count(g.stories.length, "story", "stories")}</span>${g.purpose ? `<span class="sb-purpose"> · ${esc(g.purpose)}</span>` : ""}</span>${g.section ? `<span class="sb-say">${mix(g.stories)}<span>${esc(sayMix(g.stories).replaceAll(", ", " · "))}</span></span>` : ""}</div><div class="sb-fold-body">${g.stories.map(sline).join("") || (g.id ? `<p>No stories yet.</p>` : "")}</div></div>`;
  };
  // Two ways to group only when the kit has both.
  const both = sectioned && chapters.length > 0;
  const home = stories.length
    ? [
        `<div class="sb-kpis">${kpi("Stories", stories.length, sectioned ? count(sections.length, "section", "sections") : chapters.length ? count(chapters.length, "epic", "epics") : "")}${kpi(proofOn ? "Checks proven" : "Checks done", done, `of ${checks.length}`)}${kpi("Open questions", openQs)}${kpi("Waiting on you", needCount, "", needCount ? "warn" : "")}</div>`,
        `<div class="sb-box" id="sb-needs"><div class="sb-box-h"><b>Needs you</b><span class="chip warn">${needCount}</span></div>${kitNeeds.map(kitNeed).join("")}${conflicts.join("")}${old.join("")}${waiting.map((s) => need(s, [WHY[s.status], s.brief ? "brief, no screens yet" : "", `v${s.version}`, s.history.length ? count(s.history.length, "past version", "past versions") : "", ...(behind.waiting.get(s.slug) ?? []).map(said), ...asks(s)].filter(Boolean).join(" · "))).join("")}${roll}${needCount ? "" : `<div class="sb-need"><span class="sb-why">Nothing needs you: no story waits for approval, none is changed or reopened, no two stories conflict${proofOn ? ", and every built story is proven" : ""}.</span></div>`}</div>`,
        building.length ? `<div class="sb-box" id="sb-flight"><div class="sb-box-h"><b>Being built</b><span class="chip acc">${building.length}</span></div>${building.map((s) => need(s, standing(s))).join("")}</div>` : "",
        dims.length || sorts.length > 1 || both ? `<div class="sb-bar" id="sb-filters">${dims.flat().join("")}${both ? `<span class="sb-pick"><span class="lbl">Group by</span><span class="seg"><button type="button" data-hg="section" aria-pressed="true">Section</button><button type="button" data-hg="epic" aria-pressed="false">Epic</button></span></span>` : ""}${sorts.length > 1 ? `<span class="sb-pick"><span class="lbl">Sort</span><span class="seg">${sorts.map(([k, l]) => `<button type="button" data-sort="${k}" aria-pressed="${k === sort}">${l}</button>`).join("")}</span></span>` : ""}</div>` : "",
        ...(both ? [`<div class="sb-by sb-secs" data-hby="section">${groups.map(chapter).join("\n")}</div>`, `<div class="sb-by" data-hby="epic" hidden>${epicGroups.map(chapter).join("\n")}</div>`] : sectioned ? [`<div class="sb-by sb-secs">${groups.map(chapter).join("\n")}</div>`] : groups.map(chapter)),
      ].join("\n")
    : `${kitNeeds.length ? `<div class="sb-box" id="sb-needs"><div class="sb-box-h"><b>Needs you</b><span class="chip warn">${kitNeeds.length}</span></div>${kitNeeds.map(kitNeed).join("")}</div>` : ""}<div class="empty">${icon("list")}<b>No stories yet</b><span>${kitNeeds.length ? "Fix what the kit needs above, then write" : "The kit is ready. Write"} the first story with <span class="mono">/story &lt;what a user does&gt;</span>.</span>${kit ? `<a class="btn" href="#kit">Open the kit</a>` : ""}</div>`;

  // Map: every story by epic, its builds-on links drawn when picked (map.mjs draws the markup, the client the lines).
  const mapView = stories.length ? mapHtml(groups.map((g) => ({ ...g, stories: g.stories.map((s) => ({ ...s, tone: STRIP[s.status] ?? "" })) })), sectioned ? { epics: chapters.map((c) => [c.id, c.title]) } : {}) : "";
  const linkCount = stories.reduce((n, s) => n + (s.buildsOn?.length ?? 0), 0);

  // Checks: grouped by story (or by status); ID, status and where never wrap.
  const problemBox = problems.length
    ? `<div class="sb-warnbox" role="note">${icon("warn")}<div>${problems.map((p) => `<b>${esc(p.file)} row ${esc(p.id)} has ${p.cells} cells, expected ${p.expected}.</b><p>${esc(problemText(p).replace(/^row \S+ has \d+ cells, expected \d+\. /, ""))}</p>`).join("")}</div></div>`
    : "";
  const stepLabel = (c) => (c.step ? `${c.step}${c.stepTitle ? ` · ${c.stepTitle}` : ""}` : "");
  const where = (c, by) => {
    const s = c.file && byFile.get(c.file);
    if (!s) return `<span class="mute" title="${esc(c.flow)}">${esc(c.flow)} · not in this kit</span>`;
    const label = by === "story" ? stepLabel(c) || nameOf(s) : `${nameOf(s)}${c.step ? ` · step ${c.step}` : ""}`;
    return `<a href="#${route(s)}" data-jump="${esc(c.id)}" title="${esc(`${s.title}${c.step ? `, step ${c.step}${c.stepTitle ? `: ${c.stepTitle}` : ""}` : ""}`)}">${esc(label)}</a>`;
  };
  // Under proof, the Status column is a proof chip: proven, unproven, failed (the only red), else the plain status.
  // A proof chip opens to its evidence, the result, the date and who ran it.
  const evLine = (c) => {
    const p = c.proof;
    const ev = p.evidence.length
      ? p.evidence.map((e) => `<span class="sb-evid${e.ok ? "" : " no"}" title="${esc(e.ok ? e.kind : e.why)}">${icon(e.kind === "shot" ? "camera" : e.kind === "pr" ? "external" : "check")}${esc(e.label)}</span>`).join("")
      : "";
    const on = p.verified?.standIns?.length ? ` on stand-ins: ${p.verified.standIns.join(", ")}` : "";
    const who = p.verified?.result && (p.verified.ran ? `ran by ${p.verified.by}${on}` : p.how === "picture" ? `looked at by ${p.verified.by}` : `typed by ${p.verified.by}`);
    const v = p.verified?.result ? `<span>${esc(p.verified.result)} · ${esc(day(p.verified.date) || p.verified.date)} · ${esc(who)}</span>` : "";
    return `<div class="sb-ev" id="ev-${esc(c.id)}" hidden>${ev}${v}${p.why ? `<span class="sb-evwhy">${esc(p.why)}</span>` : ""}</div>`;
  };
  const stateLabel = (st) => st.charAt(0).toUpperCase() + st.slice(1);
  const stateChip = (c) =>
    c.proof && ["proven", "unproven", "failed"].includes(c.state)
      ? `<button type="button" class="sb-proof ${esc(c.state)}" data-ev="${esc(c.id)}" aria-expanded="false" aria-controls="ev-${esc(c.id)}" title="${esc(c.proof.why || "Show the evidence")}">${c.state === "proven" ? icon("check") : ""}${esc(c.state)}</button>${c.proof.how && c.proof.how !== "ran" ? `<span class="sb-how">${esc(c.proof.how)}</span>` : ""}`
      : chip(c.status) || `<span class="chip">${esc(c.status)}</span>`;
  const checkRow = (c, by) => `<tr data-status="${esc(c.state)}"><td class="fit id">${esc(c.id)}</td><td class="txt">${esc(c.check)}${c.proof && ["proven", "unproven", "failed"].includes(c.state) ? evLine(c) : ""}</td><td class="fit st">${stateChip(c)}</td><td class="fit where">${where(c, by)}</td></tr>`;
  const regTable = (rows, by) => `<table class="sb-reg"><thead><tr><th>ID</th><th>Check</th><th>${proofOn ? "Proof" : "Status"}</th><th>${by === "story" ? "Step" : "Story"}</th></tr></thead><tbody>${rows.map((c) => checkRow(c, by)).join("")}</tbody></table>`;
  // shut: "shut" starts folded, "phone" starts folded on a phone only; what the reader opens or folds is remembered.
  const fold = (id, title, meta, inner, shut = "") => `<div class="sb-fold" data-fold="${esc(id)}"${shut ? ` data-fold-default="${shut}"` : ""}><div class="sb-fh" data-fold-head role="button" tabindex="0" aria-expanded="true">${icon("down", "sm sb-chev")}<b>${title}</b><span class="sb-meta">${meta}</span></div>${inner}</div>`;
  const outside = checks.filter((c) => !c.file);
  const byStory = [
    ...stories.map((s) => ({ s, rows: checks.filter((c) => c.file === s.file) })).filter((g) => g.rows.length).map(({ s, rows }) => fold(`checks-${route(s)}`, esc(s.title), s.proof ? esc(s.proof.sentence) : `${rows.filter((c) => c.status === "done").length} of ${rows.length} done`, regTable(rows, "story"))),
    outside.length ? fold("checks-outside", "Not in this kit", `${outside.length} ${outside.length === 1 ? "check" : "checks"}`, regTable(outside, "status")) : "",
  ].join("\n");
  const order = proofOn ? PROOF_ORDER : CHECK_ORDER;
  const statuses = [...order.filter((x) => checks.some((c) => c.state === x)), ...new Set(checks.map((c) => c.state).filter((x) => !order.includes(x)))];
  const byStatus = statuses.map((st) => { const rows = checks.filter((c) => c.state === st); return fold(`checks-status-${st}`, esc(stateLabel(st)), count(rows.length, "check", "checks"), regTable(rows, "status")); }).join("\n");
  const checksView = checks.length
    ? [
        `<div class="sb-bar">${statuses.map((st) => `<button class="sb-fchip" type="button" data-cf="${esc(st)}" aria-pressed="false">${esc(stateLabel(st))} <span class="n">${checks.filter((c) => c.state === st).length}</span></button>`).join("")}<span class="lbl">Group by</span><span class="seg"><button type="button" data-gb="story" aria-pressed="true">Story</button><button type="button" data-gb="status" aria-pressed="false">Status</button></span></div>`,
        problemBox,
        `<div class="sb-groups" data-by="story">${byStory}</div>`,
        `<div class="sb-groups" data-by="status" hidden>${byStatus}</div>`,
      ].join("\n")
    : `${problemBox}<p class="xs mute">No checks yet. Stories add them to stories/checks.md.</p>`;

  // Decisions: grouped by the story they were made in, newest first; a headline, the reasoning, the date.
  const idNum = (id) => Number((String(id).match(/\d+/) || [0])[0]);
  const newest = (a, b) => String(b.date).localeCompare(String(a.date)) || idNum(b.id) - idNum(a.id);
  const decGroups = [...new Set(decisions.map((d) => d.from))].map((from) => {
    const items = decisions.filter((d) => d.from === from).sort(newest);
    return { from, s: byFile.get(`${from}.html`) ?? null, items, latest: items[0]?.date ?? "" };
  }).sort((a, b) => String(b.latest).localeCompare(String(a.latest)) || (a.s?.num ?? Infinity) - (b.s?.num ?? Infinity));
  // Under a decision: what it is about, what it replaced, and the stories that follow it or would change it.
  const slugLink = (slug) => { const s = stories.find((x) => x.slug === slug); return s ? `<a href="#${route(s)}">${esc(nameOf(s))}</a>` : esc(slug); };
  const decOf = (d) => {
    if (d.by) return "";
    const line = [
      d.about.length ? `About ${esc(d.about.join(", "))}` : "",
      d.replaces?.length ? `Replaces ${d.replaces.map((id) => `<a href="#decisions-${esc(id)}">${esc(id)}</a>`).join(", ")}` : "",
      d.followers?.length ? `Followed by ${d.followers.map(slugLink).join(", ")}` : "",
      d.changers?.length ? `${d.changers.map(slugLink).join(", ")} would change it` : "",
    ].filter(Boolean);
    return line.length ? `<span class="of">${line.map((x) => `<span>${x}</span>`).join("")}</span>` : "";
  };
  const decRow = (d, s) =>
    `<div class="sb-dec${d.by ? " old" : ""}" data-dec-id="${esc(d.id)}" data-epic="${esc(s?.epic ?? "")}" data-text="${esc(`${d.id} ${d.decision} ${d.about.join(" ")}`.trim().toLowerCase())}"><span class="id">${esc(d.id)}</span><span class="hl">${esc(d.headline)}</span><span class="dt">${esc(day(d.date) || d.date)}</span>${d.why ? `<span class="why">${esc(d.why)}</span>` : ""}${d.by ? `<span class="by">superseded by ${esc(d.by)}</span>` : ""}${decOf(d)}</div>`;
  const decEpics = epicGroups.filter((g) => g.id && decGroups.some((x) => x.s?.epic === g.id));
  const decisionsView = decisions.length
    ? [
        `<div class="sb-bar"><button class="sb-fchip" type="button" data-df="" aria-pressed="true">All stories</button>${decEpics.length > 1 ? decEpics.map((g) => `<button class="sb-fchip" type="button" data-df="${esc(g.id)}" aria-pressed="false">${esc(g.title)}</button>`).join("") : ""}${decisions.some((d) => d.by) ? `<button class="sb-fchip" type="button" data-df="hide" aria-pressed="false">Hide superseded</button>` : ""}<label class="input sm">${icon("search")}<input id="sb-dq" type="search" placeholder="Search decisions" autocomplete="off" aria-label="Search decisions"></label></div>`,
        ...decGroups.map((g) => fold(`decisions-${g.from}`, g.s ? esc(g.s.title) : `${esc(g.from)} <span class="xs mute">· not in this kit</span>`, `${count(g.items.length, "decision", "decisions")}${g.latest ? ` · ${esc(day(g.latest) || g.latest)}` : ""}`, g.items.map((d) => decRow(d, g.s)).join(""))),
      ].join("\n")
    : `<p class="xs mute">No decisions yet. Answered open questions land in stories/decisions.md.</p>`;

  // Style: STYLE.md's rules in the file's groups, each with its full text and the words it came from (D-28), the
  // stories that bent it in their newest design review, then the retired rules, folded.
  const storyLink = (slug) => { const s = stories.find((x) => x.slug === slug); return s ? `<a href="#${route(s)}">${esc(s.title)}</a>` : esc(slug); };
  const decisionIds = new Set(decisions.map((d) => d.id));
  const bentIn = (r) => new Set(r.bent.map((b) => b.slug)).size;
  const ruleRow = (r, old = false) => {
    const n = bentIn(r);
    const to = old ? (r.title.match(/\(to ([^)]+)\)$/) || [])[1] : null;
    const title = (to ? r.title.replace(/\s*\(to [^)]+\)$/, "") : r.title).replace(/[,;:]$/, "");
    const source = r.sources.map((x) => [inline(x.text).replace(/\bD-\d+\b/g, (id) => (decisionIds.has(id) ? `<a href="#decisions-${id}">${id}</a>` : id)), ...x.stories.map(storyLink)].join(" · ")).join(" · ");
    const lines = r.bent.map((b) => `<span class="by">${storyLink(b.slug)} · v${esc(b.version)} · ${esc(b.why)}</span>`).join("");
    const words = `${r.id} ${r.title} ${r.text} ${r.sources.map((x) => x.text).join(" ")}`.toLowerCase();
    return `<div class="sb-dec sb-rule${old ? " old" : ""}${n ? " bent" : ""}" data-rule-id="${esc(r.id)}" data-text="${esc(words)}"><span class="id">${esc(r.id)}</span><span class="hl">${inline(title)}</span><span class="dt">${n ? `<button type="button" class="chip" data-bent aria-expanded="false">bent in ${count(n, "story", "stories")}</button>` : to ? `to ${esc(to)}` : ""}</span>${r.text ? `<span class="why">${inline(r.text)}</span>` : ""}${source ? `<span class="by">${source}</span>` : ""}${n ? `<div class="sb-bents" hidden>${lines}</div>` : ""}</div>`;
  };
  const rules = style ? style.groups.flatMap((g) => g.rules) : [];
  const groupId = (name) => `style-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const mostBent = [...rules].sort((a, b) => bentIn(b) - bentIn(a) || a.n - b.n);
  const styleMeta = style ? [`${count(style.count, "rule", "rules")} from your comments`, style.retired.length ? `${style.retired.length} retired` : "", `${style.file}${style.commit ? ` @${style.commit}` : ""}`].filter(Boolean).join(" · ") : "";
  const styleView = style
    ? [
        `<div class="sb-bar"><label class="input sm sb-sq">${icon("search")}<input id="sb-sq" type="search" placeholder="Filter rules" autocomplete="off" aria-label="Filter rules"></label><span class="lbl">Sort</span><span class="seg"><button type="button" data-ss="group" aria-pressed="true">By group</button><button type="button" data-ss="bent" aria-pressed="false">Most bent</button></span></div>`,
        `<div class="sb-groups" data-sby="group">${style.groups.map((g, i) => fold(groupId(g.name), esc(g.name), count(g.rules.length, "rule", "rules"), g.rules.map((r) => ruleRow(r)).join(""), i ? "phone" : "")).join("\n")}${style.retired.length ? fold("style-retired", "Retired", count(style.retired.length, "rule", "rules"), style.retired.map((r) => ruleRow(r, true)).join(""), "shut") : ""}</div>`,
        `<div class="sb-groups" data-sby="bent" hidden>${fold("style-bent", "Most bent first", count(rules.filter(bentIn).length, "rule bent", "rules bent"), mostBent.map((r) => ruleRow(r)).join(""))}</div>`,
      ].join("\n")
    : "";

  const base = storybookData(index);
  const data = JSON.stringify({
    kitName,
    estimate: ESTIMATE,
    summary,
    mapMeta: `${count(stories.length, "story", "stories")} · ${count(linkCount, "link", "links")}`,
    sort,
    ...base,
    model: undefined,
    tables: undefined,
    ...(dataPage ? { dataMeta: dataPage.meta, dataAreas: dataPage.areas } : {}),
    style: base.style && { meta: styleMeta, ...base.style },
  }).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(kitName)} · storybook</title>
<link rel="icon" type="image/svg+xml" href="${KITFLOW_MARK}">
<style>${css}${SHELL_CSS}${dataPage ? MODEL_CSS : ""}</style>
</head>
<body class="sb">
${icons}
<div class="sb-app">
<div class="sb-navcol">
<nav class="sb-side" aria-label="Storybook">
${side}
</nav>
<nav class="sb-rail" aria-label="Storybook, folded">
${rail}
</nav>
</div>
<div id="sb-grip" class="sb-grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Sidebar width" aria-valuemin="180" aria-valuemax="600" aria-valuenow="248" title="Drag to resize, double-click to reset"></div>
<div class="sb-main">
<div class="sb-top"><button id="sb-menu" class="ib" type="button" aria-label="Stories" aria-expanded="false">${icon("menu", "")}</button><button id="sb-fold" class="ib" type="button" aria-label="Fold the sidebar" aria-pressed="false" title="Fold the sidebar ( [ )">${icon("left", "")}</button><a id="sb-back" class="sb-back" hidden>${icon("arrow-left")}<span></span></a><span class="sb-name"><a id="sb-crumb" class="sb-crumb"></a><h3 id="sb-title">${esc(kitName)} storybook</h3></span><span id="sb-state" class="sb-state"></span><span id="sb-meta" class="xs mute">${esc(summary)}</span><span class="grow"></span><span id="sb-width" class="seg" hidden></span><span id="sb-pager" class="row" hidden><a id="sb-prev" class="ib" title="Previous">${icon("arrow-left", "")}</a><span id="sb-pos" class="xs mute"></span><a id="sb-next" class="ib" title="Next">${icon("arrow-right", "")}</a><a id="sb-own" class="ib" title="Open on its own" target="_blank">${icon("external", "")}</a></span><button class="ib sb-topfind" type="button" data-find aria-label="Search">${icon("search", "")}</button><span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span>${kitflowTag("sb-kitflow")}</div>
<div class="sb-stage">
<div class="sb-body">
<section data-view="home">
${home}
<p class="xs faint">Built by kit/build.mjs. The next build replaces this page; edit the stories, not this file.</p>
</section>
<section data-view="map" hidden>
${mapView}
</section>
${dataPage ? `<section data-view="data" hidden>\n${dataPage.html}\n</section>\n` : ""}<section data-view="checks" hidden>
${checksView}
</section>
<section data-view="decisions" hidden>
${decisionsView}
</section>
${style ? `<section data-view="style" hidden>\n${styleView}\n</section>\n` : ""}<section data-view="page" hidden><div class="sb-frames"><iframe id="sb-frame" title="Story"></iframe></div></section>
</div>
<aside id="sb-part" class="sb-part" tabindex="-1" aria-label="Kit part" hidden></aside>
</div>
</div>
</div>
<div class="sb-scrim"></div>
<div id="sb-pal" class="sb-pal-wrap" hidden><div class="sb-pal" role="dialog" aria-modal="true" aria-label="Search"><label class="sb-q">${icon("search", "")}<input id="sb-q" type="text" placeholder="Search ${esc(searches)}" autocomplete="off" aria-label="Search ${esc(searches)}"><span class="kbd">esc</span><button class="btn ghost" type="button" data-close>Cancel</button></label><div id="sb-scope" class="sb-scope" role="group" aria-label="Search in"></div><div id="sb-hits" class="sb-hits"></div><div class="sb-ft"><span><span class="kbd">↑</span> <span class="kbd">↓</span> move</span><span><span class="kbd">↵</span> open</span><span><span class="kbd">esc</span> close</span></div></div></div>
<script type="application/json" id="sb-data">${data}</script>
${runtime}
${dataPage ? `<script src="data-model.js"></script>\n` : ""}${client ? `<script>${withSearch(client)}</script>` : ""}
</body>
</html>
`;
}

function esc(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Stories that are only a brief so far: stories/<slug>.brief.md with no src/flow-<slug>.html yet.
export function briefOnly(kitDir) {
  const dir = join(kitDir, "stories");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".brief.md"))
    .map((n) => n.slice(0, -".brief.md".length))
    .filter((slug) => !existsSync(join(kitDir, "src", `flow-${slug}.html`)))
    .sort();
}

// A brief-only story's page, written like a src page (kit:type brief), so build.mjs builds it as it builds the
// others and the storybook opens it where the flow page will be. It shows the brief itself, rendered.
export function briefSource(kitDir, slug, { kitTitle = "Kit" } = {}) {
  const raw = readFileSync(join(kitDir, "stories", `${slug}.brief.md`), "utf8");
  const f = frontmatter(join(kitDir, "stories", `${slug}.brief.md`)) ?? {};
  const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const title = String(f.title ?? slug).trim();
  const status = String(f.status ?? "draft").trim();
  const version = String(f.version ?? "1").trim();
  const screens = (body.split(/^## Screens[^\n]*$/m)[1]?.split(/^## /m)[0] ?? "").split("\n").filter((l) => /^\d+\.\s/.test(l)).length;
  const checks = new Set(body.match(/\b[A-Z]{1,3}\d+\.\d+\b/g) ?? []).size;
  const open = (body.split(/^## Open[^\n]*$/m)[1]?.split(/^## /m)[0] ?? "").split("\n").filter((l) => /^\s*(?:[-*]|\d+\.)\s+/.test(l) && !/^\s*(?:[-*]|\d+\.)\s+approved?\b/i.test(l)).length;
  const metaTag = (name, value) => (value === "" ? "" : `<meta name="kit:${name}" content="${esc(value)}">\n`);
  const facts = [f.preset && `Preset ${f.preset}`, f.platform && `platform ${f.platform}`, Array.isArray(f.roles) && f.roles.length && `for ${f.roles.join(", ")}`, f.stores_data && `stores data: ${f.stores_data}`].filter(Boolean).join(" · ");
  const label = [`brief · v${version}`, f.number ? `story ${f.number}` : ""].filter(Boolean).join(" · ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="kit:type" content="brief">
${metaTag("preset", String(f.preset ?? ""))}${metaTag("status", status)}${metaTag("version", version)}${metaTag("epic", issueList(f.epic).join(", "))}${metaTag("issues", issueList(f.issues).join(", "))}${metaTag("screens", String(screens))}${metaTag("checks", String(checks))}${metaTag("open", String(open))}<title>Brief · ${esc(title)}</title>
<style>/*KIT_CSS*/</style>
</head>
<body>
<!--KIT_ICONS-->
<div class="kit-bar">
  <a href="kit.html"><b>${esc(kitTitle)}</b></a><span class="chip line">${esc(label)}</span>
  <span class="grow"></span>
  <span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span>
</div>
<div class="page">
  <div class="flow-head"><h1>${esc(title)}</h1><span class="grow"></span><span class="chip line">brief, no screens yet</span><span class="chip ${TONE[status] ?? ""}">${esc(status)} · v${esc(version)}</span></div>
  <p class="lede xs mute">This story is a brief so far: no screens are drawn yet. ${status === "for approval" ? "Approve it, or say what to change, and the screens are drawn next." : "The screens are drawn once it is approved."}${facts ? ` ${esc(facts)}.` : ""}</p>
${markdown(body).replace(/(<h2 class="sec-hd">Story<\/h2>\n)<p>/, '$1<p class="story">')}
</div>
</body>
</html>
`;
}

// The little markdown a brief uses: ## headings, paragraphs, - and 1. lists, | tables |, **bold**, \`code\`.
// Links keep their words only, and a URL is shown as text, so the page stays self-contained.
const inline = (t) =>
  esc(t)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, '<span class="mono">$1</span>')
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/:\/\//g, "&#58;//");
export function markdown(md) {
  const out = [];
  const lines = String(md).replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      out.push(h[1].length <= 2 ? `<h2 class="sec-hd">${inline(h[2])}</h2>` : `<h3>${inline(h[2])}</h3>`);
      i++;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cellsOf = (r) => r.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      const body = rows.filter((r) => !/^\s*\|[\s:|-]+\|?\s*$/.test(r)).map(cellsOf);
      const [head, ...rest] = body;
      out.push(`<table class="tbl"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rest.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    const list = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (list) {
      const ordered = /\d/.test(list[2]);
      const itemsOut = [];
      while (i < lines.length && lines[i].trim()) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (m && m[1].length <= list[1].length) itemsOut.push(m[3]);
        else if (itemsOut.length) itemsOut[itemsOut.length - 1] += `\n${lines[i].trim()}`;
        else break;
        i++;
      }
      const item = (t) => {
        const [first, ...sub] = t.split("\n");
        const subs = sub.map((x) => x.replace(/^([-*]|\d+\.)\s+/, "")).filter(Boolean);
        return `<li>${inline(first)}${subs.length ? `<ul>${subs.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>` : ""}</li>`;
      };
      out.push(`<${ordered ? "ol" : "ul"}>${itemsOut.map(item).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*(?:[-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) { out.push(`<p>${inline(lines[i++])}</p>`); continue; }
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

// The story's number: "flow N" in its header, else the brief's number:. Used for order, never shown as a name.
export function storyNumber(kitDir, slug, raw) {
  const head = (raw.match(/class="[^"]*\bflow-head\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] ?? "";
  const fromHead = text(head).match(/\bflow (\d+)\b/i);
  if (fromHead) return Number(fromHead[1]);
  const brief = join(kitDir, "stories", `${slug}.brief.md`);
  const fromBrief = existsSync(brief) && readFileSync(brief, "utf8").match(/^number:\s*(\d+)/m);
  return fromBrief ? Number(fromBrief[1]) : null;
}
