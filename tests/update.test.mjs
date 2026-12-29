// /kit update: update.mjs brings a project's copy of the scripts to the plugin's version, tells an older copy from an
// edited one, says what reads differently after it, and offers only what the project doesn't use yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contentId, GAME_KIT_SCRIPTS, KIT_SCRIPTS } from "../core/assets/update.mjs";
import { NEWS } from "../core/assets/whats-new.mjs";
import { KITFLOW_VERSION } from "../core/assets/storybook.mjs";
import { releases } from "../scripts/releases.mjs";
import { project, put, read, setting, story } from "./made-up-shop.mjs";
import { root } from "./plugin-paths.mjs";

const WEB = join(root, "plugins/kitflow/assets"), GAME = join(root, "plugins/kitflow-game/assets");
const git = (cwd, ...args) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const update = (dir, ...args) => { const r = spawnSync(process.execPath, [join(WEB, "update.mjs"), "kit", ...args], { cwd: dir, encoding: "utf8" }); return { ...r, out: `${r.stdout}${r.stderr}` }; };
const scripts = (dir) => KIT_SCRIPTS.map((n) => (existsSync(join(dir, "kit", n)) ? contentId(read(dir, `kit/${n}`)) : null));
const plugin = KIT_SCRIPTS.map((n) => contentId(readFileSync(join(WEB, n), "utf8")));

// Kitflow 0.31.0's scripts, from this repo's history, in a project that git tracks.
const OLD = "e718c8f";
const history = spawnSync("git", ["cat-file", "-e", `${OLD}^{commit}`], { cwd: root }).status === 0;
const withHistory = { skip: !history && "this clone has no history" };
const oldScripts = () => git(root, "ls-tree", "--name-only", `${OLD}:core/assets`).split("\n").filter((n) => KIT_SCRIPTS.includes(n));
function oldShop(t, { edit } = {}) {
  const dir = project();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const n of KIT_SCRIPTS) rmSync(join(dir, "kit", n));
  for (const n of oldScripts()) put(dir, `kit/${n}`, git(root, "show", `${OLD}:core/assets/${n}`));
  for (const n of ["kit.css", "src/kit.html", "kit.brief.md"]) put(dir, `kit/${n}`, git(root, "show", `${OLD}:examples/relay/${n}`).replace(/^(tracker|proof):.*\n/gm, "").replace(/^product:.*\n/m, "product: Juniper & Co\nproof: off\ndesigner: off\n"));
  if (edit) edit(dir);
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "the shop");
  return dir;
}

test("releases.json knows the scripts of every Kitflow version on main, whatever their line ends", withHistory, () => {
  const known = new Set(JSON.parse(readFileSync(join(root, "core/assets/releases.json"), "utf8")));
  const all = releases();
  const shipped = all.filter((r, i) => i === all.length - 1 || r.manifest !== all[i + 1].manifest);
  assert.ok(shipped.length > 10);
  for (const r of shipped) assert.deepEqual(r.ids.filter((id) => !known.has(id)), [], `${r.commit}: run node scripts/release.mjs`);
  assert.equal(contentId("a\r\nb\n"), contentId("a\nb\n"));
});

test("whats-new.mjs has a row for this minor version, in order, and says what each offer is", () => {
  const minor = (v) => v.split(".").slice(0, 2).join(".");
  assert.ok(NEWS.some((n) => minor(n.version) === minor(KITFLOW_VERSION)), `add a row for ${KITFLOW_VERSION} to core/assets/whats-new.mjs`);
  const rank = (v) => v.split(".").reduce((n, x) => n * 1000 + Number(x), 0);
  assert.deepEqual(NEWS.map((n) => rank(n.version)), NEWS.map((n) => rank(n.version)).sort((a, b) => a - b));
  for (const n of NEWS) {
    assert.ok(n.say || n.care || n.offer, n.version);
    if (n.offer) for (const k of ["name", "why", "how"]) assert.ok(n.offer[k], `${n.version} ${k}`);
  }
});

test("a look changes nothing, and apply brings every script, rebuilds and can be undone", withHistory, (t) => {
  const dir = oldShop(t, { edit: (d) => put(d, "lint.json", JSON.stringify(["kit/build.mjs", "kit/validate.mjs", "kit/storybook.mjs", "kit/erd.mjs"])) });
  const was = scripts(dir);
  const look = update(dir);
  assert.equal(look.status, 0, look.out);
  assert.match(look.out, new RegExp(`^Kitflow 0\\.31\\.0 to ${KITFLOW_VERSION.replaceAll(".", "\\.")}: \\d+ files changed, \\d+ new\\. Nothing was changed`));
  assert.match(look.out, /What's new:\n {2}- 0\.32\.0/);
  assert.match(look.out, /lint\.json: add .*ask\.mjs/);
  assert.equal(git(dir, "status", "--porcelain"), "");

  const done = update(dir, "--apply");
  assert.equal(done.status, 0, done.out);
  assert.match(done.out, /The build is valid/);
  assert.deepEqual(scripts(dir), plugin);
  assert.equal(git(dir, "status", "--porcelain", "--", "kit/kit.css", "kit/kit.brief.md", "kit/src"), "", "the project's own files stay");
  assert.match(update(dir).out, /^Up to date: kit is on Kitflow/);

  const undo = spawnSync("sh", ["-c", done.out.match(/^To undo: (.*)$/m)[1]], { cwd: dir, encoding: "utf8" });
  assert.equal(undo.status, 0, undo.stderr);
  assert.deepEqual(scripts(dir), was);
});

test("an edited script stops the update until the owner says so, and is kept", withHistory, (t) => {
  const dir = oldShop(t, { edit: (d) => put(d, "kit/map.mjs", `${read(d, "kit/map.mjs")}// ours\n`) });
  const no = update(dir, "--apply");
  assert.equal(no.status, 1);
  assert.match(no.out, /Nothing was changed[\s\S]*map\.mjs/);
  assert.equal(git(dir, "status", "--porcelain"), "");
  put(dir, "kit/map.mjs", `${read(dir, "kit/map.mjs")}// not committed\n`);
  const yes = update(dir, "--apply", "--replace-edited");
  assert.equal(yes.status, 0, yes.out);
  const kept = yes.out.match(/^To undo: cp -R (\S+)\/\. kit\//m)[1];
  t.after(() => rmSync(kept, { recursive: true, force: true }));
  assert.match(readFileSync(join(kept, "map.mjs"), "utf8"), /\/\/ not committed/);
});

test("what the new version finds is told apart from what was already wrong", withHistory, (t) => {
  // A check no page shows: an error since 0.37.1, silent in 0.31.0.
  const dir = oldShop(t, { edit: (d) => {
    put(d, "kit/kit.brief.md", read(d, "kit/kit.brief.md").replace("proof: off", "proof: require"));
    story(d, "order", { number: 1, title: "Order a lamp", steps: [{ title: "Pick it", text: "Pick a lamp.", check: "R1.1", screen: "<p>Lamps</p>" }] });
    put(d, "kit/stories/checks.md", "| ID | Check | Status | Flow |\n|---|---|---|---|\n| R1.1 | it works | maybe | flow-order |\n| R1.9 | lost | not started | flow-order |\n");
  } });
  const r = update(dir, "--apply");
  assert.equal(r.status, 1, r.out);
  const brought = r.out.split("Errors the update brought")[1]?.split("\n\n")[0] ?? "";
  assert.match(brought, /no step shows R1\.9/, r.out);
  const again = r.out.split("Errors that were there before")[1]?.split("\n\n")[0] ?? "";
  assert.match(again, /R1\.1 status "maybe"/, r.out);
  assert.doesNotMatch(brought, /maybe/);
});

test("only what the project doesn't use is offered", (t) => {
  const dir = project();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  put(dir, "kit/storybook.mjs", read(dir, "kit/storybook.mjs").replace(/KITFLOW_VERSION = "[^"]+"/, 'KITFLOW_VERSION = "0.31.0"'));
  setting(dir, "");
  assert.match(update(dir).out, /Data model: /);
  setting(dir, "{ sql: db }");
  assert.doesNotMatch(update(dir).out, /Data model: /);
  assert.doesNotMatch(update(dir).out, /Sections: /, "no sections for a handful of stories");
});

test("it stops, and says why, on a newer kit, a game's kit, no kit, and an option it doesn't know", (t) => {
  const dir = project();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  put(dir, "kit/storybook.mjs", read(dir, "kit/storybook.mjs").replace(/KITFLOW_VERSION = "[^"]+"/, 'KITFLOW_VERSION = "99.0.0"'));
  assert.match(update(dir, "--apply").out, /99\.0\.0, newer than this plugin/);
  assert.match(update(dir, "--force").out, /unknown option --force/);
  put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^product:/m, "engine: godot\nproduct:"));
  assert.match(update(dir).out, /kitflow-game plugin's assets\/update\.mjs/);
  rmSync(join(dir, "kit/kit.brief.md"));
  const none = update(dir);
  assert.equal(none.status, 1);
  assert.match(none.out, /is no kit folder/);
});

for (const [engine, example] of [["godot", "game-inventory"], ["three", "three-inventory"]]) test(`a new ${engine} kit gets its first copy, and a kit.css with the project's own rules is left alone`, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-game-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  put(dir, "kit/kit.brief.md", read(root, `examples/${example}/kit/kit.brief.md`));
  const run = (...args) => spawnSync(process.execPath, [join(GAME, "update.mjs"), "kit", ...args], { cwd: dir, encoding: "utf8" });
  assert.match(run().stdout, /no Kitflow scripts yet/);
  assert.equal(run("--apply").status, 0);
  for (const f of [...KIT_SCRIPTS, ...GAME_KIT_SCRIPTS, `engines/${engine}/engine.mjs`, "kit.css"]) assert.equal(read(dir, `kit/${f}`), read(root, `examples/${example}/kit/${f}`), f);
  assert.match(run().stdout, /^Up to date/);
  put(dir, "kit/kit.css", `${read(dir, "kit/kit.css")}.ours{}\n`);
  assert.match(run().stdout, /^Up to date[\s\S]*own rules, so it stays/);
});

// A project whose kit/build.mjs and storybook.mjs are its own, around Kitflow's scripts in kit/vendor/kitflow/.
function wrapped(t) {
  const dir = project();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const n of KIT_SCRIPTS) rmSync(join(dir, "kit", n));
  for (const n of oldScripts()) put(dir, `kit/vendor/kitflow/${n}`, git(root, "show", `${OLD}:core/assets/${n}`));
  put(dir, "kit/storybook.mjs", 'export { storyIndex } from "./vendor/kitflow/storybook.mjs";\n');
  put(dir, "kit/validate.mjs", 'export const ours = true;\n');
  put(dir, "kit/build.mjs", 'import "./vendor/kitflow/storybook.mjs";\nconsole.log("\\nvalid · 0 warning(s)");\n');
  return dir;
}
test("Kitflow's scripts in a folder of their own are found and updated, and the project's build stays", withHistory, (t) => {
  const dir = wrapped(t);
  put(dir, "lint.json", JSON.stringify(["build", "validate", "erd"].map((n) => `kit/vendor/kitflow/${n}.mjs`)));
  put(dir, "about.html", ["build", "validate", "erd"].map((n) => `<code>kit/vendor/kitflow/${n}.mjs</code> kit/vendor/kitflow/${n}.mjs`).join("\n"));
  git(dir, "init", "-q"); git(dir, "add", "-A"); git(dir, "commit", "-qm", "ours");
  const look = update(dir);
  assert.match(look.out, /^Kitflow 0\.31\.0 to /);
  assert.match(look.out, /lint\.json: add .*ask\.mjs/);
  assert.doesNotMatch(look.out, /about\.html|changed in this project/);
  const done = update(dir, "--apply");
  assert.equal(done.status, 0, `${done.status} ${done.out}`);
  assert.deepEqual(KIT_SCRIPTS.map((n) => contentId(read(dir, `kit/vendor/kitflow/${n}`))), plugin);
  assert.equal(git(dir, "status", "--porcelain", "--", "kit/build.mjs", "kit/storybook.mjs", "kit/validate.mjs"), "");
  assert.match(update(dir).out, /^Up to date: kit\/vendor\/kitflow is on/);
  assert.equal(spawnSync("sh", ["-c", done.out.match(/^To undo: (.*)$/m)[1]], { cwd: dir }).status, 0);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("a look tries the update on a copy and names the errors it would bring, and the project stays as it is", withHistory, (t) => {
  const dir = oldShop(t, { edit: (d) => {
    put(d, "kit/kit.brief.md", read(d, "kit/kit.brief.md").replace("proof: off", "proof: require"));
    story(d, "order", { number: 1, title: "Order a lamp", steps: [{ title: "Pick it", text: "Pick a lamp.", check: "R1.1", screen: "<p>Lamps</p>" }] });
    put(d, "kit/stories/checks.md", "| ID | Check | Status | Flow |\n|---|---|---|---|\n| R1.1 | it works | not started | flow-order |\n");
  } });
  // Not committed: the copy has it too.
  put(dir, "kit/stories/checks.md", `${read(dir, "kit/stories/checks.md")}| R1.9 | lost | not started | flow-order |\n`);
  const was = git(dir, "status", "--porcelain");
  const look = update(dir);
  assert.equal(look.status, 0, look.out);
  assert.match(look.out, /Tried on a copy: \d+ new errors?, \d+ new warnings?/);
  assert.match(look.out.split("New errors:")[1]?.split("\n\n")[0] ?? "", /no step shows R1\.9/, look.out);
  assert.equal(git(dir, "status", "--porcelain"), was);

  rmSync(join(dir, ".git"), { recursive: true });
  assert.match(update(dir).out, /Not tried on a copy \(the project isn't in git/);
});

test("an update that crashes the project's own build still says what the decision check finds", withHistory, (t) => {
  const dir = oldShop(t, { edit: (d) => {
    mkdirSync(join(d, "kit/vendor/kitflow"), { recursive: true });
    for (const n of oldScripts()) renameSync(join(d, "kit", n), join(d, "kit/vendor/kitflow", n));
    put(d, "kit/vendor/kitflow/story-page.mjs", `${existsSync(join(d, "kit/vendor/kitflow/story-page.mjs")) ? read(d, "kit/vendor/kitflow/story-page.mjs") : ""}\nexport const gone = 1;\n`);
    put(d, "kit/build.mjs", 'import { gone } from "./vendor/kitflow/story-page.mjs";\nconsole.log(`\\nvalid · ${gone - 1} warning(s)`);\n');
    put(d, "kit/stories/decisions.md", "| ID | Decision | Date | From |\n|---|---|---|---|\n| D-1 | Only the owner of a shop revokes a key | 2026-10-01 | flow-keys |\n");
    put(d, "kit/stories/share.brief.md", "---\nflow: share\ntitle: Share a lamp\nstatus: for approval\nversion: 1\n---\n## Decided\n\n- D-1: A shared list leaves out the price of every lamp\n");
  } });
  const look = update(dir);
  assert.equal(look.status, 0, look.out);
  assert.match(look.out, /Tried on a copy[^\n]*1 new error/);
  assert.match(look.out, /The build stopped before it checked the decisions\. Checked on their own, from the briefs and pages as they are in the kit: 1 error, 0 warnings more once it runs:\n +- ERROR stories\/share\.brief\.md: D-1 means two things/);
  // It already crashes today, in the same way: nothing is new, and the decisions are still told.
  const today = read(dir, "kit/build.mjs");
  put(dir, "kit/build.mjs", 'import { never } from "./vendor/kitflow/validate.mjs";\nconsole.log(never);\n');
  assert.match(update(dir).out, /no new errors or warnings; the build has 1 error today\.[\s\S]*The build stopped before[\s\S]*D-1 means two things/);
  // A build of its own that prints the finding and then fails: told once.
  put(dir, "kit/build.mjs", `const d = await import("./vendor/kitflow/decisions.mjs").catch(() => null);\nfor (const e of d?.decisionProblems?.(new URL(".", import.meta.url).pathname).errors ?? []) console.log("ERROR " + e);\nconsole.log("Build failed");\nprocess.exit(1);\n`);
  const once = update(dir).out;
  assert.equal(once.match(/D-1 means two things/g)?.length, 1, once);
  put(dir, "kit/build.mjs", today);
  put(dir, "kit/project.mjs", "export const page = (s) => s;\n");
  assert.match(update(dir).out, /they can't be checked on their own: project\.mjs may change the pages first\./);
});

test("a storybook.mjs of the project's own is an unknown version, not an ancient one, and edited scripts are not called the update's errors", withHistory, (t) => {
  const own = oldShop(t, { edit: (d) => put(d, "kit/storybook.mjs", read(d, "kit/storybook.mjs").replace(/export const KITFLOW_VERSION.*/, "const ours = 1;")) });
  assert.match(update(own).out, /^Kitflow of an unknown version to [\s\S]*What's new can't be told/);
  assert.match(update(own, "--apply").out, /Nothing was changed[\s\S]*vendor\/kitflow/);
  // The project's validate.mjs reports nothing, so every rule comes back when it is replaced.
  const dir = oldShop(t, { edit: (d) => {
    for (const n of [1, 2, 3, 4, 5]) put(d, `kit/src/screen-s${n}.html`, "<p>not a kit page</p>");
    put(d, "kit/validate.mjs", read(d, "kit/validate.mjs").replace(/export function report\(\{ errors, warnings/, "export function report({ errors: theirs, warnings").replace(/(export function report[^\n]*\n)/, "$1  const errors = [];\n"));
  } });
  const r = update(dir, "--apply", "--replace-edited");
  assert.match(r.out, /Errors the replaced scripts didn't report \(\d+\)/, r.out);
  assert.match(r.out, /5 times: .*\n\s+in src\/screen-s1\.html, src\/screen-s2\.html/, r.out);
});
