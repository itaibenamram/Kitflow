// The storybook as the app's story: what needs you, what is being built, a chapter per epic, stories that
// belong nowhere yet, each story's facts and past versions, and a layout that works on a phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-ch-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

function edit(dir, file, from, to) {
  const p = join(dir, file);
  const before = readFileSync(p, "utf8");
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(p, after);
}

function setStatus(dir, slug, status) {
  edit(dir, `src/flow-${slug}.html`, /(?:<meta name="kit:status"[^>]*>\n)?(?=<title>)/, `<meta name="kit:status" content="${status}">\n`);
  edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}`);
}

function build(dir) {
  const r = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return readFileSync(join(dir, "index.html"), "utf8");
}

const home = (html) => (html.match(/<section data-view="home">([\s\S]*?)<\/section>/) || [])[1] ?? "";
const data = (html) => JSON.parse((html.match(/<script type="application\/json" id="sb-data">([\s\S]*?)<\/script>/) || [])[1]);

test("a story whose epic isn't in epics.md is listed under Not yet placed, and an empty epic says so", () => {
  const dir = relayCopy();
  writeFileSync(join(dir, "stories/epics.md"), "# Epics\n\n| # | Epic | What it's for |\n|---|---|---|\n| 2 | Rooms that work together | Planning and building in different rooms |\n| 7 | Billing | What Relay costs |\n");
  const h = home(build(dir));
  assert.match(h, /data-epic="7"[^>]*>[\s\S]*?<b>Billing<\/b>[\s\S]*?<span class="sb-count">0 stories<\/span>[\s\S]*?No stories yet\./);
  assert.match(h, /<b>Not yet placed<\/b>[\s\S]*?<span class="sb-count">1 story<\/span>[\s\S]*Read room status/);
  const side = (build(dir).match(/<nav class="sb-side"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  assert.ok(side.indexOf("Rooms that work together") < side.indexOf("flow-hand-off") && side.indexOf("Not yet placed") < side.indexOf("flow-local-api"), "sidebar groups stories by chapter");
  rmSync(dir, { recursive: true });
});

test("with no epics.md, every story sits in one Stories chapter", () => {
  const dir = relayCopy();
  rmSync(join(dir, "stories/epics.md"));
  const h = home(build(dir));
  assert.match(h, /<b>Stories<\/b>[\s\S]*?<span class="sb-count">2 stories<\/span>/);
  assert.doesNotMatch(h, /Not yet placed/);
  rmSync(dir, { recursive: true });
});

test("with the tracker off, an epic can be a word", () => {
  const dir = relayCopy();
  edit(dir, "kit.brief.md", /^tracker: .*$/m, "tracker: off");
  writeFileSync(join(dir, "stories/epics.md"), "| # | Epic | What it's for |\n|---|---|---|\n| scripts | Relay from your own scripts | Without opening the app |\n");
  edit(dir, "src/flow-local-api.html", '<meta name="kit:epic" content="5">', '<meta name="kit:epic" content="scripts">');
  edit(dir, "stories/local-api.brief.md", /^epic: 5$/m, "epic: scripts");
  edit(dir, "src/flow-hand-off.html", /\n<meta name="kit:epic"[^>]*>/, "");
  edit(dir, "stories/hand-off.brief.md", /^epic: .*\n/m, "");
  const h = home(build(dir));
  assert.match(h, /data-epic="scripts"[\s\S]*?Relay from your own scripts[\s\S]*?Read room status/);
  assert.match(h, /Not yet placed[\s\S]*Hand off/);
  rmSync(dir, { recursive: true });
});

test("Being built lists stories in development and shipped, with their PRs", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "in development");
  edit(dir, "stories/local-api.brief.md", /^status: .*$/m, "status: in development\nprs: [41]");
  const h = home(build(dir));
  const flight = h.split("\n").find((l) => l.includes('id="sb-flight"')) ?? "";
  assert.match(flight, /Being built[\s\S]*Read room status[\s\S]*PR #41[\s\S]*chip acc">in development</);
  rmSync(dir, { recursive: true });
});

test("each story carries its facts: checks done, open questions, issues, PRs and past versions", () => {
  const dir = relayCopy();
  mkdirSync(join(dir, "history"));
  build(dir);
  cpSync(join(dir, "flow-local-api.html"), join(dir, "history/flow-local-api.v1.html"));
  const p = join(dir, "stories/local-api.brief.md");
  writeFileSync(p, `${readFileSync(p, "utf8").trimEnd()}\n\n## History\n\n| Version | Date | Status | Why it changed | Issues |\n|---|---|---|---|---|\n| v1 | 2026-11-20 | approved | Keys limited to some rooms | 21 |\n`);
  edit(dir, "stories/checks.md", /\| L6\.1 \|([^|]*)\| not started \|/, "| L6.1 |$1| done |");
  const html = build(dir);
  const s = data(html).stories.find((x) => x.slug === "local-api");
  assert.equal(s.checksDone, 1);
  assert.equal(s.checkCount, 5);
  assert.equal(s.open, 1);
  const head = readFileSync(join(dir, "flow-local-api.html"), "utf8").match(/<header class="sp-head">[\s\S]*?<\/header>/)[0];
  assert.match(head, /Issues <a href="https:\/\/github\.com\/relay-app\/relay\/issues\/21"[^>]*>#21<\/a>, <a href="https:\/\/github\.com\/relay-app\/relay\/issues\/22"[^>]*>#22<\/a>/);
  assert.match(head, /Past versions <a href="history\/flow-local-api\.v1\.html" target="_blank" title="approved · Keys limited to some rooms">v1<\/a>/);
  assert.deepEqual(s.history, [{ version: 1, status: "approved", why: "Keys limited to some rooms", file: "history/flow-local-api.v1.html" }]);
  rmSync(dir, { recursive: true });
});

// The phone check needs Playwright; where it isn't installed, it is skipped rather than failed.
let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}

test("on a 375px phone the storybook fits, the stories sit behind a menu, and a story shows its facts", { skip: !chromium && "playwright is not installed" }, async () => {
  const dir = relayCopy();
  build(dir);
  const browser = await chromium.launch();
  try {
    for (const colorScheme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport: { width: 375, height: 740 }, colorScheme });
      await page.goto(pathToFileURL(join(dir, "index.html")).href + "#home");
      const fit = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.querySelector(".sb-body").scrollWidth, clip: document.querySelector(".sb-body").clientWidth }));
      assert.ok(fit.doc <= 375, `${colorScheme}: page is ${fit.doc}px wide`);
      assert.ok(fit.body <= fit.clip + 1, `${colorScheme}: home scrolls sideways (${fit.body} > ${fit.clip})`);
      assert.equal(await page.isVisible("nav.sb-side"), false, "sidebar hidden until the menu opens");
      await page.click("#sb-menu");
      assert.equal(await page.isVisible("nav.sb-side"), true, "menu opens the sidebar");
      await page.click('nav.sb-side a[data-route="flow-local-api"]');
      assert.equal(await page.isVisible("nav.sb-side"), false, "choosing a story closes the menu");
      const story = page.frameLocator("#sb-frame");
      await story.locator(".sp-proof").waitFor();
      assert.match(await story.locator(".sp-proof").textContent(), /0 of 5 proven · 5 not started/);
      assert.equal(await story.getByText("Issues #21, #22").isVisible(), false, "the rest of the facts wait behind one button");
      await story.locator(".sp-more").click();
      assert.equal(await story.getByText("Issues #21, #22").isVisible(), true);
      await page.close();
    }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true });
  }
});
