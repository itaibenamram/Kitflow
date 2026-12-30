// The project's own part in the build: kit/project.mjs (adapters.mjs), the outside links a kit allows, and the number
// of steps, which only warns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { project, put, read, run, story } from "./made-up-shop.mjs";

function shop(t, own) {
  const dir = project();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  story(dir, "order", { number: 1, title: "Order a lamp", stores: "no", steps: [{ title: "Pick it", text: "Pick a lamp.", check: "R1.1", screen: "<p>LAMPS</p>" }] });
  if (own) put(dir, "kit/project.mjs", own);
  return dir;
}
const builds = (dir, ok = true) => { const r = run(dir, "build.mjs"); assert.equal(r.status, ok ? 0 : 1, r.out); return r.out; };
const setting = (dir, line) => put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^(outside_links:.*\n)?product:/m, `${line}\nproduct:`));

test("page() is what every script reads: the page, its text, the checks and ask", (t) => {
  const dir = shop(t, `export function page(source, { name, slug, type }) {
  if (name === "kit.html") throw new Error("the kit page is not passed");
  return type === "flow" ? source.replaceAll("LAMPS", "Brass lamps in " + slug).replace("Pick it", "Pick a brass one").replaceAll("it works</span>", "a lamp is picked</span>") : source;
}\n`);
  builds(dir);
  assert.match(read(dir, "kit/flow-order.html"), /Brass lamps in order/);
  assert.match(read(dir, "kit/stories/checks.md"), /R1\.1 \| a lamp is picked/);
  assert.match(run(dir, "ask.mjs", "find", "brass").out, /Order a lamp/);
  assert.match(read(dir, "kit/src/flow-order.html"), /LAMPS/, "the file itself stays");
  assert.equal(run(dir, "validate.mjs").status, 0);
});

test("what page() returns has to pass every rule", (t) => {
  const dir = shop(t, `export const page = (source) => source.replace("LAMPS", '<b style="color:#abc">Lamps</b>');\n`);
  assert.match(builds(dir, false), /src\/flow-order\.html: raw color outside kit\.css/);
  assert.match(run(dir, "validate.mjs").out, /raw color outside kit\.css/);
});

test("check() adds errors and warnings from plain facts, in the build and in validate.mjs", (t) => {
  const dir = shop(t, `import { SETTLED } from "./validate.mjs";
export async function check(kit) {
  return {
    errors: kit.pages.some((p) => p.html.includes("LAMPS")) && SETTLED.length ? ["no page may shout"] : [],
    warnings: [JSON.stringify({ stories: kit.stories, checks: kit.checks.slice(0, 1), decisions: kit.decisions, tables: kit.tables })],
  };
}\n`);
  builds(dir, false);
  for (const script of ["build.mjs", "validate.mjs"]) {
    const { out, status } = run(dir, script);
    assert.equal(status, 1, script);
    assert.match(out, /^ERROR no page may shout$/m);
    const facts = JSON.parse(out.match(/^warn {2}(\{"stories".*)$/m)[1]);
    assert.deepEqual(facts.stories[0], { slug: "order", title: "Order a lamp", number: 1, status: "in development", version: 1, steps: facts.stories[0].steps });
    assert.deepEqual(facts.stories[0].steps[0], { number: "1", title: "Pick it", checks: ["R1.1"] });
    assert.deepEqual(facts.checks, [{ id: "R1.1", check: "it works", status: "not started", story: "order" }]);
    assert.deepEqual([facts.decisions, facts.tables], [[], []]);
  }
});

test("a mistake in project.mjs stops the build and names the file", (t) => {
  const dir = shop(t);
  for (const [own, why] of [
    ["export const page = (", /project\.mjs: can't be loaded/],
    ["export const pages = 1;", /project\.mjs: exports none of page, check, runTests, startApp, signIn/],
    ["export const page = 1;", /project\.mjs: page must be a function/],
    ["export const page = () => {};", /project\.mjs: page\(\) gave undefined for src\/flow-order\.html/],
    ["export const page = async (s) => s;", /project\.mjs: page\(\) gave a promise/],
    ["export function page() { throw new Error('no lamps'); }", /project\.mjs: page\(\) failed on src\/flow-order\.html: no lamps/],
    ["export const check = () => ['x'];", /project\.mjs: check\(\) must return/],
    ["export const check = () => ({ error: ['x'] });", /project\.mjs: check\(\) must return/],
    ["export const check = () => { throw new Error('no lamps'); };", /project\.mjs: check\(\) failed: no lamps/],
  ]) {
    put(dir, "kit/project.mjs", own);
    assert.match(builds(dir, false), why, own);
    const v = run(dir, "validate.mjs");
    assert.equal(v.status, 1, own);
    assert.match(v.out, why, own);
    if (!/check/.test(own)) { const a = run(dir, "ask.mjs", "next"); assert.equal(a.status, 1, own); assert.match(a.out, why, own); }
  }
});

test("a file that can't be loaded leaves the pages as they were", (t) => {
  const dir = shop(t, "export const page = (");
  builds(dir, false);
  assert.ok(!existsSync(join(dir, "kit/flow-order.html")));
});

test("outside_links lists the only addresses a page may link to, and nothing is loaded from them", (t) => {
  const dir = shop(t), ask = "https://example.com/tool?id=1&x=2#/part";
  const page = read(dir, "kit/src/flow-order.html"), put1 = (html) => put(dir, "kit/src/flow-order.html", page.replace("<p>LAMPS</p>", html));
  put1(`<a href="${ask.replaceAll("&", "&amp;")}">Tool</a>`);
  assert.match(builds(dir, false), /outside link/);
  setting(dir, `outside_links: [${ask}]`);
  builds(dir);
  assert.match(read(dir, "kit/flow-order.html"), /example\.com\/tool/);
  for (const html of [`<a href="https://example.com/tool">Tool</a>`, `<img src="${ask}">`, `<svg><use href="${ask}"/></svg>`]) { put1(html); assert.match(builds(dir, false), /outside link/, html); }
  put1("<p>LAMPS</p>");
  for (const v of ["https://example.com/", "[example.com]", "[javascript:alert(1)]"]) { setting(dir, `outside_links: ${v}`); assert.match(builds(dir, false), /outside_links needs whole addresses/, v); }
});

test("a story outside 3 to 9 steps warns, and one with none still fails", (t) => {
  const dir = shop(t);
  const step = (n) => ({ title: `Moment ${n}`, text: "It moves on.", check: `R1.${n}`, screen: "<p>Lamps</p>" });
  story(dir, "order", { number: 1, title: "Order a lamp", stores: "no", steps: Array.from({ length: 11 }, (_, i) => step(i + 1)) });
  assert.match(builds(dir), /warn {2}src\/flow-order\.html: 11 steps; a story has 3–9/);
  const page = read(dir, "kit/src/flow-order.html");
  put(dir, "kit/src/flow-order.html", page.replace(/<section class="step"[\s\S]*<\/section>\n<\/div>/, "</div>"));
  assert.match(builds(dir, false), /ERROR src\/flow-order\.html: no steps/);
});
