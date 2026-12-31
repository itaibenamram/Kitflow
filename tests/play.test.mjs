// Playing a story (K20): links by the words on a control, the path a coding agent gets, arrangements the owner picks
// from, and the player on the story's own page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { WEB_KIT_FILES, root, webAssets } from "./plugin-paths.mjs";
import { copyRelay } from "./relay.mjs";

const { linkPage, pathLine, pathOf, playProblems, PLAY_CSS } = await import(join(webAssets, "play.mjs"));
const { reviewedAs } = await import(join(webAssets, "validate.mjs"));
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { /* skipped below */ }
const skip = !chromium && "playwright is not installed";

const frame = (body, says = "") => `<div class="frame phone"${says}>${body}</div>`;
const step = (attrs, frames, title = "A step") => `<section class="step"${attrs}>${frames}<div class="cap"><h3>${title}</h3></div></section>`;
const page = (...steps) => steps.join("\n");
const list = frame('<h1>Rooms</h1><table><tr><td>Planning</td><td>3 new</td></tr></table><span class="ib" title="Settings"></span><span class="btn">Start</span>');
const room = frame('<h1>Planning room</h1><span class="btn">Back</span><span class="btn">Export</span>');
const sheet = frame('<h2>Export this room</h2><span class="btn">Cancel</span>');

test("a control is linked by the words on it, its title, or the row they stand in (K20.6)", () => {
  const html = linkPage(page(step(' data-go="Planning: 2; settings: 3; Start: 2"', list), step("", room), step("", sheet)));
  assert.match(html, /<tr data-play-to="2">/, "the whole row, not the word");
  assert.match(html, /<span data-play-to="3" class="ib" title="Settings">/);
  assert.match(html, /<span data-play-to="2" class="btn">Start/);
  const plain = page(step("", list), step("", room));
  assert.equal(linkPage(plain), plain, "a page without links is left as it is");
});

test("a link has to be on every device its screen is drawn for, by the words that device uses (K20.6)", () => {
  const desktop = (inner) => `<div class="frame desktop">${inner}</div>`;
  const both = (go, small) => page(step(` data-go="${go}"`, desktop(list.slice(25, -6)) + frame(small)), step("", desktop("<h1>Planning room</h1>") + room));
  assert.match(playProblems(both("Planning: 2", '<span class="btn">Rooms</span>')).errors.join(), /step 1: on phone, nothing leads to step 2 \("Planning" on the others\)/);
  assert.deepEqual(playProblems(both("Planning: 2; Rooms: 2", '<span class="btn">Rooms</span>')).errors, []);
});

test("a link to missing words or a missing step, and a screen nothing leads to, fail a story still open (K20.7)", () => {
  const bad = playProblems(page(step(' data-go="Planing: 2; Start: 9; Settings"', list), step("", room)));
  assert.match(bad.errors.join("\n"), /nothing on the screen says "Planing"; closest: "Planning 3 new"|closest: .*Planning/);
  assert.match(bad.errors.join("\n"), /"Start" leads to step 9, which doesn't exist; the story has 2/);
  assert.match(bad.errors.join("\n"), /"Settings" needs where it leads/);
  const lost = [step(' data-go="Planning: 2"', list), step("", room), step("", sheet)];
  assert.match(playProblems(page(...lost)).errors.join(), /step 3: no press leads to it/);
  assert.deepEqual(playProblems(page(...lost), { settled: true }).errors, [], "a story approved before links isn't held to them");
  lost[2] = step(' data-apart="the sheet, for a room with no messages"', sheet);
  assert.deepEqual(playProblems(page(...lost)).errors, []);
  lost[2] = step(' data-apart="n/a"', sheet);
  assert.match(playProblems(page(...lost)).errors.join(), /data-apart needs why/);
  const none = playProblems(page(step("", list), step("", room)));
  assert.deepEqual(none.errors, [], "an older story without links only gets a note");
  assert.equal(none.warnings.length, 2);
});

test("the path goes through every screen, Back returns where it came from, and it reads as a test's steps (K20.8)", () => {
  const html = page(step(' data-go="Planning: 2; Settings: 4"', list), step(' data-go="Export: 3; Back: back"', room), step(' data-go="Cancel: back"', sheet), step(' data-then="1: saved"', frame("<h1>Your settings</h1>")));
  const path = pathOf(html);
  assert.deepEqual(path.map((m) => [m.step, m.do, m.name, m.to]), [[1, "press", "Planning", 2], [2, "press", "Export", 3], [3, "press", "Cancel", 2], [2, "press", "Back", 1], [1, "press", "Settings", 4]]);
  assert.match(pathLine(path), /^press "Planning" > see "Planning room" > press "Export" > see "Export this room" > press "Cancel"/);
  assert.deepEqual(pathOf(page(step("", list), step("", room))), []);
});

test("arrangements: a question, whole on each device, three at most, and one once approved (K20.3, K20.5)", () => {
  const two = (attrs = ' data-answers="What waits for me?"') => page(step(attrs, frame("<h1>One</h1>", ' data-arrangement="Newest first"') + frame("<h1>Two</h1>", ' data-arrangement="Mine first"')));
  assert.deepEqual(playProblems(two()).errors, []);
  assert.match(playProblems(two("")).errors.join(), /need the question they are judged by/);
  assert.match(playProblems(two(), { settled: true }).errors.join(), /still draws 2 arrangements/);
  const uneven = two().replace("</section>", "").replace('<div class="cap">', `<div class="frame desktop" data-arrangement="Mine first">x</div><div class="cap">`) + "</section>";
  assert.match(playProblems(uneven).errors.join(), /"Newest first" isn't drawn on desktop/);
  const back = page(step(' data-answers="What waits for me?"', frame("a", ' data-arrangement="By date" data-sent-back="the date leads"')));
  assert.match(playProblems(back).errors.join(), /every arrangement was sent back/);
});

test("saying how a story plays doesn't make its design review out of date", () => {
  assert.equal(reviewedAs(page(step(' data-go="Start: 2" data-answers="What waits?"', list), step("", room))), reviewedAs(page(step("", list), step("", room))));
});

test("the kit's own player looks like the one the build puts on a page", () => {
  const css = readFileSync(join(root, "kit/kit.css"), "utf8");
  const drawn = PLAY_CSS.slice(0, PLAY_CSS.indexOf(".sp-arr{"));
  assert.ok(css.includes(drawn), "kit/kit.css holds play.mjs PLAY_CSS, copied");
});

function relay(t, change = (s) => s) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-play-"));
  t.after(() => rmSync(dir, { recursive: true }));
  copyRelay(dir);
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  const file = join(dir, "src/flow-hand-off.html");
  writeFileSync(file, change(readFileSync(file, "utf8")));
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  return { dir, ok: run.status === 0, out: run.stdout + run.stderr };
}
const FIRST = '<kit-screen use="room@2" height-desktop="520">';
const inTwo = (html) => {
  const from = html.indexOf(FIRST), to = html.indexOf("</kit-screen>", from) + 13;
  const one = html.slice(from, to);
  const as = (name, more = "") => one.replace(FIRST, FIRST.replace(">", ` arrangement="${name}"${more}>`));
  // Its pieces are named once; the others place them again.
  const again = (x) => x.replace(/<kit-piece name="(\w+)">[\s\S]*?<\/kit-piece>/g, '<kit-piece use="$1"></kit-piece>');
  return html.slice(0, from) + as("The message first") + again(as("The room first")).replace('slot="messages">', 'slot="messages"><p class="sm">To billing</p>') + again(as("As a table", ' sent-back="The eye lands on the columns."')).replace('slot="messages">', 'slot="messages"><p class="sm">Table</p>') + html.slice(to);
};

test("the story's page and ask play give a coding agent the path and the question (K20.8)", (t) => {
  const { dir, ok, out } = relay(t);
  assert.ok(ok, out);
  const md = readFileSync(join(dir, "stories/hand-off.md"), "utf8");
  assert.match(md, /Answers at first sight: What exactly will billing receive\?/);
  assert.match(md, /## Path\n[\s\S]*- press "Edit" > see "Goal" > press "Send to billing" > see /);
  const ask = (...a) => spawnSync(process.execPath, [join(dir, "ask.mjs"), "play", ...a], { encoding: "utf8" });
  assert.match(ask("hand-off").stdout, /^press "Edit"/);
  assert.match(ask("hand-off", "edit").stdout, /^Step 2: Edit before anything moves/);
  assert.match(ask("hand-off", "Not now").stdout, /On step 1, "Not now" is there and leads nowhere/);
  assert.equal(ask("hand-off", "Export").status, 1);
});

test("a story can't be approved while a screen is still drawn in two ways (K20.5)", (t) => {
  const { dir, ok, out } = relay(t, inTwo);
  assert.ok(ok, out);
  assert.match(readFileSync(join(dir, "flow-hand-off.html"), "utf8"), /Step 1 is drawn in 2 ways: The message first, or The room first\. Play the story and keep one/);
  const brief = join(dir, "stories/hand-off.brief.md");
  writeFileSync(brief, readFileSync(brief, "utf8").replace("status: for approval", "status: approved"));
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /step 1 still draws 3 arrangements/);
});

test("the owner plays from Needs you, keeps an arrangement, points at what feels wrong and takes the answer along (K20.1, K20.2, K20.3, K20.4, K20.5, K20.9)", { skip }, async (t) => {
  const { dir, ok, out } = relay(t, inTwo);
  assert.ok(ok, out);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: [] });
  const tab = await context.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(pathToFileURL(join(dir, "index.html")).href);
  await tab.click(".sb-need[href='#flow-hand-off'] [data-play]");
  const f = tab.frameLocator("#sb-frame");
  await f.locator(".pl .q", { hasText: "What exactly will billing receive?" }).waitFor();
  assert.deepEqual(await f.locator(".pl-ways > .pl-way").allInnerTexts(), ["The message first", "The room first"]);
  assert.match(await f.locator(".pl-side details").first().textContent(), /1 sent back before you saw it.*The eye lands on the columns/);
  await f.locator(".pl-way", { hasText: "The room first" }).click();
  await f.locator(".pl-stage p.sm", { hasText: "To billing" }).waitFor();
  await f.locator("[data-do=keep]").click();
  await f.locator("[data-do=point]").click();
  await f.locator(".pl-stage .hcard .g").click();
  await f.locator(".pl-side textarea").fill("too small");
  await f.locator("[data-do=add]").click();
  // A press on what leads nowhere says so and stays; a linked one goes on; Back returns.
  await f.locator(".pl-stage .btn", { hasText: "Not now" }).click();
  await f.locator(".pl-say", { hasText: "“Not now” leads nowhere" }).waitFor();
  await f.locator(".pl-stage .btn", { hasText: "Edit" }).click();
  await f.locator(".pl-stage .sheet").waitFor();
  await f.locator(".pl-stage .sheet .btn", { hasText: "Cancel" }).click();
  assert.equal(await f.locator(".pl-walk [aria-current] button").innerText(), "The handoff card");
  await f.locator(".pl-stage .btn", { hasText: "Send to billing" }).click();
  await f.locator(".pl-tip .go", { hasText: "billing delivers the work" }).click();
  await f.locator("[data-do=yes]").click();
  await f.locator("[data-do=copy]").click();
  const text = await f.locator(".pl-side").evaluate(async (side) => { const a = side.querySelector("textarea[readonly]"); return a ? a.value : navigator.clipboard.readText().catch(() => ""); });
  if (text) assert.match(text, /keep the arrangement "The room first"[\s\S]*Export invoices to CSV[^\n]*too small[\s\S]*I approve this story/);
  assert.match(await f.locator(".pl-notes").innerText(), /keep “The room first”[\s\S]*too small[\s\S]*I approve/);
  await tab.keyboard.press("Escape");
  await f.locator(".pl").waitFor({ state: "hidden" });
  assert.equal(await f.locator(".step .frame:visible").count(), 4, "the page shows one arrangement of each step");
  assert.deepEqual(errors, []);
});

test("on a phone the screen fills the width and the choices wait under it (K20.1)", { skip }, async (t) => {
  const { dir } = relay(t, inTwo);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await tab.goto(`${pathToFileURL(join(dir, "flow-hand-off.html")).href}#play`);
  await tab.locator(".pl-stage .frame").waitFor();
  assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const pull = tab.locator(".pl-pull");
  assert.match(await pull.innerText(), /2 ways to see this/);
  await pull.click();
  await tab.locator(".pl-way", { hasText: "The room first" }).click();
  for (const b of await tab.locator(".pl button:visible").all()) { const box = await b.boundingBox(); assert.ok(box.height >= 44 || /That's the wrong|Remove/.test(await b.innerText()), `${await b.innerText()} is ${box.height}px`); }
});

test("the picture reviewer gets only pictures and the question, and may only show or send back (K20.9)", () => {
  const agent = readFileSync(join(webAssets, "../agents/picture-reviewer.md"), "utf8");
  assert.match(agent, /paths of one or more pictures and \*\*one question\*\*\. Open only those pictures/);
  assert.match(agent, /SHOW \| REDRAW/);
  const build = readFileSync(join(webAssets, "../skills/story-build/SKILL.md"), "utf8");
  assert.match(build, /with the pictures' paths and the question, \*\*and nothing else\*\*/);
});

test("an approved story still plays, and asks for no approval (K20.5)", { skip }, async (t) => {
  const { dir } = relay(t);
  const brief = join(dir, "stories/hand-off.brief.md");
  writeFileSync(brief, readFileSync(brief, "utf8").replace(/^status: .*$/m, "status: approved"));
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage();
  await tab.goto(pathToFileURL(join(dir, "flow-hand-off.html")).href);
  await tab.click(".pl-open");
  await tab.locator(".pl-walk button").last().click();
  await tab.locator(".pl-side", { hasText: "That was the last screen" }).waitFor();
  assert.equal(await tab.locator("[data-do=yes]").count(), 0);
});

test("Play walks the path by itself: it lights up a control, presses it, lists it, and stops where the owner chooses or presses (K20.10)", { skip }, async (t) => {
  const { dir, ok, out } = relay(t);
  assert.ok(ok, out);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await tab.goto(pathToFileURL(join(dir, "flow-hand-off.html")).href);
  await tab.click(".pl-open");
  assert.match(await tab.locator(".pl-tip").innerText(), /Press Edit/, "a card says what to press");
  await tab.locator(".pl-press").waitFor();
  assert.match(await tab.locator(".pl-press").innerText(), /Edit/);
  await tab.locator(".pl-stage .sheet").waitFor();
  assert.match(await tab.locator(".pl-walk").innerText(), /The handoff card\s+“Edit”|Pressed “Edit”/);
  // The owner takes over, and it waits for them.
  await tab.click(".pl-auto");
  assert.equal(await tab.locator(".pl-auto").innerText(), "Watch");
  const at = await tab.locator(".pl-now").innerText();
  await tab.waitForTimeout(6500);
  assert.equal(await tab.locator(".pl-now").innerText(), at);
});

test("the walk stops at a screen drawn in two ways, and doesn't start for who asked for less motion (K20.10)", { skip }, async (t) => {
  const { dir, ok, out } = relay(t, inTwo);
  assert.ok(ok, out);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [file, reducedMotion] of [[dir, "no-preference"], [dir, "reduce"]]) {
    const tab = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion });
    await tab.goto(pathToFileURL(join(file, "flow-hand-off.html")).href);
    await tab.click(".pl-open");
    assert.equal(await tab.locator(".pl-auto").innerText(), "Watch");
    assert.equal(await tab.locator(".pl-tip").count(), 0, "nothing covers the screen being judged");
  }
});

test("a second way says only what differs (like), and one sent back leaves its drawing and stays as a small picture (K20.13)", { skip }, async (t) => {
  const first = (html) => { const from = html.indexOf(FIRST), to = html.indexOf("</kit-screen>", from) + 13; return [from, to]; };
  const short = (html) => {
    const [from, to] = first(html);
    return html.slice(0, from) + html.slice(from, to).replace(FIRST, FIRST.replace(">", ' arrangement="The message first">')) + '<kit-screen like="The message first" arrangement="The room first"><kit-fill slot="messages"><p class="sm">To billing <kit-part use="btn">Edit</kit-part><kit-part use="btn">Send to billing</kit-part></p></kit-fill></kit-screen>' + '<kit-screen like="The message first" arrangement="As a table"><kit-fill slot="messages"><p class="sm">Table <kit-part use="btn">Edit</kit-part><kit-part use="btn">Send to billing</kit-part></p></kit-fill></kit-screen>' + html.slice(to);
  };
  const { dir, ok, out } = relay(t, short);
  assert.ok(ok, out);
  const page = readFileSync(join(dir, "flow-hand-off.html"), "utf8");
  const frames = page.match(/<div [^>]*data-arrangement="The room first"[^>]*>/g);
  assert.equal(frames.length, page.match(/<div [^>]*data-arrangement="The message first"[^>]*>/g).length, "on the same devices");
  assert.match(frames[0], /data-screen="room@2"/);
  const src = join(dir, "src/flow-hand-off.html"), before = readFileSync(src, "utf8").length;
  const back = (...a) => spawnSync(process.execPath, [join(webAssets, "shots.mjs"), dir, "hand-off", "--sent-back", ...a], { encoding: "utf8" });
  const run = back("As a table", 'The eye lands on the "columns".');
  assert.equal(run.status, 0, run.stderr);
  const after = readFileSync(src, "utf8");
  assert.ok(after.length < before && !after.includes("Table <kit-part"));
  assert.match(after, /arrangement="As a table" sent-back="The eye lands on the &quot;columns&quot;\." picture="hand-off-as-a-table-(phone|desktop)\.jpg"/);
  const again = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(readFileSync(join(dir, "flow-hand-off.html"), "utf8"), /data-picture[^>]*><img src="data:image\/jpeg;base64,/);
  // The one the others are made from keeps its drawing.
  assert.match(back("The message first", "Too much text.").stdout, /its drawing stays, because another arrangement is made from it/);
  assert.equal(spawnSync(process.execPath, [join(dir, "build.mjs")]).status, 0);
  assert.match(back("Nothing", "x").stderr, /no arrangement "Nothing"/);
  writeFileSync(src, readFileSync(src, "utf8").replace('like="The message first" arrangement="The room', 'like="The massage first" arrangement="The room'));
  assert.match(spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" }).stdout, /no arrangement of that name is drawn before it/);
});
