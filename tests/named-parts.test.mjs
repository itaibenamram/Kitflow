// Screens drawn from the kit's own parts, by name (K18): what a mark on the kit page gives a story, what the build
// refuses, what an approved story keeps, and what an agent reads before it changes a part. The panel is tried in a real
// browser in smoke.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kitUse } from "../core/assets/parts.mjs";
import { expandScreens, readParts, readScreens } from "../core/assets/screens.mjs";
import { parseFlow, screensOf } from "../core/assets/validate.mjs";
import { ask, build, relayKit, takeMarksOff } from "./made-up-kit.mjs";
import { relayCss } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (dir, f) => readFileSync(join(dir, f), "utf8");
function edit(dir, f, from, to) {
  const was = read(dir, f), now = was.replace(from, to);
  assert.notEqual(now, was, `${f}: nothing matched ${from}`);
  writeFileSync(join(dir, f), now);
}
/** These tests take buttons off the screen, so the links that name them come off too; tests/play.test.mjs holds the links. */
const noLinks = (dir) => writeFileSync(join(dir, "src/flow-hand-off.html"), read(dir, "src/flow-hand-off.html").replace(/ data-(?:go|then|answers)="[^"]*"/g, ""));
const relay = (t, prepare) => { const dir = relayKit((d) => { noLinks(d); return prepare?.(d); }); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
const ok = (dir) => { const run = build(dir); assert.equal(run.status, 0, run.out); return run.out; };
const errors = (dir) => build(dir).out.split("\n").filter((l) => l.startsWith("ERROR"));
const json = (dir, ...args) => JSON.parse(ask(dir, ...args, "--json").stdout);
const HAND = "src/flow-hand-off.html", KIT = "src/kit.html";
const BTN = '<kit-part use="btn">Cancel</kit-part>';
// A button only step 2 of the hand-off story shows.
const inStep2 = (dir, markup) => edit(dir, HAND, BTN, markup);
const setStatus = (dir, slug, status) => edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}`);
const TOAST = '<kit-part name="toast"><span class="toast"><svg class="i"></svg><kit-slot name="words">Sample</kit-slot><span class="act"><kit-slot name="action" optional>Undo</kit-slot></span></span></kit-part>';

// A small kit in memory: marked parts drawn on a page of its own.
function parts(t, ...marked) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-parts-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "kit.css"), relayCss());
  cpSync(join(root, "examples/relay/src/screens"), join(dir, "src/screens"), { recursive: true });
  writeFileSync(join(dir, KIT), marked.map((m) => `<figure data-part="${m.match(/name="([^"]*)"/)[1]}">${m}<figcaption>A rule.</figcaption></figure>`).join("\n"));
  return readParts(dir);
}
const page = (body) => `<section class="step"><div class="frame desktop">${body}</div><div class="cap"><span class="num">1</span><div><h3>T</h3><p>Says.</p></div></div></section>`;
const frame = (html) => html.match(/<div class="frame desktop">([\s\S]*?)<\/div><div class="cap">/)[1];

test("a part's stories are grouped by what a change does to them: take it, keep it, or not reached, the last an estimate (K18.1)", () => {
  const step = (num, placed, own = []) => ({ num, placed, own, drawn: ["toast"], parts: [] });
  const stories = [
    { slug: "new", settled: false, steps: [step("1", [["toast", ""]]), step("2", [["toast", "room@1"]])] },
    { slug: "old", settled: true, steps: [step("3", [["toast", ""]], ["toast"])] },
    { slug: "copy", settled: true, steps: [step("1", [], ["toast big"]), step("2", [], ["toast"])] },
    { slug: "drawn-on-open", settled: false, steps: [step("1", [["toast", "room@2"]])] },
  ];
  const figure = '<h2 id="p">P</h2><figure data-part="toast"><b class="toast"></b><figcaption>A rule.</figcaption></figure>';
  const use = (over) => kitUse(figure, stories, "", { marked: new Map([["toast", {}]]), locked: { "room@1": {} }, ...over }).parts[0];
  assert.deepEqual(use().groups.map(({ kind, title, estimate, uses }) => [kind, title, Boolean(estimate), uses]), [
    ["changes", "2 stories change with it", false, [["new", ["1"]], ["drawn-on-open", ["1"]]]],
    ["keeps", "2 stories keep today's toast", false, [["new", ["2"]], ["old", ["3"]]]],
    ["by hand", "1 older story was drawn by hand", true, [["copy", ["1", "2"]]]],
  ]);
  assert.equal(use({ marked: new Map() }).groups, undefined, "a part nobody marked is counted by its class, as before");
});

test("ask part prints the line to paste, each place and the looks, and what a change reaches; an unmarked part prints its markup (K18.2)", (t) => {
  const dir = relay(t);
  ok(dir);
  const btn = ask(dir, "part", "btn").stdout;
  assert.match(btn, /^Icon buttons and buttons \(btn\) is placed by name in 2 stories, 6 steps\. Foundations\n/);
  assert.match(btn, /\nPlace    <kit-part use="btn" is="primary">Cancel<\/kit-part>\n {9}words +needed: goes inside the tag\nLooks    primary, ghost, dis;/);
  assert.match(btn, /\nIf it changes\nchanges  /);
  const toast = ask(dir, "part", "toast").stdout;
  assert.match(toast, /<kit-part use="toast" action="Undo">Ben added · reviews from the next track<\/kit-part>/);
  assert.match(toast, /\n {9}action +optional: action="…", left out, nothing is drawn\n/);
  const data = json(dir, "part", "roster-row");
  assert.deepEqual(data.places.map((p) => [p.name, p.needed])[0], ["orb", true]);
  assert.match(data.place, /^<kit-part use="roster-row" who="Ava"[^>]*>…<\/kit-part>$/, "one look is a state, and markup a story may leave out isn't in the line");
  assert.equal(data.uses[0].change, "changes");
  // The line it prints is one the build takes.
  inStep2(dir, json(dir, "part", "toast").place);
  ok(dir);
  const menu = ask(dir, "part", "menu").stdout;
  assert.match(menu, /\nPlace    not yet: mark its words in \S*kit\/src\/kit\.html, line \d+, and it can be placed by name\nMarkup   \.menu\(/);
  assert.match(read(dir, "parts.md"), /`<kit-part use="btn" is="primary">Cancel<\/kit-part>`/);
});

test("a placed part is the kit's own markup with the story's words, in frames, pieces, parts and app screens, and no kit- tag is left (K18.3)", (t) => {
  const kit = parts(t, TOAST, '<kit-part name="btn" looks="primary ghost"><span class="btn"><kit-slot name="words">Save</kit-slot></span></kit-part>', '<kit-part name="menu"><div class="menu"><kit-slot name="rows">rows</kit-slot><kit-part use="btn">Close</kit-part></div></kit-part>');
  assert.deepEqual(kit.problems, []);
  const draw = (body, screens = new Map()) => { const r = expandScreens(page(body), screens, kit.parts, kit.names); assert.deepEqual(r.errors, []); return frame(r.html); };
  assert.equal(draw('<kit-part use="toast" action="Undo">Moved to <b>Groceries</b></kit-part>'), '<span class="toast" data-kit-part="toast"><svg class="i"></svg>Moved to <b>Groceries</b><span class="act">Undo</span></span>');
  assert.equal(draw('<kit-part use="toast">Saved</kit-part>'), '<span class="toast" data-kit-part="toast"><svg class="i"></svg>Saved</span>', "an optional place left out goes with its element");
  assert.equal(draw('<kit-part use="btn" is="primary">Go</kit-part>'), '<span class="btn primary" data-kit-part="btn">Go</span>');
  assert.match(draw('<kit-part use="toast" action="a < b & c &amp; d">x</kit-part>'), /a &lt; b &amp; c &amp; d/, "short words are words, never markup");
  assert.match(draw('<kit-part use="menu"><kit-fill slot="rows"><kit-part use="btn" is="ghost">One</kit-part></kit-fill></kit-part>'), /^<div class="menu" data-kit-part="menu"><span class="btn ghost" data-kit-part="btn">One<\/span><span class="btn" data-kit-part="btn">Close<\/span><\/div>$/);
  assert.equal(draw('<kit-piece name="a"><kit-part use="btn"><kit-slot name="w">One</kit-slot></kit-part></kit-piece><kit-piece use="a"><kit-fill slot="w">Two</kit-fill></kit-piece>'), '<span class="btn" data-kit-part="btn">One</span><span class="btn" data-kit-part="btn">Two</span>');

  // Relay's room places its members row; every device a step draws gets the part.
  const dir = relay(t, (d) => {
    const room = "src/screens/room.v2.html";
    edit(d, room, /$/, `<template data-frame="phone" data-without="title bar, rooms, room header, messages: a small test screen"><div class="frame phone"><div class="tabbar"></div><div data-region="members"><kit-part use="roster-row" who="Eli" job="planner" harness="B" model="m" effort="high" status="off"><span class="av">E</span></kit-part></div><kit-slot name="over"></kit-slot></div></template>`);
    edit(d, HAND, '<kit-screen use="room@2" height-desktop="520">', '<kit-screen use="room@2" height-desktop="520"><kit-fill slot="over"><kit-part use="toast">Sent to billing</kit-part></kit-fill>');
  });
  ok(dir);
  const built = read(dir, "flow-hand-off.html");
  const first = built.split(/<section[^>]*class="step/)[1];
  assert.equal(first.match(/data-kit-part="toast"[^>]*>(?:<svg[\s\S]*?<\/svg>)Sent to billing/g).length, 2, "desktop and phone");
  assert.equal(first.match(/data-kit-part="roster-row" data-kit-from="room@2"/g).length, 2);
  for (const f of ["flow-hand-off.html", "kit.html", "screen-room.html", "stories/hand-off.md"]) assert.doesNotMatch(read(dir, f), /<\/?kit-(?:part|slot|fill)/, f);
  assert.match(read(dir, "kit.html"), /<span class="toast">[\s\S]*?Ben added · reviews from the next track<span class="act">Undo<\/span><\/span>/, "the kit page shows its samples");
  const plain = parseFlow(built);
  assert.equal(screensOf(built), screensOf(built.replace(/ data-kit-(?:part|from)="[^"]*"/g, "")), "a design review sees no difference in the mark");
  assert.ok(plain.steps[0].placed.some(([name, from]) => name === "roster-row" && from === "room@2"));
});

test("an unknown part, place or look and an empty needed place fail the build, by step and with the closest name; so does a wrong mark (K18.4)", (t) => {
  const dir = relay(t);
  for (const [markup, said] of [
    ['<kit-part use="tost">x</kit-part>', /no part "tost"; closest: toast, \w/],
    ['<kit-part use="toast"></kit-part>', /toast needs its words; write them inside the tag/],
    ['<kit-part use="toast" undo="Undo">x</kit-part>', /toast has no place "undo"; it has words, action/],
    ['<kit-part use="btn" is="danger">x</kit-part>', /btn has no look "danger"; it has primary, ghost, dis/],
    ['<kit-part use="roster-row" job="planner" harness="B" model="m" effort="high" status="off">E</kit-part>', /roster-row needs its who; write who="…", or a <kit-fill slot="who">/],
    ['<kit-part use="toast" words="a">b</kit-part>', /toast: words is given twice/],
    ['<kit-part use="menu">x</kit-part>', /menu isn't marked yet; mark its words on the kit page first/],
    ['<kit-part name="btn"><span class="btn">x</span></kit-part>', /<kit-part name="btn"> marks a part, which is done on the kit page/],
  ]) {
    inStep2(dir, markup);
    const out = errors(dir);
    assert.equal(out.length, 1, `${markup}: ${out.join("\n")}`);
    assert.match(out[0], new RegExp(`src/flow-hand-off\\.html: step 2: ${said.source}`), markup);
    edit(dir, HAND, markup, BTN);
  }
  ok(dir);
  const wrong = (mark) => parts(t, mark).problems.join("\n");
  const toast = (inner) => `<kit-part name="toast">${inner}</kit-part>`;
  assert.match(wrong(toast('<span class="toast">a <kit-slot name="action" optional>Undo</kit-slot></span>')), /"action" is optional, so it goes alone in an element of its own/);
  assert.match(wrong(toast('<span class="toast"><kit-slot name="words" optional>x</kit-slot></span>')), /"words" is optional, so it goes alone/, "the part itself never goes");
  assert.match(wrong(toast('<span class="toast">a</span><b>b</b>')), /holds one element/);
  assert.match(wrong(toast('<span class="note">a</span>')), /its element needs the class "toast"/);
  assert.match(wrong(toast('<span class="toast"><kit-slot name="use">a</kit-slot></span>')), /a place needs a name of its own/);
  assert.match(wrong('<kit-part name="btn" looks="nope"><span class="btn">a</span></kit-part>'), /look "nope" is no class in kit\.css/);
  edit(dir, KIT, '<kit-slot name="words">Cancel', '<kit-slot name="is">Cancel');
  assert.match(errors(dir).join("\n"), /src\/kit\.html: <kit-part name="btn">/);
});

test("a marked part copied by hand fails a story for approval unless the step says why, in its caption; an app screen's markup and approved stories don't (K18.5)", (t) => {
  const dir = relay(t);
  inStep2(dir, '<span class="btn">Cancel</span>');
  assert.deepEqual(errors(dir), ['ERROR src/flow-hand-off.html: step 2: btn is drawn by hand; place it with <kit-part use="btn">, or give the reason on the step: data-by-hand="btn: …"']);
  edit(dir, HAND, /<section class="step">/, '<section class="step" data-by-hand="btn: the old one, to compare it with the new one">');
  ok(dir);
  assert.match(read(dir, "flow-hand-off.html"), /<p class="xs mute kit-reason">Drawn by hand: btn, the old one, to compare it with the new one<\/p>/);
  assert.match(read(dir, "stories/hand-off.md"), /Drawn by hand: btn, the old one/);
  assert.doesNotMatch(read(dir, "flow-hand-off.html"), /data-kit-copy/);
  edit(dir, HAND, 'data-by-hand="btn: the old one, to compare it with the new one"', 'data-by-hand="btn: n/a"');
  assert.match(errors(dir).join("\n"), /step 2: btn is drawn by hand/, "n/a is not a reason");
  setStatus(dir, "hand-off", "approved");
  assert.doesNotMatch(build(dir).out, /drawn by hand/, "an approved story is never asked");
  // Typed inside an app screen, the part is the screen's.
  const own = relay(t, (d) => edit(d, "src/screens/room.v2.html", '<kit-slot name="over">', '<span class="btn">Invite</span><kit-slot name="over">'));
  ok(own);
});

test("ask screen prints the line that draws a screen, every place with what it shows, and its stories; a wrong name lists the closest and exits 1 (K18.6)", (t) => {
  const dir = relay(t);
  ok(dir);
  const out = ask(dir, "screen", "room");
  assert.equal(out.status, 0);
  assert.match(out.stdout, /^Room, version 2 \(room@2\), desktop, is drawn in 1 story, 4 steps\n\nPlace    <kit-screen use="room@2"><\/kit-screen>\nChange   <kit-fill slot="\w+" add="after">/);
  assert.match(out.stdout, /\n {9}title +"wallet-api \/ planning"\n/);
  assert.match(out.stdout, /\n {9}over +empty, for a dialog, a drawer or a toast\n/);
  assert.match(out.stdout, /\nUsed     Hand off[^\n]* 1, 2, 3, 4\n/);
  assert.deepEqual([json(dir, "screen", "room").stories, json(dir, "screen", "room@1").stories], [1, 0], "a version is counted by itself");
  assert.match(ask(dir, "screen", "room@1").stdout, /room\.v1\.html; room@2 is newer/);
  const miss = ask(dir, "screen", "roam");
  assert.deepEqual([miss.status, miss.stdout.split("\n")[0]], [1, 'No screen "roam". Closest: room, settings']);
  setStatus(dir, "hand-off", "approved");
  build(dir);
  assert.match(ask(dir, "screen", "room").stdout, /approved stories use it, so a new look is version 3/);
});

test("after a part changes, stories for approval take it, approved ones keep theirs until a new version, and so do locked app screens (K18.7)", (t) => {
  const dir = relay(t, (d) => setStatus(d, "local-api", "approved"));
  ok(dir);
  const kept = JSON.parse(read(dir, "src/approved-parts.json"));
  assert.deepEqual([Object.keys(kept.stories), kept.stories["local-api"].version, Object.keys(kept.stories["local-api"].parts), Object.keys(kept.screens)], [["local-api"], 1, ["btn"], ["settings@1"]]);
  const before = read(dir, "flow-local-api.html"), lock = read(dir, "src/screens/approved.json"), file = read(dir, "src/approved-parts.json");
  edit(dir, KIT, '<span class="btn"><kit-slot name="words">Cancel</kit-slot></span>', '<span class="btn"><i class="new-mark"></i><kit-slot name="words">Cancel</kit-slot></span>');
  edit(dir, "kit.css", /$/, "\n.new-mark{}\n");
  ok(dir);
  const steps = (f) => read(dir, f).slice(read(dir, f).indexOf('<div class="steps')).match(/<section[^>]*class="step[\s\S]*?<\/section>/g).join("");
  const was = before.slice(before.indexOf('<div class="steps')).match(/<section[^>]*class="step[\s\S]*?<\/section>/g).join("");
  assert.equal(steps("flow-local-api.html"), was, "the approved story is drawn as it was approved");
  assert.match(steps("flow-hand-off.html"), /data-kit-part="btn"><i class="new-mark">/);
  assert.deepEqual([read(dir, "src/screens/approved.json"), read(dir, "src/approved-parts.json")], [lock, file], "and nothing it keeps is written again");
  const btn = json(dir, "part", "btn");
  assert.deepEqual([...new Set(btn.uses.map((u) => `${u.story} ${u.change}`))], ["hand-off changes", "local-api keeps"]);
  // Another story on the locked screen gets the screen's own button as it was.
  const { html } = expandScreens(page('<kit-screen use="settings@1"></kit-screen>'), readScreens(dir), readParts(dir).parts);
  assert.doesNotMatch(html, /new-mark/);
  // In development is still approved; a new version for approval takes the kit's newest.
  setStatus(dir, "local-api", "in development");
  build(dir);
  assert.equal(steps("flow-local-api.html"), was);
  edit(dir, "stories/local-api.brief.md", "version: 1", "version: 2");
  setStatus(dir, "local-api", "for approval");
  build(dir);
  assert.match(steps("flow-local-api.html"), /data-kit-part="btn"><i class="new-mark">/);
  setStatus(dir, "local-api", "approved");
  build(dir);
  assert.equal(JSON.parse(read(dir, "src/approved-parts.json")).stories["local-api"].version, 2);
  assert.match(read(dir, "src/approved-parts.json"), /new-mark/);
});

test("a kit with nothing marked, a page that places nothing and a game kit build as before, with no new error, warning or file (K18.8)", (t) => {
  const none = expandScreens('<p class="toast">a < b</p>\n<section class="step" data-no-screen="an API call">x</section>', new Map());
  assert.equal(none.html, '<p class="toast">a < b</p>\n<section class="step" data-no-screen="an API call">x</section>', "byte for byte");
  const kit = parts(t, TOAST);
  const plain = page('<span class="note">x</span>');
  assert.equal(expandScreens(plain, new Map(), kit.parts, kit.names).html, plain, "also when the kit has marked parts");
  const game = mkdtempSync(join(tmpdir(), "kitflow-game-named-"));
  t.after(() => rmSync(game, { recursive: true, force: true }));
  cpSync(join(root, "examples/game-inventory"), game, { recursive: true, filter: (p) => !p.includes("/.godot") });
  const unmarked = relay(t, takeMarksOff);
  for (const dir of [unmarked, join(game, "kit")]) {
    const out = ok(dir);
    assert.doesNotMatch(out, /by hand|kit-part/);
    assert.ok(!existsSync(join(dir, "src/approved-parts.json")));
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".html"))) assert.doesNotMatch(read(dir, f), /\sdata-kit-(?:part|from|copy)="/, f);
    if (existsSync(join(dir, "parts.md"))) assert.doesNotMatch(read(dir, "parts.md"), /kit-part/);
  }
});

test("ask attention says in one line how many parts can't be placed by name, most used first (K18.9)", (t) => {
  const dir = relay(t);
  ok(dir);
  const said = json(dir, "attention").notPlaceable;
  assert.deepEqual(said.map((p) => p.stories), said.map((p) => p.stories).sort((a, b) => b - a));
  const line = ask(dir, "attention").stdout.trim().split("\n").at(-1);
  assert.match(line, new RegExp(`^${said.length} of the ${said.length + 3} parts can't be placed by name yet\\. Most used first: ${said[0].name} \\d+ stor(?:y|ies) · .* Mark one in \\S*kit/src/kit\\.html when a new story uses it\\.$`));
});
