// Where a kit's parts are used and what in the kit needs attention (K15), on the Relay kit and the game example. The
// panel, the way back and the drawer are tried in a real browser in smoke.test.mjs.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kitUse, partNameProblems, readKit, usesBySection } from "../core/assets/parts.mjs";
import { ask, build, relayKit, takeMarksOff } from "./made-up-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (dir, f) => readFileSync(join(dir, f), "utf8");
const edit = (dir, f, change) => writeFileSync(join(dir, f), change(read(dir, f)));
const json = (dir, ...args) => JSON.parse(ask(dir, ...args, "--json").stdout);
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

let relay, game;
before(() => {
  relay = relayKit();
  game = mkdtempSync(join(tmpdir(), "kitflow-game-parts-"));
  cpSync(join(root, "examples/game-inventory"), game, { recursive: true, filter: (p) => !p.includes("/.godot") });
  for (const dir of [relay, join(game, "kit")]) {
    const run = build(dir);
    assert.equal(run.status, 0, run.out);
    assert.match(run.out, /note {2}the kit has \d+ things that need attention: node kit\/ask\.mjs attention\n[\s\S]*valid/);
  }
});
after(() => [relay, game].forEach((d) => rmSync(d, { recursive: true, force: true })));

// A tiny kit and its stories, for the rules the examples don't reach.
const CSS = `.row{} .mute{}\n/* ===== Controls ===== */ .btn{} .chip{}\n/* ===== Product components ===== */ .toast{} .act{} .big{} .loose{} .once{} .card{} .hd{} .bd{} .ft{} .pic{}`;
const fig = (attrs, demo, caption = "A rule.") => `<figure ${attrs}>${demo}<figcaption>${caption}</figcaption></figure>`;
const kitOf = (...figs) => `<div class="page"><h1>Kit</h1><h2 id="foundations">Foundations</h2>${fig("", '<i class="row"></i>', "Tokens")}<h2 id="parts">Parts</h2>${figs.join("")}</div>`;
const story = (slug, ...steps) => ({ slug, steps: steps.map((drawn, i) => ({ num: String(i + 1), drawn, parts: [] })) });
const TOAST = fig('data-part="toast"', '<b class="toast"><i class="act"></i></b>');

test("a part's uses are every step whose screens draw its class, by section, and the count says it is an estimate (K15.7)", () => {
  const wi = json(relay, "part", "wi");
  assert.equal(wi.estimate, true);
  // Counted again by hand from the built pages, captions left out.
  for (const u of wi.uses) {
    const steps = read(relay, `flow-${u.story}.html`).split(/<section[^>]*class="[^"]*\bstep\b/).slice(1).map((s) => s.split("</section>")[0]);
    assert.deepEqual(steps.flatMap((s, i) => (/class="wi[ "]/.test(s) ? [String(i + 1)] : [])), u.steps);
  }
  assert.ok(wi.stories > 0 && wi.steps >= wi.stories);
  const list = [["b", ["1"]], ["a", ["2", "3"]], ["c", ["1"]]];
  const stories = [{ slug: "a", sectionTitle: "One" }, { slug: "b", sectionTitle: "Two" }, { slug: "c", epicTitle: "Epic" }];
  assert.deepEqual(usesBySection(list, { sections: [{ title: "One" }, { title: "Two" }], stories }).map((g) => [g.title, g.list.map((u) => u.story.slug)]), [["One", ["a"]], ["Two", ["b"]], ["Not yet placed", ["c"]]]);
  assert.deepEqual(usesBySection(list.slice(2), { sections: [], stories }).map((g) => g.title), ["Epic"], "no sections: by epic");
  // A game's parts are placed by name, so the count is exact.
  const bag = json(join(game, "kit"), "part", "bag-grid");
  assert.deepEqual([bag.estimate, bag.stories, bag.steps], [false, 1, 5]);
  assert.doesNotMatch(ask(join(game, "kit"), "part", "bag-grid").stdout, /estimate/);
});

test("the kit page starts with what needs attention: unused, unexplained, alike and unnamed, or one line when nothing does (K15.9)", () => {
  const card = (name, more = "") => fig(`data-part="${name}"${more}`, `<div class="card ${name}"><b class="hd"></b><b class="bd"></b><b class="ft"></b><b class="btn"></b></div>`);
  const page = kitOf(TOAST, card("pic"), fig("", '<p class="chip"></p>', "A chip. It is small."));
  const drawn = [story("a", ["loose", "toast big"], ["once"]), story("b", ["loose"])];
  const at = kitUse(page, drawn, CSS);
  assert.deepEqual(at.findings.map((f) => [f.kind, f.name]), [["unused", "Pic"], ["unexplained", "loose"], ["unexplained", "once"], ["no name", "A chip"]]);
  assert.ok(!at.findings.some((f) => f.name === "big"), "a class that always sits on a named part is a variant of it");
  const pair = kitOf(card("card"), card("pic"));
  assert.deepEqual(kitUse(pair, [], CSS).findings.map((f) => [f.kind, f.name, f.same, f.all]), [["alike", "Card, Pic", 5, 6]]);
  assert.deepEqual(kitUse(kitOf(card("card"), card("pic", ' data-apart="card: opens over the page"')), [], CSS).findings, [], "a reason on either figure settles it");

  const html = read(relay, "kit.html");
  assert.ok(html.indexOf("</p>") < html.indexOf('id="kit-attention"') && html.indexOf('id="kit-attention"') < html.indexOf("<h2"), "after the intro, before the first section");
  const said = json(relay, "attention").findings;
  assert.match(words(html.split('id="kit-attention"')[1].split('id="kit-reach"')[0]), new RegExp(`Needs attention ${said.length} No story uses it Agent never drawn in a story Open`));
  // Everything named and drawn: one line, on the page and in the terminal, and no note from the build.
  const fine = relayKit((dir) => {
    const drop = said.filter((f) => f.kind === "unused").map((f) => f.part);
    edit(dir, "src/kit.html", (s) => s.replace(/ *<figure[\s\S]*?<\/figure>\n/g, (f) => (drop.includes(`part-${f.match(/data-part="([^"]*)"/)?.[1]}`) ? "" : f)));
    edit(dir, "src/kit.html", (s) => s.replace(/(<h2 id="window">)/, `${fig('data-part="origin"', '<span class="origin">a</span>')}\n$1`));
  });
  try {
    const run = build(fine);
    assert.equal(run.status, 0, run.out);
    assert.deepEqual(json(fine, "attention").findings, []);
    assert.doesNotMatch(run.out, /need attention/);
    assert.match(read(fine, "kit.html"), /Needs attention<\/div><p>Nothing to fix: every part has a name and a story that uses it/);
    assert.match(ask(fine, "attention").stdout, /^Nothing in the kit needs attention/);
  } finally {
    rmSync(fine, { recursive: true, force: true });
  }
});

test("under it are the parts whose change reaches the most stories, and nothing on either list fails the build (K15.10)", () => {
  const reach = json(relay, "attention").reach;
  assert.equal(reach.length, 4);
  assert.deepEqual([...reach].sort((a, b) => b.stories - a.stories || b.steps - a.steps), reach);
  const html = read(relay, "kit.html");
  assert.match(words(html.split('id="kit-reach"')[1].split("<h2")[0]), new RegExp(`A change here reaches the most ${reach[0].name} ${reach[0].stories} stor`));
  // Every part unnamed, as in a kit from before this story: it builds, and says so in a note.
  const old = relayKit((dir) => { takeMarksOff(dir); edit(dir, "kit.brief.md", (s) => s.replace(/\n---/, "\ndesigner: off\n---")); edit(dir, "src/kit.html", (s) => s.replace(/ data-part="[^"]*"/g, "").replace(/\n *<h3>[^<]*<\/h3>/g, "")); });
  try {
    const run = build(old);
    assert.equal(run.status, 0, run.out);
    assert.match(run.out, /valid · 0 warning/);
    assert.equal(json(old, "attention").findings.filter((f) => f.kind === "no name").length, 18, "all but the foundations");
    assert.match(read(old, "kit.html"), /<summary>13 more<\/summary>/, "five of a kind, the rest a press away");
  } finally {
    rmSync(old, { recursive: true, force: true });
  }
});

test("ask part prints the rule, the markup and every story and step; an unknown name lists the closest and exits 1 (K15.11)", () => {
  const r = ask(relay, "part", "wi");
  assert.equal(r.status, 0);
  const line = read(relay, "src/kit.html").split("\n").findIndex((l) => l.includes('data-part="wi"')) + 1;
  const wi = json(relay, "part", "wi");
  assert.match(r.stdout, /^Work card \(wi\) is used in \d+ stor(?:y|ies), \d+ steps?, by its class \(an estimate\)\. Work and decisions\n\nPlace {4}not yet: .*\nMarkup {3}\.wi\(\.hd\(.*\nCode {5}none linked: .*\nRule {5}\S/);
  assert.match(r.stdout, new RegExp(`kit/src/kit\\.html, line ${line}, and`));
  for (const u of wi.uses) assert.ok(r.stdout.includes(`${u.name} ${u.steps.join(", ")}`), u.name);
  assert.equal(ask(relay, "part", "work", "card").stdout, r.stdout, "by its name too");
  assert.equal(ask(relay, "part", "part-wi").stdout, r.stdout, "or its address");
  const miss = ask(relay, "part", "tost");
  assert.equal(miss.status, 1);
  assert.match(miss.stdout, /^No part "tost"\. Closest: toast \(Toast\), /);
  assert.equal(ask(relay, "part").status, 1);
  assert.match(ask(join(game, "kit"), "part", "bag-grid").stdout, /Markup {3}<img data-part="bag-grid">/);
});

test("ask attention prints the kit page's two lists, each line with what to do about it (K15.12)", () => {
  for (const dir of [relay, join(game, "kit")]) {
    const r = ask(dir, "attention", "--all");
    const { findings, reach } = json(dir, "attention");
    assert.equal(r.status, 0);
    assert.match(r.stdout, new RegExp(`^${findings.length} things in the kit need attention: `));
    const page = words(read(dir, "kit.html").split('id="kit-attention"')[1].split("<h2")[0]);
    let from = 0;
    for (const f of findings) {
      assert.ok(f.fix, f.name);
      assert.ok(r.stdout.split("\n").some((l) => l.startsWith(f.kind) && l.includes(f.name) && l.endsWith(f.fix)), f.name);
      const at = page.indexOf(f.name, from);
      assert.ok(at >= 0, `${f.name} is on the page, in the same order`);
      from = at;
    }
    for (const p of reach) assert.ok(page.includes(p.name) && r.stdout.includes(p.name), p.name);
  }
});

test("names: a figure's own heading, the heading above it, data-part, its id, the bold words it starts with, its first words", () => {
  const name = (html) => readKit(`<h2>Parts</h2>${html}`).parts[0].name;
  assert.equal(name(`<h3>Above</h3>${fig('data-part="toast"', '<h3>Own</h3><b class="toast"></b>')}`), "Own");
  assert.equal(name(`<h3>Above</h3>${fig('data-part="toast"', "")}`), "Above");
  assert.equal(name(fig('data-part="snack-bar"', "")), "Snack bar");
  assert.equal(name(fig('id="part-icon-row"', "")), "Icon row");
  assert.equal(name(fig("", "", "<b>One line per story</b>, never two.")), "One line per story");
  assert.equal(name(fig("", "", "A sheet, <b>over the page</b>.")), "A sheet");
  // A game part holds a figure for each device and is one part.
  assert.equal(readKit(read(join(game, "kit"), "kit.html")).parts.length, 16);
  assert.deepEqual(partNameProblems(readKit(kitOf(TOAST, TOAST, fig('data-part="gone"', '<b class="act"></b>')))).map((p) => p.match(/data-part="(\w+)"(.{12})/).slice(1)), [["toast", "; a part has "], ["gone", " is no class"]].map(([a, b]) => [a, b.slice(0, 12)]));
});
