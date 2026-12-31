// Markup written twice, and a list drawn again without what it showed. Both are measured on what a story types itself,
// before the build puts its screens together, so nothing needs to be marked or named first.
//   copiesIn({ pages, screens, lock, skip })   what a story or a new base screen types again: from an earlier step, the
//                                              other device, a base screen or another story
//   lostIn(before, after)                      what a fill leaves out when it draws again what its slot already shows
// Words and classes are compared, never meaning: two parts that do one job in different words are for the reviewer.
// Imported by screens.mjs and validate.mjs; copied from the plugin, don't edit.

const MIN = 15; // elements typed again: under this it is a row or a button, not worth a name
const FAR = 20; // the same, from another story or screen, where the fix is a part on the kit page
const SCREEN = 60; // from here it is most of a screen, and no part
const MOST = 0.75; // of the element: under this the two only have pieces in common
const GROUP = 3; // the smallest group of elements that counts as the same: one button with its icon says nothing
const VOID = /^(?:area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/gi;
const attr = (attrs, name) => attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "i"))?.[1];

// Markup as a tree of elements and words. A picture (svg) is one element, whatever is in it.
function read(html) {
  const root = { tag: "", attrs: "", classes: [], kids: [] };
  const open = [root];
  for (const m of html.matchAll(TAG)) {
    if (m[4] !== undefined) { const text = m[4].replace(/\s+/g, " ").trim(); if (text) open.at(-1).kids.push({ text }); continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) { const at = open.findLastIndex((n) => n.tag === tag); if (at > 0) open.length = at; continue; }
    const node = { tag, attrs: m[3], classes: (attr(m[3], "class") ?? "").split(/\s+/).filter(Boolean), kids: [] };
    if (!open.some((n) => n.tag === "svg")) open.at(-1).kids.push(node);
    if (!VOID.test(tag) && !m[3].trimEnd().endsWith("/")) open.push(node);
  }
  return root;
}

// key: the element with everything in it, as words, tags, classes and its own sizes (style). size: how many elements that is. The tags that
// only group (a slot, a piece, a fill) count for nothing, and a part or piece placed by name is one element.
const GROUPS = /^kit-(?:slot|piece|fill|screen)$/;
function measure(node, skip) {
  if (node.text !== undefined) { node.key = node.text.toLowerCase(); node.size = 0; return node; }
  node.kids = node.kids.filter((k) => k.text !== undefined || !k.classes.some((c) => skip.includes(c)));
  node.kids.forEach((k) => measure(k, skip));
  const inside = node.kids.map((k) => k.key).join("|");
  const groups = !node.tag || (GROUPS.test(node.tag) && attr(node.attrs, "use") === undefined);
  node.size = (groups ? 0 : 1) + node.kids.reduce((n, k) => n + k.size, 0);
  node.key = groups ? inside : `${node.tag}.${[...node.classes].sort().join(".")}${attr(node.attrs, "style") ?? ""}${node.tag.startsWith("kit-") ? node.attrs.replace(/\s+/g, " ") : ""}(${inside})`;
  return node;
}

const wordsOf = (n) => (n.text !== undefined ? n.text : n.kids.map(wordsOf).filter(Boolean).join(" "));
// data-by-hand="toast: the old one, to compare; copy: …" as names and reasons. "n/a" and "none" are not reasons.
export const reasoned = (why) => (why ?? "").replace(/[^\p{L}]/gu, "").length >= 8;
export const reasonsIn = (said) => new Map((said ?? "").split(/;\s*(?=[\w-]+:)/).map((x) => x.match(/^\s*([\w-]+)\s*:\s*([\s\S]*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
export const reasonFor = (said, name) => reasoned(reasonsIn(said).get(name));

// Where a step types markup: each fill and each frame it draws by itself, without the fills of the app's navigation,
// which every story draws with its own page open.
function placesOf(tree, extra, menus) {
  const out = [];
  const visit = (n, on) => {
    if (n.text !== undefined) return;
    if (n.tag === "kit-screen") on = attr(n.attrs, "use");
    if (n.tag === "kit-fill" || n.classes.includes("frame")) { const slot = attr(n.attrs, "slot"); if (!menus.get(on)?.has(slot)) out.push({ ...extra, node: n, slot }); return; }
    n.kids.forEach((k) => visit(k, on));
  };
  visit(tree);
  return out;
}

// The slots inside a screen's navigation.
function menuSlots(tree, skip, inside = false, out = new Set()) {
  if (tree.text !== undefined) return out;
  if (inside && tree.tag === "kit-slot") out.add(attr(tree.attrs, "name"));
  tree.kids.forEach((k) => menuSlots(k, skip, inside || tree.classes.some((c) => skip.includes(c)), out));
  return out;
}

// The app's navigation: skip, its classes, and menus, the slots inside it by screen.
export function menusOf(screens, layout) {
  // A kit's layout can name the element that holds the whole page. With every slot inside it, it isn't navigation.
  const wraps = (c, html) => { const t = read(html), all = menuSlots(t, [], true); return all.size > 0 && menuSlots(t, [c]).size === all.size; };
  const skip = layout.filter((c) => ![...screens.values()].some((s) => Object.values(s.frames).some((f) => wraps(c, f.html))));
  return { skip, menus: new Map([...screens.values()].map((s) => [s.id, new Set(Object.values(s.frames).flatMap((f) => [...menuSlots(read(f.html), skip)]))])) };
}

const STEP = /<section\b([^>]*\bclass="[^"]*\bstep\b[^"]*"[^>]*)>([\s\S]*?)<\/section>/gi;

// pages: [{ file, source, open }], open when the story still waits for approval, so its drawing can change.
// screens: readScreens(). lock: the base screens an approved story holds, which can't change. skip: the classes of the app's navigation,
// which every screen draws. Returns [{ file, message }].
export function copiesIn({ pages, screens, lock = {}, skip: layout = [] }) {
  const places = [];
  const { skip, menus } = menusOf(screens, layout);
  // A screen is still being drawn while only stories that wait for approval draw on it.
  const drawing = new Set(pages.filter((p) => p.open).flatMap((p) => drawnOn(p).map(([, name, v]) => `${name}@${v}`)).filter((id) => !(id in lock)));
  for (const s of screens.values()) for (const [device, f] of Object.entries(s.frames)) {
    places.push({ file: `src/screens/${s.file}`, screen: s, where: `the ${device} frame`, open: drawing.has(s.id), excused: reasonFor(f.byHand, "copy"), node: measure(read(f.html), skip) });
  }
  for (const p of pages) [...p.source.matchAll(STEP)].forEach(([, attrs, body], i) => {
    const extra = { file: `src/${p.file}`, where: `step ${i + 1}`, open: p.open, page: p, excused: reasonFor(attr(attrs, "data-by-hand"), "copy") };
    places.push(...placesOf(measure(read(body), skip), extra, menus));
  });
  if (!places.some((p) => p.open)) return [];

  const found = new Map(); // key → where it is typed, and in which piece
  places.forEach((place, at) => {
    const visit = (n, piece) => {
      if (n.text !== undefined || n.size < GROUP) return;
      const mine = n.tag === "kit-piece" && attr(n.attrs, "name") ? attr(n.attrs, "name") : piece;
      if (!found.has(n.key)) found.set(n.key, new Map());
      if (!found.get(n.key).has(at)) found.get(n.key).set(at, mine);
      n.kids.forEach((k) => visit(k, mine));
    };
    visit(place.node);
  });

  // Which places a copy may be held against. A new base screen may start from what an old story drew, and a screen's
  // newer version was often written from the very story that still draws the older one.
  const near = (b, a, i, j) => {
    if (a.screen && b.screen) return a.screen === b.screen ? j < i : a.screen.name === b.screen.name ? 0 : a.screen.id in lock || j < i;
    if (b.screen) return 0;
    if (a.page === b.page) return j < i;
    if (a.screen && behind(b.page, a.screen)) return 0;
    return a.screen || !a.open || j < i;
  };

  const out = [];
  places.forEach((b, i) => {
    if (!b.open || b.excused) return;
    const froms = new Set();
    const look = (n) => { if (n.text !== undefined || n.size < GROUP) return; for (const j of found.get(n.key)?.keys() ?? []) if (j !== i) froms.add(j); n.kids.forEach(look); };
    look(b.node);
    let best = null;
    for (const j of froms) {
      const a = places[j];
      if (!near(b, a, i, j)) continue;
      const count = new Map();
      let piece, top = 0;
      const sum = (n) => {
        if (n.text !== undefined || n.size < GROUP) return 0;
        const same = found.get(n.key);
        let got = 0;
        if (same?.has(j)) { got = n.size; if (got > top) { top = got; piece = same.get(j); } }
        else for (const k of n.kids) got += sum(k);
        count.set(n, got);
        return got;
      };
      sum(b.node);
      // The smallest element that holds what was typed again.
      const pick = (n, min) => {
        const got = count.get(n) ?? 0;
        if (got < min) return null;
        if (GROUPS.test(n.tag) && n.kids.length === 1 && n.kids[0].kids) { if (!count.has(n.kids[0])) count.set(n.kids[0], got); return pick(n.kids[0], min); }
        const inner = n.kids.find((k) => (count.get(k) ?? 0) >= got * 0.9);
        if (inner) return pick(inner, min);
        return got >= n.size * MOST ? { node: n, got } : n.kids.map((k) => pick(k, min)).filter(Boolean).sort((x, y) => y.got - x.got)[0] ?? null;
      };
      const hit = pick(b.node, a.file === b.file || drawnWith(b, a) ? MIN : FAR);
      const own = a.page && a.page === b.page ? 2 : a.screen ? 1 : 0;
      if (hit && (!best || hit.got > best.got || (hit.got === best.got && own > best.own))) best = { ...hit, a, piece, own };
    }
    if (best) out.push({ b, ...best });
  });

  // One line for one original, however often it is typed again: the fix is the same.
  const lines = new Map();
  for (const x of out) {
    const key = [x.b.file, places.indexOf(x.a), nameOf(x.b, x.node, x.piece)].join(" ");
    if (lines.has(key)) lines.get(key).where.add(x.b.where);
    else lines.set(key, { ...x, where: new Set([x.b.where]) });
  }
  return [...lines.values()].map((x) => ({ file: x.b.file, message: say(x) }));
}

const drawnOn = (page) => [...page.source.matchAll(/<kit-screen\b[^>]*\buse="([^"@]+)@(\d+)"/g)];
const behind = (page, screen) => drawnOn(page).some(([, name, v]) => name === screen.name && Number(v) < screen.version);
const nameOf = (b, node, piece) => piece ?? node.classes[0] ?? b.slot ?? "list";
const drawnWith = (b, a) => Boolean(a.screen && b.page && drawnOn(b.page).some(([, name, v]) => `${name}@${v}` === a.screen.id));

function say({ b, node, got, a, piece, where }) {
  const words = wordsOf(node);
  const name = nameOf(b, node, piece);
  const steps = [...where].map((w) => w.replace(/^step /, ""));
  const at = b.page && steps.length > 1 ? `steps ${steps.join(", ")}` : [...where].join(", ");
  const from = a.file === b.file ? (a.where === b.where ? "the fill before it" : a.where) : `${a.file.replace(/^src\/(?:screens\/)?/, "")}, ${a.where}`;
  const place = piece ? `place it with <kit-piece use="${piece}"></kit-piece>` : `put <kit-piece name="${name}">…</kit-piece> around it there, and place it here with <kit-piece use="${name}"></kit-piece>`;
  const differs = got < node.size ? "; what differs goes in a <kit-slot>" : "";
  const fix = a.file === b.file && a.where === b.where && b.slot && got === node.size ? `${place}, or write one fill without frame=, which goes on both devices`
    : a.file === b.file ? `${place}${differs}`
    : drawnWith(b, a) ? `fill only the part that changes, or ${place}${differs}`
    : node.size >= SCREEN ? `draw it once as one of the app's screens, src/screens/<name>.v1.html, and use that in both`
    : `mark it once on the kit page, <kit-part name="${name}">, and place it by name (kit-anatomy.md, Mark a part)`;
  return `${at}: "${name}"${words ? ` (${words.length > 40 ? `${words.slice(0, 39).trimEnd()} …` : words})` : ""} is typed again from ${from}, ${got} of its ${node.size} elements the same; ${fix}. Right as a copy? Say why: data-by-hand="copy: …"`;
}

const WORD = /\p{L}[\p{L}\p{N}'’-]{2,}/gu;
const ENOUGH = 12; // different words in the slot: with fewer, sharing some says nothing
const SAME = 0.5; // of those words still there: the fill draws the same things again, and not another view
const SAME_BOX = 0.3; // the same, when the one element around it is still the same too
const ROWS = 3; // times a class shows: a part every row has. Once or twice may be a state, such as the open row
const PLAIN = ["i", "row", "col", "wrap", "grow", "pad", "grid2", "xs", "sm", "lg", "mute", "faint", "num", "tnum", "mono", "line"]; // kit.base.css: space and type, no part
const wordSet = (n) => new Set(wordsOf(n).toLowerCase().match(WORD) ?? []);
const classesIn = (n, out = new Set()) => { if (n.text === undefined) { n.classes.forEach((c) => out.add(c)); n.kids.forEach((k) => classesIn(k, out)); } return out; };
const boxOf = (n) => (n.kids.length === 1 ? n.kids[0].classes?.[0] : undefined);

// Both are finished markup. Names what every row had and the fill has nowhere, the most used first, or nothing when the
// fill shows something else. An element that keeps one of its classes is still there: what it lost is a state.
export function lostIn(before, after) {
  const a = read(before), b = read(after);
  const had = wordSet(a), has = wordSet(b);
  const kept = [...had].filter((w) => has.has(w)).length / (had.size || 1);
  if (had.size < ENOUGH || kept < (boxOf(a) && boxOf(a) === boxOf(b) ? SAME_BOX : SAME)) return [];
  const now = classesIn(b);
  const gone = new Map();
  const visit = (n) => {
    if (n.text !== undefined) return;
    const own = n.classes.filter((c) => !PLAIN.includes(c));
    if (own.length && !own.some((c) => now.has(c))) gone.set(own[0], (gone.get(own[0]) ?? 0) + 1);
    n.kids.forEach(visit);
  };
  visit(a);
  return [...gone].filter(([, n]) => n >= ROWS).sort((x, y) => y[1] - x[1]).map(([c]) => c);
}
