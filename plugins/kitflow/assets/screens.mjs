// Kitflow screens. A story names one of the app's full screens and writes only what changed on it; this file puts
// the full screens together. Everything else (build, validate, storybook) only ever sees the finished page.
//   kit/src/screens/<name>.v<N>.html   a base screen: <template data-frame="desktop">, <template data-frame="phone">,
//                                      with <kit-slot name="…">what shows by default</kit-slot> where steps differ
//                                      and data-region="…" on each part of the screen, so the devices can be compared
//   <kit-screen use="room@1"><kit-fill slot="chat">…</kit-fill></kit-screen>     that screen in a step
//   <kit-fill slot="chat" add="after">…</kit-fill>     keeps what the slot shows and adds to it (or add="before")
//   <kit-piece name="row">…</kit-piece>, then <kit-piece use="row"></kit-piece>   markup written once, placed again
// kit- tags never reach the built page. Imported by build.mjs and validate.mjs; copied from the plugin, don't edit.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DEVICES = ["desktop", "phone"];
const FRAME_HEIGHT = { desktop: 640, phone: 860 }; // kit.base.css
const LAYOUT = { desktop: "side", phone: "tabbar" }; // kit-anatomy.md, Frames by platform
const ADD = ["before", "after"];
const REASON = 8; // letters; "n/a" and "none" are not reasons
const PAGE = ""; // the scope of what a story page writes itself; a base screen's is its id
const REGION = /\sdata-region="([^"]*)"/gi; // names a part of a base screen; for the checks only, never in a built page
const screensDir = (kitDir) => join(kitDir, "src", "screens");
const lockFile = (kitDir) => join(screensDir(kitDir), "approved.json");

const KIT_TAG = /<!--[\s\S]*?-->|<(\/?)kit-(screen|fill|slot|piece)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const attrsOf = (s = "") => Object.fromEntries([...s.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3]]));
const classesOf = (tag) => (tag.match(/\bclass="([^"]*)"/i)?.[1] ?? "").split(/\s+/).filter(Boolean);
const same = (a, b) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

// Text and kit- tags as a tree. Every other tag stays text, so markup passes through untouched.
function parseTags(html, errors) {
  const root = { kids: [] };
  const open = [root];
  let at = 0;
  for (const m of html.matchAll(KIT_TAG)) {
    if (!m[2]) continue; // a comment
    open.at(-1).kids.push(html.slice(at, m.index));
    at = m.index + m[0].length;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      if (open.at(-1).tag === tag) open.pop();
      else errors.push(`</kit-${tag}> closes nothing; every <kit-${tag}> needs its own closing tag, inside the tag that holds it`);
      continue;
    }
    const node = { tag, attrs: attrsOf(m[3]), kids: [] };
    open.at(-1).kids.push(node);
    if (!m[3].trimEnd().endsWith("/")) open.push(node);
  }
  root.kids.push(html.slice(at));
  for (const n of open.slice(1)) errors.push(`<kit-${n.tag}> is never closed`);
  return root;
}

const walk = (node, visit) => node.kids?.forEach((k) => { if (k.tag) { visit(k); walk(k, visit); } });

// Every base screen in the kit, by "name@version". One file is one version.
export function readScreens(kitDir) {
  const out = new Map();
  if (!existsSync(screensDir(kitDir))) return out;
  for (const file of readdirSync(screensDir(kitDir)).filter((n) => n.endsWith(".html")).sort()) {
    const [, name, version] = file.match(/^([a-z0-9][a-z0-9-]*)\.v([1-9]\d*)\.html$/) ?? [];
    const source = readFileSync(join(screensDir(kitDir), file), "utf8").replace(/\r\n/g, "\n");
    const frames = Object.fromEntries([...source.matchAll(/<template\b([^>]*)>([\s\S]*?)<\/template>/gi)].map((m) => [attrsOf(m[1])["data-frame"] ?? "", { html: m[2].trim(), bare: attrsOf(m[1])["data-bare"], without: attrsOf(m[1])["data-without"] }]));
    const title = source.match(/<title>([\s\S]*?)<\/title>/i)?.[1].trim() || (name ?? file).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
    const id = name ? `${name}@${version}` : file;
    out.set(id, { id, name, version: Number(version), file, title, source, frames, sha: createHash("sha256").update(source).digest("hex").slice(0, 12) });
  }
  return out;
}

export const latest = (screens, name) => [...screens.values()].filter((s) => s.name === name).sort((a, b) => b.version - a.version)[0];

const namesIn = (list) => (list.length ? `there is ${[...new Set(list)].join(", ")}` : "it has none");

// Puts a page's screens and pieces together. uses says which screens it draws, and whether it changed them.
export function expandScreens(raw, screens) {
  const errors = [];
  const warnings = [];
  const uses = new Map();
  if (!/<kit-(?:screen|fill|slot|piece)\b/i.test(raw)) return { html: raw, errors, warnings, uses };
  const page = parseTags(raw, errors);
  const parsed = new Map();
  const base = (screen, device) => {
    const key = `${screen.id} ${device}`;
    if (!parsed.has(key)) parsed.set(key, parseTags(screen.frames[device].html, []));
    return parsed.get(key);
  };

  // Pieces by where they are written: the page, or one base screen. Two screens may each have their own "row".
  const pieces = new Map();
  const collect = (tree, scope) => {
    if (!pieces.has(scope)) pieces.set(scope, new Map());
    const mine = pieces.get(scope);
    const here = new Set();
    walk(tree, (n) => {
      const name = n.tag === "piece" && n.attrs.name;
      if (!name) return;
      // The same piece in a screen's two frames is one piece; written twice in one frame, or on the page, is a mistake.
      if (here.has(name)) errors.push(`piece "${name}" is written twice; write it once with name="${name}" and place it again with use="${name}"`);
      here.add(name);
      if (!mine.has(name)) mine.set(name, n);
    });
  };
  collect(page, PAGE);
  walk(page, (n) => {
    const s = n.tag === "screen" && screens.get(n.attrs.use);
    if (s && !pieces.has(s.id)) for (const d of DEVICES) if (s.frames[d]) collect(base(s, d), s.id);
  });
  // A piece used in a screen is that screen's own first, then the page's; on the page, the page's own first.
  const findPiece = (name, scope) => {
    for (const from of [scope, PAGE, ...pieces.keys()]) if (pieces.get(from)?.has(name)) return { node: pieces.get(from).get(name), scope: from };
    return null;
  };

  // fills: what the slots of the screen or piece being drawn hold: { html } in place of the default, { before, after }
  // around it. Null outside one: a slot shows its default.
  // scope: where the markup being drawn was written, PAGE or a base screen's id.
  const draw = (nodes, fills, stack, scope) => nodes.map((n) => {
    if (!n.tag) return n;
    if (n.tag === "slot") {
      const fill = fills?.get(n.attrs.name);
      return `${fill?.before ?? ""}${fill?.html ?? draw(n.kids, fills, stack, scope)}${fill?.after ?? ""}`;
    }
    if (n.tag === "piece") return drawPiece(n, fills, stack, scope);
    if (n.tag === "screen") return drawScreen(n, fills, stack);
    errors.push(`<kit-fill slot="${n.attrs.slot ?? ""}"> sits outside a <kit-screen> or <kit-piece use="…">`);
    return "";
  }).join("");

  // The fills written directly inside a placed screen or piece, drawn in the scope they were written in.
  const fillsOf = (n, slots, what, fills, stack, scope) => {
    const out = [];
    for (const k of n.kids) {
      if (!k.tag) { if (k.replace(/<!--[\s\S]*?-->/g, "").trim()) errors.push(`${what}: "${k.trim().slice(0, 40)}" is outside a <kit-fill>; say which slot it goes in`); continue; }
      if (k.tag !== "fill") { errors.push(`${what}: only <kit-fill> goes directly inside it, not <kit-${k.tag}>`); continue; }
      if (k.attrs.frame && !DEVICES.includes(k.attrs.frame)) errors.push(`${what}: frame="${k.attrs.frame}" must be ${DEVICES.join(" or ")}`);
      const mine = slots.filter((s) => !k.attrs.frame || !s.device || s.device === k.attrs.frame);
      if (!mine.some((s) => s.name === k.attrs.slot)) errors.push(`${what} has no slot "${k.attrs.slot ?? ""}"${k.attrs.frame ? ` on ${k.attrs.frame}` : ""}; ${namesIn(mine.map((s) => s.name))}`);
      if (k.attrs.add !== undefined && !ADD.includes(k.attrs.add)) errors.push(`${what}: add="${k.attrs.add}" must be ${ADD.join(" or ")}; without it the fill replaces what the slot shows`);
      out.push({ slot: k.attrs.slot, device: k.attrs.frame, as: ADD.includes(k.attrs.add) ? k.attrs.add : "html", html: draw(k.kids, fills, stack, scope) });
    }
    return out;
  };
  // Several fills of one slot, by slot: a later replacement wins, and additions stack up in the order they are written.
  const bySlot = (list) => {
    const out = new Map();
    for (const f of list) {
      const now = out.get(f.slot) ?? {};
      out.set(f.slot, { ...now, [f.as]: f.as === "html" ? f.html : (now[f.as] ?? "") + f.html });
    }
    return out;
  };
  // The slots in a tree. With a screen's id as the scope, also those inside the pieces of its own that it places again.
  const slotsIn = (tree, device, scope, seen = []) => {
    const out = [];
    walk(tree, (n) => {
      if (n.tag === "slot") out.push({ name: n.attrs.name, node: n, device });
      const again = scope && n.tag === "piece" && n.attrs.use && !seen.includes(n.attrs.use) && pieces.get(scope)?.get(n.attrs.use);
      if (again) out.push(...slotsIn(again, device, scope, [...seen, n.attrs.use]));
    });
    return out;
  };

  const drawPiece = (n, fills, stack, scope) => {
    if (n.attrs.name) return draw(n.kids, fills, [...stack, `${scope}/${n.attrs.name}`], scope);
    const name = n.attrs.use;
    const piece = findPiece(name, scope);
    if (!piece) { errors.push(`no piece "${name ?? ""}"; ${namesIn([...pieces.values()].flatMap((m) => [...m.keys()]))}`); return ""; }
    if (stack.includes(`${piece.scope}/${name}`)) { errors.push(`piece "${name}" contains itself`); return ""; }
    const own = fillsOf(n, slotsIn(piece.node), `piece "${name}"`, fills, stack, scope);
    // A screen that places its own piece again still passes on what the step fills.
    const outer = scope !== PAGE && piece.scope === scope ? [...(fills ?? [])] : [];
    return draw(piece.node.kids, new Map([...outer, ...bySlot(own)]), [...stack, `${piece.scope}/${name}`], piece.scope);
  };

  const drawScreen = (n, fills, stack) => {
    const id = n.attrs.use ?? "";
    const screen = screens.get(id);
    if (!screen) {
      const newest = latest(screens, id.replace(/@.*$/, ""));
      errors.push(newest ? id.includes("@") ? `no version ${id.split("@")[1]} of ${newest.name}; ${namesIn([...screens.values()].filter((s) => s.name === newest.name).map((s) => s.id))}` : `<kit-screen use="${id}">: say which version, use="${newest.id}"` : `no screen "${id}" in src/screens/; ${namesIn([...screens.values()].map((s) => s.id))}`);
      return "";
    }
    const wanted = n.attrs.frame ? [n.attrs.frame] : DEVICES.filter((d) => screen.frames[d]);
    const devices = wanted.filter((d) => screen.frames[d]);
    if (!devices.length) errors.push(`${id} has no ${wanted.join(" or ")} frame`);
    const own = fillsOf(n, devices.flatMap((d) => slotsIn(base(screen, d), d, id)), id, fills, stack, PAGE);
    if (!uses.has(id)) uses.set(id, { ...screen, changed: false });
    if (own.length) uses.get(id).changed = true;
    return devices.map((d) => {
      const mine = bySlot(own.filter((f) => !f.device || f.device === d));
      for (const s of slotsIn(base(screen, d), d, id)) if (mine.get(s.name)?.html !== undefined && same(mine.get(s.name).html, draw(s.node.kids, null, stack, id))) warnings.push(`${id}, ${d}: the fill for "${s.name}" is what the screen already shows; leave it out`);
      const html = draw(base(screen, d).kids, mine, stack, id).replace(REGION, "");
      return html.replace(/<div\b[^>]*\bclass="[^"]*\bframe\b[^"]*"[^>]*>/i, (tag) => stamp(tag, id, d, n.attrs[`height-${d}`], screen.frames[d].bare));
    }).join("\n");
  };

  // The frame says which screen it is. It may be taller than the base (a long dialog), never shorter: that is a crop.
  const stamp = (tag, id, device, height, bare) => {
    let out = tag;
    if (height !== undefined) {
      const now = Number(tag.match(/\bheight:\s*(\d+)px/)?.[1] ?? FRAME_HEIGHT[device]);
      if (!/^\d+$/.test(height) || Number(height) < now) errors.push(`${id}, ${device}: height-${device}="${height}" would crop the screen; give a whole number of at least ${now}`);
      else out = /\bheight:\s*\d+px/.test(tag) ? tag.replace(/\bheight:\s*\d+px/, `height:${height}px`) : /\bstyle="/.test(tag) ? tag.replace(/\bstyle="/, `style="height:${height}px;`) : tag.replace(/>$/, ` style="height:${height}px">`);
    }
    return out.replace(/>$/, () => ` data-screen="${id}"${bare ? ` data-bare="${bare}"` : ""}>`);
  };

  return { html: showReasons(draw(page.kids, null, [], PAGE)), errors: [...new Set(errors)], warnings: [...new Set(warnings)], uses };
}

const STEP = /(<section\b[^>]*\bclass="[^"]*\bstep\b[^"]*"[^>]*>)([\s\S]*?)(<\/section>)/gi;

// Each frame in a piece of markup: its opening tag and everything inside it.
export function framesIn(html) {
  const out = [];
  const open = /<div\b(?:"[^"]*"|[^">])*>/gi;
  for (let m; (m = open.exec(html)); ) {
    if (!classesOf(m[0]).includes("frame")) continue;
    const div = /<(\/?)div\b(?:"[^"]*"|[^">])*>/gi;
    div.lastIndex = m.index;
    let depth = 0;
    let end = html.length;
    for (let d; (d = div.exec(html)); ) { depth += d[1] ? -1 : 1; if (!depth) { end = div.lastIndex; break; } }
    const classes = classesOf(m[0]);
    out.push({ tag: m[0], start: m.index, end, html: html.slice(m.index, end), device: classes.includes("phone") ? "phone" : "desktop", screen: m[0].match(/\bdata-screen="([^"]*)"/)?.[1], bare: m[0].match(/\bdata-bare="([^"]*)"/)?.[1] });
    open.lastIndex = end;
  }
  return out;
}

// Where a step's own caption starts: the first .cap outside its frames, since a screen may draw one of its own.
export function captionAt(body) {
  const caps = [...body.matchAll(/class="cap"/gi)].map((m) => m.index);
  const frames = framesIn(body);
  return caps.find((at) => !frames.some((f) => at > f.start && at < f.end)) ?? caps[0] ?? -1;
}

const stepFacts = (open, body) => {
  const a = attrsOf(open);
  const [, device, why] = (a["data-only"] ?? "").match(/^\s*(\w+)\s*:\s*([\s\S]*)$/) ?? [];
  return { frames: framesIn(body), noScreen: a["data-no-screen"], only: a["data-only"], device, why };
};

// The reasons a step gives, written into its caption, where the owner reads them.
export function showReasons(html) {
  return html.replace(STEP, (step, open, body, close) => {
    const s = stepFacts(open, body);
    const lines = [
      s.noScreen && `No screen here: ${s.noScreen}`,
      s.why && `Only on ${s.device}: ${s.why}`,
      ...new Set(s.frames.filter((f) => f.bare).map((f) => `Not a full app screen: ${f.bare}`)),
    ].filter(Boolean);
    if (!lines.length || body.includes("kit-reason")) return step;
    const cap = captionAt(body);
    const at = cap < 0 ? -1 : body.indexOf("</p>", cap);
    if (at < 0) return step;
    return `${open}${body.slice(0, at + 4)}${lines.map((l) => `<p class="xs mute kit-reason">${l}</p>`).join("")}${body.slice(at + 4)}${close}`;
  });
}

export const cssClasses = (css) => new Set([...css.replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)|"[^"]*"/g, "").matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]));
const unknownIn = (html, known) => [...new Set([...html.matchAll(/\bclass="([^"]*)"/gi)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c && !known.has(c)))];
const reasoned = (why) => (why ?? "").replace(/[^\p{L}]/gu, "").length >= REASON;

const PLATFORM = { "desktop-app": ["desktop"], "saas-console": ["desktop"], "mobile-first": ["phone"], responsive: DEVICES };

// What stops a step from being a full, real screen. html is the finished page.
export function screenProblems(html, { known, platform, phone = false }) {
  const out = [];
  const wants = DEVICES.filter((d) => PLATFORM[platform]?.includes(d) || (d === "phone" && phone));
  [...html.matchAll(STEP)].forEach(([, open, body], i) => {
    const say = (m) => out.push(`step ${i + 1}: ${m}`);
    const s = stepFacts(open, body);
    if (!s.frames.length) {
      if (!reasoned(s.noScreen)) say(`shows no screen; draw one with <kit-screen use="…">, or give the reason on the step: data-no-screen="an API call, nothing on screen"`);
      return;
    }
    for (const f of s.frames) {
      const unknown = unknownIn(f.html, known);
      if (unknown.length) say(`class ${unknown.map((c) => `"${c}"`).join(", ")} is not in kit.css; use a kit part, or add the part to the kit first`);
      if (!f.screen && !reasoned(f.bare)) say(`the ${f.device} frame is not one of the app's full screens; draw it with <kit-screen use="…">, or give the reason on the frame: data-bare="the phone's lock screen, outside the app"`);
    }
    const missing = wants.filter((d) => !s.frames.some((f) => f.device === d));
    if (missing.length && !(wants.includes(s.device) && !missing.includes(s.device) && reasoned(s.why))) {
      const shown = wants.find((d) => !missing.includes(d));
      say(shown ? `no ${missing.join(" or ")} frame; draw it, or give the reason on the step: data-only="${shown}: …"` : `no ${missing.join(" or ")} frame`);
    }
  });
  return [...new Set(out)];
}

// Mistakes in the base screens themselves. app_layout in kit.brief.md names the class that makes a frame the whole
// app and not a part of it: { desktop: side, phone: tabbar } unless the kit says otherwise.
export function baseProblems(screens, { known, brief = {} }) {
  const layout = { ...LAYOUT, ...(brief.app_layout ?? {}) };
  const out = [];
  for (const s of screens.values()) {
    const say = (m) => out.push({ file: `src/screens/${s.file}`, message: m });
    if (!s.name) { say("name it <name>.v<number>.html, for example investments.v1.html"); continue; }
    const frames = Object.entries(s.frames);
    if (!frames.length) say('has no <template data-frame="desktop"> or <template data-frame="phone">');
    if (/<section\b/i.test(s.source)) say("uses <section>, which the story page keeps for its steps; use <div>");
    for (const [device, { html, bare }] of frames) {
      if (!DEVICES.includes(device)) { say(`data-frame="${device}" must be ${DEVICES.join(" or ")}`); continue; }
      const errors = [];
      const tree = parseTags(html, errors);
      errors.forEach(say);
      walk(tree, (n) => {
        if (n.tag === "screen" || (n.tag === "fill" && !n.attrs.slot)) say(`<kit-${n.tag}> doesn't belong in a base screen`);
        if (n.tag === "slot" && !n.attrs.name) say(`${device}: a <kit-slot> needs a name`);
      });
      const drawn = framesIn(html);
      if (drawn.length !== 1 || drawn[0].device !== device) { say(`${device}: holds one <div class="frame ${device}">`); continue; }
      const unknown = unknownIn(html, known);
      if (unknown.length) say(`${device}: class ${unknown.map((c) => `"${c}"`).join(", ")} is not in kit.css`);
      if (!reasoned(bare) && ![...html.matchAll(/\bclass="([^"]*)"/gi)].some((m) => m[1].split(/\s+/).includes(layout[device]))) say(`${device}: has no "${layout[device]}", so it is a part of the app and not the whole screen; draw the app around it, name the kit's own layout in kit.brief.md (app_layout: { desktop: side, phone: tabbar }), or give the reason: <template data-frame="${device}" data-bare="sign-in, before the app">`);
    }
  }
  return out;
}

// Every element with one of these classes, whole, taken out of a piece of markup.
function without(html, names) {
  let out = html;
  for (let from = 0; ;) {
    const open = /<([a-z][\w-]*)\b(?:"[^"]*"|[^">])*>/gi;
    open.lastIndex = from;
    let m;
    while ((m = open.exec(out)) && !classesOf(m[0]).some((c) => names.includes(c)));
    if (!m) return out;
    const tag = new RegExp(`<(/?)${m[1]}\\b(?:"[^"]*"|[^">])*>`, "gi");
    tag.lastIndex = m.index;
    let depth = 0;
    let end = out.length;
    for (let t; (t = tag.exec(out)); ) { depth += t[1] ? -1 : 1; if (!depth) { end = tag.lastIndex; break; } }
    out = out.slice(0, m.index) + out.slice(end);
    from = m.index;
  }
}
const textOf = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const letters = (s) => s.replace(/[^\p{L}\p{N}]/gu, "").length;

// What makes a base screen look thinner than the app: warnings, for a version no approved story has locked yet.
// Whether its regions are all the app has is for the story reviewer, who reads the app's code.
export function thinBases(screens, { brief = {}, lock = {} } = {}) {
  const layout = { ...LAYOUT, ...(brief.app_layout ?? {}) };
  const out = [];
  for (const s of screens.values()) {
    if (!s.name || s.id in lock) continue;
    const say = (m) => out.push({ file: `src/screens/${s.file}`, message: m });
    const drawn = Object.entries(s.frames).filter(([d]) => DEVICES.includes(d));
    const regions = new Map(drawn.map(([d, f]) => [d, new Set([...f.html.matchAll(REGION)].map((m) => m[1].trim().toLowerCase()))]));
    for (const [d, f] of drawn) {
      if (reasoned(f.bare)) continue;
      // A kit's own app_layout can name the element that holds the whole page. With every slot inside it, it isn't navigation.
      const rest = without(f.html, [layout[d]]);
      const wraps = layout[d] !== LAYOUT[d] && /<kit-slot\b/i.test(f.html) && !/<kit-slot\b/i.test(rest);
      const own = without(wraps ? f.html : rest, ["status", "titlebar"]);
      if (letters(textOf(own)) < 20 && [...own.matchAll(/<(?!\/|kit-|!)/g)].length < 12) say(`${d}: shows almost nothing besides its navigation; draw what the app's screen holds, as each slot's default`);
      else if (!regions.get(d).size) say(`${d}: names no regions; put data-region="…" on each part the app's screen has (header, list, footer, …), read from its code, so a missing one shows`);
      const [, gone = "", why = ""] = (f.without ?? "").match(/^([^:]*):([\s\S]*)$/) ?? [];
      const leftOut = reasoned(why) ? gone.split(",").map((r) => r.trim().toLowerCase()) : [];
      const missing = regions.get(d).size ? [...new Set([...regions.values()].flatMap((r) => [...r]))].filter((r) => !regions.get(d).has(r) && !leftOut.includes(r)) : [];
      if (missing.length) say(`${d}: has no ${missing.map((r) => `"${r}"`).join(", ")}, which its other device draws; draw it, or say why on the template: data-without="${missing.join(", ")}: …"`);
    }
  }
  return out;
}

const PLACEHOLDER = /\b(?:(?:goes|go|comes) here|lorem ipsum|same as (?:before|above|step \d+|the (?:last|previous|first) (?:step|screen|one)|the (?:step|screen) (?:before|above))|(?:sheet|dialog|screen|list|content|image|chart) (?:tbd|todo))\b/i;
const EXCUSE = /\b(?:same as|unchanged|nothing changed|not drawn|(?:step|screen|frame) (?:before|above)|(?:previous|last) (?:step|screen|frame)|for brevity)\b/i;

// Steps that pass every rule and still show nothing real: warnings while a story waits for approval, since a story may
// have a good reason and only a reader can tell. html is the finished page.
export function thinSteps(html, screens) {
  const out = [];
  const seen = new Map();
  [...html.matchAll(STEP)].forEach(([, open, body], i) => {
    const say = (m) => out.push(`step ${i + 1}: ${m}`);
    const s = stepFacts(open, body);
    for (const why of new Set([s.noScreen, s.why, ...s.frames.filter((f) => !f.screen).map((f) => f.bare)])) if (why && EXCUSE.test(why)) say(`"${why}" is not a reason to leave a screen out; draw the screen`);
    for (const f of s.frames) {
      const words = textOf(f.html).match(PLACEHOLDER)?.[0];
      if (words) say(`the ${f.device} frame says "${words}" where the screen should be; draw what the person sees`);
    }
    if (!s.frames.length) return;
    const key = s.frames.map((f) => f.html).join("\n").replace(/\s+/g, " ");
    const plain = i > 0 && s.frames.every((f) => f.screen && screens.has(f.screen) && same(f.html, expandScreens(`<kit-screen use="${f.screen}" frame="${f.device}"></kit-screen>`, screens).html));
    if (seen.has(key)) say(`shows exactly what step ${seen.get(key)} shows; draw what is different, or merge the two`);
    else if (plain) say(`shows ${s.frames[0].screen} as it always is, with nothing of this step on it; fill in what the step changes`);
    if (!seen.has(key)) seen.set(key, i + 1);
  });
  return [...new Set(out)];
}

// What a screen version looks like, for the lock below: how it draws as it is, and with a mark in each of its slots in
// turn, which pins what every slot holds and where it sits. Two sources that draw the same have the same look.
const digest = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
function lookOf(screen) {
  const alone = new Map([[screen.id, screen]]);
  const drawn = (fill = "") => digest(expandScreens(`<kit-screen use="${screen.id}">${fill}</kit-screen>`, alone).html.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " "));
  const names = new Set([...screen.source.matchAll(/<kit-slot\b[^>]*\bname="([^"]+)"/gi)].map((m) => m[1]));
  return { look: drawn(), slots: Object.fromEntries([...names].sort().map((n) => [n, drawn(`<kit-fill slot="${n}">\u0001</kit-fill>`)])) };
}

export const screenLook = (screen) => lookOf(screen).look;

// A screen version that an approved story uses never looks different: the build notes its look in
// src/screens/approved.json the first time, and an edit that shows is an error. A new slot that leaves the screen
// looking the same is fine, so the next story can put something there without copying the screen to a new version.
// Older entries hold the file's fingerprint; they take the look once the file still matches.
const holds = (screen, was) => {
  if (typeof was === "string") return screen.sha === was;
  const now = lookOf(screen);
  return now.look === was.look && Object.entries(was.slots ?? {}).every(([n, h]) => now.slots[n] === h);
};

export function readApproved(kitDir) {
  return existsSync(lockFile(kitDir)) ? JSON.parse(readFileSync(lockFile(kitDir), "utf8")) : {};
}

export function noteApproved(kitDir, used) {
  const lock = readApproved(kitDir);
  const all = { ...lock };
  for (const s of used) if (!(s.id in lock) || holds(s, lock[s.id])) all[s.id] = lookOf(s);
  const next = `${JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`;
  if (Object.keys(all).length && JSON.stringify(all) !== JSON.stringify(lock)) writeFileSync(lockFile(kitDir), next);
}

export const approvedProblems = (screens, lock) =>
  Object.entries(lock).flatMap(([id, was]) => {
    const s = screens.get(id);
    if (!s) return [{ file: "src/screens/approved.json", message: `${id} is gone, but an approved story was drawn with it; bring the file back` }];
    return holds(s, was) ? [] : [{ file: `src/screens/${s.file}`, message: `changed after a story drawn with it was approved; undo the edit and write the change as ${s.name}.v${latest(screens, s.name).version + 1}.html (only a new slot around what is there, or an empty one, may be added in place)` }];
  });

// What a story still owes its base screens. Before approval: is there a newer version? Once it ships: what is each
// screen it changed now, as screens_after: { room: 2 } in the brief ("same" when the base needs no change)?
export function screenDebts(uses, screens, { status, settled, shipping = status === "shipped", after = {} }) {
  const out = [];
  for (const u of uses.values()) {
    const newest = latest(screens, u.name);
    if (!settled && newest.version > u.version) out.push(`uses ${u.id}, and ${newest.id} is newer; move to it, or keep it on purpose`);
    if (!shipping || !u.changed) continue;
    const now = String(after[u.name] ?? "");
    if (!now) out.push(`${status === "shipped" ? "shipped" : "about to ship"} with changes to ${u.id}; update the base (${u.name}.v${newest.version + 1}.html) so the next story starts from the app as it is, and say so in the brief: screens_after: { ${u.name}: ${newest.version + 1} }, or { ${u.name}: same }`);
    else if (now !== "same" && !screens.has(`${u.name}@${now}`)) out.push(`screens_after says ${u.name}: ${now}, but src/screens/${u.name}.v${now}.html doesn't exist`);
  }
  return out;
}

// The storybook's page for one base screen: its newest version on every device, and the stories drawn with it.
export function screenPage(screens, name, users, { kitTitle = "Kit" } = {}) {
  const s = latest(screens, name);
  const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const own = parseTags(DEVICES.map((d) => s.frames[d]?.html ?? "").join("\n"), []);
  const drawn = expandScreens(`<kit-screen use="${s.id}"></kit-screen>`, screens).html;
  const slots = new Set();
  walk(own, (n) => { if (n.tag === "slot") slots.add(n.attrs.name); });
  const rows = users.map((u) => `<tr><td><a href="flow-${esc(u.slug)}.html">${esc(u.title)}</a></td><td>v${u.version}</td><td>${esc(u.status)}</td></tr>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="kit:type" content="screen">
<meta name="kit:version" content="${s.version}">
<title>${esc(s.title)}</title>
<style>/*KIT_CSS*/</style>
</head>
<body>
<!--KIT_ICONS-->
<div class="kit-bar"><a href="kit.html"><b>${esc(kitTitle)}</b></a><span class="chip line">screen · v${s.version}</span><span class="grow"></span><span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span></div>
<div class="page">
  <div class="flow-head"><h1>${esc(s.title)}</h1><span class="grow"></span><span class="chip line">v${s.version}</span></div>
  <p class="lede xs mute">The app's screen as it is now. Stories start from it and draw only what they change${slots.size ? `: ${esc([...slots].join(", "))}` : ""}.</p>
  <div class="steps">
${drawn}
  </div>
  <h2 class="sec-hd">Stories drawn with it</h2>
  ${rows ? `<table class="tbl"><tr><th>Story</th><th>Drawn with</th><th>Status</th></tr>${rows}</table>` : `<p class="mute">None yet.</p>`}
</div>
</body>
</html>
`;
}
