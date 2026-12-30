// Guards the core split (#2): building examples/relay and this repo's own kit/ with the web plugin's assets must give
// byte-identical pages and markdown twins to the fixture captured before shared code moved to core/.
// The fixture holds a sha-256 per output file. Refresh it only for a change that means to alter the output:
//   UPDATE_FIXTURES=1 node --test tests/web-output.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WEB_KIT_FILES, webAssets } from "./plugin-paths.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = join(root, "tests/fixtures/web-output.json");
const KITS = { relay: "examples/relay", kitflow: "kit" };

// Built outside git on purpose: no dates and no proof from commits, so the output depends on the sources alone.
function buildCopy(src) {
  const dir = join(mkdtempSync(join(tmpdir(), "kitflow-golden-")), basename(src)); // Relay names its app from the folder it is in
  cpSync(join(root, src), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  // Nor on the pull request this may be running for, which a build server names in the environment.
  const { GITHUB_REF: _g, CI_MERGE_REQUEST_IID: _l, ...env } = process.env;
  spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8", env });
  return dir;
}

function outputs(dir) {
  const out = {};
  // One part may differ: the Kitflow version the storybook names (a release bumps it).
  const hash = (p) => createHash("sha256").update(readFileSync(p, "utf8").replace(/(Kitflow )\d+\.\d+\.\d+/g, "$1x.y.z")).digest("hex");
  for (const n of readdirSync(dir).filter((n) => n.endsWith(".html")).sort()) out[n] = hash(join(dir, n));
  for (const n of readdirSync(join(dir, "stories")).filter((n) => n.endsWith(".md") && !n.endsWith(".brief.md")).sort()) out[`stories/${n}`] = hash(join(dir, "stories", n));
  if (existsSync(join(dir, "history"))) for (const n of readdirSync(join(dir, "history")).sort()) out[`history/${n}`] = hash(join(dir, "history", n));
  return out;
}

test("the web plugin builds relay and Kitflow's own kit byte-identical to the pre-split fixture (#2)", () => {
  const now = {};
  for (const [name, src] of Object.entries(KITS)) {
    const dir = buildCopy(src);
    try { now[name] = outputs(dir); } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
  }
  if (process.env.UPDATE_FIXTURES) writeFileSync(fixture, JSON.stringify(now, null, 2) + "\n");
  const want = JSON.parse(readFileSync(fixture, "utf8"));
  for (const name of Object.keys(KITS)) {
    assert.deepEqual(Object.keys(now[name]), Object.keys(want[name]), `${name}: the same files are written`);
    const changed = Object.keys(want[name]).filter((f) => now[name][f] !== want[name][f]);
    assert.deepEqual(changed, [], `${name}: these outputs changed`);
  }
});
