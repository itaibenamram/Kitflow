// The Designer: a fresh agent that reviews a drawn story against STYLE.md before the owner sees it (review mode) and
// turns one UI comment into a rule (learn mode). The build reads its reviews from the brief, and nags when a story
// goes for approval without one; shots.mjs gives it the screens to look at.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { expandScreens, readScreens } from "../core/assets/screens.mjs";
import { coversPhone, liveStatus, readDesignReviews, reviewedAs, screensOf, sinceReview } from "../core/assets/validate.mjs";
import { frameName, shoot } from "../core/assets/shots.mjs";
import { root, webAssets, WEB_KIT_FILES } from "./plugin-paths.mjs";

let playwright = null;
try { playwright = createRequire(import.meta.url)("playwright"); } catch { playwright = null; }

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-designer-"));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  return dir;
}
const run = (dir, script = "validate.mjs") => {
  const r = spawnSync(process.execPath, [join(dir, script)], { encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout + r.stderr };
};
const edit = (file, from, to) => {
  const before = readFileSync(file, "utf8");
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(file, after);
};

test("both plugins carry the Designer, and the story skills start it", () => {
  const core = readFileSync(join(root, "core/agents/designer.md"), "utf8");
  for (const p of ["kitflow", "kitflow-game"]) {
    assert.equal(readFileSync(join(root, "plugins", p, "agents/designer.md"), "utf8"), core, `${p}: designer.md differs from core`);
    assert.match(readFileSync(join(root, "plugins", p, "skills/story-build/SKILL.md"), "utf8"), /agents\/designer\.md[\s\S]*Review mode/);
    assert.match(readFileSync(join(root, "plugins", p, "skills/story-revise/SKILL.md"), "utf8"), /\*\*a rule\*\*[\s\S]*Learn mode/);
  }
  assert.match(core, /^name: designer$/m);
  assert.match(core, /## Review mode[\s\S]*## Learn mode/);
  assert.doesNotMatch(core, /redraw:/, "whether a screen is whole is the story reviewer's job alone");
  for (const p of ["kitflow", "kitflow-game"]) {
    const reviewer = readFileSync(join(root, "plugins", p, "agents/story-reviewer.md"), "utf8");
    assert.match(reviewer, /shots\.mjs[\s\S]*whole screen/i, `${p}: the story reviewer looks at the screens`);
    assert.match(readFileSync(join(root, "plugins", p, "skills/story-build/SKILL.md"), "utf8"), /First the story reviewer[\s\S]*Then the Designer/);
  }
});

test("readDesignReviews reads one row per review, with none as empty", () => {
  const r = readDesignReviews(join(root, "examples/relay"), "hand-off");
  assert.equal(r.length, 1);
  assert.deepEqual({ version: r[0].version, style: r[0].style }, { version: 1, style: "fbdb371" });
  assert.equal(r[0].screens, screensOf(expandScreens(readFileSync(join(root, "examples/relay/src/flow-hand-off.html"), "utf8"), readScreens(join(root, "examples/relay"))).html));
  assert.match(r[0].fixed, /remove icon/);
  assert.equal(readDesignReviews(join(root, "examples/relay"), "local-api")[0].deviations, "");
  assert.match(r[0].forOwner, /Cancel and Not now/);
});

test("a story for approval with no design review warns, unless designer: off", () => {
  const dir = relayCopy();
  try {
    assert.doesNotMatch(run(dir).out, /design review/);
    const brief = join(dir, "stories/local-api.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/\n## Design review[\s\S]*$/, "\n"));
    let r = run(dir);
    assert.ok(r.ok, r.out);
    assert.match(r.out, /warn {2}stories\/local-api\.brief\.md: v1 is for approval with no design review/);

    const kit = join(dir, "kit.brief.md");
    edit(kit, /^---\n/, "---\ndesigner: off\n");
    assert.doesNotMatch(run(dir).out, /design review/);
    edit(kit, "designer: off", "designer: maybe");
    r = run(dir);
    assert.ok(!r.ok);
    assert.match(r.out, /ERROR kit\.brief\.md: designer: "maybe" must be on or off/);

    edit(kit, "designer: maybe\n", "");
    rmSync(join(dir, "STYLE.md"));
    assert.doesNotMatch(run(dir).out, /design review/, "no rulebook, nothing to review against");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a design review names a real STYLE.md commit and no future version", () => {
  const dir = relayCopy();
  try {
    const brief = join(dir, "stories/hand-off.brief.md");
    edit(brief, /\| 1 \| (\S+) \| fbdb371 \|/, "| 1 | $1 | today |");
    writeFileSync(brief, `${readFileSync(brief, "utf8")}| 3 | 2026-12-21 | none | none | none | none | none |\n`);
    const r = run(dir);
    assert.match(r.out, /design review v1: STYLE "today" is not a commit/);
    assert.match(r.out, /design review v3 is newer than the story \(v1\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("redrawing a screen makes its design review out of date; a change outside the steps doesn't", () => {
  const dir = relayCopy();
  try {
    const page = join(dir, "src/flow-hand-off.html");
    edit(page, "<p class=\"lede", "\n<p class=\"lede");
    edit(page, "Approve this flow, or mark changes on it.", "Approve this flow, or mark changes on it. ");
    assert.doesNotMatch(run(dir).out, /design review/);
    edit(page, /<div class="hcard">[\s\S]*?<\/ul>/, "<div class=\"hcard\">");
    const r = run(dir);
    assert.ok(r.ok, r.out);
    assert.match(r.out, /warn {2}stories\/hand-off\.brief\.md: v1's screens changed after its design review/);
    edit(join(dir, "stories/hand-off.brief.md"), /\| 1 \| (\S+) \| (\w+) \| \w+ \|/, "| 1 | $1 | $2 |");
    assert.match(run(dir).out, /screens changed after its design review/, "a row without its screens counts for none");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("changing a shared base screen makes the design review of each story drawn with it out of date (K9.7)", () => {
  const dir = relayCopy();
  try {
    assert.doesNotMatch(run(dir).out, /design review/);
    edit(join(dir, "src/screens/room.v1.html"), "Members", "People");
    const { out } = run(dir);
    assert.match(out, /hand-off\.brief\.md: v1's screens changed after its design review/);
    assert.doesNotMatch(out, /local-api\.brief\.md: v1's screens changed/, "a story that doesn't use the screen keeps its review");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("screensOf reads the steps only, and coversPhone reads the kit's platform and frames", () => {
  const page = (a, b) => `<h1>${a}</h1><section class="step" data-from="x"><p>${b}</p></section>`;
  assert.equal(screensOf(page("a", "b c")), screensOf(page("z", "b\n  c")));
  assert.notEqual(screensOf(page("a", "b")), screensOf(page("a", "c")));
  const check = (word) => page("a", `<span class="check" data-check="L1.1">L1.1 it works${word}</span>`);
  assert.equal(screensOf(check(" · done")), screensOf(check("")), "a check's progress is not a new screen");
  assert.equal(screensOf(check(" · not started"), { words: true }), screensOf(check("")), "a review from before 0.28 still counts");
  assert.match(screensOf(""), /^[0-9a-f]{8}$/);
  for (const b of [{ platform: "mobile-first" }, { platform: "responsive" }, { platform: "pc+phone", engine: "godot" }, { platform: "saas-console", frames: ["1280x800", "390x844"] }]) assert.ok(coversPhone(b), JSON.stringify(b));
  for (const b of [{}, { platform: "desktop-app", frames: ["1280x800"] }, { platform: "pc", engine: "godot", frames: ["480x270"] }]) assert.ok(!coversPhone(b), JSON.stringify(b));
});

test("shots.mjs names frames by platform and skips cleanly without Playwright", async () => {
  assert.equal(frameName("frame phone"), "phone");
  assert.equal(frameName("frame window desktop"), "desktop");
  assert.equal(frameName("shot-frame", 0, "pc"), "pc");
  assert.equal(frameName("shot-frame", 2), "3");
  const r = await shoot(join(root, "examples/relay"), "hand-off", { playwright: null });
  assert.match(r.skipped, /Playwright is not installed/);
  assert.match(r.screens, /^[0-9a-f]{8}( [0-9a-f]{4}:[0-9a-f]{4}){5} room@1=[0-9a-f]{4}$/, "the fingerprint needs no browser");
  await assert.rejects(shoot(join(root, "examples/relay"), "no-such-story", { playwright: null }), /not found/);
});

test("shots.mjs saves one PNG per step and frame, git-ignored", { skip: !playwright && "playwright is not installed" }, async () => {
  const dir = relayCopy();
  try {
    assert.ok(run(dir, "build.mjs").ok);
    const r = await shoot(dir, "hand-off", { playwright });
    assert.deepEqual(readdirSync(join(dir, ".shots/hand-off")).sort(), ["page-phone.png", "step-1-desktop.png", "step-2-desktop.png", "step-3-desktop.png", "step-4-desktop.png"]);
    assert.equal(r.files.length, 5);
    assert.deepEqual([r.noFrame, r.noPhone], [[], []], "step 5 says why it has no frame; a desktop app needs no phone");
    assert.equal(readFileSync(join(dir, ".shots/.gitignore"), "utf8"), "*\n");
    assert.ok(existsSync(r.files[0]));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("shots.mjs shows what a frame cuts off, and names steps with no phone frame", { skip: !playwright && "playwright is not installed" }, async () => {
  const dir = relayCopy();
  try {
    edit(join(dir, "src/flow-hand-off.html"), ' height-desktop="520"', "");
    edit(join(dir, "src/screens/room.v1.html"), 'style="height:400px"', 'style="height:200px"');
    assert.ok(run(dir, "build.mjs").ok);
    edit(join(dir, "kit.brief.md"), /^platform: .*$/m, "platform: responsive");
    const r = await shoot(dir, "hand-off", { playwright });
    const files = readdirSync(join(dir, ".shots/hand-off"));
    assert.ok(files.includes("step-1-desktop-full.png"), files.join());
    assert.ok(!files.includes("step-1-desktop.png"), "one picture per frame: the full one replaces the cut one");
    assert.ok(!files.includes("step-3-desktop-full.png"), files.join());
    assert.deepEqual(r.noPhone, [1, 2, 3, 4]);
    assert.match(r.cutOff[0], /^step 1 desktop \(\d+px\)$/, "says which frame hides content, and how much");
    assert.ok(!r.cutOff.some((c) => c.startsWith("step 3 ")), r.cutOff.join());
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The hand-off story, reviewed as it is now by a review that names its steps.
function reviewedCopy() {
  const dir = relayCopy();
  const screens = () => { const { html, uses } = expandScreens(readFileSync(join(dir, "src/flow-hand-off.html"), "utf8"), readScreens(dir)); return { html, uses }; };
  const { html, uses } = screens();
  edit(join(dir, "stories/hand-off.brief.md"), /\| 1 \| (\S+) \| (\w+) \| \w+ \|/, `| 1 | $1 | $2 | ${reviewedAs(html, uses)} |`);
  return { dir, page: join(dir, "src/flow-hand-off.html"), brief: join(dir, "stories/hand-off.brief.md"), screens, reviewed: reviewedAs(html, uses) };
}

test("a changed step is the writer's to check; the build names it and asks for no reviewer", () => {
  const { dir, page, screens, reviewed } = reviewedCopy();
  try {
    assert.doesNotMatch(run(dir).out, /design review/, "reviewed as it is");
    edit(page, "<div class=\"hcard\">", "<div class=\"hcard\" title=\"x\">");
    const { html, uses } = screens();
    const since = sinceReview(html, uses, reviewed);
    assert.equal(since.changed.length, 1);
    assert.deepEqual(since.fresh, []);
    const { ok, out } = run(dir);
    assert.ok(ok, out);
    assert.match(out, new RegExp(`hand-off\\.brief\\.md: step ${since.changed[0]} changed since the last design review\\. The writer checks`));
    assert.doesNotMatch(out, /warn .*design review/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a new step, and a base screen that looks different, ask for a fresh reviewer", () => {
  const { dir, page, screens, reviewed } = reviewedCopy();
  try {
    const before = readFileSync(page, "utf8");
    const step = '<section class="step" data-no-screen="An API call"><div class="cap"><span class="num">6</span><div><h3>Brand new</h3><p>Words.</p><span class="check" data-check="H1.1">H1.1 x</span></div></div></section>';
    const last = before.lastIndexOf("</section>", before.indexOf('id="open"') < 0 ? undefined : before.indexOf('id="open"'));
    const steps = [...before.matchAll(/<section class="step/g)].at(-1).index;
    writeFileSync(page, before.slice(0, steps) + step + before.slice(steps));
    assert.ok(last > 0);
    let now = screens();
    let since = sinceReview(now.html, now.uses, reviewed);
    assert.equal(since.fresh.length, 1);
    assert.deepEqual(since.changed, since.fresh, "the step after it only moved, so it isn't a change");
    assert.match(run(dir).out, /warn .*step \d is new since the design review; have a fresh story reviewer and Designer/);

    writeFileSync(page, before);
    edit(join(dir, "src/screens/room.v1.html"), "Members", "People");
    now = screens();
    since = sinceReview(now.html, now.uses, reviewed);
    assert.deepEqual(since.screens, ["room@1"]);
    assert.ok(since.fresh.length > 1, "every step drawn on it");
    assert.match(run(dir).out, /steps [\d, ]+ are new since the design review \(room@1 is new or looks different\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("before the code, what changed since the last review gets one fresh look", () => {
  const { dir, page, brief } = reviewedCopy();
  try {
    edit(page, "<div class=\"hcard\">", "<div class=\"hcard\" title=\"x\">");
    const status = readFileSync(brief, "utf8").match(/^status: .*$/m)[0];
    edit(brief, status, "status: approved");
    assert.match(run(dir).out, /^stories\/hand-off\.brief\.md: step \d changed[^\n]*Fresh reviewers look at them before the code starts/m);
    edit(brief, "status: approved", "status: in development\nprs: [7]");
    assert.match(run(dir).out, /warn .*step \d changed since the last design review; have a fresh story reviewer and Designer look at it before the code is written/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("shots.mjs --changed finds the changed steps without a browser, and takes nothing when nothing changed", async () => {
  const { dir, page } = reviewedCopy();
  try {
    assert.ok(run(dir, "build.mjs").ok);
    let r = await shoot(dir, "hand-off", { playwright: null, changed: true });
    assert.equal(r.since.same, true);
    edit(page, "<div class=\"hcard\">", "<div class=\"hcard\" title=\"x\">");
    r = await shoot(dir, "hand-off", { playwright: null, changed: true });
    assert.equal(r.since.changed.length, 1);
    if (!playwright) return;
    assert.ok(run(dir, "build.mjs").ok);
    r = await shoot(dir, "hand-off", { playwright, changed: true });
    assert.deepEqual(readdirSync(join(dir, ".shots/hand-off")).filter((f) => f.startsWith("step-")).map((f) => f.split("-")[1]), [String(r.since.changed[0])]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a story ships itself once every pull request merged and every check is done", () => {
  const facts = { shallow: false, merged: new Map([["5", "2026-12-01"], ["6", "2026-12-02"]]) };
  const checks = (...s) => new Map(s.map((status, i) => [`A1.${i + 1}`, { status, evidence: "" }]));
  const of = (over) => liveStatus({ status: "in development", prs: ["5"], ids: ["A1.1", "A1.2"], checks: checks("done", "done"), facts, ...over });
  assert.equal(of({}), "shipped");
  assert.equal(of({ prs: ["5", "6"] }), "shipped");
  assert.equal(of({ prs: ["5", "9"] }), "in development", "a part hasn't merged");
  assert.equal(of({ checks: checks("done", "partly") }), "in development", "a check is still to build");
  assert.equal(of({ status: "approved" }), "approved");
  assert.equal(of({ facts: { ...facts, shallow: true } }), "in development", "a shallow clone can't tell");
});

test("the story skills keep the light flow: one version until approval, fresh reviewers only when needed, one pull request", () => {
  for (const p of ["kitflow", "kitflow-game"]) {
    const read = (f) => readFileSync(join(root, "plugins", p, f), "utf8");
    const revise = read("skills/story-revise/SKILL.md");
    assert.match(revise, /edit in place\. Keep the version number, copy nothing/);
    assert.match(revise, /shots\.mjs kit <slug> --changed/);
    const build = read("skills/story-build/SKILL.md");
    assert.match(build, /## One pull request per story/);
    assert.match(build, /One last fresh look, before any code/);
    assert.match(build, /Shipped marks itself/);
    assert.match(read("agents/designer.md"), /don't open one for the rule/);
    assert.match(read("agents/story-reviewer.md"), /Steps 3, 5 only/);
    for (const a of ["designer", "story-reviewer"]) assert.doesNotMatch(read(`agents/${a}.md`).split("---")[1], /^(tools|model):/m, "any harness can run it");
  }
});
