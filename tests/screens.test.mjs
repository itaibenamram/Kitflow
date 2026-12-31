// Full, reusable screens (K9): a step names a base screen and writes only what changed; the build puts the full
// screen together and refuses a step that doesn't show one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { WEB_KIT_FILES, root, webAssets } from "./plugin-paths.mjs";
import { copyRelay } from "./relay.mjs";

const { approvedProblems, baseProblems, expandScreens, noteApproved, readApproved, readScreens, screenProblems, thinBases, thinSteps } = await import(join(webAssets, "screens.mjs"));
const { parseFlow } = await import(join(webAssets, "validate.mjs"));

function relayCopy(t) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-screens-"));
  t.after(() => rmSync(dir, { recursive: true }));
  copyRelay(dir);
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
function setStatus(dir, slug, status, more = "") {
  edit(dir, `src/flow-${slug}.html`, /(?:<meta name="kit:status"[^>]*>\n)?(?=<title>)/, `<meta name="kit:status" content="${status}">\n`);
  edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}${more}`);
}
// Screens written for one test: { "home.v1": { desktop: "<div class=…>", phone: … } }.
const screensOf = (map) => new Map(Object.entries(map).map(([file, frames]) => {
  const [name, version] = file.split(".v");
  return [`${name}@${version}`, { id: `${name}@${version}`, name, version: Number(version), file: `${file}.html`, title: name, source: Object.values(frames).join(""), sha: "x", frames: Object.fromEntries(Object.entries(frames).map(([d, html]) => [d, { html }])) }];
}));
const HOME = screensOf({ "home.v1": {
  desktop: '<div class="frame desktop"><div class="side"></div><kit-slot name="list"><p>one</p></kit-slot><kit-slot name="over"></kit-slot></div>',
  phone: '<div class="frame phone"><kit-slot name="list"><p>one</p></kit-slot><div class="tabbar"></div></div>',
} });
const step = (body, attrs = "") => `<section class="step"${attrs}>${body}<div class="cap"><span class="num">1</span><div><h3>T</h3><p>What happens.</p><div class="checks"></div></div></div></section>`;

test("the built page holds the full screen as plain HTML, the same as one written by hand (K9.1)", (t) => {
  const { html, errors } = expandScreens(step('<kit-screen use="home@1"><kit-fill slot="list"><p>two</p></kit-fill></kit-screen>'), HOME);
  assert.deepEqual(errors, []);
  assert.equal(html, step('<div class="frame desktop" data-screen="home@1"><div class="side"></div><p>two</p></div>\n<div class="frame phone" data-screen="home@1"><p>two</p><div class="tabbar"></div></div>'));
  const dir = relayCopy(t);
  assert.ok(build(dir).ok);
  const page = read(dir, "flow-hand-off.html");
  assert.doesNotMatch(page, /<\/?kit-|<template/);
  assert.equal(page.match(/class="app three"/g).length, 4, "every screen is the whole app, also behind the dialog");
  assert.doesNotMatch(read(dir, "stories/hand-off.md"), /kit-(?:screen|fill|piece)/);
});

test("a page that uses none of this passes through byte for byte (K9.1)", () => {
  const page = step('<div class="frame desktop"><!-- <kit-screen use="x"> --> a < b</div>').replace("<!-- <kit-screen use=\"x\"> -->", "");
  assert.equal(expandScreens(page, HOME).html, page);
});

test("a fill goes to the devices it names, and a slot left alone shows its default (K9.2)", () => {
  const { html, errors } = expandScreens('<kit-screen use="home@1"><kit-fill slot="list" frame="phone"><p>two</p></kit-fill><kit-fill slot="over"><b>sheet</b></kit-fill></kit-screen>', HOME);
  assert.deepEqual(errors, []);
  const [desktop, phone] = html.split("\n");
  assert.match(desktop, /<p>one<\/p><b>sheet<\/b>/);
  assert.match(phone, /<p>two<\/p>/);
  assert.doesNotMatch(phone, /sheet/);
  assert.doesNotMatch(expandScreens('<kit-screen use="home@1" frame="phone"></kit-screen>', HOME).html, /frame desktop/);
});

test("a fill can add to what a slot shows instead of replacing it (K9.2)", () => {
  const add = expandScreens('<kit-screen use="home@1"><kit-fill slot="list" add="after"><b>button</b></kit-fill><kit-fill slot="list" add="before" frame="phone"><i>notice</i></kit-fill></kit-screen>', HOME);
  assert.deepEqual([add.errors, add.warnings], [[], []]);
  const [desktop, phone] = add.html.split("\n");
  assert.match(desktop, /<div class="side"><\/div><p>one<\/p><b>button<\/b><\/div>/);
  assert.match(phone, /<i>notice<\/i><p>one<\/p><b>button<\/b>/);
  assert.match(expandScreens('<kit-screen use="home@1" frame="desktop"><kit-fill slot="list"><p>two</p></kit-fill><kit-fill slot="list" add="after"><b>x</b></kit-fill><kit-fill slot="list" add="after"><b>y</b></kit-fill></kit-screen>', HOME).html, /<p>two<\/p><b>x<\/b><b>y<\/b>/);
  assert.match(expandScreens('<kit-piece name="row"><li><kit-slot name="who">Dana</kit-slot></li></kit-piece><kit-piece use="row"><kit-fill slot="who" add="after">, Sam</kit-fill></kit-piece>', HOME).html, /<li>Dana, Sam<\/li>/);
  assert.match(expandScreens('<kit-screen use="home@1"><kit-fill slot="list" add="below">x</kit-fill></kit-screen>', HOME).errors.join(), /add="below" must be before or after/);
});

test("a wrong name says what there is, and a fill that changes nothing is a warning (K9.2)", () => {
  const errors = (html) => expandScreens(html, HOME).errors.join("\n");
  assert.match(errors('<kit-screen use="home@1"><kit-fill slot="lst">x</kit-fill></kit-screen>'), /home@1 has no slot "lst"; there is list, over/);
  assert.match(errors('<kit-screen use="hom@1"></kit-screen>'), /no screen "hom@1" in src\/screens\/; there is home@1/);
  assert.match(errors('<kit-screen use="home@3"></kit-screen>'), /no version 3 of home; there is home@1/);
  assert.match(errors('<kit-screen use="home"></kit-screen>'), /say which version, use="home@1"/);
  assert.match(errors('<kit-screen use="home@1">loose</kit-screen>'), /"loose" is outside a <kit-fill>/);
  assert.match(errors('<kit-screen use="home@1"><kit-fill slot="list">x</kit-screen>'), /<\/kit-screen> closes nothing/);
  assert.match(errors('<kit-screen use="home@1" height-desktop="300"></kit-screen>'), /would crop the screen; give a whole number of at least 640/);
  assert.match(expandScreens('<kit-screen use="home@1" height-desktop="900"></kit-screen>', HOME).html, /style="height:900px"/);
  assert.match(expandScreens('<kit-screen use="home@1"><kit-fill slot="list"> <p>one</p> </kit-fill></kit-screen>', HOME).warnings.join(), /what the screen already shows/);
});

test("a piece is written once and placed again, with its own slots (K9.3)", () => {
  const once = '<kit-piece name="row"><li><kit-slot name="who">Dana</kit-slot></li></kit-piece>';
  const { html, errors } = expandScreens(`<ul>${once}<kit-piece use="row"></kit-piece><kit-piece use="row"><kit-fill slot="who">Sam</kit-fill></kit-piece></ul>`, HOME);
  assert.deepEqual(errors, []);
  assert.equal(html, "<ul><li>Dana</li><li>Dana</li><li>Sam</li></ul>");
  const across = expandScreens(`<kit-screen use="home@1" frame="desktop"><kit-fill slot="list">${once}</kit-fill></kit-screen><kit-screen use="home@1" frame="phone"><kit-fill slot="list"><kit-piece use="row"></kit-piece></kit-fill></kit-screen>`, HOME);
  assert.equal(across.html.match(/<li>Dana<\/li>/g).length, 2, "the phone reuses what the desktop wrote");
  const withPiece = new Map([["home@1", { ...HOME.get("home@1"), frames: { desktop: { html: `<ul>${once}</ul>` } } }]]);
  const shared = expandScreens('<kit-screen use="home@1"></kit-screen><kit-screen use="home@1"></kit-screen><kit-piece use="row"></kit-piece>', withPiece);
  assert.deepEqual(shared.errors, [], "a base screen may name a piece, however many steps draw it");
  assert.equal(shared.html.match(/<li>Dana<\/li>/g).length, 3);
  assert.match(expandScreens(`${once}${once}`, HOME).errors.join(), /piece "row" is written twice/);
  assert.match(expandScreens('<kit-piece name="a"><kit-piece use="a"></kit-piece></kit-piece>', HOME).errors.join(), /piece "a" contains itself/);
  assert.match(expandScreens('<kit-piece use="b"></kit-piece>', HOME).errors.join(), /no piece "b"/);
});

test("a piece written in a base screen draws in every step that uses the screen, on both devices (K9.3)", () => {
  const bag = screensOf({
    "home.v1": { desktop: '<div class="frame desktop"><kit-piece name="list"><ul><kit-slot name="rows"><li>one</li></kit-slot></ul></kit-piece></div>', phone: '<div class="frame phone"><kit-piece use="list"></kit-piece></div>' },
    "plant.v1": { desktop: '<div class="frame desktop"><kit-piece name="list"><ol><li>history</li></ol></kit-piece></div>' },
  });
  const { html, errors } = expandScreens(`${step('<kit-screen use="home@1"></kit-screen>')}${step('<kit-screen use="home@1"><kit-fill slot="rows"><li>two</li></kit-fill></kit-screen>')}${step('<kit-screen use="plant@1"></kit-screen>')}`, bag);
  assert.deepEqual(errors, []);
  assert.equal(html.match(/<ul><li>one<\/li><\/ul>/g).length, 2);
  assert.equal(html.match(/<ul><li>two<\/li><\/ul>/g).length, 2, "a step's fill reaches the phone's copy too");
  assert.equal(html.match(/<ol><li>history/g).length, 1, "another screen's piece of the same name is its own");
  const twice = screensOf({ "home.v1": { desktop: '<div class="frame desktop"><kit-piece name="a">x</kit-piece><kit-piece name="a">y</kit-piece></div>' } });
  assert.match(expandScreens('<kit-screen use="home@1"></kit-screen>', twice).errors.join(), /piece "a" is written twice/);
  const loop = screensOf({ "home.v1": { desktop: '<div class="frame desktop"><kit-piece use="x"></kit-piece></div>' } });
  assert.match(expandScreens('<kit-piece name="x"><kit-screen use="home@1"></kit-screen></kit-piece>', loop).errors.join(), /contains itself/);
});

test("a thin base screen is named before a story is approved with it (K9.4)", () => {
  const rows = "<p data-region=\"list\">Monty the monstera, living room</p>";
  const says = (frames, more = {}, opts) => { const s = screensOf({ "home.v1": frames }); for (const [d, v] of Object.entries(more)) s.get("home@1").frames[d].without = v; return thinBases(s, opts).map((p) => p.message).join("\n"); };
  const desktop = `<div class="frame desktop"><nav class="side"><div>Today</div><div>Plants and rooms and settings</div></nav>${rows}<p data-region="Done today">Aloe</p></div>`;
  const phone = (body) => `<div class="frame phone">${body}<div class="tabbar">Today</div></div>`;
  assert.match(says({ desktop: '<div class="frame desktop"><nav class="side"><div>Today</div><div>Plants and rooms and settings</div></nav><kit-slot name="list"></kit-slot></div>' }), /desktop: shows almost nothing besides its navigation/);
  const body = (page) => ({ phone: `<div class="frame phone"><div class="phone-body" data-region="page">${page}</div></div>` });
  const own = { brief: { app_layout: { phone: "phone-body" } } };
  assert.equal(says(body('<kit-slot name="page">Twenty stories, two of them waiting on you</kit-slot>'), {}, own), "", "a kit's app_layout may hold the whole page");
  assert.match(says(body('<kit-slot name="page"></kit-slot>'), {}, own), /phone: shows almost nothing/);
  assert.match(says({ desktop: `<div class="frame desktop"><nav class="side"></nav>${rows.replace(/ data-region="list"/, "")}</div>` }), /desktop: names no regions/);
  assert.match(says({ desktop, phone: phone(rows) }), /^phone: has no "done today", which its other device draws/);
  assert.equal(says({ desktop, phone: phone(`${rows}<p data-region="done today">Aloe</p>`) }), "");
  assert.equal(says({ desktop, phone: phone(rows) }, { phone: "done today: the phone shows it on its own tab" }), "");
  assert.equal(says({ desktop, phone: phone(rows) }, {}, { lock: { "home@1": "x" } }), "", "a locked version can't change, so it isn't nagged about");
  assert.doesNotMatch(expandScreens('<kit-screen use="home@1"></kit-screen>', screensOf({ "home.v1": { desktop } })).html, /data-region/);
});

test("steps that pass the rules and show nothing real are named (K9.4)", (t) => {
  const says = (...steps) => { const { html } = expandScreens(steps.join(""), HOME); return thinSteps(html, HOME).join("\n"); };
  const use = (fill = "") => `<kit-screen use="home@1">${fill}</kit-screen>`;
  const sheet = (body) => use(`<kit-fill slot="list">${body}</kit-fill>`);
  assert.match(says(step(sheet("<p>sheet goes here</p>"))), /step 1: the desktop frame says "goes here"/);
  assert.match(says(step(use()), step(sheet("<p>two</p>")), step(use())), /^step 3: shows exactly what step 1 shows/);
  assert.match(says(step(sheet("<p>two</p>")), step(use())), /^step 2: shows home@1 as it always is/);
  assert.match(says(step('<div class="frame phone" data-bare="same as the step before"><p>a card</p></div>')), /step 1: "same as the step before" is not a reason/);
  assert.equal(says(step(use()), step(sheet("<p>two</p>")), step("", ' data-no-screen="the two test runs that prove the screens above"')), "");
  const dir = relayCopy(t);
  edit(dir, "src/flow-hand-off.html", '<kit-screen use="room@2"', '<kit-screen use="room@2"><kit-fill slot="over">goes here</kit-fill></kit-screen><kit-screen use="room@2"');
  assert.match(build(dir).out, /warn .*flow-hand-off\.html: step 1: the desktop frame says "goes here"/i);
  setStatus(dir, "hand-off", "approved");
  assert.doesNotMatch(build(dir).out, /goes here/, "an approved story is not judged again");
});

test("the three ways to cheat each fail the build, naming the step and the fix (K9.4)", (t) => {
  const SCREEN = /<kit-screen use="room@2"[^>]*>[\s\S]*?<\/kit-screen>/;
  for (const [cheat, to, says] of [
    ["a frame with one label", '<div class="frame window desktop"><span class="chip">Export</span></div>', /flow-hand-off\.html: step 1: the desktop frame is not one of the app's full screens; draw it with <kit-screen use="…">/],
    ["no screen at all", "", /flow-hand-off\.html: step 1: shows no screen; draw one with <kit-screen use="…">/],
    ["a made-up class", '<kit-screen use="room@2"><kit-fill slot="messages"><div class="made-up">x</div></kit-fill></kit-screen>', /flow-hand-off\.html: step 1: class "made-up" is not in kit\.css/],
  ]) {
    const dir = relayCopy(t);
    edit(dir, "src/flow-hand-off.html", SCREEN, to);
    const { ok, out } = build(dir);
    assert.equal(ok, false, `${cheat} must fail`);
    assert.match(out, says);
  }
});

test("a phone and desktop kit needs both frames in a step (K9.4)", () => {
  const known = new Set(["frame", "desktop", "phone", "side", "tabbar"]);
  const says = (html, platform = "responsive") => screenProblems(expandScreens(html, HOME).html, { known, platform }).join("\n");
  assert.equal(says(step('<kit-screen use="home@1"></kit-screen>')), "");
  assert.match(says(step('<kit-screen use="home@1" frame="phone"></kit-screen>')), /step 1: no desktop frame; .*data-only="phone: …"/);
  assert.equal(says(step('<kit-screen use="home@1" frame="phone"></kit-screen>'), "mobile-first"), "");
  assert.equal(says(step('<kit-screen use="home@1" frame="phone"></kit-screen>', ' data-only="phone: the share sheet is phone only"')), "");
});

test("a reason lets a step break the rule, and the owner reads it in the caption (K9.5)", (t) => {
  const dir = relayCopy(t);
  assert.ok(build(dir).ok);
  assert.match(read(dir, "flow-hand-off.html"), /<p class="xs mute kit-reason">No screen here: the two test runs that prove the screens above<\/p>/);
  assert.match(read(dir, "stories/hand-off.md"), /No screen here: the two test runs/);
  edit(dir, "src/flow-hand-off.html", 'data-no-screen="the two test runs that prove the screens above"', 'data-no-screen="n/a"');
  assert.match(build(dir).out, /step 5: shows no screen/);
  const bare = expandScreens(`${step('<div class="frame phone" data-bare="the lock screen, outside the app"></div>')}<kit-piece name="x"></kit-piece>`, HOME).html;
  assert.match(bare, /Not a full app screen: the lock screen, outside the app/);
  assert.deepEqual(screenProblems(bare, { known: new Set(["frame", "phone"]), platform: "mobile-first" }), []);
});

test("a base screen without the app around it is refused, unless it says why (K9.4, K9.5)", () => {
  const known = new Set(["frame", "desktop", "side", "shell-side"]);
  const says = (html, brief) => baseProblems(screensOf({ "card.v1": { desktop: html } }), { known, brief }).map((p) => p.message).join("\n");
  assert.match(says('<div class="frame desktop"></div>'), /has no "side", so it is a part of the app and not the whole screen/);
  assert.equal(says('<div class="frame desktop"><nav class="side"></nav></div>'), "");
  assert.equal(says('<div class="frame desktop"><nav class="shell-side"></nav></div>', { app_layout: { desktop: "shell-side" } }), "");
  assert.match(says('<div class="frame desktop"><nav class="side nope"></nav></div>'), /class "nope" is not in kit\.css/);
});

test("the storybook lists each of the app's screens with its version and its stories (K9.6)", (t) => {
  const dir = relayCopy(t);
  assert.ok(build(dir).ok);
  const page = read(dir, "screen-room.html");
  assert.match(page, /<h1>Room<\/h1>[\s\S]*v2/);
  assert.match(page, /class="app three"/);
  assert.match(page, /<a href="flow-hand-off\.html">Hand off from planning to a worker room<\/a><\/td><td>v2<\/td><td>for approval/);
  assert.match(read(dir, "index.html"), /href="#screen-room"[^>]*><span class="t">Room<\/span><span class="n">v2<\/span>/);
});

test("an approved story keeps its screen, and one still for approval hears of a newer version (K9.7)", (t) => {
  const dir = relayCopy(t);
  setStatus(dir, "hand-off", "approved");
  assert.ok(build(dir).ok);
  assert.ok(existsSync(join(dir, "src/screens/approved.json")));
  const before = read(dir, "flow-hand-off.html");
  writeFileSync(join(dir, "src/screens/room.v3.html"), read(dir, "src/screens/room.v2.html").replace("Members", "People"));
  let run = build(dir);
  assert.ok(run.ok, run.out);
  assert.equal(read(dir, "flow-hand-off.html"), before, "a new version leaves the approved page as it was");
  assert.doesNotMatch(run.out, /is newer/);
  setStatus(dir, "hand-off", "for approval");
  assert.match(build(dir).out, /WARN.*flow-hand-off\.html: uses room@2, and room@3 is newer/i);
  edit(dir, "src/screens/room.v2.html", "Members", "Crew");
  run = build(dir);
  assert.equal(run.ok, false);
  assert.match(run.out, /room\.v2\.html: changed after a story drawn with it was approved; undo the edit and write the change as room\.v4\.html/);
});

test("an approved screen may gain a slot, never look different or move one (K9.7)", (t) => {
  const dir = relayCopy(t);
  const file = "src/screens/room.v1.html";
  const problems = () => approvedProblems(readScreens(dir), readApproved(dir)).map((p) => p.message).join("\n");
  noteApproved(dir, [readScreens(dir).get("room@1")]);
  const source = read(dir, file);
  assert.equal(problems(), "");
  const slot = source.match(/<kit-slot name="messages">[\s\S]*?<\/kit-slot>/)[0];
  const allowed = (what, to) => { writeFileSync(join(dir, file), source.replace(slot, () => to)); assert.equal(problems(), "", what); };
  const refused = (what, to) => { writeFileSync(join(dir, file), source.replace(slot, () => to)); assert.match(problems(), /changed after a story drawn with it was approved/, what); };
  allowed("an empty slot", `<kit-slot name="notice"></kit-slot>${slot}`);
  allowed("a slot around another", `<kit-slot name="column">${slot}</kit-slot>`);
  refused("something new on the screen", `${slot}<p>new</p>`);
  refused("a slot renamed", slot.replace('name="messages"', 'name="chat"'));
  refused("a slot moved off its content", `${slot.replace("</kit-slot>", "").replace('<kit-slot name="messages">', '<kit-slot name="messages"></kit-slot>')}`);
  // A slot added later is held too, once an approved story is drawn with the screen again.
  allowed("an empty slot", `<kit-slot name="notice"></kit-slot>${slot}`);
  noteApproved(dir, [readScreens(dir).get("room@1")]);
  refused("the added slot moved", `${slot}<kit-slot name="notice"></kit-slot>`);
  // Entries from before hold the file's fingerprint.
  writeFileSync(join(dir, file), source);
  const sha = readScreens(dir).get("room@1").sha;
  writeFileSync(join(dir, "src/screens/approved.json"), JSON.stringify({ "room@1": sha }));
  assert.equal(problems(), "");
  noteApproved(dir, [readScreens(dir).get("room@1")]);
  assert.ok(readApproved(dir)["room@1"].look, "an old entry takes the look while the file still matches");
  writeFileSync(join(dir, "src/screens/approved.json"), JSON.stringify({ "room@1": "000000000000" }));
  noteApproved(dir, [readScreens(dir).get("room@1")]);
  assert.match(problems(), /changed after/, "a file that no longer matches is never adopted");
});

test("a shipped story says what each screen it changed is now (K9.8)", (t) => {
  const dir = relayCopy(t);
  setStatus(dir, "hand-off", "approved");
  edit(dir, "stories/hand-off.brief.md", /^version: 1$/m, "version: 1\nprs: none");
  edit(dir, "kit.brief.md", /^tracker: .*$/m, (m) => `${m}\nproof: off`);
  assert.doesNotMatch(build(dir).out, /shipped with changes/, "nothing is built yet");
  edit(dir, "stories/checks.md", /\| (?:not started|partly) \| flow-hand-off \|/g, "| done | flow-hand-off |");
  assert.match(build(dir).out, /stories\/hand-off\.brief\.md: shipped with changes to room@2; update the base \(room\.v3\.html\).*screens_after: \{ room: 3 \}/);
  edit(dir, "stories/hand-off.brief.md", /^version: 1$/m, "version: 1\nscreens_after: { room: 3 }");
  assert.match(build(dir).out, /screens_after says room: 3, but src\/screens\/room\.v3\.html doesn't exist/);
  cpSync(join(dir, "src/screens/room.v2.html"), join(dir, "src/screens/room.v3.html"));
  assert.doesNotMatch(build(dir).out, /screens_after|shipped with changes/);
  edit(dir, "stories/hand-off.brief.md", "{ room: 3 }", "{ room: same }");
  assert.doesNotMatch(build(dir).out, /screens_after|shipped with changes/);
});

test("stories approved before this rule are one line, not one warning each (K9.4)", (t) => {
  const dir = relayCopy(t);
  edit(dir, "src/flow-hand-off.html", /<div class="steps">[\s\S]*?<\/div>\s*(?=<h2|<section class="module")/, (steps) => steps.replace(/<kit-screen[\s\S]*?<\/kit-screen>/g, '<div class="frame window desktop"></div>').replace(/ data-(?:go|then|answers)="[^"]*"/g, ""));
  setStatus(dir, "hand-off", "approved");
  const { ok, out } = build(dir);
  assert.ok(ok, out);
  assert.match(out, /screens: 1 story was approved before every step had to show a full screen: hand-off\./);
  assert.match(out, /valid · 0 warning/);
});

test("a story drawn with base screens is held to the rule after its approval too (K9.4)", (t) => {
  const dir = relayCopy(t);
  setStatus(dir, "hand-off", "approved");
  assert.ok(build(dir).ok);
  edit(dir, "src/flow-hand-off.html", '<section class="step"', '<section class="step"><div class="frame window desktop">a card</div><div class="cap"><span class="num">0</span><div><h3>T</h3><p>P</p></div></div></section><section class="step"');
  const { ok, out } = build(dir);
  assert.equal(ok, false);
  assert.match(out, /step 1: the desktop frame is not one of the app's full screens/);
});

test("a caption drawn inside a screen is not the step's caption, for the reason or the markdown twin (K9.5)", () => {
  const screens = screensOf({ "story.v1": { phone: '<div class="frame phone"><div class="cap"><span class="num">9</span><h3>Inner</h3><p>Inside.</p></div></div>' } });
  const { html } = expandScreens(step('<kit-screen use="story@1"></kit-screen>', ' data-only="phone: the share sheet is phone only"'), screens);
  assert.match(html, /What happens\.<\/p><p class="xs mute kit-reason">Only on phone/);
  assert.doesNotMatch(html, /Inside\.<\/p><p/);
  const [s] = parseFlow(html).steps;
  assert.deepEqual([s.num, s.title], ["1", "T"]);
  assert.doesNotMatch(s.text, /Inside/);
});

test("a base screen outside the app brings its reason into the caption of each step (K9.5)", () => {
  const screens = screensOf({ "sign-in.v1": { phone: '<div class="frame phone"></div>' } });
  screens.get("sign-in@1").frames.phone.bare = "sign-in, before the app";
  assert.match(expandScreens(step('<kit-screen use="sign-in@1"></kit-screen>'), screens).html, /Not a full app screen: sign-in, before the app/);
});

test("reading screens: the file name carries the name and the version", (t) => {
  const s = readScreens(relayCopy(t));
  assert.deepEqual([...s.keys()], ["room@1", "room@2", "settings@1"]);
  assert.equal(s.get("room@1").title, "Room");
});

test("the build writes the kit's parts list: rules, markup, every class and icon", (t) => {
  const dir = relayCopy(t);
  assert.ok(build(dir).ok);
  const parts = read(dir, "parts.md");
  assert.match(parts, /## Controls/);
  assert.match(parts, /- \*\*Tabs and switches\*\* \(`tabs`\): Tabs switch a room's views[^\n]*\n {2}`\.tabs\(span\.tab\.on/);
  for (const c of read(dir, "kit.css").replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)|"[^"]*"/g, "").matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) assert.match(parts, new RegExp(`[.\`]${c[1]}(?![\\w-])`), `${c[1]} is missing`);
  assert.ok(parts.length < (read(dir, "kit.css").length + read(dir, "src/kit.html").length) / 4, "much shorter than what it stands for");
});

test("the build registers a check the brief names, and refuses one it doesn't", (t) => {
  const dir = relayCopy(t);
  const rows = read(dir, "stories/checks.md");
  const id = read(dir, "src/flow-hand-off.html").match(/data-check="([^"]+)"/)[1];
  const mine = rows.split("\n").find((l) => l.startsWith(`| ${id} |`));
  writeFileSync(join(dir, "stories/checks.md"), rows.replace(`${mine}\n`, ""));
  let run = build(dir);
  assert.ok(run.ok, run.out);
  assert.match(run.out, new RegExp(`added 1 new check to stories/checks\\.md: ${id}`));
  assert.match(read(dir, "stories/checks.md"), new RegExp(`\\| ${id} \\| \\S.* \\| not started \\| flow-hand-off \\|`));
  assert.doesNotMatch(build(dir).out, /added \d+ new check/);
  edit(dir, "src/flow-hand-off.html", `data-check="${id}"`, 'data-check="R99.9"');
  run = build(dir);
  assert.equal(run.ok, false);
  assert.match(run.out, /check R99\.9 is not in stories\/checks\.md/);
});
