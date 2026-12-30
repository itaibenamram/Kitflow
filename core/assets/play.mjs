// Playing a story: its own drawn screens, pressed the way a person would press them, before any of it is built.
// A step says where its controls lead, by the words on them, and what its screen is for:
//   data-go="Company shares: 2; Cancel: back"   data-then="4: the planner answers"   what follows without a press
//   data-answers="How much can we sell today?"  the one question the screen answers at first sight
//   data-apart="the empty state, for a new home" a screen no press leads to, and why
// and a screen drawn in more than one arrangement names each: <kit-screen use="…" arrangement="By date">, with
// sent-back="…" on one the picture reviewer turned down. The build marks the controls (linkPage) and checks the
// links (playProblems), `ask play` walks them as text, and the page plays them. The path (pathOf) goes to the coding
// agent with the story, in the words a test of the real app is written in: press "…" > see "…".
// Copied from the plugin, don't edit.
import { closest } from "./search.mjs";
import { captionAt, framesIn } from "./screens.mjs";
import { text } from "./validate.mjs";

const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const STEP = /(<section\b[^>]*\bclass="[^"]*\bstep\b[^"]*"[^>]*>)([\s\S]*?)(<\/section>)/gi;
const attr = (open, name) => { const v = open.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1]; return v === undefined ? undefined : text(v); };
const same = (a, b) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
const MOST = 3; // arrangements an owner is asked to compare

// ---- what a step says ----

const parts = (value) => value.split(";").map((x) => x.trim()).filter(Boolean);
function goOf(value = "") {
  return parts(value).map((x) => {
    const at = x.lastIndexOf(":");
    const to = x.slice(at + 1).trim();
    return { words: at < 0 ? x : x.slice(0, at).trim(), to: /^\d+$/.test(to) ? Number(to) : at > 0 && to === "back" ? "back" : null };
  });
}

// Every step of a finished page: what it says about playing, and its frames.
export function playSteps(html) {
  return [...html.matchAll(STEP)].map(([, open, body], i) => {
    const cap = captionAt(body);
    const then = attr(open, "data-then")?.match(/^(\d+)\s*:\s*(.+)$/);
    return {
      n: i + 1, title: text(body.slice(Math.max(0, cap)).match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? ""),
      go: goOf(attr(open, "data-go")), says: /\sdata-(?:go|then)="/i.test(open), badThen: attr(open, "data-then") !== undefined && !then,
      then: then && { to: Number(then[1]), what: then[2] }, answers: attr(open, "data-answers") ?? "", apart: attr(open, "data-apart"),
      frames: /\sdata-no-screen=/i.test(open) ? [] : framesIn(body).map((f) => ({ device: f.device, html: f.html, tag: f.tag, arrangement: attr(f.tag, "data-arrangement"), sentBack: attr(f.tag, "data-sent-back"), picture: /\sdata-picture\b/.test(f.tag) })),
    };
  });
}

// The names of a step's arrangements still to choose from, or the ones sent back.
export const arrangementsOf = (step, sentBack = false) => [...new Set(step.frames.filter((f) => f.arrangement && Boolean(f.sentBack) === sentBack).map((f) => f.arrangement))];
const shown = (step) => step.frames.filter((f) => !f.sentBack);

// ---- controls on a drawn screen ----

const TAG = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const VOID = /^(?:area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const PRESSED = /^(?:a|button|summary|label|input|select|textarea|tr)$/;
const PRESSED_CLASS = /\bclass="(?:[^"]*\s)?(?:btn|ib|nav|srow|tab|list-row)(?:\s[^"]*)?"/i;

function elementsOf(html) {
  const out = [];
  const stack = [];
  for (const m of html.matchAll(TAG)) {
    if (!m[3]) continue;
    const tag = m[3].toLowerCase();
    if (m[2]) {
      const k = stack.findLastIndex((e) => e.tag === tag);
      if (k >= 0) while (stack.length > k) stack.pop().to = m.index;
      continue;
    }
    const el = { tag, open: m[0], at: m.index, from: m.index + m[0].length, to: m.index + m[0].length, up: stack.at(-1) };
    out.push(el);
    if (!VOID.test(tag) && !m[4].endsWith("/")) stack.push(el);
  }
  for (const el of stack) el.to = html.length;
  for (const el of out) {
    el.words = text(html.slice(el.from, el.to));
    el.names = [el.words, attr(el.open, "title"), attr(el.open, "aria-label"), attr(el.open, "placeholder")].filter(Boolean);
    el.control = PRESSED.test(el.tag) || PRESSED_CLASS.test(el.open) || /\srole="(?:button|link|tab|menuitem|option|switch)"/i.test(el.open);
  }
  return out;
}

// What a person presses when told these words: the control with that name, or the smallest thing that says them.
function findControls(els, words) {
  const upTo = (el) => { for (let e = el; e; e = e.up) if (e.control) return e; return null; };
  const inner = (list) => list.filter((el) => !list.some((x) => x !== el && x.at > el.at && x.to <= el.to));
  let hits = inner(els.filter((el) => el.names.some((n) => same(n, words))));
  if (!hits.length) hits = els.filter((el) => el.control && el.words.toLowerCase().startsWith(words.toLowerCase()) && !/^\w/.test(el.words.slice(words.length)));
  const controls = hits.map(upTo).filter(Boolean);
  return [...new Set(controls.length ? controls : hits)];
}
const controlNames = (els) => [...new Set(els.filter((el) => el.control).map((el) => (el.words || el.names[0] || "").slice(0, 40)).filter(Boolean))];

// The finished page with each linked control marked: data-play-to="3" or "back". Nothing else changes.
export function linkPage(html) {
  if (!/\sdata-go="/i.test(html)) return html;
  return html.replace(STEP, (whole, open, body, close) => {
    const go = goOf(attr(open, "data-go")).filter((g) => g.to !== null);
    if (!go.length) return whole;
    let out = "";
    let at = 0;
    for (const f of framesIn(body)) {
      const els = elementsOf(f.html);
      const marks = new Map();
      for (const g of go) for (const el of findControls(els, g.words)) if (!marks.has(el.at)) marks.set(el.at, g.to);
      let frame = f.html;
      for (const [k, to] of [...marks].sort((a, b) => b[0] - a[0])) frame = frame.slice(0, k) + frame.slice(k).replace(/^<[a-z][\w:-]*/i, (t) => `${t} data-play-to="${to}"`);
      out += body.slice(at, f.start) + frame;
      at = f.end;
    }
    return open + out + body.slice(at) + close;
  });
}

// ---- walking ----

// Where one move from a screen leads. been: the screens Back returns through, the latest last.
const movesFrom = (step, been) => [
  ...step.go.filter((g) => g.to !== null).map((g) => (g.to === "back" ? been.length && { do: "press", name: g.words, to: been.at(-1), been: been.slice(0, -1) } : { do: "press", name: g.words, to: g.to, been: [...been, step.n] })).filter(Boolean),
  ...(step.then ? [{ do: "then", name: step.then.what, to: step.then.to, been: [...been, step.n] }] : []),
];

// The fewest moves from one screen to another; null when no press leads there.
function route(steps, from, to, been = []) {
  const seen = new Set();
  const line = [{ at: from, been, moves: [] }];
  while (line.length) {
    const now = line.shift();
    if (now.at === to && now.moves.length) return now;
    const key = `${now.at}<${now.been.at(-1) ?? ""}`;
    if (seen.has(key) || !steps[now.at - 1]) continue;
    seen.add(key);
    for (const m of movesFrom(steps[now.at - 1], now.been)) line.push({ at: m.to, been: m.been, moves: [...now.moves, { ...m, from: now.at }] });
  }
  return null;
}

const HEAD = /^(?:h[1-6]|b|strong|th|label)$/;
// Words the next screen shows and this one doesn't, that a test can look for: a heading first, never an example number.
function newWords(from, to) {
  const [a, b] = [from, to].map((s) => shown(s)[0]?.html ?? "");
  const before = text(a).toLowerCase();
  const els = elementsOf(b);
  const fresh = els.filter((el) => el.words.length > 3 && el.words.length < 60 && !/\d/.test(el.words) && !els.some((x) => x.up === el && x.words) && !before.includes(el.words.toLowerCase()));
  return (fresh.find((el) => HEAD.test(el.tag)) ?? fresh[0])?.words ?? "";
}

// The story's path: from its first screen through every screen a press leads to, in the story's order.
export function pathOf(html) {
  const steps = playSteps(html);
  const screens = steps.filter((s) => s.frames.length);
  if (!screens.length || !steps.some((s) => s.says)) return [];
  let now = { at: screens[0].n, been: [] };
  const been = new Set([now.at]);
  const out = [];
  for (const s of screens) {
    if (been.has(s.n)) continue;
    const next = route(steps, now.at, s.n, now.been);
    if (!next) continue;
    for (const m of next.moves) { been.add(m.to); out.push({ step: m.from, do: m.do, name: m.name, to: m.to, see: newWords(steps[m.from - 1], steps[m.to - 1]) }); }
    now = next;
  }
  return out;
}
const quoted = (words) => `"${words.replaceAll('"', "'")}"`;
// The path in the words of a walk (## Walks in a brief). What follows by itself has no press: the next see waits for it.
export const pathLine = (path) => path.flatMap((m) => [m.do === "press" && `press ${quoted(m.name)}`, m.see && `see ${quoted(m.see)}`]).filter(Boolean).join(" > ");

// ---- the build's checks ----

const REASON = 8; // letters
export function playProblems(html, { settled = false } = {}) {
  const errors = [];
  const warnings = [];
  const steps = playSteps(html);
  const screens = steps.filter((s) => s.frames.length);
  for (const s of steps) {
    const at = `step ${s.n}`;
    if (s.badThen) errors.push(`${at}: data-then says the step and what happens, data-then="${s.n + 1}: the answer arrives"`);
    for (const [to, what] of [...s.go.map((g) => [g.to, `"${g.words}"`]), ...(s.then ? [[s.then.to, "data-then"]] : [])]) {
      if (to === null) errors.push(`${at}: data-go "${what.slice(1, -1)}" needs where it leads: a step's number, or back`);
      else if (to !== "back" && !steps[to - 1]?.frames.length) errors.push(`${at}: ${what} leads to step ${to}, which ${steps[to - 1] ? "draws no screen" : `doesn't exist; the story has ${steps.length}`}`);
    }
    if (s.go.length && s.frames.length) {
      const drawn = shown(s).map((f) => ({ ...f, els: elementsOf(f.html) }));
      for (const g of s.go) {
        const without = drawn.filter((f) => !findControls(f.els, g.words).length);
        if (drawn.length && without.length === drawn.length) {
          const like = closest(g.words, controlNames(drawn.flatMap((f) => f.els)).map((x) => ({ names: [x] })), 3).map((x) => `"${x.names[0]}"`);
          errors.push(`${at}: nothing on the screen says "${g.words}"${like.length ? `; closest: ${like.join(", ")}` : ""}`);
        }
      }
      // The words may differ by device (a menu on the phone), but a screen that is drawn on a device has to be reachable there.
      for (const to of new Set(s.go.map((g) => g.to))) {
        if (typeof to !== "number" || settled) continue;
        const words = s.go.filter((g) => g.to === to).map((g) => g.words);
        const found = (d) => drawn.some((f) => f.device === d && words.some((w) => findControls(f.els, w).length));
        const devices = [...new Set(drawn.map((f) => f.device))];
        const there = steps[to - 1]?.frames ?? [];
        const without = devices.filter((d) => !found(d) && there.some((f) => f.device === d));
        if (without.length && without.length < devices.length) errors.push(`${at}: on ${without.join(" and ")}, nothing leads to step ${to} (${words.map(quoted).join(", ")} on the others); add the words it has there to data-go`);
      }
      // An arrangement may lead on by other words, but it has to lead on.
      for (const to of new Set(s.go.map((g) => g.to))) for (const name of arrangementsOf(s)) {
        const words = s.go.filter((g) => g.to === to).map((g) => g.words);
        if (!drawn.some((f) => f.arrangement === name && words.some((w) => findControls(f.els, w).length)) && drawn.some((f) => words.some((w) => findControls(f.els, w).length))) warnings.push(`${at}: nothing on the arrangement "${name}" leads ${to === "back" ? "back" : `to step ${to}`} (${words.map(quoted).join(", ")} on the others); add its own words to data-go`);
      }
    }
    // Arrangements: a question to judge them by, a few, whole on every device, and one left once the owner approved.
    const names = arrangementsOf(s);
    const back = arrangementsOf(s, true);
    if (names.length + back.length) {
      if (settled) { if (names.length > 1 || back.length) errors.push(`${at} still draws ${names.length + back.length} arrangements; leave the one the owner kept`); continue; }
      if (!s.answers) errors.push(`${at}: its arrangements need the question they are judged by: data-answers="…"`);
      if (names.length > MOST) errors.push(`${at} asks the owner to compare ${names.length} arrangements; show ${MOST} at most`);
      if (!names.length) errors.push(`${at}: every arrangement was sent back; draw one that isn't`);
      if (s.frames.some((f) => !f.arrangement)) errors.push(`${at}: some of its frames name an arrangement and some don't`);
      const devices = new Set(s.frames.map((f) => f.device));
      for (const n of [...names, ...back]) for (const d of devices) {
        const mine = s.frames.filter((f) => f.arrangement === n && f.device === d).length;
        if (mine !== 1 && !s.frames.some((f) => f.arrangement === n && f.picture)) errors.push(`${at}: the arrangement "${n}" ${mine ? `is drawn ${mine} times` : "isn't drawn"} on ${d}`);
      }
    }
  }
  if (settled) return { errors, warnings };
  for (const s of steps) if (s.apart !== undefined && s.apart.replace(/[^\p{L}]/gu, "").length < REASON) errors.push(`step ${s.n}: data-apart needs why no press leads there`);
  if (steps.some((s) => s.says) && !errors.length) {
    const first = screens[0]?.n;
    const lost = screens.filter((s) => s.n !== first && s.apart === undefined && !route(steps, first, s.n));
    for (const s of lost) errors.push(`step ${s.n}: no press leads to it; link it from the screen before (data-go), say what brings it (data-then), or why it stands apart (data-apart)`);
  } else if (screens.length > 1 && !steps.some((s) => s.says)) warnings.push(`no screen says where its buttons lead, so Play only goes step by step; add data-go="<words on the button>: <step>"`);
  if (screens.length && !steps.some((s) => s.answers)) warnings.push(`no screen says the question it answers; put data-answers="…" on the story's main screen`);
  return { errors, warnings };
}

// ---- the text a coding agent gets ----

export function playLines(html) {
  const steps = playSteps(html);
  const path = pathLine(pathOf(html));
  return { answers: new Map(steps.filter((s) => s.answers).map((s) => [s.n, s.answers])), path };
}

const BREAK = /<\/(?:div|p|li|tr|h[1-6]|button|a|label|header|section|nav|ul|table)>/gi;
const screenText = (html) => html.replace(BREAK, "\n").replace(/></g, "> <").split("\n").map((x) => text(x)).filter(Boolean).filter((x, i, all) => x !== all[i - 1]);

export const verbs = {
  play: {
    use: 'play <story> ["<words on a button>" …]',
    does: "a story's path; with words, presses them in turn and says what the screen then shows",
    run([name = "", ...presses], { index, pages }) {
      const story = index.stories.find((s) => [s.slug, `flow-${s.slug}`, s.num, s.short, s.title].some((v) => v && same(String(v), name)));
      if (!story) { const like = closest(name, index.stories.map((s) => ({ names: [s.slug] })), 3).map((x) => x.names[0]); return { ok: false, answer: name ? `No story "${name}".${like.length ? ` Closest: ${like.join(", ")}` : ""}` : "Name a story: node kit/ask.mjs play <story>" }; }
      const html = pages.find((p) => p.name === `flow-${story.slug}.html`)?.raw ?? "";
      const steps = playSteps(html);
      const first = steps.find((s) => s.frames.length);
      if (!first) return { ok: false, answer: `${story.slug} draws no screens yet` };
      const says = (s) => [s.answers && `Answers: ${s.answers}`, arrangementsOf(s).length > 1 && `Arrangements: ${arrangementsOf(s).join(" / ")}`].filter(Boolean);
      const leads = (s) => [...s.go.map((g) => `${quoted(g.words)} → ${g.to === "back" ? "back" : `step ${g.to}`}`), s.then && `then ${s.then.what} → step ${s.then.to}`].filter(Boolean).join(" · ") || "nothing on it leads anywhere";
      if (!presses.length) {
        const path = pathOf(html);
        return { ok: true, answer: path.length ? pathLine(path) : `${story.slug} has no links yet: its screens play in order`, rows: steps.filter((s) => s.frames.length).map((s) => [`${s.n}. ${s.title}${s.apart ? ` (stands apart: ${s.apart})` : ""}`, ...says(s).map((x) => `   ${x}`), `   ${leads(s)}`]), json: { story: story.slug, path, steps: steps.map(({ n, title, answers, go, then, apart }) => ({ n, title, answers, go, then, apart })) } };
      }
      let now = first;
      let been = [];
      for (const p of presses) {
        const move = movesFrom(now, been).find((m) => same(m.name, p));
        if (!move) return { ok: false, answer: `On step ${now.n}, "${p}" ${shown(now).some((f) => findControls(elementsOf(f.html), p).length) ? "is there and leads nowhere" : "isn't there"}. ${leads(now)}` };
        been = move.been;
        now = steps[move.to - 1];
      }
      return { ok: true, answer: `Step ${now.n}: ${now.title}`, rows: [...says(now).map((x) => [x]), ...screenText(shown(now)[0]?.html ?? "").map((x) => [x])], after: leads(now), json: { step: now.n, title: now.title, text: screenText(shown(now)[0]?.html ?? "") } };
    },
  },
};

// ---- the page ----

const icon = (d) => `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// The button beside a story's name. No button for a story with no screen.
export function playButton(story, stepsHtml) {
  return playSteps(stepsHtml).some((s) => s.frames.length) ? `<button type="button" class="pl-open" data-story="${esc(story.slug)}" data-version="${esc(story.version)}"${/^(?:for approval|changed|reopened)$/.test(story.status) ? " data-asks" : ""}>${icon("M4.5 3v10l8-5z")}<span>Play</span></button>` : "";
}
// Above a step's frames: the question its screen answers, and one button for each way it is drawn.
export function stepAsk(step) {
  const names = arrangementsOf(step);
  if (!step.answers && names.length < 2) return "";
  return `<div class="sp-arr">${step.answers ? `<span class="sp-ask">Answers: <b>${esc(step.answers)}</b></span>` : ""}${names.length > 1 ? `<span class="pl-seg">${names.map((n, i) => `<button type="button" data-way="${esc(n)}" aria-pressed="${i === 0}">${esc(n)}</button>`).join("")}</span>` : ""}</div>`;
}
// In a story still open, the owner's choices among arrangements, for the page's For you.
export const choicesOf = (stepsHtml) => playSteps(stepsHtml).filter((s) => arrangementsOf(s).length > 1).map((s) => ({ n: s.n, names: arrangementsOf(s) }));

export const PLAY_CSS = `.pl-open{flex:none;display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 16px 0 13px;border:0;border-radius:17px;background:var(--acc);color:var(--acc-ink,#fff);font:inherit;font-weight:600;cursor:pointer}
.pl{position:fixed;inset:0;z-index:60;display:grid;grid-template-rows:auto minmax(0,1fr);background:var(--bg);color:var(--ink);font-size:var(--fs-sm)}
.pl[hidden],.pl [hidden]{display:none}
:where(.pl) button{font:inherit;color:inherit;cursor:pointer}
.pl-bar{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--panel)}
.pl-ib{flex:none;display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:var(--r-sm);background:none;color:var(--ink2)}.pl-ib:hover{background:var(--sunk)}.pl-ib:disabled{opacity:.35;cursor:default}
.pl-path{flex:1;display:none;align-items:center;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:none}
.pl-path button{flex:none;height:28px;padding:0 10px;border:0;border-radius:14px;background:none;background-clip:padding-box;color:var(--mute);white-space:nowrap}.pl-path button:hover{color:var(--ink)}
.pl-path button[aria-current]{background-color:var(--sunk);color:var(--ink);font-weight:600}
.pl-path button.seen:not([aria-current]){color:var(--ink2)}.pl-path i{flex:none;color:var(--faint);font-style:normal}
.pl-seg{flex:none;display:flex;padding:2px;border-radius:var(--r);background:var(--sunk)}.pl-seg button{height:26px;padding:0 10px;border:0;border-radius:var(--r-sm);background:none;color:var(--mute)}.pl-seg button[aria-pressed="true"]{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgb(0 0 0/.12)}
.pl-in{display:grid;grid-template-columns:minmax(0,1fr) 330px;min-height:0}
.pl-stage:focus{outline:none}.pl-stage{position:relative;min-width:0;overflow:auto;padding:22px;background:var(--sunk)}
.pl-stage>.pl-hold{width:max-content;margin:0 auto;isolation:isolate}
.pl-stage [data-play-to]{cursor:pointer}.pl-stage .pl-next{outline:2px solid var(--acc);outline-offset:3px;border-radius:var(--r-sm)}.pl-stage tr.pl-next{outline-offset:-2px}
.pl-stage .pl-press{outline:3px solid var(--acc)!important;outline-offset:3px;border-radius:var(--r-sm);background-color:color-mix(in srgb,var(--acc) 22%,transparent)!important;transition:background-color .15s}
.pl-tip{position:absolute;z-index:2;display:grid;gap:10px;box-sizing:border-box;width:264px;padding:13px 14px;border:1px solid var(--line2);border-radius:var(--r-lg);background:var(--panel);color:var(--ink2);line-height:1.5;box-shadow:var(--sh)}.pl-tip p{margin:0}.pl-tip .k{color:var(--mute)}
.pl-walk{display:grid;margin:0;padding:0;list-style:none}.pl-walk li{position:relative;padding:0 0 12px 22px}.pl-walk li::before{content:"";position:absolute;left:3px;top:6px;width:9px;height:9px;box-sizing:border-box;border:1.5px solid var(--line2);border-radius:50%;background:var(--panel);z-index:1}.pl-walk li:not(:last-child)::after{content:"";position:absolute;left:7px;top:10px;bottom:-6px;width:1px;background:var(--line2)}
.pl-walk li.seen::before{border-color:var(--acc);background:var(--acc)}.pl-walk button{display:block;padding:0;border:0;background:none;text-align:left}.pl .pl-walk button{color:var(--mute)}.pl .pl-walk .seen button{color:var(--ink)}.pl .pl-walk [aria-current] button{font-weight:600}.pl-walk span{display:block;color:var(--mute)}
.pl-walk .seen span::before{content:"Pressed "}.pl-walk li:not(.seen) span{display:none}
.pl-talk{display:grid;gap:8px;margin:0;padding:0;list-style:none}.pl-talk li{padding:9px 11px;border-radius:var(--r);background:var(--bg);color:var(--ink2);white-space:pre-line;overflow-wrap:anywhere}.pl-talk .agent{background:var(--accb);color:var(--ink)}.pl-talk b{display:block;color:var(--ink);font-weight:600}
.pl-now{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute)}
.pl-stage.show [data-play-to]{outline:2px solid var(--acc);outline-offset:2px}
.pl-stage.point *{cursor:crosshair}.pl-stage:is(.point,:has(.pl-mark)) .pl-next{outline:0}.pl-stage .pl-mark{outline:2px dashed var(--warn)!important;outline-offset:2px}
.pl-side{display:grid;align-content:start;gap:18px;min-width:0;overflow-y:auto;padding:20px 18px;border-left:1px solid var(--line);background:var(--panel)}
.pl-s{display:grid;gap:8px}.pl-side p{margin:0;color:var(--ink2);line-height:1.5}.pl-side .k{color:var(--mute)}
.pl-side .q{color:var(--ink);font-size:18px;font-weight:600;line-height:1.3;letter-spacing:-.01em;text-wrap:balance}
.pl-pull{display:none}
.pl-ways{display:grid;gap:6px}
.pl-way{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;border:1px solid var(--line2);border-radius:var(--r);background:none;text-align:left}
.pl-way::before{content:"";flex:none;width:14px;height:14px;border:1.5px solid var(--line2);border-radius:50%;box-sizing:border-box}
.pl-way[aria-pressed="true"]{border-color:var(--acc)}.pl-way[aria-pressed="true"]::before{border:4px solid var(--acc)}
.pl-way .kept{margin-left:auto;color:var(--ok);font-weight:600}
.pl-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 14px;border:1px solid var(--line2);border-radius:var(--r);background:var(--panel);font-weight:500}.pl-btn:hover{background:var(--sunk)}
.pl .pl-btn.go{border-color:var(--acc);background:var(--acc);color:var(--acc-ink,#fff)}.pl-btn:disabled{opacity:.45;cursor:default}
.pl-link{justify-self:start;padding:0;border:0;background:none;text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}.pl .pl-link{color:var(--mute)}
.pl-row{display:flex;flex-wrap:wrap;gap:8px}
.pl-side textarea{width:100%;min-height:68px;box-sizing:border-box;padding:9px 11px;border:1px solid var(--line2);border-radius:var(--r);background:var(--bg);color:var(--ink);font:inherit;resize:vertical}
.pl-side details>summary{color:var(--mute);cursor:pointer}.pl-back{display:grid;gap:3px;margin-top:10px}.pl-back p{color:var(--mute)}
.pl-notes{display:grid;gap:0;margin:0;padding:0;list-style:none}.pl-notes li{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-top:1px solid var(--line);color:var(--ink2);overflow-wrap:anywhere}.pl-notes li span{flex:1;min-width:0}.pl-notes .pl-ib{width:24px;height:24px;margin:-2px -4px 0 0}
.pl-say{position:absolute;left:calc((100% - 330px)/2);bottom:18px;z-index:2;translate:-50%;display:flex;align-items:center;gap:12px;box-sizing:border-box;width:max-content;max-width:calc(100% - 358px);padding:9px 14px;border-radius:var(--r);background:var(--ink);color:var(--bg);box-shadow:var(--sh)}.pl-auto{flex:none;min-height:32px;min-width:96px}.pl-say button{flex:none;border:0;margin:-12px 0;padding:12px 0;background:none;color:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.sp-arr{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;color:var(--mute);font-size:var(--fs-sm)}.sp-arr .pl-seg{flex:0 1 auto;flex-wrap:wrap}.sp-arr .pl-seg button{height:auto;min-height:26px;padding:4px 10px;font:inherit;text-align:left;cursor:pointer}
.sp-ask{color:var(--ink2)}.sp-ask b{color:var(--ink);font-weight:600}
.sp-on .step .pl-off{display:none}
@media (max-width:760px){.pl-path{display:flex}.pl-now{display:none}.pl .pl-auto{width:44px;min-width:0;padding:0;border:0}.pl-auto span{position:absolute;clip-path:inset(50%)}.pl-tip{width:min(264px,calc(100% - 24px))}.pl-walk{margin-top:-12px}.pl-walk li{padding-bottom:0}.pl-walk li::before{top:18px}.pl-walk li:not(:last-child)::after{top:22px;bottom:-18px}.pl-walk button{min-height:44px;width:100%}.pl-walk span{margin:-12px 0 8px}.pl-open{height:44px;border-radius:22px}.sp-name{display:flow-root}.sp-name .pl-open{float:right;margin-left:12px;width:44px;padding:0 0 0 2px;justify-content:center}.sp-name .pl-open span{position:absolute;clip-path:inset(50%)}.pl-ib{width:44px;height:44px}.pl-bar{padding:4px 6px;gap:2px}.pl-path button{height:44px;padding:0 9px;border:6px solid transparent;border-radius:22px}.pl-seg button{height:40px}.sp-arr .pl-seg button{min-height:40px}
.pl-in{display:block;position:relative;min-height:0}.pl-stage{position:absolute;inset:0 0 58px;padding:0}.pl-stage .frame.phone{width:390px!important;border:0;border-radius:0}
.pl-side{position:absolute;left:0;right:0;bottom:0;z-index:3;max-height:58%;gap:12px;padding:0 16px 20px;border-left:0;border-top:1px solid var(--line);border-radius:16px 16px 0 0;box-shadow:var(--sh)}
.pl-side:not(.open){height:58px;overflow:hidden;padding-bottom:0}.pl-pull{display:flex;align-items:center;gap:10px;width:100%;height:58px;padding:0;border:0;background:none;text-align:left;font-weight:600}.pl-pull span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pl-pull::after{content:"";flex:none;width:8px;height:8px;margin:4px 6px 0 0;border:solid var(--mute);border-width:1.5px 0 0 1.5px;transform:rotate(45deg)}.pl-side.open .pl-pull::after{margin-top:-5px;transform:rotate(225deg)}.pl-side.open .pl-pull{height:48px;margin-bottom:-10px;color:var(--mute);font-weight:400}.pl-side details>summary{padding:12px 0}.pl-back{margin-top:0}
.pl-btn{min-height:44px}.pl-link{min-height:44px}.pl-notes .pl-ib{width:44px;height:44px;margin:-10px -12px 0 0}.pl-say{left:50%;bottom:72px;max-width:calc(100% - 28px)}}
@media print{.pl,.pl-open,.sp-arr .pl-seg{display:none}}
`;

// Runs in the story page's own script, after its strip is drawn. It shows copies of the page's own frames, so what is
// played is what was reviewed; nothing is sent anywhere: the owner's answer is copied as text for the agent.
export const PLAY_SCRIPT = `<script>/* kitflow-play */
(()=>{const open=document.querySelector('.pl-open');if(!open)return;
const all=(s,r=document)=>[...r.querySelectorAll(s)],h=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),FR='.frame,.shot-frame';
const IB=${JSON.stringify(Object.fromEntries([["back", "M10 3 5 8l5 5"], ["close", "M4 4l8 8M12 4l-8 8"], ["play", "M4.5 3v10l8-5z"], ["pause", "M5.5 3.5v9M10.5 3.5v9"]].map(([k, d]) => [k, icon(d)])))};
const asks=open.dataset.asks!==undefined;
const steps=all('.sp-steps .step').map((el,i)=>({el,n:i+1,title:(el.querySelector('.cap h3')||{}).textContent||'Step '+(i+1),says:[...el.querySelectorAll('.cap p')].map(p=>p.textContent).join(' '),ask:el.dataset.answers||'',go:(el.dataset.go||'').split(';').map(x=>x.match(/^\\s*(.+?)\\s*:\\s*(\\d+|back)\\s*$/)).filter(Boolean),then:(el.dataset.then||'').match(/^(\\d+)\\s*:\\s*(.+)$/),
frames:el.dataset.noScreen!==undefined?[]:all(FR,el).filter(f=>!f.parentElement.closest(FR)).map(f=>({el:f,dev:f.matches('.phone,[data-platform="phone"]')?'phone':'desktop',way:f.dataset.arrangement||'',back:f.dataset.sentBack||''}))}));
const screens=steps.filter(s=>s.frames.length);if(!screens.length)return;
const ways=(s,back)=>[...new Set(s.frames.filter(f=>f.way&&!!f.back===!!back).map(f=>f.way))];
const key='kit-play-'+open.dataset.story+'-v'+open.dataset.version;
let saved={};try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
const S={at:screens[0].n,been:[],seen:new Set(),dev:'',view:{},keep:saved.keep||{},notes:saved.notes||[],yes:!!saved.yes&&asks,mode:'',on:'',auto:false,did:{},talk:saved.talk||[],line:'',told:saved.told||''};
const save=()=>{try{localStorage.setItem(key,JSON.stringify({keep:S.keep,notes:S.notes,yes:S.yes,talk:S.talk,told:S.told}))}catch{}};
for(const s of screens)if(S.keep[s.n]&&!ways(s).concat(ways(s,true)).includes(S.keep[s.n]))delete S.keep[s.n];
const wayOf=s=>S.view[s.n]||S.keep[s.n]||ways(s)[0]||'';

// On the page: one arrangement at a time, with its names above it.
const paint=s=>{const w=wayOf(s);s.frames.forEach(f=>f.el.classList.toggle('pl-off',!!f.way&&f.way!==w));all('.sp-arr button',s.el).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.way===w)))};
screens.forEach(s=>{if(s.frames.some(f=>f.way))paint(s)});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.sp-arr button');if(!b)return;const s=steps.find(x=>x.el.contains(b));S.view[s.n]=b.dataset.way;paint(s)});

const pl=document.createElement('div');pl.className='pl';pl.hidden=true;pl.setAttribute('role','dialog');pl.setAttribute('aria-modal','true');pl.setAttribute('aria-label','Play this story');
pl.innerHTML='<div class="pl-bar"><button type="button" class="pl-ib" data-do="back" title="Back (←)" aria-label="Back">'+IB.back+ '</button><button type="button" class="pl-btn pl-auto" data-do="auto"></button><span class="pl-now"></span><nav class="pl-path" aria-label="The story\\'s screens"></nav><span class="pl-seg pl-dev"></span><button type="button" class="pl-ib" data-do="close" title="Close (Esc)" aria-label="Close">'+IB.close+'</button></div><div class="pl-in"><div class="pl-stage" tabindex="0" role="region" aria-label="The screen"></div><aside class="pl-side"></aside></div>';
document.body.append(pl);
const q=s=>pl.querySelector(s),stage=q('.pl-stage'),side=q('.pl-side'),now=()=>steps[S.at-1];
const nextOf=s=>{const k=screens.indexOf(s);return screens[k+1]||null};
const goes=()=>all('[data-play-to]',stage);
function screen(){const s=now(),devs=[...new Set(s.frames.map(f=>f.dev))];if(!S.dev)S.dev=innerWidth<=760&&devs.includes('phone')?'phone':devs.includes('desktop')?'desktop':devs[0];
const dev=devs.includes(S.dev)?S.dev:devs[0],w=wayOf(s),f=s.frames.find(x=>x.dev===dev&&x.way===w)||s.frames.find(x=>x.dev===dev);
const copy=f.el.cloneNode(true),hold=document.createElement('div');copy.classList.remove('pl-off');hold.className='pl-hold';[copy,...all('*',copy)].forEach(e=>['id','name','data-check','data-kd-n','autofocus','data-tip'].forEach(a=>e.removeAttribute(a)));
const shot=f.el.classList.contains('shot-frame'),width=shot?f.el.scrollWidth||900:dev==='phone'?406:1280;if(!shot){copy.style.width=width+'px';copy.style.maxWidth='none'}copy.style.margin='0';hold.append(copy);
// Room beside a phone for the card that says what to press.
if(dev==='phone'&&innerWidth>760&&stage.clientWidth>740)hold.style.marginLeft=Math.round((stage.clientWidth-44-406-290)/2)+'px';
stage.classList.remove('show');stage.replaceChildren(hold);stage.scrollTo(0,0);
const room=stage.clientWidth-(innerWidth<=760?0:44);hold.style.zoom=String(Math.max(.3,Math.min(innerWidth<=760&&dev==='phone'?2:1,room/(dev==='phone'&&innerWidth<=760?390:width))));
// A long list the drawing cuts off can be scrolled here.
all('*',copy).concat(copy).forEach(e=>{const o=getComputedStyle(e).overflowY;if(e.clientHeight>60&&(o==='hidden'||o==='clip')&&e.scrollHeight>e.clientHeight+4)e.style.overflowY='auto'});
const links=goes(),n=nextOf(s);links.forEach(e=>{e.tabIndex=0;if(!e.matches('a,button,input,tr'))e.setAttribute('role','button')});
const lead=n&&links.filter(e=>e.dataset.playTo===String(n.n));if(lead&&lead.length)lead.at(-1).classList.add('pl-next');
S.lead=lead&&lead.length?called(lead.at(-1),n.n):'';
q('.pl-dev').hidden=devs.length<2||innerWidth<=760;q('.pl-dev').innerHTML=devs.length<2?'':devs.map(d=>'<button type="button" data-dev="'+d+'" aria-pressed="'+(d===dev)+'">'+(d==='phone'?'Phone':'Desktop')+'</button>').join('')}
const name=e=>((e.innerText||e.textContent||'').replace(/\\s+/g,' ').trim()||e.title||e.getAttribute('aria-label')||e.getAttribute('placeholder')||'this part').slice(0,48);
// A control by the words the story links it with: they are what the agent and the test press.
const called=(e,to)=>{const t=(e.textContent+' '+[e,...all('[title],[aria-label]',e)].map(x=>(x.title||'')+' '+(x.getAttribute('aria-label')||'')).join(' ')).replace(/\\s+/g,' ').toLowerCase(),g=now().go.filter(x=>x[2]===String(to)&&t.includes(x[1].toLowerCase()));return g.length?g[0][1]:name(e)};
const left=()=>screens.filter(s=>ways(s).length>1&&!S.keep[s.n]);
// What the agent hasn't heard yet: the choices made since the last send, the notes, and the approval.
const chosen=()=>[...screens.filter(s=>S.keep[s.n]).map(s=>'Step '+s.n+': keep the arrangement "'+S.keep[s.n]+'".'),...(S.yes?['I approve this story.']:[])];
const lines=()=>{const c=chosen(),told=S.told.split('\\n');return [...c.filter(x=>!told.includes(x)),...S.notes]};
const answer=()=>['My answer on "'+document.querySelector('.sp-head h1').textContent.trim()+'" ('+open.dataset.story+', version '+open.dataset.version+'), from Play:',...chosen().concat(S.notes).map(x=>'- '+x)].join('\\n');
function panel(){const s=now(),n=nextOf(s),w=wayOf(s),some=ways(s),back=s.frames.filter((f,i,a)=>f.back&&a.findIndex(x=>x.way===f.way)===i),k=screens.indexOf(s)+1,wide=innerWidth>760;let o='';
o+='<button type="button" class="pl-pull" data-do="pull" aria-expanded="'+side.classList.contains('open')+'"><span>'+h(some.length>1?some.length+' ways to see this. '+w:s.ask||s.title)+'</span></button>';
if(S.mode)o+='<div class="pl-s">'+(S.mode==='point'?'<p class="q">What feels wrong?</p><p>Press the part of the screen that feels wrong, or write about the whole screen.</p>':'<p class="k">'+(S.mode==='ask'?'What should this screen answer?':'What feels wrong about “'+h(S.on)+'”?')+'</p>')+'<textarea aria-label="Your note" placeholder="'+(S.mode==='ask'?'How much is left this month?':'In your own words')+'"></textarea><div class="pl-row"><button type="button" class="pl-btn go" data-do="add">Add note</button><button type="button" class="pl-btn" data-do="cancel">Cancel</button></div></div>';
else{
const trail='<div class="pl-s"><p class="k">The walk</p><ol class="pl-walk">'+screens.map(x=>'<li class="'+(S.seen.has(x.n)?'seen':'')+'"'+(x===s?' aria-current="step"':'')+'><button type="button" data-to="'+x.n+'">'+h(x.title)+'</button>'+(S.did[x.n]?'<span>“'+h(S.did[x.n])+'”</span>':'')+'</li>').join('')+'</ol></div>';
if(S.talk.length)o+='<div class="pl-s"><p class="k">You and your agent</p><ol class="pl-talk">'+S.talk.map(m=>'<li class="'+(m.from==='agent'?'agent':'me')+'"><b>'+(m.from==='agent'?'Your agent':'You')+'</b>'+h(m.text)+'</li>').join('')+'</ol>'+(S.talk.at(-1).from==='owner'?'<p class="k">Your agent is on it. The answer comes here.</p>':'')+'</div>';
if(wide)o+=trail;
if(s.ask)o+='<div class="pl-s"><p class="k">This screen answers</p><p class="q">'+h(s.ask)+'</p><button type="button" class="pl-link" data-do="ask">That\\'s the wrong question</button></div>';
if(some.length>1||back.length)o+='<div class="pl-s"><p class="k">'+(some.length>1?some.length+' ways to answer it':'One way is left')+'</p><div class="pl-ways">'+some.map(x=>'<button type="button" class="pl-way" data-way="'+h(x)+'" aria-pressed="'+(x===w)+'">'+h(x)+(S.keep[s.n]===x?'<span class="kept">Kept</span>':'')+'</button>').join('')+'</div>'+(some.length+back.length>1&&S.keep[s.n]!==w?'<div class="pl-row"><button type="button" class="pl-btn go" data-do="keep">Keep this one</button></div>':'')
+(back.length?'<details'+(back.some(f=>f.way===w)?' open':'')+'><summary>'+back.length+' sent back before you saw '+(back.length===1?'it':'them')+'</summary>'+back.map(f=>'<div class="pl-back"><button type="button" class="pl-way" data-way="'+h(f.way)+'" aria-pressed="'+(f.way===w)+'">'+h(f.way)+'</button><p>'+h(f.back)+'</p></div>').join('')+'</details>':'')+'</div>';
if(!n&&s.says)o+='<div class="pl-s"><p class="q">'+h(s.title)+'</p><p>'+h(s.says)+'</p></div>';else if(choose(s)?s.says:s.says.trim()!==why(s))o+='<details><summary>About this screen</summary><p style="margin-top:8px">'+h(s.says)+'</p></details>';
o+='<div class="pl-s">'+(n?'':'<p>That was the last screen.</p>')+'<div class="pl-row"><button type="button" class="pl-btn" data-do="point">Something feels wrong</button></div></div>';if(!wide)o+=trail;
if(!n&&asks||S.yes||S.notes.length||Object.keys(S.keep).length){const wait=left(),out=lines(),ok=!n&&!S.yes&&!wait.length&&asks,last=S.talk.at(-1),busy=last&&last.from==='owner'&&!S.line;
o+='<div class="pl-s"><p class="k">Your answer</p><ul class="pl-notes">'+screens.filter(x=>S.keep[x.n]).map(x=>'<li><span>Step '+x.n+': keep “'+h(S.keep[x.n])+'”</span><button type="button" class="pl-ib" data-unkeep="'+x.n+'" aria-label="Remove">'+IB.close+'</button></li>').join('')+S.notes.map((x,i)=>'<li><span>'+h(x)+'</span><button type="button" class="pl-ib" data-drop="'+i+'" aria-label="Remove">'+IB.close+'</button></li>').join('')+(S.yes?'<li><span>I approve this story.</span><button type="button" class="pl-ib" data-do="no" aria-label="Remove">'+IB.close+'</button></li>':'')+'</ul>'
+(wait.length&&!n?'<p>Step '+wait.map(x=>x.n).join(' and ')+' still has more than one way. <button type="button" class="pl-link" data-to="'+wait[0].n+'" style="display:inline">Choose one</button></p>':'')
+'<div class="pl-row">'+(ok?'<button type="button" class="pl-btn go" data-do="yes">Approve this story</button>':'')+(!out.length?'':S.line?'<button type="button" class="pl-btn'+(S.yes||S.notes.length&&!ok?' go':'')+'" data-do="send">Send to your agent</button>':busy?'<p class="k">This goes with your next send, once your agent has answered.</p>':'<button type="button" class="pl-btn'+(S.yes?' go':'')+'" data-do="copy">Copy for your agent</button>')+'</div></div>'}}
side.innerHTML=o;const b=q('.pl-auto'),t=S.auto?'Pause':n?'Watch':'Watch again';b.innerHTML=(S.auto?IB.pause:IB.play)+'<span>'+t+'</span>';b.title=t+(S.auto?' the walk':'');b.setAttribute('aria-label',b.title);b.hidden=screens.length<2;q('.pl-now').textContent=k+' of '+screens.length+' · '+s.title;
q('.pl-path').innerHTML=screens.map((x,i)=>(i?'<i>›</i>':'')+'<button type="button" data-to="'+x.n+'"'+(x===s?' aria-current="step"':'')+' class="'+(S.seen.has(x.n)?'seen':'')+'">'+h(x.title)+'</button>').join('');
const cur=q('.pl-path [aria-current]'),bar=q('.pl-path');bar.scrollLeft=cur.offsetLeft-bar.offsetLeft-(bar.clientWidth-cur.offsetWidth)/2;
q('[data-do="back"]').disabled=!S.been.length;stage.classList.toggle('point',S.mode==='point')}
const say=(t,act)=>{const old=q('.pl-say');if(old)old.remove();if(!t)return;const d=document.createElement('div');d.className='pl-say';d.setAttribute('role','status');d.innerHTML='<span>'+h(t)+'</span>'+(act?'<button type="button" data-note="'+h(act)+'">Note it</button>':'');q('.pl-in').append(d);clearTimeout(say.t);say.t=setTimeout(()=>d.remove(),act?6000:2600)};
// The walk plays itself: a control lights up, is pressed, and the next screen comes. It stops where the owner has to
// choose, at the end, and the moment they press anything themselves.
const choose=s=>ways(s).length>1&&!S.keep[s.n];
let t1=0,t2=0;const halt=()=>{clearTimeout(t1);clearTimeout(t2);all('.pl-press',stage).forEach(e=>e.classList.remove('pl-press'))};
const press=()=>{const s=now(),n=nextOf(s);if(!n)return;const el=q('.pl-next');halt();if(!el)return go(s.then?+s.then[1]:n.n);tip(false);if(el.scrollIntoViewIfNeeded)el.scrollIntoViewIfNeeded();el.classList.add('pl-press');t2=setTimeout(()=>go(n.n),850)};
const plan=()=>{halt();const s=now();if(!S.auto)return;if(!nextOf(s)||(choose(s)&&S.pass!==s.n)){S.auto=false;return}t1=setTimeout(press,Math.min(5200,2200+why(s).length*22))};
// The control to press may be further down: bring it into view once the top has been seen.
let t3=0;const reach=()=>{clearTimeout(t3);const s=now();if(choose(s))return;t3=setTimeout(()=>{const el=q('.pl-next');if(el&&!S.mode&&!pl.hidden)el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})},1000)};
const auto=on=>{S.auto=on;if(on)S.pass=S.at;panel();tip();plan()};
const why=s=>{const t=(s.says.match(/[^.!?]+[.!?]+/g)||[s.says]).reduce((a,x)=>a&&(a+x).length>170?a:a+x,'');return t.trim()};
// Beside the control to press: which one it is, and why the screen is drawn this way.
function tip(on=true){const old=q('.pl-tip');if(old)old.remove();const s=now(),n=nextOf(s),t=why(s);if(!on||S.mode||!n||choose(s))return;
const d=document.createElement('div');d.className='pl-tip';d.innerHTML=(t?'<p>'+h(t)+'</p>':'')+'<div class="pl-row"><button type="button" class="pl-btn go" data-do="press">'+(S.lead?'Press '+h(S.lead):h(s.then?s.then[2]:'Next: '+n.title))+'</button></div>';
stage.append(d);place()}
function place(){const d=q('.pl-tip');if(!d)return;const o=stage.getBoundingClientRect(),w=d.offsetWidth,hh=d.offsetHeight,W=stage.clientWidth,H=stage.clientHeight,el=q('.pl-next');let x=(W-w)/2,y=H-hh-14;
if(el){const b=el.getBoundingClientRect(),l=b.left-o.left,t=b.top-o.top,f=q('.pl-hold').getBoundingClientRect(),out=f.right-o.left+16;
if(out+w+10<W){x=out;if(b.bottom>o.top&&b.top<o.bottom)y=t}
else if(b.bottom>o.top&&b.top<o.bottom){const near=[[l+b.width+16,t],[l,t+b.height+14],[l,t-hh-14],[l-w-16,t]].map(([X,Y])=>[Math.max(10,Math.min(X,W-w-10)),Math.max(10,Math.min(Y,H-hh-10))]);
// Of the places around it, the first that covers the fewest controls.
const hit=([X,Y])=>all('button,a,input,[role=button],.btn,.ib,[data-kit-part=btn]',q('.pl-hold')).concat(el,el).filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right-o.left>X&&r.left-o.left<X+w&&r.bottom-o.top>Y&&r.top-o.top<Y+hh}).length;
[x,y]=near.reduce((m,c)=>hit(c)<hit(m)?c:m)}}
x=Math.max(10,Math.min(x,W-w-10));y=Math.max(10,Math.min(y,H-hh-10));d.style.left=x+stage.scrollLeft+'px';d.style.top=y+stage.scrollTop+'px'}
stage.addEventListener('scroll',()=>place(),true);
const draw=()=>{S.mode='';S.seen.add(S.at);say('');screen();plan();panel();tip();reach()};
const go=to=>{if(to==='back'){if(!S.been.length)return say('Nothing to go back to: the story starts here');S.at=S.been.pop()}else{if(!steps[to-1]||!steps[to-1].frames.length)return;const n=nextOf(now());if(n&&n.n===+to&&S.lead)S.did[S.at]=S.lead;if(+to!==S.at)S.been.push(S.at);S.at=+to}side.classList.remove('open');draw()};
const show=(on,walk=true)=>{if(on===!pl.hidden)return;pl.hidden=!on;document.documentElement.style.overflow=on?'hidden':'';if(on){S.auto=walk&&!matchMedia('(prefers-reduced-motion: reduce)').matches;S.pass=0;draw();stage.focus({preventScroll:true})}else{halt();S.auto=false;screens.forEach(paint);open.focus({preventScroll:true});if(location.hash==='#play')history.replaceState(history.state,'',location.pathname+location.search)}};
const note=t=>{S.notes.push(t);save()};
const copyText=async t=>{try{await navigator.clipboard.writeText(t);return true}catch{const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';pl.append(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch{}a.remove();return ok}};
// The agent at the other end: node kit/talk.mjs on this machine, or Claude, when the storybook is a page on claude.ai.
const story=open.dataset.story;let claude=null,sendTo=null,built=0;
const heard=(talk,line)=>{const more=talk.length>S.talk.length&&talk.at(-1).from==='agent',same=line===S.line&&talk.length===S.talk.length;S.talk=talk;S.line=line;if(same)return;save();if(pl.hidden||S.mode)return;panel();if(more){say('Your agent answered');const l=q('.pl-talk li:last-child');if(l&&(innerWidth>760||side.classList.contains('open')))l.scrollIntoView({block:'nearest'})}};
const stay=()=>{try{if(!pl.hidden)sessionStorage.setItem(key+'-at',JSON.stringify({at:S.at,been:S.been,dev:S.dev,news:S.news,t:Date.now()}))}catch{}};addEventListener('pagehide',stay);
async function near(){let d=null;try{const r=await fetch('/talk/'+story,{cache:'no-store'});if(r.ok)d=await r.json()}catch{}
if(!d)heard(S.talk,'');else{if(built&&built!==d.built&&!S.mode){S.news=d.talk.length>S.talk.length&&d.talk.at(-1).from==='agent';S.talk=d.talk;save();return location.reload()}built=built||d.built;heard(d.talk,'near')}
setTimeout(near,pl.hidden?6000:1500)}
if(/^(127\\.0\\.0\\.1|localhost)$/.test(location.hostname)){sendTo=async l=>{const r=await fetch('/talk/'+story,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lines:l})});if(!r.ok)throw new Error('not sent');heard((await r.json()).talk,'')};near()}
else{try{claude=window.claude||parent.claude}catch{}
if(claude&&claude.use)(async()=>{const mine=window.claude===claude,room='talk-'+story,c=await claude.use('comments'),db=await claude.use('db');let thread='';
if(db)db.collection(room).orderBy('at').onSnapshot(s=>heard(s.docs.map(d=>d.data()),S.line),()=>{});
if(!c||await c.canSendToClaude().catch(()=>'off')!=='available')return;
sendTo=async l=>{const text=('From Play, on '+story+':\\n'+l.map(x=>'- '+x).join('\\n')).slice(0,3400)+(db?'\\n\\n(Change the story, update this artifact, then answer in its database so Play shows it: collection "'+room+'", one new document {from:"agent", text, at: ISO time}.)':'');
const r=await c.sendToClaude(thread?{threadId:thread,text}:{anchor:await c.anchorFor(mine?open:frameElement),text});thread=r.threadId;const m={from:'owner',text:l.join('\\n'),at:new Date().toISOString()};
if(db)await db.doc(room+'/'+Date.now()+'-owner').set(m).catch(()=>{});if(!db)heard(S.talk.concat(m),S.line)};heard(S.talk,'claude')})().catch(()=>{})}
open.addEventListener('click',()=>show(true));
const doing={auto:()=>{if(!S.auto&&!nextOf(now())){S.at=screens[0].n;S.been=[];S.seen.clear();S.did={};S.auto=true;S.pass=0;return draw()}auto(!S.auto)},press:()=>press(),back:()=>go('back'),close:()=>show(false),pull:()=>{side.classList.toggle('open');panel()},keep:()=>{S.keep[S.at]=wayOf(now());save();if(innerWidth<=760)side.classList.remove('open');panel();tip();say('Kept. Go on with the story')},
point:()=>{S.mode='point';tip(false);side.classList.toggle('open',false);panel();if(innerWidth<=760)say('Press the part that feels wrong')},ask:()=>{S.mode='ask';tip(false);panel();side.querySelector('textarea').focus()},cancel:()=>{S.mode='';all('.pl-mark',stage).forEach(e=>e.classList.remove('pl-mark'));panel();tip()},
add:()=>{const t=side.querySelector('textarea').value.trim();if(!t)return side.querySelector('textarea').focus();note('Step '+S.at+(S.mode==='ask'?', the question: ':S.mode==='say'?', “'+S.on+'”: ':': ')+t+(wayOf(now())&&S.mode!=='ask'?' (in “'+wayOf(now())+'”)':''));doing.cancel()},
yes:()=>{S.yes=true;save();panel()},no:()=>{S.yes=false;save();panel()},send:async()=>{const l=lines(),b=q('[data-do=send]');if(!l.length||!sendTo)return;b.disabled=true;try{await sendTo(l);S.told=chosen().join('\\n');S.notes=S.notes.filter(x=>!l.includes(x));save();panel();say('Sent to your agent')}catch{b.disabled=false;say('Not sent. Your notes are still here')}},copy:async()=>{const t=answer();if(await copyText(t))say('Copied. Paste it to your agent');else{side.insertAdjacentHTML('beforeend','<textarea readonly rows="6"></textarea>');const a=side.lastElementChild;a.value=t;a.select()}}};
pl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.dataset.do!=='auto'){const was=S.auto;S.auto=false;halt();if(was)panel()}if(b&&!e.target.closest('.pl-hold')){const d=b.dataset;if(d.do&&doing[d.do])doing[d.do]();else if(d.to)go(d.to);else if(d.dev){S.dev=d.dev;draw()}else if(d.way!==undefined){S.view[S.at]=d.way;if(innerWidth<=760)side.classList.remove('open');screen();panel();tip()}else if(d.unkeep){delete S.keep[d.unkeep];save();panel()}else if(d.drop){S.notes.splice(+d.drop,1);save();panel()}else if(d.note){note(d.note);say('');panel()}return}
if(!stage.contains(e.target)||!e.target.closest('.pl-hold'))return;e.preventDefault();e.stopPropagation();
if(S.mode==='point'){const el=e.target.closest('svg')?e.target.closest('svg').parentElement:e.target;S.on=name(el);S.mode='say';el.classList.add('pl-mark');side.classList.add('open');panel();side.querySelector('textarea').focus();return}
const to=e.target.closest('[data-play-to]');if(to)return go(to.dataset.playTo);
const what=e.target.closest('a,button,tr,label,summary,.btn,.ib,.nav,.srow,.tab,.list-row,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=switch]');stage.classList.add('show');setTimeout(()=>stage.classList.remove('show'),1400);if(what&&stage.contains(what)){const t=name(what);say('“'+t+'” leads nowhere in this story','Step '+S.at+': “'+t+'” leads nowhere')}});
// Before the page's own keys: while a story plays, Esc and the arrows are the player's.
addEventListener('keydown',e=>{if(pl.hidden)return;const typing=e.target.matches&&e.target.matches('textarea');if(S.auto&&!['Tab','Shift',' ','Enter'].includes(e.key)){S.auto=false;halt();panel()}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();S.mode?doing.cancel():show(false)}else if(!typing&&e.key==='ArrowLeft'){e.preventDefault();if(S.been.length)go('back')}else if(!typing&&e.key==='ArrowRight'){const n=nextOf(now());if(n){e.preventDefault();go(n.n)}}
else if(!typing&&e.key==='Enter'&&e.target.dataset&&e.target.dataset.playTo&&!e.target.matches('a,button')){e.preventDefault();go(e.target.dataset.playTo)}
else if(e.key==='Tab'){const f=all('button:not(:disabled),textarea,summary,[tabindex="0"]',pl).filter(x=>x.offsetParent),a=f[0],z=f.at(-1);if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}},true);
let due=0;addEventListener('resize',()=>{if(!pl.hidden&&!due)due=requestAnimationFrame(()=>{due=0;if(!S.mode){screen();panel();tip()}})});
addEventListener('message',e=>{if(e.data&&e.data.kitPlay)show(true)});
let was=null;try{was=JSON.parse(sessionStorage.getItem(key+'-at'));sessionStorage.removeItem(key+'-at')}catch{}
if(was&&Date.now()-was.t<20000&&steps[was.at-1]&&steps[was.at-1].frames.length){S.at=was.at;S.been=was.been;S.dev=was.dev;show(true,false);if(was.news)say('Your agent answered')}else if(location.hash==='#play')show(true)})();
</script>`;
