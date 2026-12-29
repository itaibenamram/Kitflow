// Kitflow data model, drawn: the picture in a story, the fields beside a screen, the panel a table opens in, and the
// Data model page. model.mjs says what there is; this file only draws it. Lines are placed when the page is built and
// never measured in the browser, so nothing moves or blinks. Color means the area a table belongs to and nothing
// else, and the area's icon and name always stand with it. Copied from the plugin, don't edit.
import { downOf, pathsTo, upOf } from "./model.mjs";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const round = (n) => Math.round(n * 10) / 10;

const NODE = 54; // px, a table's height
const ROW = 22; // px between two tables, and a line's own lane where it passes a column of tables
const FOLD = 30; // an area with more tables than this folds the ones nothing depends on
const TAGS = 10;

// ---- placing ----

// Layers by what drives what. A link that would run backwards keeps its own direction and only its arrow points back;
// two tables that drive each other are one line with an arrow at both ends. A line that passes a layer gets a lane of
// its own there, so it never runs behind a table that has nothing to do with it.
export function place(ids, links, { size = 1, lane = 0.36, gap = 0.4, most = Infinity } = {}) {
  const has = new Set(ids);
  const pairs = new Map();
  for (const l of links) {
    if (!has.has(l.from) || !has.has(l.to) || l.from === l.to) continue;
    const back = pairs.get(`${l.to}\n${l.from}`);
    if (back) back.two = true;
    else if (!pairs.has(`${l.from}\n${l.to}`)) pairs.set(`${l.from}\n${l.to}`, { from: l.from, to: l.to, two: false });
  }
  const edges = [...pairs.values()];
  const out = new Map(ids.map((i) => [i, []]));
  const into = new Map(ids.map((i) => [i, 0]));
  for (const e of edges) { out.get(e.from).push(e); into.set(e.to, into.get(e.to) + 1); }

  const seen = new Map();
  const visit = (n) => {
    seen.set(n, 1);
    for (const e of out.get(n)) {
      if (seen.get(e.to) === 1) e.back = true;
      else if (!seen.has(e.to)) visit(e.to);
    }
    seen.set(n, 2);
  };
  for (const n of [...ids].sort((a, b) => into.get(a) - into.get(b) || out.get(b).length - out.get(a).length)) if (!seen.has(n)) visit(n);
  for (const e of edges) [e.a, e.b] = e.back ? [e.to, e.from] : [e.from, e.to];

  const layer = new Map(ids.map((i) => [i, 0]));
  for (let again = true, i = 0; again && i <= ids.length; i++) {
    again = false;
    for (const e of edges) if (layer.get(e.b) <= layer.get(e.a)) { layer.set(e.b, layer.get(e.a) + 1); again = true; }
  }
  // At most so many side by side: the ones that feed the least go a layer on, and take what they feed with them.
  for (let k = 0; k <= Math.max(...layer.values()) && k < ids.length; k++) {
    const row = ids.filter((n) => layer.get(n) === k).sort((a, b) => out.get(b).length - out.get(a).length);
    for (const n of row.slice(most)) layer.set(n, k + 1);
    if (row.length > most) for (let again = true; again;) { again = false; for (const e of edges) if (layer.get(e.b) <= layer.get(e.a)) { layer.set(e.b, layer.get(e.a) + 1); again = true; } }
  }
  const depth = Math.max(0, ...layer.values()) + 1;
  const cols = Array.from({ length: depth }, () => []);
  for (const n of ids) cols[layer.get(n)].push(n);
  // Long lines from one table share a lane until they part.
  const steps = new Set();
  const lanes = new Set();
  for (const e of edges) {
    e.via = [];
    let last = e.a;
    for (let k = layer.get(e.a) + 1; k < layer.get(e.b); k++) {
      const id = `${e.a}\n@${k}`;
      if (!lanes.has(id)) { lanes.add(id); cols[k].push(id); }
      e.via.push(id);
      steps.add(JSON.stringify([last, id]));
      last = id;
    }
    steps.add(JSON.stringify([last, e.b]));
  }
  const segs = [...steps].map((s) => JSON.parse(s));
  const left = new Map(), right = new Map();
  for (const [a, b] of segs) { right.set(a, [...(right.get(a) ?? []), b]); left.set(b, [...(left.get(b) ?? []), a]); }

  const order = (cs) => new Map(cs.flatMap((c) => c.map((n, i) => [n, i])));
  const crossings = (cs) => {
    const at = order(cs), where = new Map(cs.flatMap((c, k) => c.map((n) => [n, k])));
    let n = 0;
    const by = cs.map(() => []);
    for (const s of segs) by[where.get(s[0])].push(s);
    for (const list of by) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if ((at.get(list[i][0]) - at.get(list[j][0])) * (at.get(list[i][1]) - at.get(list[j][1])) < 0) n++;
    return n;
  };
  let now = cols, best = cols, least = crossings(cols);
  for (let i = 0; i < 12 && least; i++) {
    const down = i % 2 === 0;
    const next = now.map((c) => [...c]);
    for (let k = down ? 1 : depth - 2; down ? k < depth : k >= 0; k += down ? 1 : -1) {
      const at = order(next);
      const mid = (n) => { const near = (down ? left : right).get(n); return near ? near.reduce((s, x) => s + at.get(x), 0) / near.length : at.get(n); };
      next[k] = next[k].map((n) => [n, mid(n)]).sort((a, b) => a[1] - b[1]).map(([n]) => n);
    }
    now = next;
    const n = crossings(now);
    if (n < least) { least = n; best = now; }
  }

  // Each layer slides towards what it is linked to, in its order and with room between: the closest such places.
  const tall = (n) => (lanes.has(n) ? lane : size);
  const pos = new Map();
  for (const c of best) { let y = 0; for (const n of c) { pos.set(n, y + tall(n) / 2); y += tall(n) + gap; } }
  for (let i = 0; i < 10; i++) {
    const down = i % 2 === 0;
    for (const c of down ? best : [...best].reverse()) {
      const want = c.map((n) => { const near = [...(left.get(n) ?? []), ...(right.get(n) ?? [])]; return near.length ? near.reduce((s, x) => s + pos.get(x), 0) / near.length : pos.get(n); });
      const off = [];
      c.forEach((n, k) => off.push(k ? off[k - 1] + (tall(c[k - 1]) + tall(n)) / 2 + gap : 0));
      const blocks = [];
      want.forEach((w, k) => {
        blocks.push({ sum: w - off[k], n: 1 });
        while (blocks.length > 1 && blocks.at(-2).sum / blocks.at(-2).n > blocks.at(-1).sum / blocks.at(-1).n) { const b = blocks.pop(); blocks.at(-1).sum += b.sum; blocks.at(-1).n += b.n; }
      });
      let k = 0;
      for (const b of blocks) for (let j = 0; j < b.n; j++, k++) pos.set(c[k], b.sum / b.n + off[k]);
    }
  }
  const top = Math.min(...best.flat().map((n) => pos.get(n) - tall(n) / 2));
  for (const [n, y] of pos) pos.set(n, y - top);
  const span = Math.max(size, ...best.flat().map((n) => pos.get(n) + tall(n) / 2));
  return { layers: best.map((c) => c.filter((n) => !lanes.has(n))), layer, pos, edges, span, depth };
}

// The lines as SVG paths. along(k) is where layer k starts and ends, across(y) a place in the layer, both in the
// picture's units; down turns the picture so it reads from the top.
function lines(p, { along, across, down, tone }) {
  const pt = (a, c) => (down ? `${round(c)} ${round(a)}` : `${round(a)} ${round(c)}`);
  const bend = ([a0, c0], [a1, c1]) => { const m = (a0 + a1) / 2; return Math.abs(c0 - c1) < 0.5 ? `L${pt(a1, c1)}` : `C${pt(m, c0)} ${pt(m, c1)} ${pt(a1, c1)}`; };
  return p.edges.map((e) => {
    const k = p.layer.get(e.a);
    let at = [along(k)[1], across(p.pos.get(e.a))];
    let d = `M${pt(...at)}`;
    e.via.forEach((v, i) => {
      const [s, t] = along(k + 1 + i), c = across(p.pos.get(v));
      d += bend(at, [s, c]) + `L${pt(t, c)}`;
      at = [t, c];
    });
    d += bend(at, [along(p.layer.get(e.b))[0], across(p.pos.get(e.b))]);
    return `<path class="kd-c${tone(e.from)}" data-a="${esc(e.from)}" data-b="${esc(e.to)}"${e.two ? " data-two" : ""} d="${d}"/>`;
  }).join("");
}

// ---- one table ----

// The kit's icon for an area, or the first letter of its name where the kit doesn't have that icon.
export const sqOf = (icons) => (area, big = false) => `<span class="kd-sq kd-c${area.color}${big ? " big" : ""}">${area.icon && icons.includes(`id="i-${area.icon}"`) ? `<svg class="i sm"><use href="#i-${esc(area.icon)}"/></svg>` : esc(area.name[0] ?? "")}</span>`;
// Both names are on the page and one switch shows one of them. A real name breaks only after an underscore.
const both = (t) => `<span class="kd-p">${esc(t.plain)}</span><span class="kd-r">${esc(t.name).replace(/([_.])/g, "$1<wbr>")}</span>`;
const href = (t) => `href="#data~t:${esc(encodeURIComponent(t.name))}" data-table="${esc(t.name)}"`;
const tip = (t) => `title="${esc(t.plain)} · ${esc(t.name)}"`;
const tagOf = (m, sq) => (t) => `<a class="kd-tag kd-c${m.areas.get(t.area).color}" ${href(t)} ${tip(t)}>${sq(m.areas.get(t.area))}<span>${both(t)}</span></a>`;
const folded = (items, what = "more") => (items.length <= TAGS + 1 ? items.join("") : `${items.slice(0, TAGS).join("")}<button type="button" class="kd-more" data-kd-more>${items.length - TAGS} ${what}</button>${items.slice(TAGS).map((x) => x.replace(/^<(\w+) class="/, '<$1 class="kd-hid ')).join("")}`);
export const modeSwitch = () => `<span class="seg kd-mode" role="group" aria-label="Names and types"><button type="button" data-kd-mode="simple" aria-pressed="true">Simple</button><button type="button" data-kd-mode="tech" aria-pressed="false">Technical</button></span>`;

// Tables from left to right by what drives what, and the same tables as a list for a phone. nodes: name → { say },
// the line under a table's name. A group stands for the tables of another area.
function chain(m, sq, nodes, links) {
  const ids = [...nodes.keys()];
  const p = place(ids, links);
  const cols = Math.max(p.depth, 5);
  const w = 100 / (cols + (cols - 1) * 0.24), g = w * 0.24;
  const y = (v) => v * NODE;
  const height = Math.ceil(y(p.span));
  const tone = (n) => m.areas.get(nodes.get(n).area ?? m.tables.get(n).area).color;
  const arrows = (n) => `${p.edges.some((e) => (e.b === n && (!e.back || e.two))) ? " to" : ""}${p.edges.some((e) => (e.a === n && (e.back || e.two))) ? " fro" : ""}`;
  const face = (n) => { const x = nodes.get(n), t = m.tables.get(n); return x.area ? { a: `href="#data/${esc(encodeURIComponent(x.area))}"`, name: esc(m.areas.get(x.area).name), area: m.areas.get(x.area) } : { a: `${href(t)} ${tip(t)}`, name: both(t), area: m.areas.get(t.area) }; };
  const node = (n, style, say, cls = "") => { const f = face(n); return `<a class="kd-node kd-c${tone(n)}${cls}" data-n="${esc(n)}" ${f.a} style="${style}"><span class="t">${sq(f.area)}<span class="nm">${f.name}</span></span><span class="by">${say}</span></a>`; };
  const drawn = ids.map((n) => node(n, `left:${round(p.layer.get(n) * (w + g))}%;top:${round(y(p.pos.get(n)) - NODE / 2)}px;width:${round(w)}%`, nodes.get(n).say, arrows(n))).join("");
  const paths = lines(p, { along: (k) => [k * (w + g) * 10, (k * (w + g) + w) * 10], across: y, tone });
  const nameOf = (n) => (nodes.get(n).area ? esc(m.areas.get(nodes.get(n).area).name) : both(m.tables.get(n)));
  const list = p.layers.flat().map((n) => {
    const up = links.filter((l) => l.to === n && nodes.has(l.from)).map((l) => nameOf(l.from));
    return node(n, `--d:${Math.min(p.layer.get(n), 6)}`, `${up.length ? `driven by ${up.slice(0, 3).join(", ")}${up.length > 3 ? ` and ${up.length - 3} more` : ""}` : "a starting point"}${nodes.get(n).say ? ` · ${nodes.get(n).say}` : ""}`);
  }).join("");
  return `<div class="kd-scroll"><div class="kd-chain" style="height:${height}px${p.depth > 7 ? `;min-width:${p.depth * 160}px` : ""}"><svg class="kd-lines" viewBox="0 0 1000 ${height}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${drawn}</div></div><div class="kd-list">${list}</div>`;
}

// ---- in a story ----

const sayRole = (t, r, status) => {
  if (r.role === "new") return `<b>${status === "shipped" && t.built ? "created here" : t.built ? "new, built" : "new"}</b>`;
  if (r.role === "changed") return `<b>${r.columns.length ? `${count(r.columns.length, "field")} added` : "changed"}</b>`;
  return "used as is";
};

// "What data drives this story": the tables it uses, by what drives what, with the counts and what each color means.
export function storyData(m, story, icons) {
  const u = m?.used?.get(story.slug);
  if (!u) return "";
  const sq = sqOf(icons), tag = tagOf(m, sq);
  const rows = [...u.roles].map(([n, r]) => ({ t: m.tables.get(n), r }));
  const n = (role) => rows.filter((x) => x.r.role === role).length;
  const counts = [[n("new"), story.status === "shipped" ? "created here" : "new"], [n("changed"), "changed"], [n("as is"), "used as is"]].filter(([k]) => k).map(([k, w]) => `<span class="kd-count"><b>${k}</b> ${w}</span>`).join("");
  const inside = m.links.filter((l) => u.roles.has(l.from) && u.roles.has(l.to));
  const linked = new Set(inside.flatMap((l) => [l.from, l.to]));
  const nodes = new Map(rows.filter((x) => linked.has(x.t.name)).map(({ t, r }) => [t.name, { say: sayRole(t, r, story.status) }]));
  const loose = rows.filter((x) => !linked.has(x.t.name));
  const seen = nodes.size ? place([...nodes.keys()], inside).layers.flat().map((k) => m.tables.get(k)) : [];
  const areas = [...new Set([...seen, ...rows.map((x) => x.t)].map((t) => t.area))].map((a) => m.areas.get(a));
  const alone = loose.map(({ t, r }) => (r.role === "as is" ? tag(t) : tag(t).replace(/<\/a>$/, ` ${sayRole(t, r, story.status)}</a>`)));
  return `<section class="kd kd-story" id="data">
<div class="kd-head"><h2>What data drives this story</h2>${modeSwitch()}<span class="kd-counts">${counts}</span></div>
${nodes.size ? chain(m, sq, nodes, inside) : ""}
<div class="kd-key">${areas.map((a) => `<span>${sq(a)}${esc(a.name)}</span>`).join("")}</div>
${alone.length ? `<div class="kd-tags">${nodes.size ? `<span class="kd-say">Also uses, with no link to the others</span>` : ""}${folded(alone)}</div>` : ""}
</section>`;
}

// Data on this screen: one card for each table, one row for each field, with the number the field has on the screen.
export function stepData(m, slug, i, icons) {
  const u = m?.used?.get(slug), step = u?.steps[i];
  if (!step?.tables.length) return "";
  const sq = sqOf(icons), tag = tagOf(m, sq);
  const with_ = step.tables.filter((n) => step.fields.some((f) => f.table === n)).map((n) => m.tables.get(n));
  const rest = step.tables.filter((n) => !step.fields.some((f) => f.table === n)).map((n) => m.tables.get(n));
  const status = m.stories.get(slug).status;
  const card = (t) => `<div class="kd-fields kd-c${m.areas.get(t.area).color}"><a class="h" ${href(t)} ${tip(t)}>${sq(m.areas.get(t.area))}<span class="nm">${both(t)}</span><span class="r">${sayRole(t, u.roles.get(t.name) ?? { role: "as is" }, status)}</span></a>${step.fields.filter((f) => f.table === t.name).map((f) => `<div class="kd-f"${f.n ? ` data-kd-row="${f.n}"` : ""}><span>${esc(f.label || t.columns.find((c) => c.name === f.column)?.label || f.column)}</span><span class="say">${f.fills ? "filled in" : "shown"}</span><span class="mono">${esc(f.column)}</span>${f.n ? `<span class="kd-num">${f.n}</span>` : ""}</div>`).join("")}</div>`;
  return `<div class="kd kd-screen"><b>Data on this screen</b>${with_.map(card).join("")}${rest.length ? `<div class="kd-tags">${with_.length ? `<span class="kd-say">Also behind it</span>` : ""}${folded(rest.map(tag))}</div>` : ""}</div>`;
}

// The numbers on the screen itself: each marked field of a step gets its number and its area's color.
export function numberFields(html, m, slug, i) {
  const step = m?.used?.get(slug)?.steps[i];
  if (!step?.fields.length) return html;
  const by = new Map(step.fields.filter((f) => f.n).map((f) => [f.id, f]));
  return html.replace(/\sdata-col="([^"]+)"/gi, (all, id) => { const f = by.get(id.trim()); return f ? `${all} data-kd-n="${f.n}" data-kd-c="${m.areas.get(m.tables.get(f.table).area).color}"` : all; });
}

// ---- the Data model page ----

// Every view of the page, one of them shown: the areas, then the inside of each area.
export function dataViews(m, { product, icons }) {
  const sq = sqOf(icons), tag = tagOf(m, sq);
  const size = (id) => [...m.tables.values()].filter((t) => t.area === id).length;
  const flows = [];
  for (const l of m.links) {
    const from = m.tables.get(l.from).area, to = m.tables.get(l.to).area;
    if (from !== to && !flows.some((f) => f.from === from && f.to === to)) flows.push({ from, to });
  }
  const ids = [...m.areas.keys()];
  const names = (list) => list.map((id) => esc(m.areas.get(id).name)).join(", ").replace(/, ([^,]+)$/, " and $1");
  const feeds = (id) => flows.filter((f) => f.from === id).map((f) => f.to);
  const planned = [...m.tables.values()].filter((t) => !t.built).length;

  // The areas stand above what they feed. An area nothing is linked to stands in a row of its own at the end.
  const linked = ids.filter((id) => flows.some((f) => f.from === id || f.to === id)), alone = ids.filter((id) => !linked.includes(id));
  const p = linked.length ? place(linked, flows, { size: 1, lane: 0.1, gap: 0.07, most: 4 }) : null;
  const wide = p ? Math.max(p.span, 2.6) : 1, shift = p ? (wide - p.span) / 2 : 0;
  const H = 92, V = 46;
  const card = (id, cls = "", style = "") => { const a = m.areas.get(id), n = size(id); return `<a class="kd-area kd-c${a.color}${cls}" data-n="${esc(id)}" href="#data/${esc(encodeURIComponent(id))}" title="${esc(a.name)}"${style ? ` style="${style}"` : ""}><span class="h">${sq(a, true)}<span class="nm">${esc(a.name)}</span><span class="n">${count(n, "table")}</span></span><span class="w">${esc(a.about)}</span><span class="by">${feeds(id).length ? `Feeds ${names(feeds(id))}` : "Feeds no other area"}</span></a>`; };
  const arrows = (id) => `${p.edges.some((e) => e.b === id && (!e.back || e.two)) ? " to" : ""}${p.edges.some((e) => e.a === id && (e.back || e.two)) ? " fro" : ""}`;
  const across = (v) => ((v + shift) / wide) * 1000;
  const high = p ? p.depth * H + (p.depth - 1) * V : 0;
  const map = p ? `<div class="kd-map kd-chain" style="height:${high}px;max-width:${Math.min(1140, Math.round(wide * 330))}px"><svg class="kd-lines" viewBox="0 0 1000 ${high}" preserveAspectRatio="none" aria-hidden="true">${lines(p, { along: (k) => [k * (H + V), k * (H + V) + H], across, down: true, tone: (id) => m.areas.get(id).color })}</svg>${linked.map((id) => card(id, arrows(id), `left:${round((across(p.pos.get(id)) - 500 / wide) / 10)}%;top:${p.layer.get(id) * (H + V)}px;width:${round(100 / wide)}%;height:${H}px`)).join("")}</div><div class="kd-list">${p.layers.flat().map((id) => card(id)).join("")}</div>` : "";
  const lost = [...m.tables.values()].filter((t) => !t.stories.length && !t.why);
  const lostRow = lost.length ? `<div class="kd-rest"><h3>${count(lost.length, "table")} no story explains</h3><div class="kd-tags">${folded(lost.map(tag))}</div></div>` : "";

  const inside = (id, only) => {
    const a = m.areas.get(id), mine = new Set([...m.tables.values()].filter((t) => t.area === id).map((t) => t.name));
    const near = m.links.filter((l) => mine.has(l.from) || mine.has(l.to));
    // Tables outside that drive it or build on it. Many of them stand as their area, so this one stays readable.
    const outside = [...new Set(near.flatMap((l) => [l.from, l.to]).filter((n) => !mine.has(n)))];
    const group = (n) => (mine.has(n) || outside.length <= 10 ? n : `area ${m.tables.get(n).area}`);
    const links = near.map((l) => ({ ...l, from: group(l.from), to: group(l.to) }));
    const core = new Set(near.flatMap((l) => [l.from, l.to]).filter((n) => mine.has(n)));
    // In a long area, a table with one line in and nothing built on it folds with the unlinked ones.
    if (mine.size > FOLD && core.size > FOLD / 2) for (const n of [...core]) if (!near.some((l) => l.from === n) && new Set(near.filter((l) => l.to === n).map((l) => l.from)).size < 2) core.delete(n);
    const kept = links.filter((l) => [l.from, l.to].every((n) => !mine.has(n) || core.has(n)));
    const nodes = new Map();
    for (const l of kept) for (const n of [l.from, l.to]) {
      if (nodes.has(n)) continue;
      if (n.startsWith("area ")) { const g = n.slice(5), k = outside.filter((x) => m.tables.get(x).area === g).length; nodes.set(n, { area: g, say: count(k, "table") }); }
      else { const t = m.tables.get(n); nodes.set(n, { say: !t.built ? "<b>planned</b>" : mine.has(n) ? "" : `in ${esc(m.areas.get(t.area).name)}` }); }
    }
    const rest = [...mine].filter((n) => !nodes.has(n)).map((n) => m.tables.get(n));
    const restLinked = rest.some((t) => near.some((l) => l.to === t.name || l.from === t.name));
    const area = (x) => `<a class="kd-tag kd-c${m.areas.get(x).color}" href="#data/${esc(encodeURIComponent(x))}">${sq(m.areas.get(x))}<span>${esc(m.areas.get(x).name)}</span></a>`;
    const fed = flows.filter((f) => f.to === id).map((f) => f.from);
    const head = only ? "" : `<div class="kd-head"><a class="kd-up" href="#data">Data model</a>${sq(a, true)}<h2>${esc(a.name)}</h2><span class="kd-count">${a.about ? `${esc(a.about)} ` : ""}${count(mine.size, "table")}</span>${modeSwitch()}</div>`;
    return `${head}
${nodes.size ? chain(m, sq, nodes, kept) : ""}
${rest.length ? `<div class="kd-rest"><h3>${!nodes.size ? count(rest.length, "table") : `${rest.length} more ${restLinked ? "that nothing depends on" : "with no link to another table"}`}</h3><div class="kd-tags">${folded(rest.map(tag))}</div></div>` : ""}
${fed.length ? `<div class="kd-tags"><span class="kd-say">Fed by</span>${fed.map(area).join("")}</div>` : ""}${feeds(id).length ? `<div class="kd-tags"><span class="kd-say">This area feeds</span>${feeds(id).map(area).join("")}</div>` : ""}`;
  };

  const what = m.readable ? "" : ` <span class="kd-note">These are plans. There is no code to read yet.</span>`;
  const single = ids.length === 1;
  const intro = `<div class="kd-head"><div><h2>What ${esc(product)} knows, and what drives what</h2><p>${single ? "Read it from the left. Each table drives the ones its arrows point to." : "Read it from the top down. Each area feeds the ones its arrows point to."}${what}</p></div>${modeSwitch()}</div>`;
  const first = `<div class="kd kd-view" data-kd-view="">${intro}${single ? inside(ids[0], true) : `${map}${alone.length ? `<div class="kd-row">${alone.map((id) => card(id)).join("")}</div>` : ""}`}${lostRow}</div>`;
  return {
    html: [first, ...(single ? [] : ids.map((id) => `<div class="kd kd-view" data-kd-view="${esc(id)}" hidden>${inside(id)}</div>`))].join("\n"),
    meta: `${count(m.tables.size, "table")}${planned && m.readable ? ` · ${planned} planned` : ""}`,
    areas: single ? [] : ids,
  };
}

// ---- what the panel and the search read ----

// The whole model as the pages use it, once for all of them, in kit/data-model.js.
export function pageData(m) {
  const tables = {};
  for (const t of m.tables.values()) {
    const link = (l, n) => ({ t: n, how: l.how, columns: l.columns, proof: l.proof });
    tables[t.name] = {
      name: t.name, plain: t.plain, about: t.about, area: t.area, built: !!t.built, at: t.at, madeAt: t.madeAt, sql: t.sql || "", rules: t.rules, told: t.told,
      origin: t.origin, ...(t.why ? { why: t.why } : {}), paths: pathsTo(m, t.name), up: upOf(m, t.name).map((l) => link(l, l.from)), down: downOf(m, t.name).map((l) => link(l, l.to)),
      stories: t.stories, screens: t.screens.map(({ slug, num, title, id }) => ({ slug, num, title, id })),
      columns: t.columns.map(({ name, label, type, null: nil, key, ref, default: def, rule, plannedRule, note, planned, differs, built }) => ({ name, label, type, null: nil, key, ref, default: def, rule: rule || (plannedRule ? `planned rule: ${plannedRule}` : ""), note, built: !!built, ...(planned ? { planned } : {}), ...(differs ? { differs } : {}) })),
    };
  }
  const stories = {};
  for (const s of m.stories.values()) stories[s.slug] = { name: s.name, tone: s.tone, num: s.num };
  return { areas: Object.fromEntries([...m.areas].map(([id, a]) => [id, { name: a.name, icon: a.icon, color: a.color }])), tables, stories };
}

// Runs in the browser. One table's panel: where it started, what drives it, what depends on it, and what it holds.
// at: { tab, tech, back, slug } where back names the table one press back and slug the story being read.
function kdPanel(D, name, at) {
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const t = D.tables[name], tech = at.tech, n = (k, one, many) => k + " " + (k === 1 ? one : many || one + "s");
  if (!t) return "";
  const call = (x) => (tech ? x.name : x.plain), area = D.areas[t.area];
  const sq = (a, big) => '<span class="kd-sq kd-c' + a.color + (big ? " big" : "") + '">' + (a.icon && document.getElementById("i-" + a.icon) ? '<svg class="i sm"><use href="#i-' + esc(a.icon) + '"/></svg>' : esc(a.name[0])) + "</span>";
  const link = (x) => 'href="#data~t:' + esc(encodeURIComponent(x.name)) + '" data-table="' + esc(x.name) + '"';
  const tag = (x) => '<a class="kd-tag kd-c' + D.areas[x.area].color + '" ' + link(x) + ">" + sq(D.areas[x.area]) + "<span>" + esc(call(x)) + "</span></a>";
  const q = (h, body) => '<div class="kd-q"><h4>' + h + "</h4>" + body + "</div>";
  const none = (s) => '<p class="kd-none">' + s + "</p>";
  const rows = (list) => '<div class="kd-dep">' + list.slice(0, 8).join("") + (list.length > 8 ? '<button type="button" data-kd-more>' + (list.length - 8) + " more</button>" + list.slice(8).map((r) => r.replace("<a ", '<a class="kd-hid" ')).join("") : "") + "</div>";
  const story = (s) => D.stories[s] || { name: s, tone: "" };
  const go = (s, step, id) => 'href="' + (at.alone ? "flow-" + esc(s) + ".html" + (step ? "#" + esc(id || "step-" + step) : "") : "#flow-" + esc(s)) + '" data-from-part' + (step ? ' data-step="' + esc(step) + '"' : "");
  const mine = (a, b) => (b.slug === at.slug) - (a.slug === at.slug);
  const tabs = [["why", "Why it's here"], ["cols", tech ? "Columns " + t.columns.length : "What it holds " + t.columns.length]].concat(tech && t.sql ? [["sql", "SQL"]] : []);
  const tab = tabs.some((x) => x[0] === at.tab) ? at.tab : tabs[at.tab === "sql" ? 1 : 0][0];
  let body = "";
  if (tab === "why") {
    const o = t.origin;
    body = q("Where it started", "<p>" + (o ? "The story <a " + go(o.story) + ">" + esc(story(o.story).name) + "</a> " + (t.built ? "created" : "plans") + " it" + (o.check ? ' for check <span class="mono">' + esc(o.check) + "</span>" + (o.words ? ": " + esc(o.words.replace(/\.$/, "")) : "") : "") + "." : t.why ? (t.built ? "No story made it: " : "Planned, with no story: ") + esc(t.why) + "." : "No story says why it was made.") + (tech && t.madeAt ? '<br><span class="mono kd-say">' + esc(t.madeAt) + "</span>" : "") + "</p>")
      + q("What drives it", t.paths.length ? t.paths.map((p) => '<div class="kd-path">' + p.map((x, i) => { const gt = i ? '<span aria-hidden="true">›</span>' : ""; return x === name ? '<span class="kd-end">' + gt + "<b>" + esc(call(t)) + "</b></span>" : gt + tag(D.tables[x]); }).join("") + "</div>").join("") + (t.up.length > t.paths.length ? '<div class="kd-path"><span class="kd-say">and also</span>' + t.up.filter((l) => !t.paths.some((p) => p[p.length - 2] === l.t)).map((l) => tag(D.tables[l.t])).join("") + "</div>" : "") : t.up.length ? '<div class="kd-path">' + t.up.map((l) => tag(D.tables[l.t])).join("") + "</div>" : none("Nothing. It is a starting point."))
      + q("What depends on it: " + (t.down.length ? n(t.down.length, "table") : "no table"), t.down.length ? rows(t.down.map((l) => { const x = D.tables[l.t]; return "<a " + link(x) + ">" + sq(D.areas[x.area]) + "<span>" + esc(call(x)) + '</span><span class="say' + (tech && l.columns.length ? " mono" : "") + '">' + esc([tech ? l.columns.join(", ") || l.how : l.how, x.built ? "" : "planned"].filter(Boolean).join(" · ")) + "</span></a>"; })) : "")
      + q(n(t.stories.length, "story", "stories"), t.stories.length ? rows([...t.stories].sort((a, b) => (a.role === "new" ? -1 : b.role === "new" ? 1 : 0) || mine(a, b)).map((s) => "<a " + go(s.slug) + '><span class="kd-tone ' + esc(story(s.slug).tone) + '"></span><span>' + esc(story(s.slug).name) + '</span><span class="say">' + (s.role === "new" ? (t.built ? "created it" : "plans it") : s.role === "changed" ? (s.columns.length ? "added " + (tech ? esc(s.columns.join(", ")) : n(s.columns.length, "field")) : "changed it") : s.slug === at.slug ? "this story uses it" : "uses it") + "</span></a>")) : none(t.why ? "No story uses this table." : "No story explains this table."))
      + q(t.screens.length ? n(t.screens.length, "screen") : "Screens", t.screens.length ? rows([...t.screens].sort(mine).map((s) => "<a " + go(s.slug, s.num, s.id) + '><span class="no">' + esc(s.num) + "</span><span>" + esc(s.title || "Step " + s.num) + '</span><span class="say">' + (s.slug === at.slug ? "this story" : esc(story(s.slug).name)) + "</span></a>")) : none(t.stories.length ? "No screen is marked with it yet, so this isn't known." : "None is marked with it."));
  } else if (tab === "sql") {
    body = '<pre class="kd-sql">' + esc(t.sql) + "</pre>";
  } else if (!tech) {
    const kind = (c) => { const ref = c.ref && D.tables[c.ref] || c.ref && D.tables[c.ref.replace(/\.[^.]+$/, "")], y = c.type.toLowerCase(); return ref ? "one of " + ref.plain : /^bool/.test(y) ? "yes or no" : /^(timestamp|datetime)/.test(y) ? "date and time" : /^date/.test(y) ? "date" : /^time/.test(y) ? "time" : /^interval/.test(y) ? "a length of time" : /uuid|objectid/.test(y) || c.key === "primary" ? "its own number" : /^(tiny|small|medium|big)?(int|serial)|^(num|real|double|float|dec|money)/.test(y) ? "number" : /json|\{|object/.test(y) ? "a few values together" : /\[\]|array/.test(y) ? "a list" : /bytea|blob/.test(y) ? "a file" : "text"; };
    const diff = t.columns.filter((c) => c.differs).length, kept = t.told.filter((r) => !r.planned);
    body = (diff ? '<div class="kd-diff"><b>' + n(diff, "field") + " came out different</b><br>from what you approved. The technical view shows how.</div>" : "") + '<div class="kd-cols">' + t.columns.map((c) => '<div class="kd-col"><span class="n plain">' + esc(c.label) + '</span><span class="ty plain">' + esc(kind(c)) + "</span>" + (c.note || !c.built ? '<span class="x">' + esc([c.note, c.built ? "" : "planned"].filter(Boolean).join(" · ")) + "</span>" : "") + "</div>").join("") + "</div>"
      + (kept.length ? q("Rules it keeps", kept.map((r) => "<p>" + esc(r.text) + "</p>").join("")) : "");
  } else {
    const diff = t.columns.filter((c) => c.differs), two = t.built && t.columns.some((c) => c.planned);
    const facts = (c) => [c.key === "primary" ? "primary key" : c.key === "unique" ? "unique" : "", c.ref ? "points to " + c.ref : "", c.null === true ? "can be null" : c.null === false && c.key !== "primary" ? "not null" : "", c.default ? "default " + c.default : "", c.rule, c.note].filter(Boolean).join(" · ");
    body = (diff.length ? '<div class="kd-diff"><b>' + n(diff.length, "column") + " came out different</b><br>from what you approved. " + (diff.length === 1 ? "It is" : "They are") + " marked below.</div>" : "")
      + '<div class="kd-cols' + (two ? " two" : "") + '">' + (two ? '<div class="kd-col kd-colh"><span>column</span><span class="pl">planned</span><span class="ty">built</span></div>' : "")
      + t.columns.map((c) => '<div class="kd-col' + (c.differs ? " diff" : "") + '"><span class="n">' + esc(c.name) + "</span>" + (two ? '<span class="pl">' + esc(c.planned || (c.differs ? "not planned" : "")) + "</span>" : "") + '<span class="ty">' + esc(c.built || !t.built ? c.type : "not built") + '</span><span class="x">' + (c.differs ? "<b>" + esc(c.differs) + "</b>" + (facts(c) ? " · " : "") : "") + esc(facts(c)) + "</span></div>").join("") + "</div>"
      + (t.rules.length + t.told.length ? q("Rules", t.rules.map((r) => '<p class="mono">' + esc(r) + "</p>").join("") + t.told.map((r) => "<p" + (r.planned ? ' class="mono"' : "") + ">" + esc(r.text) + (r.differs ? " <b>" + esc(r.differs) + "</b>" : r.planned ? " · planned" : "") + "</p>").join("")) : "")
      + (t.at ? q(t.built ? "In the code" : "In the plan", '<p class="mono">' + esc(t.at) + "</p>") : "");
    const by = {};
    t.up.concat(t.down).forEach((l) => l.proof.forEach((p) => { (by[p] = by[p] || []).push(l.t); }));
    if (Object.keys(by).length) body += q("What proves its links", Object.keys(by).map((p) => "<p>" + '<span class="mono">' + esc([...new Set(by[p])].join(", ")) + "</span>: " + esc(p) + "</p>").join(""));
  }
  return '<div class="kd-ph">' + (at.back ? '<button type="button" class="kd-back" data-kd-back>‹ ' + esc(call(D.tables[at.back])) + "</button>" : "")
    + '<div class="kd-pt">' + sq(area, true) + '<div class="kd-nm"><h3' + (tech ? ' class="mono"' : "") + ">" + esc(call(t)).replace(/([_.])/g, "$1<wbr>") + "</h3><span" + (tech ? "" : ' class="mono"') + ">" + esc(tech ? t.plain : t.name) + '</span></div><span class="seg kd-mode" role="group" aria-label="Names and types"><button type="button" data-kd-mode="simple" aria-pressed="' + !tech + '">Simple</button><button type="button" data-kd-mode="tech" aria-pressed="' + !!tech + '">Technical</button></span><button type="button" class="kd-x" data-part-close aria-label="Close" title="Close (Esc)">×</button></div>'
    + (t.about ? "<p>" + esc(t.about) + "</p>" : "") + '<div class="kd-tabs" role="tablist">' + tabs.map((x) => '<button type="button" role="tab" data-kd-tab="' + x[0] + '" aria-selected="' + (x[0] === tab) + '">' + x[1] + "</button>").join("") + "</div></div>"
    + '<div class="kd-pb" tabindex="0" role="region" aria-label="' + esc(call(t)) + '">' + body + "</div>";
}

// Runs in the browser, in the storybook and in a story page. The switch between plain and real names, the lines that
// light up, the pairs of number and field, and what a press on a table does. open(name, el) is the page's own.
function kdWire({ open, onMode, onTab, onBack }) {
  const root = document.documentElement, KEY = "kit-data-mode";
  const near = (e, s) => (e.target.closest ? e.target.closest(s) : null);
  const mode = (v) => { root.classList.toggle("kd-tech", v === "tech"); document.querySelectorAll("[data-kd-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kdMode === v))); };
  try { mode(localStorage.getItem(KEY) === "tech" ? "tech" : "simple"); } catch { mode("simple"); }
  // From the table pointed at, its lines back to the start and on to the end. Between two tables nothing changes.
  let lit = null;
  const light = (box, node) => {
    if (lit && lit !== box) { lit.classList.remove("lit"); lit.dataset.at = ""; }
    lit = node ? box : null;
    if (!node) return;
    const at = node.dataset.n;
    if (box.dataset.at === at && box.classList.contains("lit")) return;
    box.dataset.at = at;
    const paths = [...box.querySelectorAll("path[data-a]")], hit = new Set([at]), hot = new Set();
    for (const down of [true, false]) {
      const seen = new Set([at]), next = [at];
      while (next.length) {
        const n = next.pop();
        for (const p of paths) for (const [a, b] of p.dataset.two === undefined ? [[p.dataset.a, p.dataset.b]] : [[p.dataset.a, p.dataset.b], [p.dataset.b, p.dataset.a]]) {
          const [from, to] = down ? [a, b] : [b, a];
          if (from !== n) continue;
          hot.add(p); hit.add(to);
          if (!seen.has(to)) { seen.add(to); next.push(to); }
        }
      }
    }
    paths.forEach((p) => p.classList.toggle("hot", hot.has(p)));
    box.querySelectorAll("[data-n]").forEach((x) => { x.classList.toggle("on", x === node); x.classList.toggle("hit", hit.has(x.dataset.n)); });
    box.classList.add("lit");
  };
  // The table whose panel is open stays outlined where it stands on the page.
  const mark = (name) => {
    document.querySelectorAll(".open:is(.kd-node,.kd-tag,.kd-fields)").forEach((x) => x.classList.remove("open"));
    if (name) document.querySelectorAll("[data-table]:not(.kd-panel *)").forEach((x) => { if (x.dataset.table === name) (x.closest(".kd-fields") || x).classList.add("open"); });
  };
  // A field and its row light together, inside their own step.
  let pair = [];
  const match = (el) => {
    const n = el && (el.dataset.kdN || el.dataset.kdRow), step = el && el.closest(".step");
    const now = n && step && !root.classList.contains("kd-off") ? [...step.querySelectorAll('[data-kd-n="' + n + '"],[data-kd-row="' + n + '"]')] : [];
    if (now.length === pair.length && now.every((x, i) => x === pair[i])) return;
    pair.forEach((x) => x.classList.remove("kd-on"));
    now.forEach((x) => x.classList.add("kd-on"));
    pair = now;
  };
  const point = (e) => {
    const box = near(e, ".kd-chain"), node = near(e, ".kd-chain [data-n]");
    if (node) light(box, node); else if (!box) light(null, null);
    match(near(e, "[data-kd-n],[data-kd-row]"));
  };
  document.addEventListener("pointerover", point);
  document.addEventListener("focusin", point);
  document.documentElement.addEventListener("pointerleave", () => { light(null, null); match(null); });
  document.addEventListener("click", (e) => {
    const m = near(e, "[data-kd-mode]");
    if (m) { try { localStorage.setItem(KEY, m.dataset.kdMode); } catch {} mode(m.dataset.kdMode); if (onMode) onMode(m.dataset.kdMode); return; }
    const more = near(e, "[data-kd-more]");
    if (more) { more.parentElement.classList.add("kd-all"); const next = more.nextElementSibling; more.remove(); if (next) next.focus(); return; }
    const tab = near(e, "[data-kd-tab]");
    if (tab) { onTab(tab.dataset.kdTab); return; }
    if (near(e, "[data-kd-back]")) { onBack(); return; }
    const t = near(e, "[data-table]");
    if (t && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); open(t.dataset.table, t); }
  });
  return { mode, mark, tech: () => root.classList.contains("kd-tech") };
}

export const PAGE_MODEL = [kdPanel, kdWire];

// ---- look ----

// Drawn with the kit's own tokens and kept here, so a kit that already exists gets it with the next build.
export const MODEL_CSS = `
.kd-c1,[data-kd-c="1"]{--h:light-dark(#257de0,#338ced)}.kd-c2,[data-kd-c="2"]{--h:light-dark(#f47230,#e76624)}.kd-c3,[data-kd-c="3"]{--h:light-dark(#00b894,#00a888)}.kd-c4,[data-kd-c="4"]{--h:light-dark(#6a4ce2,#9887ef)}.kd-c5,[data-kd-c="5"]{--h:light-dark(#ee7fac,#e24d8b)}.kd-c6,[data-kd-c="6"]{--h:light-dark(#008a17,#0aac23)}.kd-c7,[data-kd-c="7"]{--h:light-dark(#d99a00,#d28e05)}.kd-c8,[data-kd-c="8"]{--h:light-dark(#0e90b0,#22a7c7)}.kd-c9,[data-kd-c="9"]{--h:light-dark(#64748b,#8593a8)}
[class*="kd-c"]{--wash:light-dark(color-mix(in oklab,var(--h) 13%,var(--panel)),color-mix(in oklab,var(--h) 24%,var(--panel)))}
.kd-r{display:none;font-family:var(--mono)}.kd-tech .kd-r{display:inline}.kd-tech .kd-p{display:none}
.kd{display:grid;gap:14px;min-width:0}.kd[hidden]{display:none}.kd a,.kd-panel a{text-decoration:none}.kd-story{margin:26px 0 0;scroll-margin-top:calc(var(--sp-top,0px) + 12px)}
.kd-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;min-width:0}.kd-head h2{margin:0;padding:0;border:0;font-size:17px;line-height:1.3}.kd-head p{margin:2px 0 0;color:var(--mute);font-size:var(--fs-sm)}.kd-mode{flex:none;margin-left:auto}.kd-counts{display:flex;flex-wrap:wrap;gap:2px 14px}@media (min-width:721px){.kd-story>.kd-head>.kd-mode{order:1}}
.kd-count{color:var(--mute);font-size:var(--fs-sm)}.kd-count b{color:var(--ink);font-size:16px;font-variant-numeric:tabular-nums}
.kd-up{color:var(--acc);font-size:var(--fs-sm)}.kd-up::after{content:" ›";color:var(--mute)}
.kd-sq{flex:none;display:inline-grid;place-items:center;width:18px;height:18px;border-radius:5px;background:light-dark(color-mix(in oklab,var(--h) 26%,var(--panel)),color-mix(in oklab,var(--h) 50%,var(--panel)));color:var(--ink);font:600 11px/1 var(--font)}.kd-sq .i{width:11px;height:11px}.kd-sq.big{width:30px;height:30px;border-radius:9px;font-size:15px}.kd-sq.big .i{width:16px;height:16px}
.kd-key{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--mute);font-size:var(--fs-xs)}.kd-key>span{display:inline-flex;align-items:center;gap:6px}
.kd-scroll{overflow-x:auto;padding:4px 9px;margin:-4px -9px}.kd-chain{position:relative;isolation:isolate}
.kd-node{box-sizing:border-box;display:grid;align-content:center;gap:1px;min-width:0;height:${NODE}px;padding:0 6px 0 8px;border:1px solid color-mix(in oklab,var(--h) 42%,var(--line));border-radius:var(--r);background:var(--wash);color:var(--ink)}
.kd-chain>.kd-node,.kd-chain>.kd-area{position:absolute;z-index:1}
.kd-node>.t{display:flex;align-items:center;gap:6px;min-width:0;font-size:12.5px;font-weight:600;line-height:1.2}.kd-node .nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-width:0}.kd-node .kd-r{font-size:11.5px}
.kd-node>.by{padding-left:24px;color:var(--ink2);font-size:11px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kd-node>.by:empty{display:none}.kd-node>.by b,.kd-tag>b{color:var(--ink);font-weight:700}
.kd-chain>.to::before,.kd-chain>.fro::after{content:"";position:absolute;border:5px solid transparent}
.kd-node.to::before{left:-7px;top:50%;margin-top:-5px;border-left:7px solid var(--mute);border-right:0}.kd-node.fro::after{right:-7px;top:50%;margin-top:-5px;border-right:7px solid var(--mute);border-left:0}
.kd-area.to::before{top:-7px;left:50%;margin-left:-5px;border-top:7px solid var(--mute);border-bottom:0}.kd-area.fro::after{bottom:-7px;left:50%;margin-left:-5px;border-bottom:7px solid var(--mute);border-top:0}
.kd-node:hover,.kd-area:hover,.kd-node.on,.kd-tag:hover{border-color:var(--h)}.kd-chain.lit .on{box-shadow:0 0 0 1px var(--h)}
.kd-node.open,.kd-tag.open,.kd-fields.open{border-color:var(--h);box-shadow:0 0 0 1px var(--h)}
.kd-chain.lit>[data-n]:not(.hit){opacity:.35}
.kd-lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}.kd-lines path{fill:none;stroke:var(--h);stroke-width:1.6;opacity:.75;vector-effect:non-scaling-stroke}
.kd-chain.lit path{opacity:.12}.kd-chain.lit path.hot{opacity:1;stroke-width:2.4}
.kd-list{display:none;gap:7px}.kd-list>.kd-node{margin-left:calc(var(--d,0) * 12px);height:auto;min-height:50px;padding:7px 12px}.kd-list>.kd-node>.t{font-size:var(--fs)}.kd-list>.kd-node>.by{white-space:normal}.kd-list .kd-r{overflow-wrap:break-word}
.kd-map{width:100%;margin:6px auto}.kd-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.kd-area{box-sizing:border-box;display:grid;align-content:center;gap:3px;min-width:0;padding:10px 13px;border:1px solid color-mix(in oklab,var(--h) 34%,var(--line));border-radius:var(--r-lg);background:var(--wash);color:var(--ink)}
.kd-area>.h{display:flex;align-items:center;gap:9px;min-width:0;font-size:14.5px;font-weight:600}.kd-area .nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kd-area>.h .n{margin-left:auto;color:var(--ink2);font-size:var(--fs-xs);font-weight:400;white-space:nowrap}.kd-area>.w{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--ink2);font-size:var(--fs-sm);line-height:1.35}.kd-area>.w:empty,.kd-map .by{display:none}.kd-area>.by{color:var(--ink2);font-size:var(--fs-xs)}
.kd-rest{display:grid;gap:8px}.kd-rest h3{margin:0;font-size:var(--fs)}
.kd-tags,.kd-path{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}.kd-say{color:var(--mute);font-size:var(--fs-sm)}.kd-tags>.kd-say{margin-right:4px}
.kd-tag{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;padding:2px 9px 2px 4px;border:1px solid color-mix(in oklab,var(--h) 38%,transparent);border-radius:7px;background:var(--wash);color:var(--ink);font-size:var(--fs-sm);font-weight:500}.kd-tag .kd-r{font-size:12px}
.kd-more{height:26px;padding:0 10px;border:1px solid var(--line2);border-radius:7px;background:var(--panel);color:var(--ink);font:inherit;font-size:var(--fs-sm);cursor:pointer}:not(.kd-all)>.kd-hid{display:none!important}
.kd-screen{gap:10px;align-content:start}@media (min-width:721px){.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone){grid-template-columns:max-content minmax(0,1fr);grid-template-rows:auto auto 1fr;column-gap:26px}.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone)>*,.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone)>.kit-pan>*{grid-column:1/-1}.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone)>.frame.phone{grid-column:1;grid-row:2/span 2}.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone)>.kd-screen{grid-column:2;grid-row:2}.steps:not(.row)>.step:has(>.kd-screen):has(>.frame.phone)>.cap{grid-column:2;grid-row:3}}.kd-screen>b{font-weight:600}
.kd-fields{border:1px solid color-mix(in oklab,var(--h) 40%,var(--line));border-radius:var(--r-lg);background:var(--panel);overflow:hidden}
.kd-fields>.h{display:flex;align-items:center;gap:8px;min-height:38px;padding:4px 12px;background:var(--wash);color:var(--ink);font-weight:600}.kd-fields>.h .r{margin-left:auto;color:var(--ink2);font-size:var(--fs-xs);font-weight:400;white-space:nowrap}.kd-fields>.h .r b{color:var(--ink)}.kd-fields>.h:hover .nm{text-decoration:underline}
.kd-f{display:flex;align-items:center;gap:9px;min-height:34px;padding:3px 12px;border-top:1px solid var(--line);min-width:0}.kd-f .say{color:var(--mute);font-size:var(--fs-xs);white-space:nowrap}.kd-f .mono{margin-left:auto;color:var(--mute);font-size:11.5px;overflow-wrap:anywhere}.kd-f.kd-on{background:color-mix(in oklab,var(--h) 22%,var(--panel))}
.kd-num,.sp-steps [data-kd-n]::before{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:50%;background:color-mix(in oklab,var(--h) 62%,#000);color:#fff;font:700 11px/1 var(--font)}.kd-num{flex:none}
:where(.sp-steps [data-kd-n]){position:relative}.sp-steps [data-kd-n]{outline:2px solid color-mix(in oklab,var(--h) 75%,transparent);outline-offset:2px;border-radius:var(--r)}.sp-steps [data-kd-n]::before{content:attr(data-kd-n);position:absolute;z-index:1;inset:-12px -11px auto auto;margin:0;padding:0;border:0;opacity:1;transform:none}
.sp-steps [data-kd-n].kd-on{background-color:color-mix(in oklab,var(--h) 18%,var(--bg));box-shadow:0 0 0 3px color-mix(in oklab,var(--h) 18%,var(--bg))}
.kd-off .sp-steps [data-kd-n]{outline:0}.kd-off .sp-steps [data-kd-n]::before,.kd-off .kd-num{display:none}
.sp-bar .kd-tog{flex:none;display:flex;align-items:center;gap:9px;margin-left:auto;padding:0 4px 0 14px;height:32px;border:0;background:none;color:var(--ink);font:inherit;font-size:var(--fs-sm);cursor:pointer}.kd-tog i{position:relative;width:30px;height:18px;border-radius:9px;background:var(--acc)}.kd-tog i::after{content:"";position:absolute;top:2px;left:14px;width:14px;height:14px;border-radius:50%;background:#fff}.kd-off .kd-tog i{background:var(--line2)}.kd-off .kd-tog i::after{left:2px}
.kd-panel.kd-panel{position:fixed;z-index:30;inset:12px 12px 12px auto;box-sizing:border-box;width:min(500px,calc(100% - 24px));display:flex;flex-direction:column;border:1px solid color-mix(in oklab,var(--h) 45%,var(--line));border-radius:var(--r-lg);background:var(--panel);color:var(--ink);box-shadow:0 24px 60px -18px rgb(0 0 0/.45);overflow:hidden;outline:none;margin:0;padding:0;height:auto;max-height:none}.kd-panel.kd-panel[hidden]{display:none}.sb-stage>.kd-panel.kd-panel{position:absolute;z-index:6}
.kd-panel h3,.kd-panel h4,.kd-panel p{margin:0}.kd-ph{flex:none;display:grid;gap:7px;padding:12px 16px 0;border-bottom:1px solid var(--line);background:var(--wash)}.kd-ph>p{font-size:var(--fs-sm)}
.kd-pt{display:flex;align-items:center;gap:10px;min-width:0}.kd-nm{min-width:0}.kd-nm h3{font-size:17px;line-height:1.25;overflow-wrap:break-word}.kd-nm h3.mono{font-size:15.5px}.kd-nm span{color:var(--ink2);font-size:var(--fs-xs)}
.kd-panel button{font:inherit;color:inherit;cursor:pointer}.kd-panel .seg button{font-size:var(--fs-sm)}.kd-panel .seg button[aria-pressed=false]{color:var(--ink2)}.kd-x{flex:none;width:28px;height:28px;border:0;border-radius:var(--r-sm);background:none;font-size:20px!important;line-height:1}.kd-x:hover{background:color-mix(in oklab,var(--h) 22%,transparent)}
.kd-back{justify-self:start;padding:0;border:0;background:none;color:var(--acc)!important;font-size:var(--fs-sm)!important}
.kd-tabs{display:flex;gap:16px}.kd-tabs button{padding:6px 0 8px;border:0;border-bottom:2px solid transparent;background:none;color:var(--ink2);font-size:var(--fs-sm);white-space:nowrap}.kd-tabs [aria-selected=true]{border-color:var(--ink);color:var(--ink);font-weight:600}
.kd-pb{flex:1;min-height:0;overflow:auto;display:grid;align-content:start;gap:15px;padding:14px 16px 18px}.kd-pb p{font-size:var(--fs-sm);line-height:1.5;overflow-wrap:break-word}.kd-pb p a{color:var(--acc)}
.kd-q{display:grid;gap:6px;min-width:0}.kd-q>h4{font-size:var(--fs);font-weight:600}.kd-path{color:var(--mute)}.kd-end{display:inline-flex;align-items:baseline;gap:6px;min-width:0}.kd-end>b{color:var(--ink2);font-size:var(--fs-sm);font-weight:600}.kd-none{color:var(--mute)}
.kd-dep{display:grid;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}.kd-dep>*{display:flex;align-items:center;gap:8px;min-height:36px;padding:4px 11px;min-width:0;border:0;background:none;color:var(--ink);font-size:var(--fs-sm)!important;text-align:left}.kd-dep>*+*{border-top:1px solid var(--line)}.kd-dep>:hover{background:var(--sunk)}.kd-dep>*>span{min-width:0;overflow-wrap:break-word}.kd-dep>*>.kd-sq,.kd-dep .kd-tone{flex:none}.kd-dep .say{flex:0 1 auto;max-width:55%;margin-left:auto;color:var(--mute);font-size:var(--fs-xs);text-align:right;text-wrap:balance}.kd-dep .no{flex:none;width:14px;color:var(--mute);font-size:var(--fs-xs)}
.kd-tone{width:3px;height:14px;border-radius:2px;background:var(--line2)}.kd-tone.ok{background:var(--ok)}.kd-tone.warn{background:var(--warn)}.kd-tone.acc{background:var(--acc)}
.kd-col{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 12px;padding:7px 8px;margin:0 -8px;border-top:1px solid var(--line)}.two>.kd-col{grid-template-columns:minmax(0,1fr) 104px 104px}.kd-col:first-child{border-top:0}.kd-col>.n{font:600 12.5px var(--mono);overflow-wrap:break-word;min-width:0}.kd-col>.ty,.kd-col>.pl{font:12px var(--mono);color:var(--ink2);text-align:right;overflow-wrap:break-word;min-width:0}.kd-col>.plain{font-family:var(--font);font-size:var(--fs-sm)}.kd-col>.x{grid-column:1/-1;color:var(--mute);font-size:var(--fs-xs);overflow-wrap:break-word}.kd-colh>*{color:var(--mute)!important;font:var(--fs-xs) var(--font)!important}
.kd-col.diff{background:var(--warnb)}.kd-col.diff>.x{color:var(--ink2)}.kd-col.diff>.x b{color:var(--warn);font-weight:500}.kd-diff{padding:10px 12px;border-radius:var(--r);background:var(--warnb);font-size:var(--fs-sm)}
.kd-sql{margin:0;font:12px/1.6 var(--mono);white-space:pre-wrap;overflow-wrap:break-word}
@media (max-width:720px){.step:has(>.kd-screen)>.frame.phone{order:-3}.step:has(>.kd-screen)>.kd-screen{order:-2}.kd-scroll,.kd-map,.kd-tog .kbd{display:none}.kd-list{display:grid}.kd-tag,.kd-more,.kd-f,.kd-fields>.h,.kd-dep>*,.kd-tabs button,.kd-back,.kd-up{min-height:44px}.kd-up{display:flex;align-items:center;gap:4px;width:100%}.kd-more{height:44px}.kd-mode button{min-height:44px;padding-inline:9px}.kd-story>.kd-head{gap:6px 8px}.kd-story>.kd-head>h2{flex:1 1 0;font-size:16px}.kd-counts{flex:1 0 100%}.kd-head>.kd-mode{margin-left:0}.kd-x{width:44px;height:44px}.kd-pb p a{padding-block:15px}.sp-bar .kd-tog{height:44px}.kd-pt{gap:8px}.two>.kd-col{grid-template-columns:minmax(0,1fr) 84px 84px}
.kd-panel.kd-panel,.sb-stage>.kd-panel.kd-panel{position:fixed;z-index:40;inset:auto 0 0;width:auto;max-height:88dvh;border-radius:18px 18px 0 0}.kd-area .nm{white-space:normal}}
@media print{.kd-tog,.kd-mode{display:none}}
`;

// A story page's own script. In the storybook a table opens in the storybook's panel; a page opened by itself has
// its own, a popover, so it lies over everything the kit draws, whatever z-index the kit's bar has, which reads kit/data-model.js the first time a table is pressed.
export const storyScript = (slug) => `<script>/* kitflow-data */
(()=>{${PAGE_MODEL.map(String).join("\n")}
const inSb=new URLSearchParams(location.search).has('sb'),root=document.documentElement,up=m=>{try{parent.postMessage(m,'*')}catch{}};
let marks=true;try{marks=localStorage.getItem('kit-data-marks')!=='off'}catch{}
const tog=document.querySelector('.kd-tog');
const setMarks=v=>{marks=v;root.classList.toggle('kd-off',!v);if(tog)tog.setAttribute('aria-checked',String(v))};setMarks(marks);
const flip=()=>{setMarks(!marks);try{localStorage.setItem('kit-data-marks',marks?'on':'off')}catch{}if(inSb)up({kitMarks:marks})};
if(tog){tog.addEventListener('click',flip);document.addEventListener('keydown',e=>{const t=e.target;if((e.key==='n'||e.key==='N')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!(t.closest&&t.closest('input,textarea,select,[contenteditable]'))){e.preventDefault();flip()}})}
let panel=null,trail=[],tab='why',last=null;
const draw=()=>{const f=panel&&panel.contains(document.activeElement)&&document.activeElement.dataset,k=f&&(f.kdTab?'[data-kd-tab="'+f.kdTab+'"]':f.kdMode?'[data-kd-mode="'+f.kdMode+'"]':'');const n=trail[trail.length-1],D=window.KIT_DATA;if(!D||!D.tables[n])return;panel.className='kd-panel kd-c'+D.areas[D.tables[n].area].color;panel.innerHTML=kdPanel(D,n,{tab,tech:wire.tech(),back:trail[trail.length-2],slug:${JSON.stringify(slug)},alone:true});wire.mark(n);const to=k&&panel.querySelector(k);if(to)to.focus({preventScroll:true});else if(f)panel.focus({preventScroll:true})};
const close=()=>{if(!panel||panel.hidden)return false;if(panel.popover&&panel.matches(':popover-open'))panel.hidePopover();panel.hidden=true;trail=[];wire.mark('');if(last)last.focus({preventScroll:true});return true};
const show=(name,el)=>{const go=()=>{if(!panel){panel=document.createElement('aside');panel.tabIndex=-1;if(panel.showPopover)panel.popover='manual';panel.setAttribute('aria-label','Table');document.body.append(panel);panel.addEventListener('click',e=>{if(e.target.closest('[data-part-close]'))close()})}
if(!panel.contains(el)){trail=[];last=el;tab='why'}if(trail[trail.length-1]!==name)trail.push(name);panel.hidden=false;if(panel.popover&&!panel.matches(':popover-open'))panel.showPopover();draw();panel.focus({preventScroll:true})};
if(window.KIT_DATA)go();else{const s=document.createElement('script');s.src='data-model.js';s.onload=go;document.head.append(s)}};
const wire=kdWire({open:(n,el)=>inSb?up({kitTable:n}):show(n,el),onMode:v=>inSb?up({kitMode:v}):panel&&!panel.hidden&&draw(),onTab:t=>{tab=t;draw()},onBack:()=>{trail.pop();draw()}});
addEventListener('message',e=>{const d=e.data||{};if(d.kitMode)wire.mode(d.kitMode==='tech'?'tech':'simple');if(typeof d.kitMarks==='boolean')setMarks(d.kitMarks);if(typeof d.kitShown==='string')wire.mark(d.kitShown);if(d.kitFlip&&tog)flip()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&close())e.preventDefault()});
})();
</script>`;
export const dataToggle = `<button type="button" class="kd-tog" role="switch" aria-checked="true" title="Show or hide the numbers on the screens (N)">Data<span class="kbd">N</span><i aria-hidden="true"></i></button>`;
