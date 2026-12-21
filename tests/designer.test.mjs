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
import { readDesignReviews } from "../core/assets/validate.mjs";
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
});

test("readDesignReviews reads one row per review, with none as empty", () => {
  const r = readDesignReviews(join(root, "examples/relay"), "hand-off");
  assert.equal(r.length, 1);
  assert.deepEqual({ version: r[0].version, style: r[0].style, fixed: r[0].fixed }, { version: 1, style: "fbdb371", fixed: "" });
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
    edit(brief, "| 1 | 2026-12-21 | fbdb371 |", "| 1 | 2026-12-21 | today |");
    writeFileSync(brief, `${readFileSync(brief, "utf8")}| 3 | 2026-12-21 | none | none | none | none |\n`);
    const r = run(dir);
    assert.match(r.out, /design review v1: STYLE "today" is not a commit/);
    assert.match(r.out, /design review v3 is newer than the story \(v1\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("shots.mjs names frames by platform and skips cleanly without Playwright", async () => {
  assert.equal(frameName("frame phone"), "phone");
  assert.equal(frameName("frame window desktop"), "desktop");
  assert.equal(frameName("shot-frame", 0, "pc"), "pc");
  assert.equal(frameName("shot-frame", 2), "3");
  const r = await shoot(join(root, "examples/relay"), "hand-off", { playwright: null });
  assert.match(r.skipped, /Playwright is not installed/);
  await assert.rejects(shoot(join(root, "examples/relay"), "no-such-story", { playwright: null }), /not found/);
});

test("shots.mjs saves one PNG per step and frame, git-ignored", { skip: !playwright && "playwright is not installed" }, async () => {
  const dir = relayCopy();
  try {
    assert.ok(run(dir, "build.mjs").ok);
    const r = await shoot(dir, "hand-off", { playwright });
    assert.deepEqual(readdirSync(join(dir, ".shots/hand-off")).sort(), ["step-1-desktop.png", "step-2-desktop.png", "step-3-desktop.png", "step-4-desktop.png"]);
    assert.equal(r.files.length, 4);
    assert.equal(readFileSync(join(dir, ".shots/.gitignore"), "utf8"), "*\n");
    assert.ok(existsSync(r.files[0]));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
