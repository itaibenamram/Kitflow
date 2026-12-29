// Kitflow's own blocks (the storybook, a story's header, the data drawer) on a kit that names its values its own way,
// in a real browser, and the storybook's sidebar, which can be dragged wider or narrower.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { put, read, run, shop } from "./made-up-shop.mjs";
import { root } from "./plugin-paths.mjs";
import { cssClasses } from "../core/assets/screens.mjs";
import { briefLook, KIT_TOKENS, pageBox, standIns, unknownNames } from "../core/assets/kit-tokens.mjs";

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { chromium = null; }
const browserOnly = { skip: !chromium && "playwright is not installed" };
const url = (dir, page) => pathToFileURL(join(dir, "kit", page)).href;

const made = (t) => { const dir = shop(); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
// The shop's kit with other names for every value, the same way in kit.css and on its pages.
function otherNames(t) {
  const dir = made(t);
  for (const f of ["kit.css", ...readdirSync(join(dir, "kit/src")).filter((n) => n.endsWith(".html")).map((n) => `src/${n}`)])
    put(dir, `kit/${f}`, read(dir, `kit/${f}`).replace(/--(bg|panel|sunk|line2?|ink2?|mute|faint|acc|sel|selb|ok|okb|warn|warnb|bad|badb|font|mono|fs|fs-sm|fs-xs|r|r-sm|r-lg|h-control|sh)(?![\w-])/g, "--my-$1"));
  return dir;
}

test("every value Kitflow's own blocks use has a stand-in", () => {
  const own = new Set(["--h", "--wash", "--d", "--sp-top", "--sp-h", "--sb-w", "--sb-side", "--frame-w"]);
  for (const f of ["storybook", "story-page", "model-page", "build", "parts", "look", "map", "erd", "screens"])
    for (const [, n] of read(root, `core/assets/${f}.mjs`).matchAll(/var\((--[\w-]+)/g)) if (!own.has(n)) assert.ok(KIT_TOKENS.includes(n) || /--(primary|blue|radius|r-tile|surface|x)$/.test(n), `${f}.mjs uses ${n}`);
});

test("a kit that has every name gets nothing added, and a missing name is made from what the kit has", () => {
  assert.deepEqual(standIns(read(root, "core/assets/kit.base.css")), { css: "", missing: [] });
  const some = standIns(":root { --bg: #eef; --ink: #112; }");
  assert.match(some.css, /--panel: var\(--bg\);/);
  assert.ok(!some.missing.includes("--ink"));
  assert.match(standIns(":root { color-scheme: dark; }").css, /--panel: #17181d;/, "one theme, one set");
  assert.ok(standIns(".sb { --panel: #fff; }").missing.includes("--panel"), "set for the storybook only");
});

test("a name nothing sets is found in style, not in words", () => {
  const page = '<style>.a{color:var(--gone)}.b{color:var(--here, red)}</style><p style="--in:2ch;margin:var(--in)">var(--said)</p><pre>x: var(--said)</pre>';
  assert.deepEqual(unknownNames(page, new Set(["--gold"]), { page: true }), [{ name: "--gone", near: ["--gold"] }]);
});

test("the build names what the kit doesn't set, and what a page uses that nothing sets", (t) => {
  const dir = otherNames(t);
  const page = readdirSync(join(dir, "kit/src")).find((n) => n.startsWith("flow-"));
  put(dir, `kit/src/${page}`, read(dir, `kit/src/${page}`).replace('class="pad col"', 'class="pad col" style="background:var(--my-pannel)"'));
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /kit\.css: :root doesn't set --bg, --panel,/);
  assert.match(r.out, new RegExp(`src/${page}: uses --my-pannel \\(closest: --my-panel`));
});

test("the data drawer is solid and lies over everything, on a kit with other names", browserOnly, async (t) => {
  const dir = otherNames(t);
  put(dir, "kit/kit.css", `${read(dir, "kit/kit.css")}\n.kit-bar { z-index: 9999; }\n`);
  assert.equal(run(dir, "build.mjs").status, 0);
  const page = readdirSync(join(dir, "kit")).find((n) => /^flow-.*\.html$/.test(n) && /class="kd-chain/.test(read(dir, `kit/${n}`)));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const colorScheme of ["light", "dark"]) for (const viewport of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
    const tab = await browser.newPage({ viewport, colorScheme });
    await tab.goto(url(dir, page));
    await tab.locator(".kd [data-table]:visible").first().click();
    await tab.locator(".kd-panel h3").first().waitFor();
    const seen = await tab.evaluate(() => {
      const p = document.querySelector(".kd-panel"), b = p.getBoundingClientRect(), g = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgba = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; };
      const lum = (c) => rgba(c).slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const back = getComputedStyle(p).backgroundColor, [hi, lo] = [lum(back), lum(getComputedStyle(p).color)].sort((x, y) => y - x);
      const at = [[.5, .02], [.05, .5], [.95, .5], [.5, .5], [.5, .97]].map(([x, y]) => document.elementFromPoint(b.left + b.width * x, b.top + b.height * y));
      return { alpha: rgba(back)[3], contrast: (hi + .05) / (lo + .05), over: at.every((e) => p.contains(e)), box: [b.left, b.top, innerWidth - b.right, innerHeight - b.bottom].map(Math.round), line: getComputedStyle(p.querySelector(".kd-ph")).borderBottomWidth };
    });
    const where = `${colorScheme} ${viewport.width}`;
    assert.equal(seen.alpha, 255, where);
    assert.ok(seen.contrast > 7, `${where}: ${seen.contrast}`);
    assert.ok(seen.over, where);
    assert.equal(seen.line, "1px", where);
    assert.deepEqual(viewport.width > 720 ? [seen.box[1], seen.box[2], seen.box[3]] : [seen.box[0], seen.box[2], seen.box[3]], viewport.width > 720 ? [12, 12, 12] : [0, 0, 0], where);
    await tab.keyboard.press("Escape");
    assert.equal(await tab.locator(".kd-panel").isVisible(), false, where);
    await tab.locator(".kd [data-table]:visible").first().click();
    assert.equal(await tab.locator(".kd-panel").isVisible(), true, `${where}: opens again`);
    await tab.close();
  }
});

test("the storybook's sidebar is dragged wider or narrower, by mouse or keys, and stays so", browserOnly, async (t) => {
  const dir = made(t);
  assert.equal(run(dir, "build.mjs").status, 0);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const page = readdirSync(join(dir, "kit")).find((n) => /^flow-.*\.html$/.test(n)).replace(".html", "");
  await tab.goto(`${url(dir, "index.html")}#${page}`);
  const width = () => tab.evaluate(() => { document.getAnimations().forEach((a) => a.finish()); return Math.round(document.querySelector(".sb-navcol").getBoundingClientRect().width); });
  const drag = async (from, to) => { await tab.mouse.move(from + 3, 400); await tab.mouse.down(); await tab.mouse.move(to + 3, 420, { steps: 8 }); await tab.mouse.up(); };
  assert.equal(await width(), 248);
  await drag(248, 420); // over the story's own frame
  assert.equal(await width(), 420);
  assert.equal(await tab.evaluate(() => Math.round(document.querySelector(".sb-side").getBoundingClientRect().width)), 420);
  await tab.reload();
  assert.equal(await width(), 420, "remembered");
  await drag(420, 20);
  assert.equal(await width(), 180, "never too narrow to read");
  await drag(180, 1300);
  assert.equal(await width(), 600);
  await tab.locator("#sb-grip").focus();
  await tab.keyboard.press("ArrowLeft");
  assert.equal(await width(), 584);
  assert.equal(await tab.locator("#sb-grip").getAttribute("aria-valuenow"), "584");
  await tab.locator("#sb-fold").click();
  assert.equal(await width(), 56);
  assert.equal(await tab.locator("#sb-grip").isVisible(), false);
  await tab.locator("#sb-fold").click();
  assert.equal(await width(), 584);
  await tab.setViewportSize({ width: 800, height: 900 });
  assert.equal(await width(), 480, "a small window leaves room for the story");
  await tab.setViewportSize({ width: 1400, height: 900 });
  assert.equal(await width(), 584);
  await tab.locator("#sb-grip").dblclick();
  assert.equal(await width(), 248);
  await tab.setViewportSize({ width: 390, height: 844 });
  assert.equal(await tab.locator("#sb-grip").isVisible(), false);
});

test("a kit's own side padding is kept, and only a page without one gets it", () => {
  const box = (css, open = '<div class="page">') => pageBox(`<style>${css}</style>${open}`);
  for (const kept of [".page { padding: 32px 24px 80px; }", "main, body > .page { padding-inline: 5vw }", ":root{--gap:2rem} @layer base { :where(.page) { padding: 0 var(--gap); } }", ".page{padding:0 max(24px, calc((100% - 70rem) / 2))}", ".page{padding-left:20px;padding-right:20px}"])
    assert.equal(box(kept), "", kept);
  for (const lost of ["", ".page{padding:0}", ".page{padding:40px 0}", ".page{padding:24px} .page{padding:0}", "main.page{padding:24px}", ".page.wide{padding:24px}", ".app .page{padding:24px}", ".page h1{padding:24px}", "@media (min-width:900px){.page{padding:24px}}", ".page{padding:var(--gone)}"])
    assert.match(box(lost), /body>\.page\{[^}]*padding:32px 24px 80px;[^}]*max-width:1240px/, lost);
  assert.equal(box("main.page{padding:24px}", '<main class="page">'), "");
  assert.doesNotMatch(box(".page{max-width:1500px}"), /max-width/, "the kit's own width stays");
  assert.equal(pageBox("<p>no page box</p>"), "");
});

test("a brief's page has a look for each class the kit lacks, and nothing for the ones it has", () => {
  assert.equal(briefLook(cssClasses(read(root, "core/assets/kit.base.css"))), "");
  assert.match(briefLook(new Set(["lede"])), /\.sec-hd\{/);
  assert.doesNotMatch(briefLook(new Set(["lede"])), /\.lede\{/);
});

test("text keeps off the window's edges and nothing scrolls sideways, in briefs and drawn stories, whatever the kit's .page is", browserOnly, async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const kits = { "no .page": "", "the product's own .page": ".page { display: grid; width: 100vw; max-width: none; padding: 0; }", "main.page only": "main.page { max-width: 1240px; margin: 0 auto; padding: 32px 24px; }", "a reset": "* { margin: 0; padding: 0; }" };
  for (const [kit, rule] of Object.entries(kits)) {
    const dir = made(t);
    // Without the kit's page layout, and one story back to a brief.
    put(dir, "kit/kit.css", `${read(dir, "kit/kit.css").replace(/^\.(page|lede|flow-head|sec-hd)\b.*$/gm, "")}\n${rule}\n`);
    const brief = "flow-check-out-on-one-page.html";
    rmSync(join(dir, "kit/src", brief));
    const built = run(dir, "build.mjs");
    assert.match(built.out, new RegExp(`built ${brief} from the brief`), built.out);
    for (const file of readdirSync(join(dir, "kit")).filter((n) => /^(flow-.*|kit)\.html$/.test(n))) for (const width of [1400, 1000, 390]) for (const from of ["", "?sb"]) {
      const tab = await browser.newPage({ viewport: { width, height: 900 } });
      await tab.goto(url(dir, file) + from);
      const seen = await tab.evaluate(() => {
        const r = document.documentElement, b = document.querySelector("body>.page").getBoundingClientRect(), s = getComputedStyle(document.querySelector("body>.page"));
        return { left: b.left + parseFloat(s.paddingLeft), right: r.clientWidth - b.right + parseFloat(s.paddingRight), sideways: r.scrollWidth - r.clientWidth };
      });
      const where = `${kit}, ${file}${from}, ${width}px: ${JSON.stringify(seen)}`;
      assert.ok(seen.left >= 16 && seen.right >= 16, where);
      if (file !== "kit.html") assert.ok(seen.sideways <= 0, where);
      await tab.close();
    }
  }
});

test("a style file that is gone by the time the build looks at it doesn't stop the build", (t) => {
  const dir = made(t);
  symlinkSync(join(dir, "gone.css"), join(dir, "app.css"));
  const r = run(dir, "build.mjs");
  assert.equal(r.status, 0, r.out);
});
