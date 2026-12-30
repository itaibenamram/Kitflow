// A check that ran nothing never reports success. Every command Kitflow ships, and every script that guards this
// repo, is run with a mistyped option and with nothing to look at; each must say so and exit with an error.
// A new script with a command line fails the first test until it is listed here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, root, threeExample, webAssets } from "./plugin-paths.mjs";
import { copyRelay } from "./relay.mjs";

const node = (...args) => { const r = spawnSync(process.execPath, args, { encoding: "utf8" }); return { status: r.status, said: r.stdout + r.stderr }; };
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

// A throwaway copy of a kit, so a script that does run changes nothing here.
function using(from, fn) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-nothing-"));
  try {
    cpSync(from, dir, { recursive: true, filter: (s) => !/node_modules|\/\.godot$/.test(s) });
    if (from.endsWith("relay")) copyRelay(dir);
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const edit = (f, a, b) => { const s = readFileSync(f, "utf8"); assert.match(s, a); writeFileSync(f, s.replace(a, b)); };

// Each command: where it runs from in a game project (null: from the plugin or repo), and the arguments a real run has.
const COMMANDS = {
  "build.mjs": { kit: true },
  "validate.mjs": { kit: true },
  "ask.mjs": { kit: true },
  "verify.mjs": { kit: true },
  "drift.mjs": { kit: true },
  "capture.mjs": { kit: true },
  "scan.mjs": { file: join(gameAssets, "scan.mjs"), args: (dir) => [join(dir, "game")] },
  "kit-gen.mjs": { file: join(gameAssets, "kit-gen.mjs"), args: (dir) => [join(dir, "kit")] },
  "talk.mjs": { kit: true },
  "shots.mjs": { file: join(gameAssets, "shots.mjs"), args: (dir) => [join(dir, "kit"), "equip-sword"] },
  "update.mjs": { file: join(gameAssets, "update.mjs"), args: (dir) => [join(dir, "kit"), "--apply"] },
  "scripts/sync-core.mjs": { file: join(root, "scripts/sync-core.mjs"), args: () => [] },
  "scripts/release.mjs": { file: join(root, "scripts/release.mjs"), args: () => [] },
};

test("every script with a command line is in this file's list", () => {
  const cli = [webAssets, gameAssets].flatMap(walk).filter((f) => f.endsWith(".mjs") && /process\.argv/.test(readFileSync(f, "utf8"))).map((f) => f.split("/").pop());
  const repo = walk(join(root, "scripts")).map((f) => relative(root, f)).filter((f) => !["scripts/shots-match.mjs", "scripts/releases.mjs"].includes(f)); // the first takes a folder and no option, tested below; the second has no command line
  assert.deepEqual([...new Set([...cli, ...repo])].sort(), Object.keys(COMMANDS).sort());
});

for (const [name, c] of Object.entries(COMMANDS)) test(`${name}: a mistyped option is an error, not a run that skips it`, () => using(gameExample, (dir) => {
  const r = node(...(c.kit ? [join(dir, "kit", name)] : [c.file, ...c.args(dir)]), "--chekc");
  assert.notEqual(r.status, 0, r.said);
  assert.match(r.said, /unknown (option|argument) --chekc|usage:/);
}));

test("an option that needs a value doesn't run without it", () => using(gameExample, (dir) => {
  const gen = node(join(gameAssets, "kit-gen.mjs"), join(dir, "kit"), "--version");
  assert.equal(gen.status, 1, gen.said);
  assert.match(gen.said, /--version needs a number/);
  for (const args of [["--steps"], ["--steps=2"], ["--steps", "two"]]) assert.equal(node(join(gameAssets, "shots.mjs"), join(dir, "kit"), "equip-sword", ...args).status, 1, args.join(" "));
  for (const file of [[], ["src/look.scss"]]) assert.equal(node(join(dir, "kit/build.mjs"), "--start-look", ...file).status, 1, file.join(" "));
  for (const args of [["--verify"], ["--brief"], ["--record"], ["--record", "G1.1", "maybe"]]) assert.equal(node(join(dir, "kit/validate.mjs"), ...args).status, 1, args.join(" "));
}));

// For each check, the emptiest thing it can be given.
test("the kit's build and check fail on a kit with no source, no brief or no parts", () => {
  using(join(root, "examples/relay"), (kit) => {
    for (const f of readdirSync(join(kit, "src")).filter((n) => /^flow-/.test(n))) rmSync(join(kit, "src", f));
    rmSync(join(kit, "stories"), { recursive: true });
    const page = join(kit, "src/kit.html");
    const whole = readFileSync(page, "utf8");
    writeFileSync(page, whole.replace(/<figure[\s\S]*?<\/figure>/g, ""));
    for (const s of ["validate.mjs", "build.mjs"]) { const r = node(join(kit, s)); assert.equal(r.status, 1, r.said); assert.match(r.said, /no figures, so the kit has no parts/); }
    writeFileSync(page, whole);
    rmSync(page);
    for (const s of ["validate.mjs", "build.mjs"]) assert.equal(node(join(kit, s)).status, 1, `${s} with no src/kit.html`);
    rmSync(join(kit, "src"), { recursive: true });
    for (const s of ["validate.mjs", "build.mjs"]) assert.equal(node(join(kit, s)).status, 1, `${s} with no src/`);
  });
  using(join(root, "examples/relay"), (kit) => {
    rmSync(join(kit, "kit.brief.md"));
    assert.equal(node(join(kit, "validate.mjs")).status, 1);
  });
});

test("the drift audit fails when it read no file, in words and as JSON", () => {
  for (const from of [gameExample, threeExample]) using(from, (dir) => {
    edit(join(dir, "kit/kit.brief.md"), /^kit_dir:/m, "drift: { ui: [nowhere] }\nkit_dir:");
    for (const args of [[], ["--json"]]) assert.equal(node(join(dir, "kit/drift.mjs"), ...args).status, 1);
    assert.match(node(join(dir, "kit/drift.mjs")).said, /nothing was checked/);
  });
});

test("the repo scan fails on a folder that isn't there, and says when it found no engine", () => using(gameExample, (dir) => {
  const gone = node(join(gameAssets, "scan.mjs"), join(dir, "nowhere"));
  assert.equal(gone.status, 1);
  assert.match(gone.said, /not a folder, so nothing was scanned/);
  mkdirSync(join(dir, "empty"));
  assert.match(node(join(gameAssets, "scan.mjs"), join(dir, "empty")).said, /no game engine Kitflow-game knows here/);
}));

test("verify fails for a story that isn't there, and for one with no test to run", () => using(gameExample, (dir) => {
  const v = join(dir, "kit/validate.mjs");
  const unknown = node(v, "--verify", "no-such-story");
  assert.equal(unknown.status, 1);
  assert.match(unknown.said, /no checks in stories\/checks\.md for flow-no-such-story/);
  edit(join(dir, "kit/stories/checks.md"), /tests\/inventory_test\.gd › [^|]*/g, "");
  const none = node(v, "--verify", "inventory-rules");
  assert.equal(none.status, 1, none.said);
  assert.match(none.said, /no check ran, so nothing was proven/);
}));

test("capture fails when the kit has no part to photograph, or the brief no frame, and keeps the old shots", async () => {
  const C = await import(pathToFileURL(join(gameAssets, "capture.mjs")).href);
  const dir = mkdtempSync(join(tmpdir(), "kitflow-nothing-"));
  try {
    cpSync(gameExample, dir, { recursive: true, filter: (s) => !/\/\.godot$/.test(s) });
    const kit = join(dir, "kit");
    const before = readFileSync(join(kit, "shots/manifest.json"), "utf8");
    // Godot answers, but the scene it drew holds no part.
    const empty = (bin, args) => {
      const out = args.find((a) => a.startsWith("--out="))?.slice(6);
      if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, "parts.json"), JSON.stringify({ parts: [], problems: [] })); }
      return { status: 0, stdout: "", stderr: "" };
    };
    const said = [];
    const r = await C.capture(kit, { run: empty, log: (l) => said.push(l) });
    assert.equal(r.failed, true, said.join("\n"));
    assert.match(said.join("\n"), /no parts to photograph/);
    edit(join(kit, "kit.brief.md"), /^frames: .*$/m, "frames: []");
    assert.equal((await C.capture(kit, { run: empty, log: () => {} })).failed, true, "no frames");
    assert.equal(readFileSync(join(kit, "shots/manifest.json"), "utf8"), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("story screenshots that were skipped say so", async () => {
  const { shoot } = await import(pathToFileURL(join(webAssets, "shots.mjs")).href);
  const r = await shoot(join(root, "examples/relay"), "hand-off", { playwright: null });
  assert.match(r.skipped, /Playwright is not installed/);
  assert.deepEqual(r.files, []);
});

test("comparing a kit's shots fails when there are none", async () => {
  const { matchShots } = await import(pathToFileURL(join(root, "scripts/shots-match.mjs")).href);
  const dir = mkdtempSync(join(tmpdir(), "kitflow-nothing-"));
  try {
    spawnSync("git", ["init", "-q"], { cwd: dir });
    await assert.rejects(matchShots(dir), /no shots in .*, so nothing was compared/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a release stops at the first step that fails", () => {
  const release = readFileSync(join(root, "scripts/release.mjs"), "utf8");
  assert.match(release, /status !== 0[^\n]*process\.exit\(1\)/);
});

test("CI fails when a test was skipped: there, Godot, Playwright and three are all installed", () => {
  const ci = readFileSync(join(root, ".github/workflows/test.yml"), "utf8");
  assert.match(ci, /grep -E '\^# skipped 0\$'/);
  for (const [line] of ci.matchAll(/^ +.*\| tee.*$/gm)) assert.match(ci.slice(0, ci.indexOf(line)).split("- name:").pop() + line, /set -o pipefail/, `${line.trim()}: without pipefail, tee hides the command's exit code`);
});
