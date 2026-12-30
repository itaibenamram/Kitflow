// Walks: a check proven by pressing through the real app. The story's brief lists them, one line per check:
//   ## Walks
//   - H11.1: press "Spending" > press "March" > see "Left over ₪4,210"
//   - H11.7: press "Add a note" > type "Note" "Dinner {new}" > press "Save" > reload > see "Dinner {new}"
// Steps: at "/path" (first only; without it a walk starts at the app's address), press "X", type "Field" "text",
// choose "Field" "option", back, reload, see "X", not see "X". Where the same words stand twice, in "text beside it"
// says which. {new} is a different short word on every run, so what the last run saved can't pass for this one's.
// (stand-ins: bank feed) at the end names what isn't real in the app it runs on.
// A walk ends in see or not see, and the words must be a result: seen after the last press and not before it, or gone
// from the screen that showed them. So a button that does nothing fails, which a picture of that button never shows.
// Words are matched whole and as written: "Saved" is not in "Could not be saved", nor "1 note" in "11 notes".
// verify.mjs runs them, and waits up to 8 seconds for each thing to appear (KITFLOW_WAIT, in milliseconds). This file reads the lines and presses the page; it needs Playwright only to press.
// Copied from the plugin, don't edit.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const VERBS = { at: 1, press: 1, type: 2, choose: 2, back: 0, reload: 0, see: 1, "not see": 1 };
const ACTS = ["press", "type", "choose", "back"];
const CHECKS = ["see", "not see"];
const QUOTED = String.raw`["“”]((?:\\.|[^"“”\\])*)["“”]`;
const unquote = (s) => s.replace(/\\(.)/g, "$1").replace(/\s+/g, " ").trim();

// One line's steps, or what is wrong with it.
export function parseWalk(source) {
  let text = String(source).trim();
  const standIns = [];
  text = text.replace(/\s*\(stand-ins?:\s*([^)]*)\)\s*$/i, (_, names) => { standIns.push(...names.split(",").map((n) => n.trim()).filter(Boolean)); return ""; });
  // A ">" inside quotes is part of the words, so those are set aside while the line is split.
  const words = [];
  const parts = text.replace(new RegExp(QUOTED, "g"), (_, w) => `\u0001${words.push(unquote(w)) - 1}\u0002`).split(/\s*(?:>|→)\s*/);
  const steps = [];
  for (const [i, part] of parts.entries()) {
    const m = part.trim().match(/^(not see|[a-z]+)((?:\s*\u0001\d+\u0002)*)(?:\s+in\s+\u0001(\d+)\u0002)?$/i);
    const say = part.replace(/\u0001(\d+)\u0002/g, (_, n) => `"${words[n]}"`).trim();
    if (!m || !(m[1].toLowerCase() in VERBS)) return { error: `"${say}" is not a step; use ${Object.keys(VERBS).join(", ")}, with the words on the screen in quotes` };
    const verb = m[1].toLowerCase(), args = [...m[2].matchAll(/\d+/g)].map((x) => words[x[0]]);
    if (args.length !== VERBS[verb] || (args.length && !args[0])) return { error: `"${say}": ${verb} takes ${VERBS[verb] || "no"} quoted ${VERBS[verb] === 1 ? "text" : "texts"}` };
    if (verb === "at" && i) return { error: `"${say}": at comes first, once` };
    steps.push({ verb, name: args[0] ?? "", value: args[1] ?? "", beside: m[3] ? words[m[3]] : "", say });
  }
  if (!CHECKS.includes(steps.at(-1).verb)) return { error: "it ends in see or not see: the words that show it worked" };
  return { steps, standIns };
}

// What a walk was when it ran. The line changed since: it has to run again.
export const walkId = (source) => createHash("sha256").update(String(source).replace(/\s+/g, " ").trim()).digest("hex").slice(0, 6);

// A brief's walks: [{ id, text, print, steps, standIns, error, line }].
export function readWalks(kitDir, slug) {
  const file = join(kitDir, "stories", `${slug}.brief.md`);
  if (!existsSync(file)) return [];
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const from = lines.findIndex((l) => /^## Walks\b/.test(l));
  if (from < 0) return [];
  const out = [];
  for (let i = from + 1; i < lines.length && !/^## /.test(lines[i]); i++) {
    const m = lines[i].match(/^\s*[-*]\s+(.*)$/);
    if (!m) continue;
    const [, id, text] = m[1].match(/^([A-Z]+\d+\.\d+)\s*:\s*(.+)$/) ?? [];
    if (!id) out.push({ id: "", text: m[1], line: i + 1, error: `"${m[1]}" doesn't start with a check's ID and a colon` });
    else out.push({ id, text: text.trim(), print: walkId(text), line: i + 1, ...parseWalk(text) });
  }
  return out;
}

export function loadPlaywright(...dirs) {
  for (const from of [...dirs.filter(Boolean).map((d) => join(resolve(d), "noop.js")), join(process.cwd(), "noop.js"), import.meta.url]) {
    for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
      try { const p = createRequire(from)(name); if (p.chromium) return p; } catch { /* next */ }
    }
  }
  return null;
}

// A walk presses real buttons, delete among them, so an address outside this machine or its network needs the owner's
// word for it: the kit's brief names that address.
const LOCAL = /^(?:localhost|.+\.(?:localhost|local|test)|127\.[\d.]+|0\.0\.0\.0|\[::1\]|10\.[\d.]+|192\.168\.[\d.]+|172\.(?:1[6-9]|2\d|3[01])\.[\d.]+|host\.docker\.internal)$/i;
export function appProblem(app, briefApp) {
  let url;
  try { url = new URL(app); } catch { return `"${app}" is not an address; use one like http://localhost:3000`; }
  if (!/^https?:$/.test(url.protocol)) return `"${app}" is not a web address`;
  let named = "";
  try { named = new URL(briefApp).origin; } catch { /* none named */ }
  return LOCAL.test(url.hostname) || named === url.origin ? "" : `${url.origin} is not on this machine, and a walk presses real buttons. If it is a test copy, name it in kit.brief.md: verify: { app: ${url.origin} }`;
}

export async function reachable(app, ms = 3000) {
  try { await fetch(app, { signal: AbortSignal.timeout(ms), redirect: "manual" }); return true; } catch { return false; }
}

const PRESSABLE = ["button", "link", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "checkbox", "radio", "switch", "combobox", "treeitem", "gridcell"];
const FIELDS = ["textbox", "searchbox", "spinbutton", "combobox", "slider"];
const seen = (l) => l.locator("visible=true");
const any = (ls) => ls.reduce((a, b) => a.or(b));
// Whole words first, then part of a name, then plain text that something listens on.
const controls = (at, name) => [
  any(PRESSABLE.map((r) => at.getByRole(r, { name, exact: true }))),
  any(PRESSABLE.map((r) => at.getByRole(r, { name }))),
  at.getByText(name, { exact: true }),
  at.getByText(name),
];
const fields = (at, name) => [
  any([at.getByLabel(name, { exact: true }), at.getByPlaceholder(name, { exact: true }), ...FIELDS.map((r) => at.getByRole(r, { name, exact: true }))]),
  any([at.getByLabel(name), at.getByPlaceholder(name), ...FIELDS.map((r) => at.getByRole(r, { name }))]),
];
// The words as a whole, upper and lower case as written; "1" is not in "1.5".
const whole = (words) => `(?<![\\p{L}\\p{N}]|\\d[.,])${words.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("\\s+")}(?![\\p{L}\\p{N}]|[.,]\\d)`;
const texts = (at, name) => [at.getByText(new RegExp(whole(name), "u"))];
const FIELD = "input:not([type=hidden]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=''], [contenteditable=true], [role=textbox], [role=combobox], [role=slider], [role=spinbutton]";
const anyField = (at) => [at.locator(FIELD)];
// Whether a field on the screen holds the words: a form that was saved shows them there, and nowhere as text.
const inField = (page, name) => page.evaluate(([re, sel]) => [...document.querySelectorAll(sel)].some((e) => (e.checkVisibility?.() ?? e.offsetParent) && new RegExp(re, "u").test(e.tagName === "SELECT" ? e.selectedOptions[0]?.text ?? "" : e.value ?? e.textContent)), [whole(name), FIELD]).catch(() => false);

class Stop extends Error {}
// The walk itself shows nothing, whatever the app does: no result to record.
class Empty extends Stop {}

// Which of these matches is meant. One that holds another is only the box around it (a cell around its button), and
// for a field a dialog or a label of the same name is no field.
async function pick(l, onlyFields) {
  const at = await l.evaluateAll((els, sel) => {
    const ok = els.map((e) => !sel || e.matches(sel));
    return els.flatMap((e, i) => (ok[i] && !els.some((o, j) => j !== i && ok[j] && e.contains(o)) ? [i] : []));
  }, onlyFields ? FIELD : "").catch(() => []);
  return at.length ? { l: l.nth(at[0]), n: at.length } : null;
}

// What find() finds of each kind, looked for again until it is there or the time is up. "in" climbs from the text
// beside it to the closest box that holds the thing too: a row, a card, a dialog.
async function look(page, kind, { name, beside }, ms) {
  const onlyFields = kind === fields;
  const until = Date.now() + ms;
  for (;;) {
    if (!beside) {
      for (const l of kind(page, name)) { const got = await pick(seen(l), onlyFields); if (got) return got; }
    } else {
      const text = seen(page.getByText(beside));
      if (await text.count()) {
        for (let up = 1; up <= 12; up++) {
          const box = text.first().locator(`xpath=ancestor-or-self::*[${up}]`);
          if (!await box.count()) break;
          for (const l of kind(box, name)) { const got = await pick(seen(l), onlyFields || kind === anyField); if (got) return got; }
        }
      }
    }
    if (Date.now() >= until) return null;
    await page.waitForTimeout(100);
  }
}

const brief = (s, n) => { const t = String(s).replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const onScreen = async (page) => brief(await page.evaluate(() => (document.querySelector('[role=dialog]:not([aria-hidden=true]), dialog[open]') ?? document.body).innerText).catch(() => ""), 240) || "nothing: the page is empty";
const pressable = async (page) => {
  const names = await page.evaluate(() => [...document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=menuitem], [role=link], input[type=submit]")]
    .filter((e) => e.checkVisibility?.() ?? e.offsetParent)
    .map((e) => (e.getAttribute("aria-label") || e.innerText || e.value || e.title || "").replace(/\s+/g, " ").trim()).filter(Boolean)).catch(() => []);
  return [...new Set(names)].slice(0, 14).map((n) => `"${brief(n, 30)}"`).join(", ") || "nothing";
};

const why = (e) => {
  const s = String(e.message ?? e);
  if (/not enabled|is disabled/.test(s)) return "it is switched off";
  if (/intercepts pointer events/.test(s)) return "something lies over it";
  return brief(s.split("\n")[0].replace(/^\w+(?:\.\w+)*: /, ""), 160);
};

// Presses one walk. at.page is the tab it is on: a link that opens another one takes the walk there. skipLast leaves the
// last press out, to see whether the words come by themselves; it answers how long the words took after that press.
async function pressWalk(at, walk, { app, wait, skipLast = false }) {
  let page = at.page;
  const fresh = Math.random().toString(36).slice(2, 7).replace(/^\d/, "k");
  const fill = (s) => s.replaceAll("{new}", fresh);
  const steps = walk.steps.map((x) => ({ ...x, name: fill(x.name), value: fill(x.value), beside: fill(x.beside) }));
  const last = steps.at(-1);
  const lastAct = steps.findLastIndex((x) => ACTS.includes(x.verb));
  const there = async () => Boolean(await look(page, texts, last, 0));
  const where = () => page.url().replace(/[?#].*$/, "");
  const settle = () => page.waitForLoadState("networkidle", { timeout: 1500 }).catch(() => {});
  let before = false, pressed = 0, inFieldAtStart = false;
  const showedIt = new Set();
  const start = steps[0].verb === "at" ? new URL(steps[0].name, app).href : app;
  if (new URL(start).origin !== new URL(app).origin) throw new Empty(`${steps[0].say} leaves the app at ${app}`);
  // Never "networkidle" as a condition: an app that polls or streams is never idle.
  const answer = await page.goto(start, { timeout: 30000, waitUntil: "load" });
  if (answer && answer.status() >= 400) throw new Stop(`${start} answered ${answer.status()}`);
  await settle();
  if (last.verb === "see") inFieldAtStart = await inField(page, last.name);
  for (const [i, x] of steps.entries()) {
    if (x.verb === "at") continue;
    if (at.page !== page) { page = at.page; await page.waitForLoadState("load", { timeout: 30000 }).catch(() => {}); }
    if (i === lastAct) await settle();
    if (last.verb === "not see" && i <= lastAct + 1 && await there()) showedIt.add(where());
    if (i === lastAct) {
      before = last.verb === "see" && await there();
      pressed = Date.now();
      if (skipLast) continue;
    }
    const after = i ? ` after ${steps[i - 1].say}` : "";
    if (x.verb === "press" || x.verb === "choose") {
      const found = await look(page, x.verb === "press" ? controls : (at, n) => [...fields(at, n), ...controls(at, n)], x, wait);
      if (!found) throw new Stop(`${x.say}: not on the screen${after}. To press here: ${await pressable(page)}`);
      if (found.n > 1) throw new Empty(`${x.say}: ${found.n} of them on the screen${after}; say which with in "the text beside it"`);
      try {
        if (x.verb === "press") await found.l.click({ timeout: wait });
        else if (await found.l.evaluate((e) => e.tagName === "SELECT")) await found.l.selectOption({ label: x.value }, { timeout: wait });
        else {
          await found.l.click({ timeout: wait });
          const option = await look(page, (at, n) => [at.getByRole("option", { name: n, exact: true }), at.getByRole("menuitemradio", { name: n, exact: true }), at.getByRole("option", { name: n }), at.getByText(n, { exact: true })], { name: x.value }, wait);
          if (!option) throw new Stop(`${x.say}: no option "${x.value}". On screen: ${await onScreen(page)}`);
          await option.l.first().click({ timeout: wait });
        }
      } catch (e) { throw e instanceof Stop ? e : new Stop(`${x.say}: ${why(e)}${after}`); }
    } else if (x.verb === "type") {
      // A label that isn't tied to its field: the one field in the smallest box that holds its words.
      const found = await look(page, fields, x, x.beside ? wait : wait / 2) ?? (x.beside ? null : await look(page, anyField, { beside: x.name }, wait / 2));
      if (!found) throw new Stop(`${x.say}: no field "${x.name}"${after}. On screen: ${await onScreen(page)}`);
      if (found.n > 1) throw new Empty(`${x.say}: ${found.n} such fields on the screen${after}; say which with in "the text beside it"`);
      try { await found.l.fill(x.value, { timeout: wait }); } catch (e) { throw new Stop(`${x.say}: ${why(e)}${after}`); }
    } else if (x.verb === "back") { await page.goBack({ timeout: 30000 }); await settle(); }
    else if (x.verb === "reload") { await page.waitForTimeout(300); await settle(); await page.reload({ timeout: 30000 }); await settle(); }
    else if (x.verb === "see") {
      const until = Date.now() + (skipLast && i === steps.length - 1 ? skipLast : wait);
      let found = false;
      while (!found) {
        if (at.page !== page) page = at.page;
        found = Boolean(await look(page, texts, x, 0));
        if (!found && await inField(page, x.name)) {
          // Typed words stand in their field whether or not they were saved, so only a fresh page's fields count.
          if (steps.slice(lastAct + 1, i).some((s) => s.verb === "reload") && !inFieldAtStart) found = true;
          else if (i === steps.length - 1 && Date.now() > until) throw new Empty(`"${x.name}" only stands in a field; reload before you see it, so it shows what was saved`);
        }
        if (found || Date.now() > until) break;
        await page.waitForTimeout(100);
      }
      if (!found) throw new Stop(`"${x.name}" never appeared${after}. On screen: ${await onScreen(page)}`);
    } else {
      // Gone, and still gone a while later: a list that is loading shows nothing either.
      await settle();
      const until = Date.now() + wait;
      for (let gone = 0; gone < 1500; ) {
        if (await look(page, texts, x, 0)) {
          gone = 0;
          if (Date.now() > until) throw new Stop(`"${x.name}" is still on the screen${after}`);
        } else gone += 100;
        await page.waitForTimeout(100);
      }
    }
  }
  if (last.verb === "see" && lastAct >= 0 && before) throw new Empty(`"${last.name}" was already on the screen before ${steps[lastAct].say}, so seeing it proves nothing. End on words only the result shows${walk.text.includes("{new}") ? "" : `, or type {new} in a value you save`}`);
  if (last.verb === "not see" && !showedIt.size) throw new Empty(`"${last.name}" was never on the screen, so its absence proves nothing`);
  if (last.verb === "not see" && !showedIt.has(where())) throw new Empty(`"${last.name}" was on another screen than the one the walk ends on; go back there before not see`);
  return Date.now() - pressed;
}

// Presses every walk, each in a browser context of its own, and one after the other: they share the app's data. Answers per walk:
//   { ok: true } | { ok: false, why, shot } | { missing: true, why } when it could not be tried at all.
export async function runWalks(walks, { app, state, signIn, playwright, shots, wait = Number(process.env.KITFLOW_WAIT) || 8000 } = {}) {
  let browser;
  try {
    browser = await playwright.chromium.launch({ timeout: 60000, ...(process.env.KITFLOW_CHROME ? { executablePath: process.env.KITFLOW_CHROME } : {}) });
  } catch (e) {
    const said = `Playwright's browser could not start (${brief(e.message.split("\n")[0], 160)}). If it isn't there: run "playwright install chromium" of the project's own Playwright`;
    return walks.map(() => ({ missing: true, why: said }));
  }
  const out = [];
  const one = async (i) => {
    const walk = walks[i];
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(state ? { storageState: state } : {}) });
    const thrown = [], at = {};
    const open = async () => { at.page = await context.newPage(); };
    context.on("page", (page) => {
      at.page = page;
      page.on("pageerror", (e) => thrown.push(brief(e.message, 160)));
      // "Delete this?": the walk pressed the button, so it means yes.
      page.on("dialog", (d) => d.accept().catch(() => {}));
    });
    try {
      await open();
      if (signIn) {
        try { await signIn(at.page, { app }); } catch (e) { throw new Empty(`project.mjs: signIn() failed: ${why(e)}`); }
        await open();
      }
      const took = await pressWalk(at, walk, { app, wait });
      // The words may have come by themselves, on a page still loading. Then they come again without the last press, however
      // soon they came the first time. A word made up for this run can't. Words this run saved stand there from the start
      // now, which says nothing either way.
      const last = walk.steps.at(-1);
      if (last.verb === "see" && !last.name.includes("{new}") && walk.steps.some((x) => ACTS.includes(x.verb))) {
        await open();
        if (await pressWalk(at, walk, { app, wait, skipLast: took + 1000 }).then(() => true, () => false)) throw new Empty(`"${last.name}" also comes without ${walk.steps.findLast((x) => ACTS.includes(x.verb)).say}, so seeing it proves nothing. End on words only the result shows, or type {new} in a value you save`);
      }
      out[i] = { ok: true };
    } catch (e) {
      if (e instanceof Empty) { out[i] = { missing: true, why: e.message }; return; }
      const shot = join(shots, `${walk.id}.png`);
      mkdirSync(dirname(shot), { recursive: true });
      writeFileSync(join(dirname(shots), ".gitignore"), "*\n");
      const saved = await at.page.screenshot({ path: shot, animations: "disabled", timeout: 5000 }).then(() => true, () => false);
      out[i] = { ok: false, why: `${e instanceof Stop ? e.message : why(e)}${thrown.length ? `. The page threw: ${thrown[0]}` : ""}`, shot: saved ? shot : "" };
    } finally {
      await context.close().catch(() => {});
    }
  };
  try {
    for (const i of walks.keys()) await one(i);
  } finally {
    await browser.close();
  }
  return out;
}
