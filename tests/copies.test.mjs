// Markup typed again, and a list drawn again without what it showed: what the build stops, what it lets through, and
// what it says to do instead. The bakery is made up; its last step is the shape of a mistake a real build once passed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copiesIn, lostIn } from "../core/assets/copies.mjs";
import { expandScreens } from "../core/assets/screens.mjs";
import { build, relayKit } from "./made-up-kit.mjs";

const ORDERS = [["Rye loaves", "Noor"], ["Wedding cake", "Tomas"], ["Office breakfast", "Ines"], ["Seeded rolls", "Noor"], ["Birthday tart", "Tomas"]];
const order = ([what, who], i) => `<div class="ord"><b>${what}</b><span class="who">${who}</span><div class="stages"><i class="st done"></i><i class="st done"></i><i class="st now"></i><i class="st"></i></div><time class="took">${i * 7 + 12}m</time><span class="fixes">${i}</span></div>`;
const LIST = `<div class="ords"><b>Orders</b><span>Bakers and stages</span>${ORDERS.map(order).join("")}</div>`;
// Thirty orders, the first five the same ones, with no stages, time or fixes.
const REDRAWN = `<div class="ords"><b>Orders</b>${[...ORDERS, ...Array.from({ length: 25 }, (_, i) => [`Tray ${i}`, "Ines"])].map(([what, who]) => `<div class="plain"><b>${what}</b><span>${who}</span><strong>Baking</strong><span>Needs oven</span></div>`).join("")}</div>`;
const screen = (id, desktop, phone, more = {}) => { const [name, v] = id.split("@"); return [id, { id, name, version: Number(v), file: `${name}.v${v}.html`, title: name, source: `${desktop}${phone ?? ""}`, frames: { desktop: { html: desktop, ...more }, ...(phone ? { phone: { html: phone, ...more } } : {}) } }]; };
const frame = (body, d = "desktop") => `<div class="frame ${d}"><div class="side"><kit-slot name="menu"><p>Menu</p></kit-slot></div>${body}</div>`;
const BOARD = new Map([screen("board@1", frame(`<kit-piece name="orders"><kit-slot name="rows">${LIST}</kit-slot></kit-piece><kit-slot name="over"></kit-slot>`))]);
const step = (body, attrs = "") => `<section class="step"${attrs}>${body}<div class="cap"><span class="num">1</span><div><h3>T</h3><p>Says.</p></div></div></section>`;
const use = (fills, id = "board@1") => `<kit-screen use="${id}">${fills}</kit-screen>`;
const fill = (slot, html, more = "") => `<kit-fill slot="${slot}"${more}>${html}</kit-fill>`;
const story = (file, ...steps) => ({ file, source: steps.join("\n"), open: true });
const say = (from) => copiesIn({ screens: BOARD, skip: ["side"], ...from }).map((x) => `${x.file} ${x.message}`);

test("a list drawn again without its stages stops the build, though every order is still there", () => {
  const { lost, errors } = expandScreens(step(use("")) + step(use(fill("rows", REDRAWN))), BOARD);
  assert.deepEqual(errors, []);
  assert.equal(lost.length, 1);
  assert.match(lost[0].message, /^step 2: the fill for "rows" draws again what board@1 shows there, without its "st", "ord", "who", "stages", "took", "fixes"; .*add="after".*data-by-hand="rows: …"/);
});

test("the right ways to grow that list pass: more orders after it, or a reason the owner reads in the caption", () => {
  const more = Array.from({ length: 25 }, (_, i) => order([`Tray ${i}`, "Ines"], i)).join("");
  assert.deepEqual(expandScreens(step(use(fill("rows", more, ' add="after"'))), BOARD).lost, []);
  assert.deepEqual(expandScreens(step(use(fill("rows", LIST.replace("</div></div>", `</div>${more}</div>`)))), BOARD).lost, []);
  const why = expandScreens(step(use(fill("rows", REDRAWN)), ' data-by-hand="rows: the printed sheet has no room for stages"'), BOARD);
  assert.deepEqual(why.lost, []);
  assert.match(why.html, /Drawn by hand: rows, the printed sheet has no room for stages/);
  assert.equal(expandScreens(step(use(fill("rows", REDRAWN)), ' data-by-hand="rows: n/a"'), BOARD).lost.length, 1, "n/a is not a reason");
});

test("a fill that shows something else is no loss, and neither is one state or what the screen's next version dropped", () => {
  assert.deepEqual(lostIn(LIST, '<div class="ords"><h3>Settings</h3><p>Opening hours, holidays and who may close the till</p></div>'), []);
  assert.deepEqual(lostIn(LIST, LIST.replace(/ now"/g, '"').replace(' done"', '"')), [], "a class that is still somewhere is there");
  assert.deepEqual(lostIn("<p class=\"a\">One</p><p class=\"a\">Two</p><p class=\"a\">Three</p>", "<p>One Two Three</p>"), [], "too few words to tell");
  const next = new Map([...BOARD, screen("board@2", frame(REDRAWN))]);
  assert.deepEqual(expandScreens(step(use(fill("rows", REDRAWN))), next).lost, []);
});

test("markup typed again in another step, on the other device or from the screen itself is named, with the line that places it", () => {
  const dialog = `<div class="sheet"><h3>Take an order</h3>${ORDERS.map(([w]) => `<div class="field"><label>${w}</label><span class="input">None</span><span class="hint">Trays of ${w}</span></div>`).join("")}</div>`;
  const twice = say({ pages: [story("flow-bake.html", step(use(fill("over", dialog))), step(use("")), step(use(fill("over", dialog))), step(use(fill("over", dialog.replace("Take an order", "Change an order")))))] });
  assert.equal(twice.length, 1, twice.join("\n"));
  assert.match(twice[0], /^src\/flow-bake\.html steps 3, 4: "sheet" \(Take an order.*typed again from step 1.*<kit-piece name="sheet">.*<kit-piece use="sheet">.*data-by-hand="copy: …"/);
  const both = say({ pages: [story("flow-bake.html", step(use(fill("over", dialog, ' frame="desktop"') + fill("over", dialog, ' frame="phone"'))))] });
  assert.match(both.join(), /typed again from the fill before it.*without frame=/);
  const own = say({ pages: [story("flow-bake.html", step(use(fill("rows", LIST.replace("Birthday tart", "Lemon tart")))))] });
  assert.match(own.join(), /typed again from board\.v1\.html, the desktop frame, \d+ of its \d+ elements the same; fill only the part that changes, or place it with <kit-piece use="orders">/);
  // Placed by name, nothing is left to say.
  assert.deepEqual(say({ pages: [story("flow-bake.html", step(use(fill("over", `<kit-piece name="ask">${dialog}</kit-piece>`))), step(use(fill("over", '<kit-piece use="ask"></kit-piece>'))))] }), []);
  assert.deepEqual(say({ pages: [story("flow-bake.html", step(use(fill("over", dialog))), step(use(fill("over", dialog)), ' data-by-hand="copy: the old dialog next to the new one"'))] }), []);
});

test("a new app screen that copies an older one is named, on the screen's file; a new version, an approved screen and the menu are not", () => {
  const day = screen("day@1", frame(`<h2>Today</h2>${LIST}`));
  const pages = [story("flow-day.html", step(use("", "day@1")))];
  const found = say({ pages, screens: new Map([...BOARD, day]), lock: { "board@1": {} } });
  assert.match(found.join(), /^src\/screens\/day\.v1\.html the desktop frame: "orders".*typed again from board\.v1\.html, the desktop frame.*<kit-part name="orders">/);
  assert.deepEqual(say({ pages, screens: new Map([...BOARD, day]), lock: { "board@1": {}, "day@1": {} } }), []);
  assert.deepEqual(say({ pages: [story("flow-day.html", step(use("", "board@2")))], screens: new Map([...BOARD, screen("board@2", frame(LIST))]), lock: { "board@1": {} } }), []);
  assert.deepEqual(say({ pages, screens: new Map([...BOARD, day]).set("day@1", screen("day@1", frame(LIST), undefined, { byHand: "copy: the counter's own printout" })[1]), lock: { "board@1": {} } }), []);
  const menu = `<nav class="menu">${ORDERS.map(([w]) => `<a class="nav"><b>${w}</b><span>${w}</span><em>1</em></a>`).join("")}</nav>`;
  assert.deepEqual(say({ pages: [story("flow-a.html", step(use(fill("menu", menu))), step(use(fill("menu", menu))))] }), [], "every story draws the menu with its own page open");
  assert.match(say({ pages: [story("flow-a.html", step(use("") + frame(LIST, "phone")), step(frame(LIST, "phone")))], skip: ["frame"] }).join(), /./, "a layout class around the whole page is no menu");
});

test("one row, words that differ and an approved story are left alone", () => {
  assert.deepEqual(say({ pages: [story("flow-a.html", step(use(fill("over", order(ORDERS[0], 0)))), step(use(fill("over", order(ORDERS[0], 0)))))] }), []);
  const form = (words) => `<div class="sheet">${words.map((w) => `<div class="field"><label>${w}</label><span class="input">${w} one</span><span class="hint">About ${w}</span></div>`).join("")}</div>`;
  assert.deepEqual(say({ pages: [story("flow-a.html", step(use(fill("over", form(["Name", "Street", "City", "Phone", "Email"])))), step(use(fill("over", form(["Flour", "Yeast", "Salt", "Water", "Butter"])))))] }), [], "the same kit parts with other words are not a copy");
  assert.deepEqual(copiesIn({ screens: BOARD, pages: [{ ...story("flow-a.html", step(use(fill("rows", LIST)))), open: false }] }), []);
});

test("in a real build a copy is an error while the story waits, and nothing once it is approved", (t) => {
  const dir = relayKit();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(build(dir).status, 0, build(dir).out);
  const file = join(dir, "src/flow-local-api.html");
  const was = readFileSync(file, "utf8");
  const over = was.match(/<kit-fill slot="over">[\s\S]*?<\/kit-fill>/)[0]; // the New API key sheet of step 2
  writeFileSync(file, was.replace(/(<section class="step" data-apart[\s\S]*?)<kit-fill slot="over">[\s\S]*?<\/kit-fill>/, (_, before) => before + over));
  const bad = build(dir);
  assert.equal(bad.status, 1);
  assert.match(bad.out, /ERROR src\/flow-local-api\.html: step 4: "scrim" .*typed again from step 2/);
  const brief = join(dir, "stories/local-api.brief.md");
  writeFileSync(brief, readFileSync(brief, "utf8").replace(/^status: .*$/m, "status: approved"));
  assert.doesNotMatch(build(dir).out, /typed again/);
});
