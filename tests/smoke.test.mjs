// The storybook in a real browser: the Relay example at 1280×800 and on a 390×844 phone (story K1).
// Needs Playwright; where it isn't installed, these are skipped rather than failed.
import { build as buildKit, madeUpKit } from "./made-up-kit.mjs";
import { run, shop } from "./made-up-shop.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}
const skip = !chromium && "playwright is not installed";

function relay(prepare) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-smoke-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  prepare?.(dir);
  const r = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return dir;
}

async function open(viewport, fn, prepare) {
  const dir = relay(prepare);
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (e) => errors.push(e.message));
    const url = pathToFileURL(join(dir, "index.html")).href;
    await page.goto(`${url}#home`);
    await fn(page, url, dir);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true });
  }
}

// Pages on file:// are cross-origin to the storybook, so read the frame through Playwright, by its URL.
async function frameOf(page, part = "?sb") {
  for (let i = 0; i < 100; i++) {
    const frame = page.frames().find((f) => f !== page.mainFrame() && f.url().includes(part));
    if (frame) {
      await frame.waitForLoadState("load");
      return frame;
    }
    await page.waitForTimeout(50);
  }
  throw new Error(`no frame with ${part}; frames: ${page.frames().map((f) => f.url()).join(", ")}`);
}

test("desktop: [ folds the sidebar to a rail and the choice is remembered (K1.4)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page) => {
    assert.equal(await page.isVisible("nav.sb-rail"), false);
    await page.keyboard.press("[");
    // The column slides to 56px while the sidebar fades out and the rail fades in.
    const mid = await page.$eval(".sb-navcol", (c) => [getComputedStyle(document.querySelector(".sb-app")).transitionProperty, c.getBoundingClientRect().width]);
    assert.equal(mid[0], "grid-template-columns");
    assert.ok(mid[1] > 56, `the fold is animated, not a snap (${mid[1]}px right after the key)`);
    await page.waitForSelector("nav.sb-side", { state: "hidden" });
    await page.waitForSelector("nav.sb-rail", { state: "visible" });
    await page.waitForFunction(() => document.querySelector(".sb-navcol").getBoundingClientRect().width === 56);
    assert.equal(await page.getAttribute('nav.sb-rail a[data-route="flow-local-api"]', "title"), "Read room status from scripts with a personal API key · for approval");
    await page.reload();
    assert.equal(await page.isVisible("nav.sb-rail"), true, "still folded after a reload");
    await page.click("#sb-fold");
    await page.waitForSelector("nav.sb-side", { state: "visible" });
    await page.waitForFunction(() => document.querySelector(".sb-navcol").getBoundingClientRect().width === 248);
  }));

test("desktop: / and Ctrl+K open one search, and Enter on a check opens its story at that step (K1.5)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page) => {
    await page.keyboard.press("/");
    assert.equal(await page.isVisible("#sb-pal"), true);
    await page.keyboard.type("L6.3");
    assert.match(await page.textContent("#sb-hits"), /Checks[\s\S]*L6\.3[\s\S]*Read room status from scripts with a personal API key · step 3[\s\S]*the secret is shown once/);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#flow-local-api");
    assert.equal(await page.isVisible("#sb-pal"), false);
    await frameOf(page, "flow-local-api.html?sb&scheme=light%20dark#check-L6.3");
    await page.keyboard.press("Control+k");
    assert.equal(await page.isVisible("#sb-pal"), true);
    await page.keyboard.type("worker");
    assert.match(await page.textContent("#sb-hits .sb-hit.hi"), /Hand off from planning to a worker room/);
    await page.keyboard.press("Escape");
    assert.equal(await page.isVisible("#sb-pal"), false);
    // From inside a page, / reaches the storybook's search.
    const frame = await frameOf(page);
    await frame.focus("body");
    await page.keyboard.press("/");
    await page.waitForSelector("#sb-pal:not([hidden])");
  }));

test("desktop: the kit and a story fill the height under one bar, with the storybook's theme (K1.6, K1.7, K1.8)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    await page.goto(`${url}#kit`);
    let frame = await frameOf(page, "kit.html?sb");
    const fill = () => page.evaluate(() => ({ frame: document.getElementById("sb-frame").getBoundingClientRect(), win: innerHeight }));
    let f = await fill();
    assert.ok(Math.abs(f.frame.bottom - f.win) <= 1 && f.frame.height > 700, `kit frame fills the height: ${JSON.stringify(f)}`);
    assert.equal(await frame.isVisible(".kit-bar"), false, "the kit's own bar is hidden inside the storybook");
    assert.equal(await page.locator(".sb-ksecs .sb-srow:visible").count(), 9, "its section links are in the sidebar");
    await page.click('.sb-top [data-scheme="dark"]');
    await frame.waitForFunction(() => document.documentElement.style.colorScheme === "dark");
    await page.goto(`${url}#flow-local-api`);
    frame = await frameOf(page, "flow-local-api.html?sb");
    f = await fill();
    assert.ok(Math.abs(f.frame.bottom - f.win) <= 1 && f.frame.height > 650, `story frame fills the height under the facts line: ${JSON.stringify(f)}`);
    assert.equal(await frame.isVisible(".kit-bar"), false);
    assert.equal(await page.textContent("#sb-title"), "Read room status from scripts with a personal API key");
    assert.equal(await page.textContent("#sb-crumb"), "Relay from your own scripts ›");
    assert.equal(await page.getAttribute("#sb-prev", "title"), "Previous: Hand off from planning to a worker room");
    assert.equal(await page.isVisible("#sb-width"), true, "the width toggle moved into the storybook's bar");
    // Opened alone, a page keeps its own bar.
    await page.goto(pathToFileURL(join(dirname(fileURLToPath(url)), "flow-local-api.html")).href);
    assert.equal(await page.isVisible(".kit-bar"), true);
  }));

test("desktop: filters narrow home, epics fold and stay folded, and checks columns never wrap (K1.2, K1.3, K1.9)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page) => {
    const visible = () => page.$$eval(".sb-sline", (ls) => ls.filter((l) => !l.hidden).map((l) => l.getAttribute("href")));
    assert.deepEqual(await visible(), ["#flow-hand-off", "#flow-local-api"]);
    await page.click('[data-f="preset"][data-v="blueprint"]');
    assert.deepEqual(await visible(), ["#flow-local-api"]);
    assert.equal(await page.isVisible('.sb-chapter[data-epic="2"]'), false, "an epic with nothing left hides");
    await page.click('[data-f="preset"][data-v="blueprint"]');
    await page.click('.sb-chapter[data-epic="5"] .sb-fh');
    assert.equal(await page.isVisible('.sb-chapter[data-epic="5"] .sb-sline'), false);
    assert.equal(await page.isVisible('.sb-chapter[data-epic="5"] .sb-count'), true, "a folded epic keeps its count");
    await page.reload();
    assert.equal(await page.isVisible('.sb-chapter[data-epic="5"] .sb-sline'), false, "still folded after a reload");
    await page.goto(page.url().replace(/#.*$/, "#checks"));
    const cols = await page.$$eval('[data-by="story"] td.fit', (tds) => tds.map((td) => ({ ws: getComputedStyle(td).whiteSpace, one: td.getBoundingClientRect().height < 2.2 * parseFloat(getComputedStyle(td).lineHeight || "18") + 22 })));
    assert.ok(cols.length > 0 && cols.every((c) => c.ws === "nowrap" && c.one), "ID, status and step never wrap");
    assert.ok(await page.$eval(".sb-body", (b) => b.scrollWidth <= b.clientWidth + 1), "no sideways scroll");
  }));

test("an internal screen link keeps storybook navigation and theme in sync", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    await page.goto(`${url}#kit`);
    const kit = await frameOf(page, "kit.html?sb");
    await page.click('.sb-top [data-scheme="dark"]');
    await kit.click('a[href="screen-overview.html"]');
    await page.waitForFunction(() => location.hash === "#screen-overview");
    const screen = await frameOf(page, "screen-overview.html?sb&scheme=dark");
    assert.equal(await screen.isVisible(".kit-bar"), false);
    assert.equal(await page.textContent("#sb-title"), "Standalone overview");
    assert.equal(await page.getAttribute("#sb-title", "title"), "Standalone overview");
    assert.equal(await page.isVisible('nav.sb-side a[data-route="screen-overview"].on'), true);
    await page.click('.sb-top [data-scheme="light"]');
    await screen.waitForFunction(() => document.documentElement.style.colorScheme === "light");
  }, (dir) => {
    const kit = join(dir, "src", "kit.html");
    writeFileSync(kit, readFileSync(kit, "utf8").replace("</body>", '<a href="screen-overview.html">Open overview</a>\n</body>'));
    writeFileSync(join(dir, "src", "screen-overview.html"), `<!doctype html>
<html><head><meta name="kit:type" content="screen"><title>Standalone overview</title>
<style>/*KIT_CSS*/</style></head><body><!--KIT_ICONS-->
<div class="kit-bar">Screen controls</div><div class="frame desktop">Overview</div>
</body></html>`);
  }));

test("phone: the sidebar is a drawer with 44px rows, KPIs are two by two, and tables stack with no sideways scroll (K1.13)", { skip }, () =>
  open({ width: 390, height: 844 }, async (page, url) => {
    assert.equal(await page.isVisible("nav.sb-side"), false);
    assert.equal(await page.$eval(".sb-kpis", (k) => getComputedStyle(k).gridTemplateColumns.split(" ").length), 2);
    await page.click("#sb-menu");
    assert.equal(await page.isVisible("nav.sb-side"), true);
    const heights = await page.$$eval("nav.sb-side .sb-srow", (rows) => rows.filter((r) => r.offsetParent).map((r) => r.getBoundingClientRect().height));
    assert.ok(heights.length && heights.every((h) => h >= 44), `drawer rows are 44px: ${heights}`);
    await page.click(".sb-scrim", { position: { x: 370, y: 400 } });
    assert.equal(await page.isVisible("nav.sb-side"), false, "tapping outside closes the drawer");
    for (const r of ["home", "checks", "decisions"]) {
      await page.goto(`${url}#${r}`);
      const fit = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.querySelector(".sb-body").scrollWidth, clip: document.querySelector(".sb-body").clientWidth }));
      assert.ok(fit.doc <= 390 && fit.body <= fit.clip + 1, `${r} has no sideways scroll: ${JSON.stringify(fit)}`);
    }
    await page.goto(`${url}#checks`);
    assert.equal(await page.$eval('[data-by="story"] tbody tr', (tr) => getComputedStyle(tr).display), "grid", "check rows stack");
  }));

const tagIn = (page, sel) =>
  page.evaluate((sel) => {
    const tags = [...document.querySelectorAll(".sb-kitflow")].filter((e) => e.getBoundingClientRect().width);
    const box = document.querySelector(sel).getBoundingClientRect();
    const t = tags[0]?.getBoundingClientRect();
    const last = [...document.querySelectorAll(`${sel} > *`)].filter((e) => e.getBoundingClientRect().width).pop();
    return { shown: tags.length, text: tags[0]?.textContent, inside: !!t && t.right <= box.right + 1 && t.top >= box.top && t.bottom <= box.bottom + 1, last: last?.className ?? "", doc: document.documentElement.scrollWidth };
  }, sel);

test("the Kitflow version ends the top bar on every view, and on a phone the drawer's foot instead (K3.2)", { skip }, async () => {
  await open({ width: 1280, height: 800 }, async (page, url) => {
    for (const r of ["home", "kit", "checks", "decisions"]) {
      await page.goto(`${url}#${r}`);
      const tag = await tagIn(page, ".sb-top");
      assert.match(tag.text ?? "", /^Kitflow \d+\.\d+\.\d+$/);
      assert.ok(tag.shown === 1 && tag.inside && tag.last === "sb-kitflow", `#${r}: ${JSON.stringify(tag)}`);
    }
  });
  await open({ width: 390, height: 844 }, async (page) => {
    assert.equal((await tagIn(page, ".sb-top")).shown, 0, "the phone's top bar leaves its room to the title");
    await page.click("#sb-menu");
    const tag = await tagIn(page, ".sb-side-foot");
    assert.match(tag.text ?? "", /^Kitflow \d+\.\d+\.\d+$/);
    assert.ok(tag.shown === 1 && tag.inside && tag.last === "sb-kitflow" && tag.doc <= 390, JSON.stringify(tag));
  });
});

const markIn = (page, sel) =>
  page.$eval(`${sel} .sb-kitflow`, (tag) => {
    const img = tag.querySelector("img");
    const m = img.getBoundingClientRect();
    const t = tag.getBoundingClientRect();
    return { loaded: img.complete && img.naturalWidth > 0, w: m.width, h: m.height, first: tag.firstChild === img, centered: Math.abs(m.top + m.height / 2 - (t.top + t.height / 2)) <= 1, tab: document.querySelector('link[rel="icon"]')?.href.startsWith("data:image/svg+xml,") };
  });

test("the Kitflow mark shows at 14px before the version, in the top bar and the phone drawer, and is the tab icon (K4.2)", { skip }, async () => {
  await open({ width: 1280, height: 800 }, async (page) => {
    const mark = await markIn(page, ".sb-top");
    assert.ok(mark.loaded && mark.first && mark.centered && mark.tab && mark.w === 14 && mark.h === 14, JSON.stringify(mark));
  });
  await open({ width: 390, height: 844 }, async (page) => {
    await page.click("#sb-menu");
    const mark = await markIn(page, ".sb-side-foot");
    assert.ok(mark.loaded && mark.first && mark.centered && mark.w === 14 && mark.h === 14, JSON.stringify(mark));
  });
});

test("no page of a kit scrolls sideways on a phone, and a desktop screen pans in its own box", { skip }, async () => {
  const dir = relay();
  const browser = await chromium.launch();
  try {
    const pages = [dir, join(root, "kit"), join(root, "examples/game-inventory/kit"), join(root, "examples/three-inventory/kit")].flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".html")).map((f) => join(d, f)));
    assert.ok(pages.length > 10);
    for (const width of [390, 360]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      for (const file of pages) {
        await page.goto(pathToFileURL(file).href);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= width, `${file} scrolls sideways at ${width}px`);
      }
      await page.goto(pathToFileURL(join(dir, "flow-hand-off.html")).href);
      const pan = await page.locator(".kit-pan").first().evaluate((e) => ({ inside: e.scrollWidth > e.clientWidth, frame: e.firstElementChild.offsetWidth }));
      assert.ok(pan.inside && pan.frame >= 1100, `the desktop screen keeps its layout: ${JSON.stringify(pan)}`);
    }
    const wide = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await wide.goto(pathToFileURL(join(dir, "flow-hand-off.html")).href);
    assert.equal(await wide.locator(".kit-pan").first().evaluate((e) => getComputedStyle(e).display), "contents", "nothing changes on a desktop");
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true });
  }
});

test("every story of this repo's kits opens on its screens at 1280, 390 and 360 wide, and nothing scrolls sideways (K11.1, K11.6, K11.8)", { skip }, async () => {
  const kits = ["examples/relay", "kit", "examples/game-inventory/kit", "examples/three-inventory/kit"];
  const files = kits.flatMap((k) => readdirSync(join(root, k)).filter((f) => /^flow-.*\.html$/.test(f)).map((f) => join(k, f)));
  const browser = await chromium.launch();
  try {
    let strips = 0;
    for (const [width, height] of [[1280, 800], [390, 844], [360, 740]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      for (const f of files) {
        await page.goto(pathToFileURL(join(root, f)).href);
        const at = await page.evaluate(() => {
          const shot = document.querySelector(".sp-card .sp-shot");
          return { top: shot && shot.getBoundingClientRect().top, wide: document.documentElement.scrollWidth - innerWidth, cards: document.querySelectorAll(".sp-card").length, steps: document.querySelectorAll(".step").length };
        });
        assert.ok(at.wide <= 0, `${f} at ${width} scrolls sideways by ${at.wide}px`);
        if (at.top === null) continue; // a mechanic, or a brief with no screens
        strips++;
        assert.equal(at.cards, at.steps, `${f} has a card for each step`);
        if (width === 360 && at.cards > 6) {
          await page.click(`.sp-card:nth-child(${at.cards})`);
          await page.waitForFunction(() => { const on = document.querySelector(".sp-bar a.on"); const r = on?.getBoundingClientRect(); return on && !on.nextElementSibling && r.right <= innerWidth && r.left >= 0; }, null, { timeout: 5000 });
        }
        assert.ok(at.top < height - 60, `${f} at ${width}: the first screen starts at ${Math.round(at.top)}px of ${height}`);
      }
      await page.close();
    }
    assert.ok(strips > 20, `${strips} strips seen`);
  } finally {
    await browser.close();
  }
});

test("phone: the Style page is one column, filter on top, groups folded but the first, and a bent rule's whole row opens it (K10.6)", { skip }, () =>
  open({ width: 390, height: 844 }, async (page) => {
    await page.goto(page.url().replace(/#.*$/, "#style"));
    await page.waitForSelector('[data-view="style"]:not([hidden])');
    const shape = await page.evaluate(() => {
      const view = document.querySelector('[data-view="style"]');
      const folds = [...view.querySelectorAll('[data-sby="group"] > .sb-fold')];
      return {
        wide: document.scrollingElement.scrollWidth,
        filterTop: document.getElementById("sb-sq").getBoundingClientRect().top,
        firstFold: folds[0].getBoundingClientRect().top,
        shut: folds.map((f) => f.classList.contains("shut")),
        cut: [...view.querySelectorAll(".sb-rule:not(.old) .why")].filter((e) => e.offsetParent && e.getBoundingClientRect().right > 390).length,
      };
    });
    assert.ok(shape.wide <= 390, `scrolls sideways: ${shape.wide}`);
    assert.ok(shape.filterTop < shape.firstFold, "the filter sits above the rules");
    assert.deepEqual(shape.shut, [false, true, true, true]);
    assert.equal(shape.cut, 0);
    // S6 is in Words, the open group; a tap on its text opens what bent it.
    await page.click('[data-sby="group"] [data-rule-id="S6"] .why');
    assert.equal(await page.isVisible('[data-sby="group"] [data-rule-id="S6"] .sb-bents'), true);
    assert.equal(await page.getAttribute('[data-sby="group"] [data-rule-id="S6"] [data-bent]', "aria-expanded"), "true");
    // A group the reader opens stays open.
    await page.click('[data-sby="group"] [data-fold="style-layout"] .sb-fh');
    await page.reload();
    await page.waitForSelector('[data-view="style"]:not([hidden])');
    assert.equal(await page.evaluate(() => document.querySelector('[data-fold="style-layout"]').classList.contains("shut")), false);
  }));

test("desktop: search finds a rule by its number or its words, and Enter opens the Style page at that rule (K10.7)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page) => {
    await page.keyboard.press("/");
    await page.keyboard.type("S5");
    assert.match(await page.textContent("#sb-hits .sb-grp:first-child .h"), /Rules/);
    assert.match(await page.textContent("#sb-hits .sb-hit.hi"), /S5\s*Three word buttons only/);
    await page.keyboard.press("Enter");
    // The address changes a moment before the storybook answers it, so wait for the page itself.
    await page.waitForFunction(() => location.hash === "#style");
    await page.waitForSelector('[data-view="style"]:not([hidden])', { state: "visible" });
    assert.equal(await page.textContent("#sb-title"), "Style");
    await page.waitForSelector('[data-sby="group"] [data-rule-id="S5"].sb-flash');
    // By words, from a story page, and the retired fold opens for a rule inside it.
    await page.keyboard.press("Control+k");
    await page.keyboard.type("tooltip");
    assert.match(await page.textContent("#sb-hits .sb-hit.hi"), /S5[\s\S]*tooltip/);
    await page.keyboard.press("Escape");
    await page.goto(page.url().replace(/#.*$/, "#style-S2"));
    await page.waitForSelector('[data-rule-id="S2"].sb-flash');
    assert.equal(await page.isVisible('[data-rule-id="S2"]'), true);
  }));

// Sections and search (K14) on 182 made-up stories, typed for real.
async function bigStorybook(viewport, fn) {
  const dir = madeUpKit();
  const run = buildKit(dir);
  assert.equal(run.status, 0, run.out);
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${pathToFileURL(join(dir, "index.html")).href}#home`);
    await fn(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true });
  }
}
const typed = async (page, words) => {
  await page.fill("#sb-q", "");
  await page.locator("#sb-q").pressSequentially(words);
  return page.$$eval("#sb-hits .sb-hit", (hs) => hs.map((h) => ({ name: h.querySelector(".t b").textContent, line: h.querySelector(".snip")?.textContent ?? "" })));
};

test("desktop: a story is found by any words in any order, each the start of a word in its name, section or steps (K14.6)", { skip }, () =>
  bigStorybook({ width: 1280, height: 800 }, async (page) => {
    await page.keyboard.press("/");
    for (const words of ["heavy couriers", "couriers heavy", "cour hea parcel", "import couriers", "checkout weigh"]) assert.deepEqual((await typed(page, words)).map((h) => h.name), ["Checkout import"], words);
    assert.deepEqual(await typed(page, "ouriers"), [], "the start of a word, not its middle");
    assert.deepEqual((await typed(page, "import stock")).map((h) => h.name)[0], "Stock import");
    await typed(page, "heavy couriers");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#flow-checkout-import-52");
  }));

test("desktop: a result found by its text shows the step and the line that matched, and names come before sections before text (K14.7)", { skip }, () =>
  bigStorybook({ width: 1280, height: 800 }, async (page) => {
    await page.keyboard.press("/");
    const [hit] = await typed(page, "heavy couriers");
    assert.match(hit.line, /^Screen 2, planned · Weigh the parcel\. .*heavy parcel needs two couriers/);
    assert.deepEqual(await page.$$eval("#sb-hits .snip mark", (ms) => ms.map((m) => m.textContent)), ["heavy", "couriers"]);
    const names = await typed(page, "catalog history");
    assert.equal(names[0].name, "Catalog history");
    assert.equal(names[0].line, "", "found by its name: no line");
    await typed(page, "hand");
    assert.match(await page.textContent("#sb-hits .sb-hit.hi"), /Hand off from planning/);
  }));

test("phone: the drawer has the sections, the search the same results in one column, rows are 44px and nothing scrolls sideways (K14.9)", { skip }, () =>
  bigStorybook({ width: 390, height: 844 }, async (page) => {
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const low = (selector) => page.$$eval(selector, (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 40)));
    assert.equal(await sideways(), 0);
    await page.click("#sb-menu");
    assert.equal(await page.locator('.sb-side .sb-sgroup[data-fold^="side-section-"]').count(), 14);
    assert.deepEqual(await low(".sb-side .sb-srow, .sb-side .sb-side-head"), []);
    await page.locator(".sb-side .sb-find").click();
    assert.deepEqual((await typed(page, "heavy couriers")).map((h) => h.name), ["Checkout import"]);
    assert.equal((await typed(page, "delivery")).filter((h) => h.name.startsWith("Delivery ")).length, 7);
    assert.deepEqual(await low("#sb-hits .sb-hit"), []);
    const lefts = await page.$$eval("#sb-hits .sb-hit", (hs) => [...new Set(hs.map((h) => Math.round(h.getBoundingClientRect().left)))]);
    assert.equal(lefts.length, 1, "one column");
    assert.equal(await sideways(), 0);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#section-delivery");
    assert.ok(await page.locator('[data-section="delivery"]').isVisible());
    assert.equal(await sideways(), 0);
  }));

// The kit inside the storybook (K15), on the Relay kit.
const place = (page) => page.evaluate(() => ({
  hash: location.hash,
  back: document.getElementById("sb-back").hidden ? null : document.getElementById("sb-back").textContent,
  part: document.getElementById("sb-part").hidden ? null : document.querySelector(".sb-part-h b").textContent,
}));
const inFrame = (page) => page.frameLocator("#sb-frame").locator("body");
const scrolled = (page) => inFrame(page).evaluate(() => Math.round(scrollY));
const scrollTo = async (page, y) => { await inFrame(page).evaluate((_, to) => scrollTo({ top: to, behavior: "instant" }), y); await page.waitForTimeout(80); };
async function until(what, want) {
  let got;
  for (let i = 0; i < 60; i++) { got = await what(); try { assert.deepEqual(got, want); return; } catch { await new Promise((r) => setTimeout(r, 50)); } }
  assert.deepEqual(got, want);
}

test("desktop: the kit's section in view is marked as the page scrolls, and picking one goes there (K15.1)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    assert.equal(await page.locator(".sb-ksecs .sb-srow:visible").count(), 0, "folded away until the kit is open");
    await page.click(".sb-side [data-route=kit]");
    const marked = () => page.$$eval(".sb-ksecs .on", (a) => a.map((x) => x.dataset.ksec));
    await until(marked, []);
    for (const id of ["messages", "states", "controls"]) {
      await page.click(`[data-ksec=${id}]`);
      await until(marked, [id]);
      assert.equal(await page.evaluate(() => location.hash), `#kit-${id}`);
    }
    const top = await inFrame(page).evaluate(() => document.getElementById("agents").getBoundingClientRect().top + scrollY);
    await scrollTo(page, top - 20);
    await until(marked, ["agents"]);
    assert.equal(await page.locator(".sb-side [data-route=kit].on").count(), 1, "and the kit's own row stays marked");
    // The address alone opens it there.
    await page.goto(`${url}?again#kit-work`);
    await until(marked, ["work"]);
    assert.ok((await scrolled(page)) > 500);
  }));

test("desktop: from a story, every page of the storybook starts with the way back to its place, and a story opened from a part goes back to the part (K15.2)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    await page.goto(`${url}#flow-local-api`);
    await frameOf(page, "flow-local-api.html?sb");
    for (const [i, to] of ["kit", "map", "checks", "decisions", "style"].entries()) {
      const y = 700 + i * 150;
      await scrollTo(page, y);
      if (!(await page.locator(`.sb-side [data-route=${to}]`).count())) continue;
      await page.click(`.sb-side [data-route=${to}]`);
      await until(() => place(page), { hash: `#${to}`, back: "Local API", part: null });
      if (to === "map") { await page.click(".sb-side [data-route=checks]"); assert.equal((await place(page)).back, "Local API", "still, from one such page to the next"); }
      await page.click("#sb-back");
      await until(() => place(page), { hash: "#flow-local-api", back: null, part: null });
      await until(() => scrolled(page), y);
    }
    await page.click(".sb-side [data-route=home]");
    assert.equal((await place(page)).back, null);
    await page.click(".sb-side [data-route=kit]");
    assert.equal((await place(page)).back, null, "nothing to go back to from home");
    await page.goto(`${url}?part#kit~part-wi`);
    await page.locator(".sb-use .s a").first().click();
    await until(async () => (await place(page)).back, "Work card");
    await page.click("#sb-back");
    await until(() => place(page), { hash: "#kit~part-wi", back: null, part: "Work card" });
  }, (dir) => { const f = join(dir, "stories/local-api.brief.md"); writeFileSync(f, readFileSync(f, "utf8").replace(/^short:.*\n/m, "").replace(/^title:/m, "short: Local API\ntitle:")); }));

test("desktop: the browser's back returns from the kit to the story as it was, and the page is not loaded again (K15.3)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    await page.goto(`${url}#flow-local-api`);
    await frameOf(page, "flow-local-api.html?sb");
    await scrollTo(page, 1100);
    await page.evaluate(() => { window.mark = 1; });
    await inFrame(page).evaluate(() => { window.mark = 1; });
    await page.click(".sb-side [data-route=kit]");
    await page.click("[data-ksec=messages]");
    await page.goBack();
    await until(async () => (await place(page)).hash, "#kit");
    await page.goBack();
    await until(async () => (await place(page)).hash, "#flow-local-api");
    await until(() => scrolled(page), 1100);
    assert.deepEqual([await page.evaluate(() => window.mark), await inFrame(page).evaluate(() => window.mark)], [1, 1], "neither the storybook nor the story was loaded again");
  }));

test("desktop: a kit part from search opens beside the page, live, with its rule, and Esc closes it with nothing moved (K15.4)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page, url) => {
    await page.goto(`${url}#flow-local-api`);
    await frameOf(page, "flow-local-api.html?sb");
    await scrollTo(page, 900);
    await page.keyboard.press("/");
    await typed(page, "toast undo safe");
    await page.keyboard.press("Enter");
    await until(() => place(page), { hash: "#flow-local-api~part-toast", back: null, part: "Toast" });
    const live = await frameOf(page, "part=part-toast");
    await live.waitForSelector("html.ready .toast");
    assert.deepEqual(await live.$$eval("figure", (fs) => fs.filter((f) => f.offsetParent).map((f) => f.id)), ["part-toast"], "that part alone");
    assert.match(await page.textContent("#sb-part"), /Toast: one line, an undo where it's safe/);
    assert.equal(await page.getAttribute("#sb-part .sb-part-f .btn", "href"), "#kit-part-toast");
    assert.equal(await scrolled(page), 900);
    await page.keyboard.press("Escape");
    await until(() => place(page), { hash: "#flow-local-api", back: null, part: null });
    assert.equal(await scrolled(page), 900);
    // Esc works from inside the page too, and Open in the kit goes to the part, with the way back.
    await page.goForward();
    await until(async () => (await place(page)).part, "Toast");
    await inFrame(page).press("Escape");
    await until(async () => (await place(page)).part, null);
    await page.keyboard.press("/");
    await typed(page, "toast undo safe");
    await page.keyboard.press("Enter");
    await page.click("#sb-part .sb-part-f .btn");
    // The address changes a moment before the page does.
    await until(async () => { const p = await place(page); return [p.hash, !!p.back, p.part]; }, ["#kit-part-toast", true, null]);
    const kit = await frameOf(page, "kit.html?sb&scheme=light%20dark#");
    assert.ok(await kit.$eval("#part-toast", (f) => { const r = f.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "in view");
  }));

test("desktop: a step in a part's list opens the story at that step; the kit page and search say how many use it (K15.8)", { skip }, () =>
  open({ width: 1280, height: 800 }, async (page) => {
    await page.click(".sb-side [data-route=kit]");
    await frameOf(page, "kit.html?sb");
    const chip = page.frameLocator("#sb-frame").locator("#part-wi .kit-used a");
    const count = (await chip.innerText()).match(/^Used in (\d+) stor(?:y|ies), \d+ steps?$/)[1];
    await chip.click();
    await until(async () => (await place(page)).part, "Work card");
    const step = page.locator(".sb-use .s a").last();
    const [href, n] = [await step.getAttribute("href"), await step.getAttribute("data-step")];
    await step.click();
    await until(async () => (await place(page)).hash, href);
    const top = () => page.frameLocator("#sb-frame").locator(`#step-${n}`).evaluate((s) => { const r = s.getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > 0; });
    await until(top, true);
    await page.keyboard.press("/");
    await typed(page, "work card");
    assert.match(await page.locator('#sb-hits [href*="part-wi"]').first().innerText(), new RegExp(`used in ${count} stor`));
  }));

test("phone: the drawer has the kit's sections as 44px rows, a part fills the screen, the way back is in the bar, nothing sideways (K15.6)", { skip }, () =>
  open({ width: 390, height: 844 }, async (page, url) => {
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await page.goto(`${url}#flow-local-api`);
    await page.click("#sb-menu");
    await page.click(".sb-side [data-route=kit]");
    await page.click("#sb-menu");
    const rows = await page.$$eval(".sb-ksecs .sb-srow", (rs) => rs.map((r) => r.getBoundingClientRect().height));
    assert.ok(rows.length === 9 && rows.every((h) => h >= 44), String(rows));
    await page.click("[data-ksec=overlays]");
    const bar = await page.evaluate(() => ["sb-menu", "sb-back"].map((id) => document.getElementById(id).getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right), r.height]));
    assert.ok(bar[1][0] >= bar[0][1] && bar[1][0] - bar[0][1] < 20 && bar[1][2] >= 44, `right after the menu button: ${JSON.stringify(bar)}`);
    assert.equal(await sideways(), 0);
    await page.frameLocator("#sb-frame").locator("#part-toast .kit-used a").click();
    await until(async () => (await place(page)).part, "Toast");
    assert.deepEqual(await page.$eval("#sb-part", (p) => { const r = p.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }), [0, 0, 390, 844]);
    assert.equal(await sideways(), 0);
    await page.click("[data-part-close]");
    await until(async () => (await place(page)).part, null);
    for (const f of ["kit.html", "flow-local-api.html"]) {
      await page.goto(url.replace("index.html", f));
      assert.equal(await sideways(), 0, f);
      assert.ok((await page.$eval(".kit-home", (a) => a.getBoundingClientRect().height)) >= 44);
    }
  }));

// Relay's local-api: every check done, one proven, one failed, no pull request named.
const builtNotProven = (dir) => {
  const edit = (f, a, b) => writeFileSync(join(dir, f), readFileSync(join(dir, f), "utf8").replace(a, b));
  edit("stories/local-api.brief.md", /^status: .*$/m, "status: approved");
  edit("stories/checks.md", "| ID | Check | Status | Flow |\n| --- | --- | --- | --- |", "| ID | Check | Status | Flow | Evidence | Verified |\n| --- | --- | --- | --- | --- | --- |");
  edit("stories/checks.md", /\| [^|]+ \| flow-local-api \|$/gm, "| done | flow-local-api | | |");
  writeFileSync(join(dir, "page.png"), "\x89PNG", "latin1");
  edit("stories/checks.md", /(\| L6\.1 .*flow-local-api \|) \| \|$/m, "$1 page.png | pass 2026-12-01 @a1b2c3d by agent |");
};

test("built, not proven: one line on home opens to each story with its reason, under the name on a phone (K2.4, K2.13)", { skip }, async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await open(viewport, async (page) => {
      await page.click("#sb-needs .sb-roll > summary");
      const row = page.locator("#sb-needs .sb-roll > a.sb-need");
      const [name, why] = [await row.locator(".sb-nm").boundingBox(), await row.locator(".sb-why").boundingBox()];
      assert.match(await row.locator(".sb-why").innerText(), /^1 of 5 proven · no PR named$/);
      if (viewport.width === 390) {
        assert.ok(why.y >= name.y + name.height - 1 && Math.abs(why.x - name.x) <= 1, "the reason sits under the name");
        assert.ok((await row.boundingBox()).height >= 44);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } else assert.ok(why.x > name.x + name.width, "beside it on a wide screen");
      if (process.env.KITFLOW_SHOTS) await page.screenshot({ path: join(process.env.KITFLOW_SHOTS, `home-${viewport.width}.png`) });
    }, builtNotProven);
  }
});

test("a proof chip opens to its evidence, result, date and who, with no commit (K2.2)", { skip }, async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await open(viewport, async (page) => {
      await page.evaluate(() => { location.hash = "checks"; });
      const chip = page.locator('[data-by="story"] [data-ev="L6.1"]');
      await chip.click();
      const text = await page.locator('[data-by="story"] #ev-L6\\.1').innerText();
      assert.match(text, /page\.png[\s\S]*pass · Dec 1 · looked at by agent/);
      assert.doesNotMatch(text, /@|a1b2c3d/);
      if (process.env.KITFLOW_SHOTS) await page.screenshot({ path: join(process.env.KITFLOW_SHOTS, `chip-${viewport.width}.png`) });
    }, builtNotProven);
  }
});

// ---- the data model, in a made-up shop's storybook ----

async function openShop(viewport, fn) {
  const dir = shop();
  const b = run(dir, "build.mjs");
  assert.equal(b.status, 0, b.out);
  const browser = await chromium.launch(), errors = [];
  try {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (e) => errors.push(e.message));
    const url = pathToFileURL(join(dir, "kit/index.html")).href;
    await page.goto(`${url}#flow-send-something-back`);
    await fn(page, url, await frameOf(page));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true });
  }
}
const sideways = (f) => f.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("desktop: pointing at a table lights its lines back to the start and on to the end, and moving on never blinks (K13.2)", { skip }, () =>
  openShop({ width: 1280, height: 900 }, async (page, url, frame) => {
    const at = (n) => frame.locator(`.kd-chain .kd-node[data-n="${n}"]`);
    await at("order_items").scrollIntoViewIfNeeded();
    // Every time the picture goes dark is written down, so a blink between two tables can't hide.
    await frame.evaluate(() => { const box = document.querySelector(".kd-chain"); window.dark = 0; new MutationObserver(() => { if (window.on && !box.classList.contains("lit")) window.dark++; if (box.classList.contains("lit")) window.on = true; }).observe(box, { attributes: true, attributeFilter: ["class"] }); });
    await at("order_items").hover();
    const hit = () => frame.evaluate(() => [...document.querySelectorAll(".kd-chain .kd-node.hit")].map((x) => x.dataset.n).sort());
    assert.deepEqual(await hit(), ["order_items", "orders", "return_items", "stock_moves"]);
    const boxes = [await at("order_items").boundingBox(), await at("return_items").boundingBox()];
    const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(...mid(boxes[0]));
    await page.mouse.move(...mid(boxes[1]), { steps: 25 });
    assert.ok((await hit()).includes("returns"));
    assert.equal(await frame.evaluate(() => window.dark), 0);
    assert.deepEqual([await at("order_items").boundingBox(), await at("return_items").boundingBox()], boxes, "nothing moves");
  }));

test("desktop: search finds a table by its plain or real name and a field, opens it over the page, and going to another story and back keeps the place and the table (K13.6)", { skip }, () =>
  openShop({ width: 1280, height: 900 }, async (page, url, frame) => {
    await frame.evaluate(() => document.querySelector("#data").scrollIntoView());
    await page.waitForTimeout(150);
    const top = await frame.evaluate(() => scrollY);
    assert.ok(top > 0);
    const panel = page.locator("#sb-part .kd-panel, .kd-panel").first();
    for (const [words, title, key] of [["returned items", "Returned items"], ["return_items", "Returned items"], ["money back to", "Refunds", "ArrowDown"]]) {
      await page.locator("body").press("/");
      await page.keyboard.type(words);
      await page.waitForTimeout(100);
      if (key) await page.keyboard.press(key);
      await page.keyboard.press("Enter");
      await panel.locator("h3", { hasText: title }).waitFor();
      assert.equal(await (await frameOf(page)).evaluate(() => scrollY), top, "the story stays where it was");
    }
    assert.equal(await panel.locator('[data-kd-tab="cols"]').getAttribute("aria-selected"), "true", "a field opens on the columns");
    await panel.locator('[data-kd-tab="why"]').click();
    await panel.locator('[data-table="payments"]').first().click();
    await panel.locator("h3", { hasText: "Payments" }).waitFor();
    await panel.locator('a[href*="check-out-on-one-page"]').first().click();
    await page.waitForFunction(() => location.hash.includes("check-out-on-one-page"));
    await page.goBack();
    await page.waitForFunction(() => location.hash.includes("send-something-back"));
    await panel.locator("h3", { hasText: "Payments" }).waitFor();
    await page.waitForTimeout(300);
    assert.ok(Math.abs((await (await frameOf(page, "send-something-back.html")).evaluate(() => scrollY)) - top) < 2, "back at the same place");
    const open = async () => (await frameOf(page, "send-something-back.html")).evaluate(() => [...document.querySelectorAll(".kd-chain .open")].map((x) => x.dataset.n));
    assert.deepEqual(await open(), ["payments"], "the open table is outlined in the story");
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    await page.waitForTimeout(150);
    assert.deepEqual(await open(), []);
  }));

test("phone: the data is one column, a table opens as a sheet, every control is 44px tall and nothing scrolls sideways (K13.9)", { skip }, () =>
  openShop({ width: 390, height: 844 }, async (page, url, frame) => {
    const small = (f, box) => f.evaluate((sel) => [...document.querySelectorAll(`${sel} a, ${sel} button`)].filter((x) => x.checkVisibility() && x.getBoundingClientRect().height < 43.5).map((x) => `${x.className} ${x.textContent.trim()} ${Math.round(x.getBoundingClientRect().height)}`), box);
    const rows = await frame.evaluate(() => [...document.querySelectorAll("#data .kd-list [data-n]")].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
    assert.ok(rows.length >= 7 && rows.every((r, i) => !i || r[0] >= rows[i - 1][1] - 0.5), "each table is under the one before it");
    assert.equal(await sideways(frame), 0);
    assert.deepEqual(await small(frame, "#data"), []);
    assert.deepEqual(await small(frame, ".kd-screen"), []);
    await frame.locator('.kd-list [data-n="order_items"]').click();
    const sheet = page.locator(".kd-panel");
    await sheet.waitFor();
    await page.waitForTimeout(300);
    const box = await sheet.boundingBox();
    assert.ok(box.x <= 1 && box.width >= 388, "it is as wide as the phone");
    assert.deepEqual(await small(page.mainFrame(), ".kd-panel"), []);
    for (const h of ["#data", "#data/orders"]) {
      await page.goto(`${url}${h}`);
      await page.waitForTimeout(200);
      assert.equal(await sideways(page), 0, h);
      assert.deepEqual(await small(page.mainFrame(), ".kd-view:not([hidden])"), [], h);
    }
  }));

test("desktop: one switch, or N, takes the marks off every screen and is remembered (K13.3)", { skip }, () =>
  openShop({ width: 1280, height: 900 }, async (page, url, frame) => {
    const marks = async (f) => f.evaluate(() => { const x = document.querySelector(".sp-steps [data-kd-n]"); const c = getComputedStyle(x, "::before"); return !document.documentElement.classList.contains("kd-off") && c.content !== "none" && c.display !== "none"; });
    await frame.locator("#step-2").scrollIntoViewIfNeeded();
    assert.equal(await marks(frame), true);
    await page.locator("body").press("n");
    await page.waitForTimeout(100);
    assert.equal(await marks(frame), false, "N in the storybook");
    await page.reload();
    frame = await frameOf(page);
    assert.equal(await marks(frame), false, "remembered");
    const at = await frame.evaluate(() => scrollY);
    await frame.locator(".kd-tog").first().click();
    assert.equal(await marks(frame), true, "the switch");
    assert.equal(await frame.evaluate(() => scrollY), at);
    // A row and its mark light together.
    await frame.locator('[data-kd-row="3"]').hover();
    assert.deepEqual(await frame.evaluate(() => [...document.querySelectorAll(".kd-on")].map((x) => x.dataset.kdN || x.dataset.kdRow)).then((x) => [...new Set(x)]), ["3"]);
  }));

test("desktop: a table opens over the page without moving it, every name opens in the same panel, with one press back (K13.4)", { skip }, () =>
  openShop({ width: 1280, height: 900 }, async (page, url, frame) => {
    await frame.evaluate(() => document.querySelector("#data").scrollIntoView());
    const place = () => frame.evaluate(() => [scrollY, document.querySelector("#data").getBoundingClientRect().width]);
    const before = await place();
    await frame.locator('.kd-chain [data-n="return_items"]').click();
    const panel = page.locator(".kd-panel"), title = panel.locator("h3").first();
    await panel.locator("h3", { hasText: "Returned items" }).waitFor();
    for (const words of ["Where it started", "What drives it", "What depends on it"]) assert.ok(await panel.getByText(words).first().isVisible(), words);
    await panel.locator('[data-table="stock_moves"]').first().click();
    await panel.locator("h3", { hasText: "Stock moves" }).waitFor();
    assert.equal(await panel.count(), 1);
    await panel.locator("[data-kd-back]").click();
    await page.waitForTimeout(150);
    assert.equal(await title.textContent(), "Returned items");
    // The same table twice on the way: each press goes back to the one the button names.
    for (const [t, name] of [["order_items", "Order items"], ["return_items", "Returned items"]]) { await panel.locator(`[data-table="${t}"]`).first().click(); await panel.locator("h3", { hasText: name }).waitFor(); }
    for (const name of ["Order items", "Returned items"]) { assert.match(await panel.locator("[data-kd-back]").textContent(), new RegExp(name)); await panel.locator("[data-kd-back]").click(); await panel.locator("h3", { hasText: name }).waitFor(); }
    assert.deepEqual(await place(), before);
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    assert.deepEqual(await place(), before);
  }));

test("desktop: one switch turns every table from plain words to the schema, is remembered, and keeps the place (K13.13)", { skip }, () =>
  openShop({ width: 1280, height: 900 }, async (page, url, frame) => {
    await frame.evaluate(() => document.querySelector("#data").scrollIntoView());
    const at = await frame.evaluate(() => scrollY), node = () => frame.locator('.kd-chain [data-n="return_items"]').innerText();
    assert.match(await node(), /Returned items/);
    await frame.locator("#data [data-kd-mode=tech]").click();
    assert.match(await node(), /return_items/);
    assert.equal(await frame.evaluate(() => scrollY), at);
    await frame.locator('.kd-chain [data-n="return_items"]').click();
    const panel = page.locator(".kd-panel");
    await panel.locator('[data-kd-tab="cols"]').click();
    const text = await panel.innerText();
    for (const words of ["return_items", "integer", "points to order_items", "above 0"]) assert.ok(text.includes(words), words);
    await page.goto(`${url}#data`);
    await page.waitForTimeout(150);
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("kd-tech")), true, "remembered on the next page");
  }));

// Relay with its hand-off story approved, and six older stories that typed the button out.
const olderStories = (dir) => {
  const at = (f) => join(dir, f), change = (f, from, to) => writeFileSync(at(f), readFileSync(at(f), "utf8").replace(from, to));
  change("stories/hand-off.brief.md", /^status: .*$/m, "status: approved");
  for (let i = 1; i <= 6; i++) {
    writeFileSync(at(`src/flow-older-${i}.html`), readFileSync(at("src/flow-local-api.html"), "utf8").replace(/<kit-part use="btn"[^>]*>([\s\S]*?)<\/kit-part>/g, '<span class="btn">$1</span>').replace(/use="settings@1"/g, 'use="old-settings@1"').replace(/L6\./g, `L9${i}.`));
    writeFileSync(at(`stories/older-${i}.brief.md`), readFileSync(at("stories/local-api.brief.md"), "utf8").replace("flow: local-api", `flow: older-${i}\nshort: Older ${i}`).replace(/^number: .*$/m, `number: 9${i}`).replace(/^status: .*$/m, "status: approved").replace(/L6\./g, `L9${i}.`));
  }
  change("src/flow-local-api.html", '<section class="step" data-apart', '<section class="step" data-by-hand="copy: the older stories are copies of this one" data-apart');
  writeFileSync(at("src/screens/old-settings.v1.html"), readFileSync(at("src/screens/settings.v1.html"), "utf8").replace(/<kit-part use="btn"[^>]*>([\s\S]*?)<\/kit-part>/g, '<span class="btn">$1</span>'));
};
const panelOf = (device, viewport) => () =>
  open(viewport, async (page, url) => {
    await page.goto(`${url}#kit~part-btn`);
    await until(async () => (await place(page)).part, "Icon buttons and buttons");
    const panel = page.locator("#sb-part");
    assert.deepEqual(await panel.locator(".sb-reach .sb-uses-t b").allInnerTexts(), ["1 story changes with it", "1 approved story keeps today's btn", "6 older stories were drawn by hand"]);
    assert.deepEqual(await panel.locator(".sb-reach").evaluateAll((gs) => gs.map((g) => g.innerText.includes("estimate"))), [false, false, true]);
    const text = await panel.innerText();
    assert.match(text, /Used in 8 stories, \d+ steps\s+If you change it:/);
    assert.match(text, /No change to the kit's btn reaches them\./);
    const rows = panel.locator(".sb-reach").last().locator(".sb-use");
    const shown = () => rows.evaluateAll((rs) => rs.filter((r) => r.checkVisibility()).length);
    assert.equal(await shown(), 3);
    await panel.getByText("Show 3 more").click();
    assert.equal(await shown(), 6);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    if (device === "phone") assert.deepEqual(await panel.locator("a, button, summary").evaluateAll((xs) => xs.filter((x) => x.checkVisibility() && x.getBoundingClientRect().height < 39.5).map((x) => x.textContent)), []);
    const step = panel.locator(".sb-reach .s a").first(), href = await step.getAttribute("href");
    await step.click();
    await until(async () => (await place(page)).hash, href);
  }, olderStories);
test("desktop: the panel of a part placed by name says which stories a change reaches, which keep it, and which drew it by hand (K18.1)", { skip }, panelOf("desktop", { width: 1280, height: 800 }));
test("phone: the panel of a part placed by name says which stories a change reaches, which keep it, and which drew it by hand (K18.1)", { skip }, panelOf("phone", { width: 390, height: 844 }));

// Relay's kit beside an app that has another font, accent, corner, shadow and a long value.
const besideAnApp = (dir) => {
  writeFileSync(join(dir, "app.css"), `:root { --font: "Averylongfontname Condensed Display", serif; --acc: #0a66c2; --fs-h1: 44px; --r: 2px; --sh: 0 1px 2px rgb(0 0 0 / .4), 0 18px 44px -12px rgb(0 0 0 / .5); --brand: linear-gradient(120deg, #0a66c2, #12b886 40%, #ffd43b 80%); --line: #dddddd; }
[data-theme="dark"] { --acc: #74b3f0; --line: #333333; }`);
  writeFileSync(join(dir, "kit.brief.md"), readFileSync(join(dir, "kit.brief.md"), "utf8").replace("product:", `look: ${basename(dir)}/app.css\nproduct:`));
};
for (const [device, viewport] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]) test(`${device}: the Kit and app card opens from the attention list, with both sides whole and nothing on top of anything (K19.1)`, { skip }, () =>
  open(viewport, async (page, url) => {
    await page.goto(`${url}#kit`);
    const kit = await frameOf(page, "kit.html?sb");
    await kit.locator("#kit-attention a", { hasText: "values differ from the app" }).click();
    await kit.waitForFunction(() => { const r = document.getElementById("kit-and-app").getBoundingClientRect(); return r.top >= 0 && r.top < 200; });
    const seen = await kit.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const card = document.getElementById("kit-and-app"), rows = [...card.querySelectorAll(".kit-lk")];
      const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const bits = rows.flatMap((r) => [...r.querySelectorAll("b, code, i, .kit-lk-s > span")]);
      const over = bits.flatMap((a, i) => bits.slice(i + 1).filter((b) => hit(box(a), box(b))).map((b) => `${a.textContent} / ${b.textContent}`));
      return { rows: rows.map((r) => r.querySelector("code").textContent), over, out: bits.filter((b) => box(b).right > box(card).right || b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).display !== "inline").map((b) => b.textContent), beside: rows.every((r) => { const [k, a] = [...r.querySelectorAll(".kit-lk-s")].map(box); return Math.abs(k.top + k.height / 2 - a.top - a.height / 2) < 2; }), wide: document.documentElement.scrollWidth - innerWidth };
    });
    assert.deepEqual(seen.rows.toSorted(), ["--acc", "--brand", "--font", "--fs-h1", "--line", "--r", "--sh"]);
    assert.deepEqual([seen.over, seen.out], [[], []]);
    assert.equal(seen.beside, device === "desktop", "side by side on a desktop, one under the other on a phone");
    assert.ok(seen.wide <= 0, `scrolls sideways by ${seen.wide}`);
    if (process.env.KITFLOW_SHOTS) await kit.locator("#kit-and-app").screenshot({ path: join(process.env.KITFLOW_SHOTS, `look-${device}.png`) });
  }, besideAnApp));
