// The parts of a design kit: every captioned figure of the kit page, with its name, its address and its rule; the
// steps that use each one; and what in the kit needs attention. The build writes the answers onto the kit page and
// into the storybook, and ask.mjs prints them, so they can't differ. Nothing is stored: it is worked out from the
// kit page and the stories each time. Owns the verbs part and attention. Copied from the plugin, don't edit.
//   <figure data-part="toast">              the class that is the part; where it is drawn, the part is used
//   <figure data-apart="menu: opens up">    looks like the part "menu" and stays apart, with the reason
//   <figure data-code="src/ui/toast.tsx#Toast">  the component that draws it in the app: a file from the project's root,
//                                           and a name in it. Checked at every build (codeLinks).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { cssClasses, expandScreens, readParts } from "./screens.mjs";
import { differText, LOOK_CSS, lookCard } from "./look.mjs";
import { closest } from "./search.mjs";
import { text } from "./validate.mjs";

const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
const plain = (html) => text(String(html).replace(/<span\b[^>]*\bclass="[^"]*\bnew\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ""));
const attr = (attrs, name) => (attrs.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1] ?? "";
const words = (key) => key.replaceAll("-", " ").trim().replace(/^./, (c) => c.toUpperCase());
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ESTIMATE = "Counted from the class on each step's screens";

// Comments, styles and scripts become spaces, so every position still fits the page they came from.
const quiet = (html) => html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, (x) => " ".repeat(x.length));

// The page's sections and figures in order. A figure may hold others (a game part has one per device); only the
// outer one is a part, and a heading inside it is part of its demo.
function outline(html) {
  const out = [];
  const page = quiet(html);
  let depth = 0, fig = null, wrap = null;
  for (const m of page.matchAll(/<(\/?)figure\b([^>]*)>|<(\/?)section\b([^>]*)>|<h([23])\b([^>]*)>([\s\S]*?)<\/h\5>/gi)) {
    if (m[2] !== undefined && !m[1]) { if (!depth++) fig = { figure: m[2], at: m.index, from: m.index + m[0].length }; }
    else if (m[1]) { if (depth && !--depth) out.push({ ...fig, to: m.index, inner: page.slice(fig.from, m.index) }); }
    else if (depth) continue;
    else if (m[4] !== undefined) wrap = m[3] ? null : attr(m[4], "id");
    else if (m[5] === "2") out.push({ section: plain(m[7]), id: attr(m[6], "id") || wrap || "", own: Boolean(attr(m[6], "id")), at: m.index });
    else out.push({ heading: plain(m[7]) });
  }
  return out;
}

const TITLE = /^\s*<h3\b[^>]*>([\s\S]*?)<\/h3>/i; // a figure that starts with its own name
const idsIn = (html) => new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const free = (taken, base) => { let id = base; for (let n = 2; taken.has(id); n++) id = `${base}-${n}`; taken.add(id); return id; };

// { parts, sections }. A part's name: the heading its figure starts with, or the
// one right above it, else its data-part or id in words, else the
// bold words its caption starts with, else the caption's first words. id is its address: the figure's own, or
// part-<name>. key is the class that is the part, "" when nobody has named it. shot: a game part, a picture of the
// engine's own, which stories place by name, so its uses are exact.
export function readKit(html) {
  const parts = [], sections = [];
  const taken = idsIn(html);
  let section = null, heading = "";
  for (const x of outline(html)) {
    if (x.section !== undefined) {
      section = { id: x.id || free(taken, slug(x.section) || "section"), title: x.section, parts: 0, at: x.at, own: x.own };
      sections.push(section);
      heading = "";
    } else if (x.heading !== undefined) heading = x.heading;
    else {
      const own = attr(x.figure, "id");
      const shot = !attr(x.figure, "data-part") && /\bpart\b/.test(attr(x.figure, "class")) && own.startsWith("part-");
      const key = shot ? own.slice(5) : attr(x.figure, "data-part").trim();
      const caption = [...x.inner.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)].at(-1)?.[1] ?? "";
      const said = plain(caption);
      const rule = shot && said.startsWith(`${key} `) ? said.slice(key.length + 1) : said;
      const lead = plain(caption.replace(/^\s*<span\b[^>]*\bnew\b[\s\S]*?<\/span>/i, "").match(/^\s*<b>([\s\S]*?)<\/b>/i)?.[1] ?? "").replace(/[.:;,]$/, "");
      const first = rule.split(/(?<=[.:;])\s|,\s/)[0].replace(/[.:;]$/, "");
      const name = plain(x.inner.match(TITLE)?.[1] ?? "") || heading || (key && words(key)) || (own && words(own.replace(/^part-/, ""))) || lead || (first.length > 60 ? `${first.slice(0, first.lastIndexOf(" ", 60))}…` : first) || "Part";
      const body = x.inner.replace(TITLE, "").replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, "");
      parts.push({ id: own || free(taken, `part-${slug(key || name)}`), name, key, shot, section: section?.title ?? "", rule, apart: attr(x.figure, "data-apart"), code: shot ? "" : attr(x.figure, "data-code").trim(), classes: [...new Set([...body.matchAll(/\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean))], body, at: x.at, to: x.to, own: Boolean(own), foundation: /^foundations?$/i.test(section?.title ?? "") });
      if (section) section.parts++;
      heading = "";
    }
  }
  return { parts, sections };
}

// What is wrong with the names themselves. Warnings: a wrong name counts nothing, and says so nowhere else.
export function partNameProblems({ parts }) {
  const out = [];
  const seen = new Set();
  for (const p of parts.filter((x) => x.key && !x.shot)) {
    if (seen.has(p.key)) out.push(`src/kit.html: two figures say data-part="${p.key}"; a part has one figure and one name`);
    else if (!p.classes.includes(p.key)) out.push(`src/kit.html: data-part="${p.key}" is no class in its own figure; it is the class that is the part, so its uses can be counted`);
    seen.add(p.key);
  }
  return out;
}

// The components a figure's data-code names, a comma between two: { path, name, from }, from being an installed package.
const unesc = (v) => v.replace(/&#(?:x([\da-f]{1,6})|(\d{1,7}));/gi, (_, h, d) => { const n = h ? parseInt(h, 16) : Number(d); return n <= 0x10ffff ? String.fromCodePoint(n) : _; }).replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
export function readCode(value) {
  return [...new Set(unesc(value).split(",").map((v) => v.trim()).filter(Boolean))].map((v) => {
    const at = v.lastIndexOf("#");
    const [file, name] = at < 0 ? [v, ""] : [v.slice(0, at).trim(), v.slice(at + 1).trim().replace(/^\./, "")];
    return file.startsWith("package:") ? { from: file.slice(8).trim(), path: "", name } : { path: file.replace(/^(?:\.\/)+/, ""), name };
  });
}

// "btn" is not in "btn-primary", nor "Toast" in "ToastList".
const EDGE = "[\\p{L}\\p{N}_$-]";
const holdsName = (source, name) => new RegExp(`(?<!${EDGE})${name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?!${EDGE})`, "u").test(source);

// A folder and what is asked of it, as the disk spells it: a Mac finds Toast.tsx under toast.tsx, and Linux doesn't.
function spelled(base, segments) {
  const out = [];
  for (const seg of segments) {
    let names = [];
    try { names = readdirSync(join(base, ...out)); } catch { return null; }
    const same = (n) => n.normalize("NFC") === seg.normalize("NFC");
    const real = names.find(same) ?? names.find((n) => n.toLowerCase() === seg.toLowerCase());
    if (!real) return null;
    out.push(real);
  }
  return out;
}

const gitTop = (dir) => { for (let d = dir; ; d = dirname(d)) { if (existsSync(join(d, ".git"))) return d; if (d === dirname(d)) return null; } };

// Whether the app still has what the kit page links: { linked, of: Map(part id → links), warnings, notes }, each link
// with state "there", "gone" (and why), "unchecked" (its first folder isn't beside the kit) or "package". Reads only the
// files that are named. A gone component is never an error (D-54). A game's parts come from its engine, so none is read.
export function codeLinks(kitDir, { parts }) {
  const root = resolve(kitDir, "..");
  const top = gitTop(root);
  const of = new Map(), warnings = [], away = new Map(), loose = [], lost = new Map();
  let foldered = 0;
  for (const p of parts.some((x) => x.shot) ? [] : parts.filter((x) => x.code)) {
    const label = `${p.name}${p.key ? ` (${p.key})` : ""}`;
    const links = [];
    for (const link of readCode(p.code)) {
      if (link.from !== undefined) { if (link.from) links.push({ ...link, state: "package" }); else warnings.push(`src/kit.html: ${label}: data-code names no package; write package:@acme/ui#Button`); continue; }
      const segments = link.path.split("/").filter((s) => s !== ".");
      const ups = segments.findIndex((s) => s !== "..");
      const inside = ups >= 0 && !segments.slice(ups).some((s) => s === ".." || s === "") && !/^(?:[a-z][\w+.-]*:|~|\/)|\\/i.test(link.path);
      const base = resolve(root, ...segments.slice(0, Math.max(0, ups)));
      const out = top && base !== top && !base.startsWith(join(top, "/"));
      if (!inside || out) { warnings.push(`src/kit.html: ${label}: data-code="${link.path}" ${inside ? "leaves the repository" : "is not a path"}; a link starts at the project's root, the folder the kit is in: src/ui/toast.tsx#Toast`); continue; }
      const rest = segments.slice(ups);
      const one = { ...link, state: "there" };
      links.push(one);
      if (rest.length > 1) {
        foldered++;
        const first = [...segments.slice(0, ups), rest[0]].join("/");
        if (!spelled(base, [rest[0]])) { one.state = "unchecked"; away.set(first, (away.get(first) ?? 0) + 1); continue; }
      }
      const look = () => {
        const real = spelled(base, rest);
        if (!real) return "isn't there";
        if (real.join("/").normalize("NFC") !== rest.join("/").normalize("NFC")) return `is spelled ${[...segments.slice(0, ups), ...real].join("/")}`;
        const file = join(base, ...real);
        try {
          if (statSync(file).isDirectory()) return "is a folder";
          if (!statSync(file).isFile()) return "can't be read";
          return !link.name || holdsName(readFileSync(file, "utf8"), link.name) ? "" : `has no ${link.name}`;
        } catch (e) { return e.code === "ENOENT" || e.code === "ELOOP" ? "isn't there" : "can't be read"; } // a link that leads nowhere, or no permission
      };
      const why = look();
      const settle = () => {
        if (!why) return;
        Object.assign(one, { state: "gone", why });
        lost.set(label, [...(lost.get(label) ?? []), `${link.path}, which ${why}${why.startsWith("has no") ? " any more" : ""}`]);
      };
      if (rest.length > 1) settle(); else loose.push([one, settle]);
    }
    if (links.length) of.set(p.id, links);
  }
  // A file with no folder says nothing about whether the app is here, so it follows the others.
  const gone = foldered > 0 && [...away.values()].reduce((a, b) => a + b, 0) === foldered;
  for (const [one, settle] of loose) { if (gone) one.state = "unchecked"; else settle(); }
  for (const [label, links] of lost) warnings.push(`src/kit.html: ${label} is linked to ${links.join(", and to ")}; fix data-code on its figure`);
  const notes = [...away].map(([folder, n]) => `note  code: ${count(n, "link")} under ${folder}/ ${n === 1 ? "wasn't" : "weren't"} checked: there is no ${folder}/ beside the kit`);
  return { linked: of.size, of, warnings, notes };
}

// One link in words, the same in every answer: "Toast in src/ui/toast.tsx".
export function codeText({ name, path, from, state, why }, tick = "") {
  const t = (v) => `${tick}${v}${tick}`;
  if (state === "gone") return `gone: ${t(path)} ${why.replace(/^(has no|is spelled) (.*)$/, (_, a, b) => `${a} ${t(b)}`)}`;
  if (from !== undefined) return `${name ? `${t(name)} from ` : ""}${t(from)}, a package`;
  return name ? `${t(name)} in ${t(path)}` : t(path);
}

// The kit parts one story's screens draw, in the order of its steps: { name, key, code, steps, estimate }. Empty until
// the kit has a link. A foundation (a color, an icon) counts only when somebody linked it.
export function storyParts(kit, slug) {
  if (!kit?.linked) return [];
  return kit.parts.flatMap((p) => {
    const steps = p.uses.find(([s]) => s === slug)?.[1];
    if (!steps || !p.key || (p.foundation && !p.code)) return [];
    const byHand = p.groups ? p.groups.some((g) => g.kind === "by hand" && g.uses.some(([s]) => s === slug)) : true;
    return [{ name: p.name, key: p.key, code: p.code ?? [], steps, estimate: byHand }];
  }).sort((a, b) => Number(a.steps[0]) - Number(b.steps[0]));
}

// Where a class or a game part is drawn: [[story, [steps]]]. stories: { slug, steps: [{ num, drawn, parts }] } from
// parseFlow, drawn being the class of each element on the step's screens.
const usesOf = (stories, has) => stories.map((s) => [s.slug, s.steps.filter(has).map((st) => st.num)]).filter((u) => u[1].length);
export function useCount(uses) {
  return { stories: uses.length, steps: uses.reduce((n, u) => n + u[1].length, 0) };
}
export function useText(uses) {
  const n = useCount(uses);
  return `${n.stories} ${n.stories === 1 ? "story" : "stories"}, ${n.steps} ${n.steps === 1 ? "step" : "steps"}`;
}

const LOOKS = 0.75; // the share of their classes two parts have in common before the build suggests a look
const FEW = 5; // fewer classes than this say nothing about a likeness
const TOP = 4;

// What a change to a part placed by name does to each story: a story that isn't approved yet takes it; an approved one,
// or a step that gets the part with an approved app screen, keeps the part it has; a copy is not reached. The first two
// are read from the mark the build leaves on a placed part, so they are exact.
function reachOf(stories, key, locked) {
  const mine = (st) => (st.placed ?? []).filter(([name]) => name === key);
  const takes = (s) => (st) => mine(st).some(([, screen]) => (screen ? !(screen in locked) : !s.settled));
  const of = (test) => stories.flatMap((s) => usesOf([s], test(s)));
  const all = (uses) => uses.every(([slug]) => stories.find((s) => s.slug === slug).settled);
  const n = (uses, one, many) => count(uses.length, one, many);
  const changes = of(takes);
  const keeps = of((s) => (st) => mine(st).length && !takes(s)(st));
  const hand = of(() => (st) => !mine(st).length && (st.own ?? []).some((c) => c.split(/\s+/).includes(key)));
  return [
    { kind: "changes", title: n(changes, "story changes with it", "stories change with it"), uses: changes },
    { kind: "keeps", title: `${n(keeps, all(keeps) ? "approved story keeps" : "story keeps", all(keeps) ? "approved stories keep" : "stories keep")} today's ${key}`, uses: keeps },
    { kind: "by hand", title: n(hand, `${all(hand) ? "older " : ""}story was drawn by hand`, `${all(hand) ? "older " : ""}stories were drawn by hand`), note: `No change to the kit's ${key} reaches ${hand.length === 1 ? "it" : "them"}.`, estimate: true, uses: hand },
  ].filter((g) => g.uses.length);
}

// The kit page read together with the stories: each part with its uses, the classes no part explains, what needs
// attention and which parts reach the most. css is kit.css; its own classes come after "Product components".
// marked: the parts a story can place by name, and locked the screen versions whose look is approved (screens.mjs).
// look: the kit's values against the app's, when the brief names the app's style file (look.mjs).
// code: the components the parts are linked to (codeLinks).
export function kitUse(html, stories, css = "", { marked = new Map(), locked = {}, look = null, code = null } = {}) {
  const { parts, sections } = readKit(html);
  const drawn = stories.filter((s) => s.steps.some((st) => st.drawn.length || st.parts.length));
  const holds = (key) => (st) => st.drawn.some((c) => c.split(/\s+/).includes(key));
  const list = parts.map((p) => {
    const groups = !p.shot && marked.has(p.key) ? reachOf(drawn, p.key, locked) : null;
    return { ...p, uses: p.key ? usesOf(drawn, p.shot ? (st) => st.parts.includes(p.key) : holds(p.key)) : [], ...(groups ? { groups } : {}), code: code?.of.get(p.id) };
  });

  // A class that always sits on something the kit shows is a variant of it.
  // The base's own classes, and the box around a step's frames, are the page's and not the product's. A game part is
  // a picture, so there are no classes to compare.
  const [base, product = ""] = css.split(/\/\* =+ *Product components/);
  const mine = parts.some((p) => p.shot) ? new Set() : cssClasses(product);
  for (const c of [...cssClasses(base), "step-frames"]) mine.delete(c);
  const shown = new Set(parts.flatMap((p) => p.classes));
  const known = new Set([...parts.map((p) => p.key).filter(Boolean), ...[...shown].filter((c) => mine.has(c))]);
  const elements = [...new Set(drawn.flatMap((s) => s.steps.flatMap((st) => st.drawn)))].map((c) => c.split(/\s+/));
  const loose = [...mine].filter((c) => !shown.has(c) && elements.some((e) => e.includes(c) && !e.some((x) => known.has(x))))
    .map((c) => ({ cls: c, uses: usesOf(drawn, holds(c)) }))
    .sort((a, b) => b.uses.length - a.uses.length || useCount(b.uses).steps - useCount(a.uses).steps || a.cls.localeCompare(b.cls));

  // Two parts drawn with nearly the same classes. A script can't tell a copy from a part shown twice on purpose, so
  // this only asks for a look; data-apart on either figure answers it. Page helpers (row, mute) don't count.
  const helpers = cssClasses(css.split(/\/\* =+ *Controls/)[0]);
  const core = (p) => p.classes.filter((c) => !helpers.has(c));
  const says = (a, b) => a.apart.split(";").some((x) => [b.key, slug(b.name)].filter(Boolean).includes(x.split(":")[0].trim()) && x.includes(":"));
  const alike = [];
  const web = list.filter((p) => !p.shot && !p.foundation);
  web.forEach((a, i) => web.slice(i + 1).forEach((b) => {
    const A = core(a), B = core(b), same = A.filter((c) => B.includes(c)).length, all = new Set([...A, ...B]).size;
    if (all >= FEW && same / all >= LOOKS && !says(a, b) && !says(b, a)) alike.push({ a, b, same, all });
  }));

  const first = (uses) => uses[0]?.[0];
  // Foundations are tokens and rules, not something a story draws, so they need no name and no use.
  const findings = [
    ...(look?.differ.length ? [{ kind: "differs", name: differText(look.differ.length), part: "kit-and-app", values: look.differ.map(({ name, called }) => ({ name, called })), fix: "ask the owner which side is right: node kit/ask.mjs look" }] : []),
    ...list.flatMap((p) => { const lost = (p.code ?? []).filter((c) => c.state === "gone"); return lost.length ? [{ kind: "gone", name: p.name, part: p.id, lost: lost.map(({ path, name, why }) => ({ path, name, why })), fix: `${lost.map((c) => `${c.path} ${c.why}`).join(", ")}: fix data-code on its figure` }] : []; }),
    ...(drawn.length ? list.filter((p) => p.key && !p.uses.length && !p.foundation).map((p) => ({ kind: "unused", name: p.name, part: p.id, fix: "draw it in a story, or take it out of the kit" })) : []),
    ...loose.map((l) => ({ kind: "unexplained", name: l.cls, part: `.${l.cls}`, stories: l.uses.length, first: first(l.uses), uses: l.uses, fix: `in ${count(l.uses.length, "story", "stories")}: add a figure for it, or use a part that does the same` })),
    ...alike.map(({ a, b, same, all }) => ({ kind: "alike", name: `${a.name}, ${b.name}`, part: a.id, other: b.id, same, all, fix: `${same} of ${all} classes are the same: merge them, or note why not with data-apart` })),
    ...list.filter((p) => !p.key && !p.foundation).map((p) => ({ kind: "no name", name: p.name, part: p.id, section: p.section, fix: `add data-part="the class that is the part" to its figure` })),
  ];
  const reach = list.filter((p) => p.uses.length && !p.foundation).sort((a, b) => b.uses.length - a.uses.length || useCount(b.uses).steps - useCount(a.uses).steps).slice(0, TOP).map((p) => ({ name: p.name, part: p.id, ...useCount(p.uses) }));
  return {
    parts: list.map(({ id, name, key, shot, section, rule, uses, groups, foundation, code: links }) => ({ id, name, key, section, rule, uses, exact: shot, ...(links ? { code: links } : {}), ...(groups ? { groups } : {}), ...(foundation ? { foundation } : {}), like: alike.flatMap((x) => (x.a.id === id ? [x.b.id] : x.b.id === id ? [x.a.id] : [])) })),
    sections: sections.map(({ id, title, parts: n }) => ({ id, title, parts: n })),
    loose, findings, reach, drawn: drawn.length,
    // Only a part drawn as HTML can be marked, so a game's pictures are not counted.
    unplaced: list.filter((p) => p.key && !p.shot && !p.foundation && !marked.has(p.key)).sort((a, b) => b.uses.length - a.uses.length || useCount(b.uses).steps - useCount(a.uses).steps).map((p) => ({ name: p.name, part: p.key, stories: p.uses.length })),
    marked: marked.size,
    ...(code?.linked ? { linked: code.linked } : {}),
    ...(code ? { said: { warnings: code.warnings, notes: code.notes } } : {}),
    look,
  };
}

// The stories of a list of uses under their section, else their epic, in the storybook's order. Runs in the browser
// too, so it uses nothing but its arguments.
export function usesBySection(uses, data) {
  const groups = new Map((data.sections || []).map((x) => [x.title, []]));
  for (const [slug, steps] of uses) {
    const story = data.stories.find((s) => s.slug === slug);
    if (!story) continue;
    const title = story.sectionTitle || (groups.size && data.sections.length ? "Not yet placed" : story.epicTitle || "Stories");
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push({ story, steps });
  }
  return [...groups].filter((g) => g[1].length).map(([title, list]) => ({ title, list }));
}

// The functions above that the storybook's page runs too; each uses only its arguments and the others.
export const PAGE_PARTS = [useCount, useText, usesBySection, codeHtml];

// The kit page as the build writes it: every section and part gets its address, each part the number of steps that
// use it, and the page starts with what needs attention. The links go through index.html, so they work in the
// storybook and in a kit page opened by itself.
export function kitPage(page, kit, nameOf = (s) => s) {
  const { parts, sections } = readKit(page);
  const edits = [];
  const say = new Map(kit.parts.map((p) => [p.id, p]));
  for (const x of sections) edits.push([x.at + 3, `${x.own || page.includes(`id="${x.id}"`) ? "" : ` id="${x.id}"`} data-kit-sec="${x.id}"`]);
  for (const p of parts) {
    if (!p.own) edits.push([p.at + 7, ` id="${p.id}"`]);
    const used = say.get(p.id);
    if (!used) continue;
    if (kit.linked && (used.code || !used.foundation)) edits.push([p.to, `<p class="kit-code">In the code: ${used.code ? used.code.map(codeHtml).join(", ") : "none linked yet"}</p>`]);
    if (used.foundation && !used.key) continue;
    const label = !used.key ? "No name yet" : used.uses.length ? `Used in ${useText(used.uses)}` : kit.drawn ? "No story uses it" : "";
    if (label) edits.push([p.to, `<p class="kit-used"><a href="index.html#kit~${encodeURIComponent(p.id)}">${label}</a></p>`]);
  }
  if (kit.look) {
    const home = sections.find((x) => /^foundation/i.test(x.title)) ?? sections[0];
    if (home) edits.push([page.indexOf("</h2>", home.at) + 5, `\n${lookCard(kit.look)}`]);
  }
  const top = attentionHtml(kit, nameOf);
  // In front of the first section, with the element that wraps it when there is one.
  const main = quiet(page).search(/<div class="page/i);
  const start = main < 0 ? -1 : quiet(page).slice(main).search(/(?:<section\b[^>]*>\s*)?<h2\b/i);
  if (start >= 0) edits.push([main + start, `${top}\n`]);
  // From the end, so a position stays right; at the same place the later one goes in first.
  let out = page;
  edits.map((e, i) => [...e, i]).sort((a, b) => b[0] - a[0] || b[2] - a[2]).forEach(([at, add]) => { out = out.slice(0, at) + add + out.slice(at); });
  return out.replace(/<\/head>/i, () => `${kit.look ? KIT_PAGE_CSS.replace("</style>", `${LOOK_CSS}\n</style>`) : KIT_PAGE_CSS}\n</head>`);
}

// A link on the kit page, and in the storybook's panel, which runs this too.
export function codeHtml(c) {
  const e = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  if (c.state === "gone") return `gone, ${/^has no/.test(c.why) ? `no <b>${e(c.name)}</b> in <span>${e(c.path)}</span>` : `<span>${e(c.path)}</span> ${e(c.why)}`}`;
  const at = `<span>${e(c.from ?? c.path)}</span>`;
  return c.name ? `<b>${e(c.name)}</b> ${at}` : at;
}

const KIT_PAGE_CSS = `<style>/* kitflow-kit-page */
.kit-att{margin:18px 0 0;border:1px solid var(--line);border-radius:var(--r-lg);background:var(--panel);overflow:hidden;font-size:var(--fs-sm)}
.kit-att-t{display:flex;align-items:center;gap:8px;padding:9px 14px;background:var(--sunk);font-weight:600}
.kit-att-t span{padding:0 7px;border-radius:6px;background:var(--warnb);color:var(--warn);font-size:var(--fs-xs)}
.kit-att-h{padding:10px 14px 2px;border-top:1px solid var(--line);font-size:var(--fs-xs);color:var(--mute)}
.kit-att a{display:flex;align-items:center;gap:10px;min-width:0;padding:8px 14px;border-top:1px solid var(--line);color:var(--ink2);text-decoration:none}
.kit-att .kit-att-h+a{border-top:0}
.kit-att a:hover{background:var(--sunk)}
.kit-att b{flex:0 1 auto;min-width:0;color:var(--ink);font-weight:500}
.kit-att b.cls{font-family:var(--mono);font-size:var(--fs-xs)}
.kit-att i{flex:1;min-width:0;font-style:normal;font-size:var(--fs-xs);color:var(--mute)}
.kit-att em{flex:none;font-style:normal;font-size:var(--fs-xs);color:var(--acc)}
.kit-att p{margin:0;padding:10px 14px;border-top:1px solid var(--line);color:var(--mute)}
.kit-att details{border-top:1px solid var(--line)}
.kit-att summary{padding:8px 14px;font-size:var(--fs-xs);color:var(--acc);cursor:pointer}
.page figure>h3:first-child{margin:0 0 10px}
.kit-used{margin:8px 0 0}
.kit-code{margin:8px 0 0;font-size:var(--fs-sm);color:var(--ink2);overflow-wrap:anywhere}.kit-code b,.kit-code span{font-family:var(--mono);font-size:var(--fs-xs)}.kit-code b{font-weight:600;color:var(--ink)}
.kit-used a{display:inline-block;padding:2px 8px;border:1px solid var(--line);border-radius:6px;background:var(--sunk);color:var(--ink2);font-size:var(--fs-xs);font-weight:500;text-decoration:none;position:relative}
.kit-used a:hover{border-color:var(--line2);color:var(--ink)}
@media (max-width:720px){.kit-att a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px;min-height:44px;align-content:center}.kit-att b,.kit-att i{grid-column:1}.kit-att em{grid-area:1/2/3/3;align-self:center}.kit-att summary{min-height:44px;box-sizing:border-box;padding-top:14px}.kit-used a::after{content:"";position:absolute;inset:-12px 0}}
</style>`;

const KINDS = [
  ["differs", "The kit and the app differ, and you say which side is right", "Compare"],
  ["gone", "Its component is gone from the code", "Open"],
  ["unused", "No story uses it", "Open"],
  ["unexplained", "Stories draw it, the kit doesn't explain it", "Show where"],
  ["alike", "These look alike. An agent can compare them, and you decide", "Compare"],
  ["no name", "No name yet, so nobody can ask where it is used", "Open"],
];
const SHOW = 5; // of each kind; the rest opens in place

function attentionHtml(kit, nameOf) {
  const why = (f) => (f.kind === "unexplained" ? `in ${count(f.stories, "story", "stories")}, first in ${nameOf(f.first)}` : f.kind === "alike" ? `${f.same} of ${f.all} classes are the same` : f.kind === "differs" ? f.values.map((v) => v.called).join(", ") : f.kind === "gone" ? f.lost.map((c) => (/^has no/.test(c.why) ? `no ${c.name} in ${c.path}` : c.why === "isn't there" ? `no file ${c.path}` : `${c.path} ${c.why}`)).join(", ") : f.kind === "unused" ? "never drawn in a story" : f.section);
  const link = (f) => `index.html#${encodeURIComponent(f.kind === "unexplained" || f.kind === "alike" ? "kit" : `kit-${f.part}`)}${f.kind === "unexplained" || f.kind === "alike" ? `~${encodeURIComponent(f.part)}` : ""}`;
  const row = (go) => (f) => `<a href="${link(f)}"><b${f.kind === "unexplained" ? ` class="cls"` : ""}>${esc(f.name)}</b><i>${esc(why(f))}</i><em>${go}</em></a>`;
  const groups = KINDS.map(([kind, head, go]) => [head, kit.findings.filter((f) => f.kind === kind).map(row(go))]).filter((g) => g[1].length);
  const list = groups.map(([head, rows]) => `<div class="kit-att-h">${head}</div>${rows.slice(0, SHOW).join("")}${rows.length > SHOW ? `<details><summary>${rows.length - SHOW} more</summary>${rows.slice(SHOW).join("")}</details>` : ""}`).join("");
  const fine = kit.drawn ? "Nothing to fix: every part has a name and a story that uses it, and stories draw nothing the kit doesn't explain." : "Nothing to fix yet: every part has a name. Once a story is drawn, this says which parts it uses.";
  const reach = kit.reach.length ? `<div class="kit-att" id="kit-reach"><div class="kit-att-t">A change here reaches the most</div>${kit.reach.map((r) => `<a href="index.html#kit~${encodeURIComponent(r.part)}"><b>${esc(r.name)}</b><i>${count(r.stories, "story", "stories")}, ${count(r.steps, "step")}</i><em>Show where</em></a>`).join("")}</div>` : "";
  return `<div class="kit-att" id="kit-attention"><div class="kit-att-t">Needs attention${kit.findings.length ? ` <span>${kit.findings.length}</span>` : ""}</div>${list || `<p>${fine}</p>`}</div>${reach}`;
}

// A part's markup in short, for parts.md and `ask part`: tags and classes, a.b(c + d ×3). Elements that carry no class
// and hold none are left out; the same shape several times in a row is written once, "×n".
export function skeleton(html) {
  const VOID = /^(?:area|br|col|hr|img|input|link|meta|source|use|wbr|path|circle|rect|line)$/;
  const root = { kids: [] };
  const open = [root];
  for (const [, close, tag, attrs, self] of html.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/gi)) {
    const name = tag.toLowerCase();
    if (close) { const at = open.findLastIndex((n) => n.name === name); if (at > 0) open.length = at; continue; }
    const node = { name, classes: attr(attrs, "class").split(/\s+/).filter(Boolean), kids: [] };
    open.at(-1).kids.push(node);
    if (!self && !VOID.test(name)) open.push(node);
  }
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
  return shape(root.kids);
}

// The kit page's source with the parts it places itself drawn in, which is what its figures really hold.
export function kitSource(kitDir, page) {
  const { parts, names } = readParts(kitDir);
  return expandScreens(page, new Map(), parts, names).html;
}

const TYPED = 40; // letters of a sample worth typing on one line
const short = (v) => (v.length > TYPED ? `${v.slice(0, TYPED - 1).trimEnd()}…` : v);
const goesIn = (s, i) => (i ? (s.plain ? `${s.name}="…"` : `<kit-fill slot="${s.name}">…</kit-fill>`) : "goes inside the tag");
// The line that places a part, with the kit page's own words where the story's go. Markup a story may leave out isn't in
// it, nor a part's only look, which is a state (hover) more often than a choice.
export function placeLine(part) {
  const [first, ...rest] = part.slots;
  const attrs = rest.filter((s) => s.plain).map((s) => ` ${s.name}="${esc(short(s.shows))}"`).join("");
  const fills = rest.filter((s) => !s.plain && !s.optional).map((s) => `<kit-fill slot="${s.name}">…</kit-fill>`).join("");
  return `<kit-part use="${part.name}"${part.looks.length > 1 ? ` is="${part.looks[0]}"` : ""}${attrs}>${first ? esc(first.plain ? short(first.shows) : "…") : ""}${fills}</kit-part>`;
}

const quoted = (v) => `"${v}"`;
const LABEL = 9; // the first column of an answer
const FEW_STORIES = 3; // of each group, before --all
const TELL = { gone: ["part whose component is gone", "parts whose component is gone"], unused: ["part no story uses", "parts no story uses"], unexplained: ["class no part explains", "classes no part explains"], alike: ["pair that looks alike", "pairs that look alike"], "no name": ["part with no name", "parts with no name"] };

export const verbs = {
  part: {
    use: "part <name>",
    does: "a part of the kit: the line that places it in a story, its places and looks, its rule, and what a change to it reaches; ask before you draw one or change one",
    run(args, { data, index, kitDir, flags }) {
      const name = args.join(" ").trim();
      const all = data.parts ?? [];
      if (!name) return { ok: false, answer: `part needs a name: node kit/ask.mjs part ${all.find((p) => p.key)?.key ?? "toast"}` };
      const same = (v) => String(v).toLowerCase() === name.toLowerCase();
      const p = all.find((x) => x.key && same(x.key)) ?? all.find((x) => same(x.name) || same(x.id) || same(x.id.replace(/^part-/, "")));
      const called = (x) => `${x.key || x.id.replace(/^part-/, "")} (${x.name})`;
      if (!p) return { ok: false, answer: `No part ${quoted(name)}. Closest: ${closest(name, all.map((x) => ({ ...x, names: [x.key || x.id, x.name] }))).map(called).join(", ")}`, json: { error: "unknown part", name } };
      const src = join(kitDir, "src", "kit.html");
      const web = !p.exact && existsSync(src);
      const page = web ? readFileSync(src, "utf8") : "";
      const at = web ? readKit(page).parts.find((x) => x.id === p.id) : null;
      const line = at ? page.slice(0, at.at).split("\n").length : null;
      const marked = web ? readParts(kitDir).parts.get(p.key) : null;
      const markup = p.exact ? `<img data-part="${p.key}">` : at && !marked ? skeleton(readKit(kitSource(kitDir, page)).parts.find((x) => x.id === p.id)?.body ?? at.body) : "";
      const groups = usesBySection(p.uses, data);
      const width = Math.max(0, ...groups.map((g) => g.title.length));
      const file = line ? [`kit/src/kit.html, line ${line}`] : [];
      const label = (k, v) => `${k.padEnd(LABEL)}${v}`;
      const listed = (uses) => uses.map(([slug, steps]) => ({ story: data.stories.find((s) => s.slug === slug), steps })).filter((u) => u.story);
      // A game's parts come from its engine, so it has no component to name.
      const says = p.code?.map((c) => codeText(c)).map((t) => (t.startsWith("gone:") ? `${t}. Find it, then fix data-code on its figure` : t)) ?? [p.foundation ? "a foundation: link it only if the app has a component for it" : "none linked: look in the code before you build one, then add data-code to its figure"];
      const code = !web || all.some((x) => x.exact) ? [] : says.map((t, i) => label(i ? "" : "Code", t));
      const codeJson = (p.code ?? []).map(({ path, name, from, state, why }) => ({ ...(from !== undefined ? { package: from } : { file: path }), ...(name ? { name } : {}), state, ...(why ? { why } : {}) }));
      const named = (u) => `${u.story.short || u.story.title} ${u.steps.join(", ")}`;
      if (marked) {
        const groups = p.groups ?? [];
        const of = (kind) => groups.find((g) => g.kind === kind)?.uses ?? [];
        const placed = usesOf(index.stories.filter((s) => !s.brief), (st) => st.placed.some(([n]) => n === p.key));
        const hand = of("by hand");
        const how = [placed.length ? `placed by name in ${useText(placed)}` : hand.length ? "placed by name in no story yet" : "", hand.length ? `drawn by hand in ${useText(hand)} (an estimate)` : ""].filter(Boolean).join(", and ");
        const width = Math.max(0, ...marked.slots.map((s) => s.name.length)) + 3;
        return {
          ok: true,
          answer: `${p.name} (${p.key}) ${how ? `is ${how}` : "can be placed by name, and no story uses it yet"}. ${p.section}`.trim(),
          rows: [
            [
              label("Place", placeLine(marked)),
              ...marked.slots.map((s, i) => label("", `${s.name.padEnd(width)}${s.optional ? `optional: ${i ? `${goesIn(s, i)}, ` : ""}left out, nothing is drawn` : `needed: ${goesIn(s, i)}`}`)),
              ...(marked.looks.length ? [label("Looks", `${marked.looks.join(", ")}; is="…" picks one, and without it the part is drawn plain`)] : []),
              ...code,
              label("Rule", p.rule || "no caption"),
              ...file.map((f) => label("", f)),
            ],
            ...(groups.length ? [["", "If it changes", ...groups.map((g) => { const all = listed(g.uses), show = flags?.all || all.length <= FEW_STORIES + 1 ? all : all.slice(0, FEW_STORIES); return label(g.kind, `${show.map(named).join(" · ")}${show.length < all.length ? ` · ${all.length - show.length} more stories: --all` : ""}`); })]] : []),
          ],
          json: { name: p.name, part: p.key, section: p.section, rule: p.rule, place: placeLine(marked), places: marked.slots.map((s) => ({ name: s.name, needed: !s.optional, shows: s.shows })), looks: marked.looks, code: codeJson, file: "src/kit.html", line, estimate: hand.length > 0, ...useCount(p.uses), uses: groups.flatMap((g) => listed(g.uses).map((u) => ({ change: g.kind, story: u.story.slug, name: u.story.short || u.story.title, steps: u.steps }))) },
        };
      }
      const used = !p.key ? "has no name yet, so its uses can't be counted: add data-part to its figure" : p.uses.length ? `is used in ${useText(p.uses)}${p.exact ? "" : ", by its class (an estimate)"}` : "is used in no story";
      return {
        ok: true,
        answer: `${p.name}${p.key ? ` (${p.key})` : ""} ${used}. ${p.section}`.trim(),
        rows: [
          [
            ...(p.key && line ? [label("Place", `not yet: mark its words in kit/src/kit.html, line ${line}, and it can be placed by name`)] : []),
            ...(markup ? [label("Markup", markup)] : []),
            ...code,
            label("Rule", p.rule || "no caption"),
            ...(p.key ? [] : file.map((f) => label("", f))),
          ],
          ...groups.map((g, i) => [...(i ? [] : [""]), `${g.title.padEnd(width)}  ${g.list.map(named).join(" · ")}`]),
        ],
        json: { name: p.name, part: p.key || null, section: p.section, rule: p.rule, markup, code: codeJson, file: line ? "src/kit.html" : null, line, estimate: Boolean(p.key) && !p.exact, ...useCount(p.uses), uses: groups.flatMap((g) => g.list.map((u) => ({ section: g.title, story: u.story.slug, name: u.story.short || u.story.title, steps: u.steps }))) },
      };
    },
  },
  attention: {
    use: "attention",
    does: "what in the kit needs attention, each with what to do, and the parts whose change reaches the most stories",
    run(_args, { data, index }) {
      if (!data.kit) return { ok: false, answer: "This project has no kit page yet" };
      const { findings, reach } = data.kit;
      const { unplaced = [], marked = 0 } = index.kit;
      const top = unplaced.filter((p) => p.stories).slice(0, 3).map((p, i) => `${p.name} ${i ? p.stories : count(p.stories, "story", "stories")}`).join(" · ");
      const more = unplaced.length ? `${marked ? `${unplaced.length} of the ${unplaced.length + marked} parts can't be placed by name yet.` : `None of the ${count(unplaced.length, "part")} can be placed by name yet.`}${top ? ` Most used first: ${top}.` : ""} Mark one in kit/src/kit.html when a new story uses it.` : null;
      const parts = [...findings.filter((f) => f.kind === "differs").map((f) => [f.name]), ...Object.entries(TELL).map(([kind, [one, many]]) => [findings.filter((f) => f.kind === kind).length, one, many]).filter((x) => x[0])];
      const width = Math.min(44, Math.max(0, ...findings.map((f) => f.name.length)));
      return {
        ok: true,
        answer: findings.length ? `${count(findings.length, "thing")} in the kit ${findings.length === 1 ? "needs" : "need"} attention: ${parts.map(([n, one, many]) => (one ? count(n, one, many) : n)).join(", ")}` : "Nothing in the kit needs attention",
        rows: findings.map((f) => [`${f.kind.padEnd(11)} ${(f.name.length > width ? `${f.name.slice(0, width - 1)}…` : f.name).padEnd(width)}  ${f.fix}`]),
        after: [reach.length ? `A change here reaches the most: ${reach.map((r, i) => `${r.name} ${i ? r.stories : count(r.stories, "story", "stories")}`).join(" · ")}` : null, more].filter(Boolean).join("\n\n") || null,
        json: { findings: findings.map(({ kind, name, part, other, uses, values, fix }) => ({ kind, name, part: part.replace(/^\./, ""), ...(values ? { values: values.map((v) => v.name) } : {}), ...(other ? { other } : {}), ...(uses ? { uses: uses.map(([story, steps]) => ({ story, steps })) } : {}), fix })), reach, notPlaceable: unplaced },
      };
    },
  },
};
export { ESTIMATE };
