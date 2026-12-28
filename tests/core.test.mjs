// The shared core (#2): every plugin carries an exact copy of core/, and the build takes the kit page from a
// plugin's kit-render.mjs when one sits next to build.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { root, WEB_KIT_FILES, webAssets } from "./plugin-paths.mjs";

test("every plugin and kit folder holds the copy of core/ that sync-core writes (run node scripts/sync-core.mjs after editing core/)", () => {
  const run = spawnSync(process.execPath, [join(root, "scripts/sync-core.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("the plugins' skills point at no file that moved to core/", () => {
  const grep = spawnSync("grep", ["-rn", "assets/", join(root, "plugins/kitflow/skills")], { encoding: "utf8" });
  for (const line of grep.stdout.split("\n").filter(Boolean)) {
    for (const m of line.matchAll(/assets\/([\w.-]+)/g)) assert.ok(existsSync(join(webAssets, m[1])), `${line.trim()} names assets/${m[1]}, which the plugin doesn't carry`);
  }
});

// An installed plugin holds only its own folder, so a path that leaves it is a dead link for every user.
test("every file a skill or agent points at is inside its plugin", () => {
  for (const p of ["kitflow", "kitflow-game"]) {
    const plugin = join(root, "plugins", p);
    const found = spawnSync("grep", ["-rnE", "examples/|\\.\\./\\.\\./", join(plugin, "skills"), "--include=*.md"], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
    assert.ok(found.length > 5, `${p}: found the pointers`);
    for (const line of found) for (const [path] of line.replace(/^[^:]*:\d+:/, "").matchAll(/(?:\.\.\/)*(?:examples|agents|references)\/[\w./-]*[\w/]/g)) {
      if (path.startsWith("examples/")) assert.fail(`${line}: write it as ../../${path}`);
      if (path.startsWith("../")) assert.ok(existsSync(join(plugin, "skills/x", path)), `${line}: ${path} is not in plugins/${p}`);
    }
  }
});

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-core-"));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  return dir;
}

test("with kit-render.mjs next to build.mjs, kit.html comes from it and src/kit.html is not built", () => {
  const dir = relayCopy();
  try {
    writeFileSync(join(dir, "kit-render.mjs"), `export function renderKit({ here }) {
  return { page: '<!doctype html><html><head><meta name="kit:type" content="kit"><style>/*KIT_CSS*/</style></head><body><!--KIT_ICONS--><div class="page"><h1>Rendered kit</h1></div></body></html>', warnings: ["kit.html: one note from the renderer"] };
}\n`);
    const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
    assert.match(run.stdout, /^built kit\.html with kit-render\.mjs/m);
    assert.doesNotMatch(run.stdout, /^built kit\.html \(/m, "src/kit.html is skipped");
    assert.match(run.stdout, /one note from the renderer/);
    const page = readFileSync(join(dir, "kit.html"), "utf8");
    assert.match(page, /<h1>Rendered kit<\/h1>/);
    assert.match(page, /kitflow-runtime/);
    assert.match(page, /kitflow-embed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("errors from kit-render.mjs fail the build", () => {
  const dir = relayCopy();
  try {
    writeFileSync(join(dir, "kit-render.mjs"), `export function renderKit() { return { errors: ["no screenshots: run node kit/capture.mjs"] }; }\n`);
    const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /no screenshots: run node kit\/capture\.mjs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
