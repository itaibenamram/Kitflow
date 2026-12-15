// The mechanic story type (#5): a Values table that points at the game's rules files, States, Edge cases that each
// name a check, and Code hygiene, built into a page and a markdown twin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { gameExample, root, WEB_KIT_FILES, webAssets } from "./plugin-paths.mjs";

function gameCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-game-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  return dir;
}
const build = (kit) => spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" });
const page = (kit) => join(kit, "src/flow-inventory-rules.html");
const edit = (file, from, to) => {
  const s = readFileSync(file, "utf8");
  assert.ok(s.includes(from), `fixture has ${from}`);
  writeFileSync(file, s.replace(from, to));
};

test("the inventory-rules example builds green and its twin has the Values table and every check", () => {
  const dir = gameCopy();
  try {
    const run = build(join(dir, "kit"));
    assert.equal(run.status, 0, run.stdout);
    const twin = readFileSync(join(dir, "kit/stories/inventory-rules.md"), "utf8");
    assert.match(twin, /^## The rule$/m);
    assert.match(twin, /^\| Name \| Value \| Unit \| Lives in \|$/m);
    assert.match(twin, /^\| stack_max \| 20 \| items per slot \| scripts\/rules\/inventory\.gd:STACK_MAX \|$/m);
    for (let n = 1; n <= 10; n++) assert.match(twin, new RegExp(`\`G1\\.${n}\``), `G1.${n} is in the twin`);
    const index = readFileSync(join(dir, "kit/index.html"), "utf8");
    assert.match(index, /data-preset="mechanic"/, "the storybook lists the story as a mechanic");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a Values row whose file is missing, or whose constant the file doesn't define, fails the build", () => {
  const dir = gameCopy();
  try {
    rmSync(join(dir, "game/scripts/rules/inventory.gd"));
    const run = build(join(dir, "kit"));
    assert.equal(run.status, 1);
    assert.match(run.stdout, /inventory-rules: Values row bag_size points at scripts\/rules\/inventory\.gd, which does not exist/);
    assert.match(run.stdout, /rules_source scripts\/rules\/inventory\.gd does not exist/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const dir2 = gameCopy();
  try {
    edit(page(join(dir2, "kit")), "inventory.gd:STACK_MAX", "inventory.gd:STACK_LIMIT");
    const run = build(join(dir2, "kit"));
    assert.equal(run.status, 1);
    assert.match(run.stdout, /Values row stack_max names STACK_LIMIT, which scripts\/rules\/inventory\.gd doesn't define/);
  } finally {
    rmSync(dir2, { recursive: true, force: true });
  }
});

test("a mechanic with no Edge cases section, or an edge case without a check, fails the build", () => {
  const dir = gameCopy();
  try {
    edit(page(join(dir, "kit")), "<td>Dropping during combat</td><td>Refused; Drop is greyed</td><td>G1.9</td>", "<td>Dropping during combat</td><td>Refused; Drop is greyed</td><td>later</td>");
    const run = build(join(dir, "kit"));
    assert.equal(run.status, 1);
    assert.match(run.stdout, /edge case "Dropping during combat" has no check/);
    const raw = readFileSync(page(join(dir, "kit")), "utf8");
    writeFileSync(page(join(dir, "kit")), raw.replace(/<section class="module" id="edges">[\s\S]*?<\/section>/, ""));
    assert.match(build(join(dir, "kit")).stdout, /a mechanic needs an Edge cases section/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mechanic and screen-flow are game presets: a web kit refuses them", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-web-"));
  try {
    cpSync(join(root, "examples/relay"), dir, { recursive: true });
    for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
    edit(join(dir, "src/flow-hand-off.html"), '<meta name="kit:preset" content="ux">', '<meta name="kit:preset" content="mechanic">');
    const run = build(dir);
    assert.equal(run.status, 1);
    assert.match(run.stdout, /kit:preset must be one of: ux, blueprint, delta \(mechanic and screen-flow are game presets; this kit's brief has no engine:\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
