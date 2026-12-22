// The story page (K11): it opens on the story's screens, with what needs the owner next and the parts for builders
// folded away, and every status word on it comes from the record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { WEB_KIT_FILES, root, webAssets } from "./plugin-paths.mjs";

const { arrange, childrenOf, settle } = await import(join(webAssets, "story-page.mjs"));
const { text } = await import(join(webAssets, "validate.mjs"));
let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}
const skip = !chromium && "playwright is not installed";

function relayCopy(t) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-story-"));
  t.after(() => rmSync(dir, { recursive: true }));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  return dir;
}
const read = (dir, file) => readFileSync(join(dir, file), "utf8");
function edit(dir, file, from, to) {
  const before = read(dir, file);
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(join(dir, file), after);
}
function build(dir) {
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}
const built = (t, change = () => {}, slug = "local-api") => {
  const dir = relayCopy(t);
  change(dir);
  const r = build(dir);
  assert.ok(r.ok, r.out);
  return { dir, out: r.out, page: read(dir, `flow-${slug}.html`) };
};
const approve = (dir, slug, status = "approved") => {
  edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}${status === "approved" ? "" : "\nprs: [84]"}`);
  edit(dir, `src/flow-${slug}.html`, /<meta name="kit:status"[^>]*>\n?/, "");
};
const at = (page, ...marks) => marks.map((m) => { const i = page.indexOf(m, page.indexOf("<body")); assert.ok(i > 0, `the page has ${m}`); return i; });

test("the page opens on the name, the facts and the story, then a strip with one card for each step (K11.1, K11.2)", (t) => {
  const { page } = built(t);
  const order = at(page, '<header class="sp-head">', '<p class="story">', '<nav class="sp-strip"', '<section class="sp-you"', '<div class="sp-steps">', '<section class="sp-builders"');
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(page, /<h1>Read room status from scripts with a personal API key<\/h1>/, "the name alone, without Flow ·");
  assert.match(page, /<b>For approval<\/b>, version 1<\/span>.*0 of 5 proven · 5 not started/);
  const cards = [...page.matchAll(/<a class="sp-card" href="#([^"]+)">[\s\S]*?<\/a>/g)];
  const steps = [...page.matchAll(/<section id="([^"]+)" class="step"/g)].map((m) => m[1]);
  assert.ok(steps.length >= 3);
  assert.deepEqual(cards.map((c) => c[1]), steps);
  assert.match(text(cards[0][0]), /1 check|2 checks/);
});

test("a story being built says on each card how many of its checks are proven (K11.2)", (t) => {
  const { page } = built(t, (dir) => approve(dir, "local-api", "in development"));
  assert.match(page, /<span class="sp-c">0 of \d checks? proven<\/span>/);
});

test("For you asks for the approval and holds the open questions; with nothing to answer it isn't there (K11.3)", (t) => {
  const { page } = built(t, undefined, "hand-off");
  const box = page.match(/<section class="sp-you" id="open">[\s\S]*?<\/section>/)[0];
  const asks = [...box.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]));
  assert.equal(asks[0], "Approve this story, or mark changes on it.");
  assert.equal(asks.filter((a) => /^approve/i.test(a)).length, 1, "asked once, not again in the page's own words");
  assert.equal(asks.length, 3);
  const settled = built(t, (dir) => {
    approve(dir, "hand-off");
    edit(dir, "src/flow-hand-off.html", /(<section[^>]*id="open"[\s\S]*?<ol[^>]*>)[\s\S]*?(<\/ol>)/, "$1<li>Approved.</li>$2");
  }, "hand-off");
  assert.doesNotMatch(settled.page, /<section class="sp-you"/);
});

test("the parts for builders are closed rows that say what they hold, and nothing the page said is lost (K11.5)", (t) => {
  const note = '<p class="xs">A line that belongs to no part.</p>\n<h2>How we measured</h2>\n<div>Ten rooms, one week.</div>';
  const { dir, page } = built(t, (d) => edit(d, "src/flow-local-api.html", '<p class="story">', `${note}\n<p class="story">`));
  const rows = [...page.matchAll(/<details class="sp-row"><summary><b>([^<]*)<\/b>(?:<span>([^<]*)<\/span>)?/g)].map((m) => [m[1], m[2]]);
  const names = rows.map((r) => r[0]);
  for (const n of ["Key decisions", "What you haven't thought of", "Code hygiene", "How we measured", "Notes"]) assert.ok(names.includes(n), `${n} is a row: ${names}`);
  assert.match(rows.find((r) => r[0] === "Roles")[1], /^\d+ roles$/);
  assert.match(rows.find((r) => r[0] === "What you haven't thought of")[1], /^\d+ cases$/);
  assert.match(rows.find((r) => r[0] === "Code hygiene")[1], /^\d+ files$/);
  assert.doesNotMatch(page, /<details class="sp-row" open/);
  const shown = text(page);
  const said = [...read(dir, "src/flow-local-api.html").matchAll(/<(p|td|h3)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => text(m[2])).filter((s) => s.length > 12);
  assert.ok(said.length > 20);
  for (const s of said) assert.ok(shown.includes(s), `lost: ${s.slice(0, 80)}`);
  assert.match(shown, /A line that belongs to no part\./);
});

test("status words come from the brief and checks.md: page, needs table and markdown twin (K11.7)", (t) => {
  const { dir, page } = built(t, (d) => {
    approve(d, "local-api");
    edit(d, "src/flow-local-api.html", /<meta name="kit:version"[^>]*>\n?/, "");
    edit(d, "stories/checks.md", /\| L6\.1 \|([^|]*)\| not started \|/, "| L6.1 |$1| partly |");
    edit(d, "src/flow-local-api.html", /(<table class="needs">[\s\S]*?<tr>[\s\S]*?<\/tr>)/, '$1\n<tr><td>L6.1</td><td>Key format</td><td><span class="chip ok">done</span></td></tr>');
  });
  assert.match(page, /<meta name="kit:status" content="approved">/);
  assert.match(page, /<meta name="kit:version" content="1">/);
  assert.match(page, /<b>Approved<\/b>, version 1/);
  assert.match(page, /data-check="L6\.1"[^>]*>L6\.1[^<]* · partly<\/span>/);
  assert.match(page, /<td>L6\.1<\/td><td>Key format<\/td><td><span class="chip warn">partly<\/span><\/td>/);
  assert.match(read(dir, "stories/local-api.md"), /^Status: approved · version 1/m);
  assert.match(read(dir, "stories/local-api.md"), /L6\.1.*partly/);
});

test("a page that names another status than its brief still fails the build (K11.7)", (t) => {
  const dir = relayCopy(t);
  edit(dir, "stories/local-api.brief.md", /^status: .*$/m, "status: approved");
  const r = build(dir);
  assert.equal(r.ok, false);
  assert.match(r.out, /status "approved" doesn't match the page/);
});

test("only a status word at the end of a check is replaced, and a check nobody registered is left alone (K11.7)", () => {
  const word = (id) => ({ "A1.1": "proven", "A1.2": "not started" })[id];
  const line = (s) => settle(s, { word });
  const need = (id, chip) => `<table class="needs"><tr><td>${id}</td><td>It works</td><td>${chip}</td></tr></table>`;
  assert.equal(line(need("A1.1", '<span class="chip ok">done in 0.26.0</span>')), need("A1.1", '<span class="chip ok">proven · 0.26.0</span>'), "the release someone wrote stays");
  assert.equal(line(need("A1.2", '<span class="chip ok">done in 0.26.0</span>')), need("A1.2", '<span class="chip">not started</span>'));
  assert.equal(line('<span class="check" data-check="A1.1">A1.1 the job is done · not started</span>'), '<span class="check" data-check="A1.1">A1.1 the job is done · proven</span>');
  assert.equal(line('<span class="check" data-check="A1.2">A1.2 the <span>job</span> is done</span>'), '<span class="check" data-check="A1.2">A1.2 the <span>job</span> is done · not started</span>');
  assert.equal(line('<span class="check" data-check="A9.9">A9.9 x · done</span>'), '<span class="check" data-check="A9.9">A9.9 x · done</span>');
  const row = (a, b) => `<table class="needs"><tr><td>${a}</td><td>x</td><td><span class="chip ok">${b}</span></td></tr></table>`;
  assert.match(line(row("A1.1, A1.2", "done")), /<span class="chip warn">partly<\/span>/);
  assert.equal(line(row("No check", "done")), row("No check", "done"));
});

test("elements are found through unclosed paragraphs, void tags, comments and scripts", () => {
  const { kids, end } = childrenOf('a<p>one<div class="x"><br><img src="a>b"><!-- </div> --></div><script>"</div>"</script><p>two</p></main>rest');
  assert.deepEqual(kids.map((k) => k.tag), ["", "p", "div", "script", "p"]);
  assert.equal(end, 'a<p>one<div class="x"><br><img src="a>b"><!-- </div> --></div><script>"</div>"</script><p>two</p>'.length);
});

test("a page with parts missing keeps its layout, and the build says why (K11.8)", () => {
  const story = { title: "x", status: "approved", version: 1, steps: [], checkCount: 0, checksDone: 0 };
  const page = '<body><div class="page"><div class="flow-head"><h1>x</h1></div></div></body>';
  const r = arrange(page, { story, state: () => "done" });
  assert.equal(r.page, page);
  assert.match(r.problem, /class="story".*keeps its old layout/);
});

test("the screens are on the first view, on a desktop and on a phone, drawn from the steps themselves (K11.1, K11.6)", { skip }, async (t) => {
  const { dir } = built(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, height] of [[1280, 800], [390, 844], [360, 740]]) for (const slug of ["local-api", "hand-off"]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(pathToFileURL(join(dir, `flow-${slug}.html`)).href);
    const r = await page.evaluate(() => ({
      top: document.querySelector(".sp-strip").getBoundingClientRect().top,
      shots: [...document.querySelectorAll(".sp-shot > div")].map((d) => ({ w: d.getBoundingClientRect().width, device: d.closest(".sp-card").classList.contains("phone") ? "phone" : "desktop", own: [...document.querySelector(d.closest(".sp-card").getAttribute("href")).querySelectorAll(".frame")].map((f) => (f.classList.contains("phone") ? "phone" : "desktop")), box: d.parentElement.getBoundingClientRect().width })),
      drawn: [...document.querySelectorAll(".sp-steps .step")].filter((s) => s.querySelector(".frame")).length,
      ids: [...document.querySelectorAll("[id]")].map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i && !document.getElementById(id).closest("svg")),
      wide: document.documentElement.scrollWidth,
      tabbable: document.querySelectorAll(".sp-shot > div:not([inert])").length,
    }));
    assert.ok(r.top < height - 150, `${slug} ${width}: the strip starts at ${r.top}`);
    assert.equal(r.shots.length, r.drawn, `${slug} ${width}: every drawn step has its small screen`);
    for (const s of r.shots) {
      const wanted = width > 640 ? "desktop" : "phone";
      assert.equal(s.device, s.own.includes(wanted) ? wanted : s.own[0], `${slug} ${width}: the device's own screen when the step has one`);
      assert.ok(Math.abs(s.w - s.box) < 3);
    }
    assert.deepEqual(r.ids, [], "the copies carry no ids");
    assert.equal(r.tabbable, 0, "the copies can't be tabbed into");
    assert.ok(r.wide <= width);
    if (width < 640) {
      const more = await page.$(".sp-more");
      if (more) await more.click();
      const low = await page.$$eval(".sp-facts a, .sp-card, .sp-bar a, .sp-row > summary", (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent));
      assert.deepEqual(low, [], `${slug} ${width}: everything pressed is 44px tall`);
    }
    await page.close();
  }
});

test("a card opens its step, the bar follows the reading, and a link into a closed row opens it (K11.4, K11.5)", { skip }, async (t) => {
  const { dir } = built(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(pathToFileURL(join(dir, "flow-local-api.html")).href);
  await page.click('.sp-card[href="#step-3"]');
  await page.waitForFunction(() => document.querySelector(".sp-bar a.on")?.textContent === "3");
  await page.waitForFunction(() => document.getElementById("step-3").getBoundingClientRect().top < 200);
  const seen = await page.evaluate(() => ({ step: document.getElementById("step-3").getBoundingClientRect().top, bar: document.querySelector(".sp-bar").getBoundingClientRect().bottom }));
  assert.ok(seen.step >= seen.bar - 1 && seen.step < 200, `the step starts under the bar: ${JSON.stringify(seen)}`);
  await page.click(".sp-bar .sp-up");
  await page.waitForFunction(() => document.querySelector(".sp-strip").getBoundingClientRect().top > 0);
  await page.goto(`${pathToFileURL(join(dir, "flow-local-api.html")).href}#code-hygiene`);
  assert.equal(await page.isVisible("#code-hygiene"), true);
  assert.equal(await page.isVisible("#edges"), false, "the other rows stay closed");
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  assert.equal(await page.isVisible("#edges"), true, "printing opens them all");
});

test("without scripts the strip is a numbered list of links and every fact is shown (K11.2)", { skip }, async (t) => {
  const { dir } = built(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(pathToFileURL(join(dir, "flow-local-api.html")).href);
  assert.equal(await page.isVisible(".sp-card"), true);
  assert.equal(await page.isVisible(".sp-shot"), false);
  assert.equal(await page.isVisible(".sp-more"), false);
  assert.equal(await page.isVisible("text=Issues #21, #22"), true);
});

test("inside the storybook, a cited decision opens the decisions page at that decision", { skip }, async (t) => {
  const { dir } = built(t, (d) => edit(d, "stories/local-api.brief.md", /^status:/m, "depends_on: [flow-hand-off (D-7)]\nstatus:"));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${pathToFileURL(join(dir, "index.html")).href}#flow-local-api`);
  await page.frameLocator("#sb-frame").locator(".sb-cite", { hasText: "D-7" }).click();
  await page.waitForSelector('[data-dec-id="D-7"].sb-flash');
  assert.equal(new URL(page.url()).hash, "#decisions");
});
