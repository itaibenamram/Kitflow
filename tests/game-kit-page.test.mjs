// The game kit page (#9): built from the kit screenshots by kit-render.mjs, opened in a real browser on a laptop
// and a phone, with capture problems under "Needs you". Browser checks skip where Playwright isn't installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameExample } from "./plugin-paths.mjs";

let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}
const noBrowser = !chromium && "playwright is not installed";

function kitCopy(prepare) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-gamepage-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  const kit = join(dir, "kit");
  prepare?.(kit);
  return { dir, kit, run: spawnSync(process.execPath, [join(kit, "build.mjs")], { encoding: "utf8" }) };
}

test("without screenshots the build fails and says how to make them", () => {
  const { dir, run } = kitCopy((kit) => rmSync(join(kit, "shots"), { recursive: true, force: true }));
  try {
    assert.notEqual(run.status, 0);
    assert.match(run.stdout + run.stderr, /no screenshots: run node kit\/capture\.mjs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the kit page needs nothing from outside its folder: images are embedded", () => {
  const page = readFileSync(join(gameExample, "kit/kit.html"), "utf8");
  assert.doesNotMatch(page, /(src|href)="(https?:)?\/\//);
  assert.doesNotMatch(page, /<img [^>]*src="(?!data:image\/png;base64,)/);
});

test("a capture problem is one line under Needs you, naming the part and frame", async () => {
  const message = "2400x1080: sort-button is 36pt, needs 44pt";
  const { dir, kit, run } = kitCopy((k) => {
    const f = join(k, "shots/manifest.json");
    const m = JSON.parse(readFileSync(f, "utf8"));
    m.problems = [{ part: "sort-button", kind: "touch-size", message, frame: "2400x1080" }];
    writeFileSync(f, JSON.stringify(m));
  });
  try {
    assert.equal(run.status, 1, "a kit with a known problem is not valid");
    assert.match(run.stdout, /ERROR kit: 2400x1080: sort-button is 36pt, needs 44pt/);
    assert.ok(readFileSync(join(kit, "kit.html"), "utf8").includes(`<li data-kit-need="${message}">`));
    const index = readFileSync(join(kit, "index.html"), "utf8");
    assert.equal(index.split(message).length - 1 >= 1, true, "the storybook carries the problem");
    if (!chromium) return;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto(`${pathToFileURL(join(kit, "index.html")).href}#home`);
      const needs = await page.locator("#sb-needs .sb-need").allInnerTexts();
      assert.equal(needs.filter((t) => t.includes(message)).length, 1, needs.join("\n"));
      assert.equal(await page.locator(`#sb-needs .sb-need[href="#kit"]`).count(), 1);
    } finally {
      await browser.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`at ${viewport.width}x${viewport.height} the kit page shows every part with pixelated shots and its rule`, { skip: noBrowser }, async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(pathToFileURL(join(gameExample, "kit/kit.html")).href);
      const r = await page.evaluate(() => ({
        figures: [...document.querySelectorAll("figure.part")].map((f) => ({ id: f.id, caption: f.querySelector("figcaption")?.textContent.trim() ?? "", imgs: f.querySelectorAll("img").length })),
        rendering: [...new Set([...document.querySelectorAll("img.shot")].map((i) => getComputedStyle(i).imageRendering))],
        loaded: [...document.querySelectorAll("img.shot")].every((i) => i.complete && i.naturalWidth > 0),
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      const parts = readFileSync(join(gameExample, "game/ui/kit/kit.tscn"), "utf8").match(/^metadata\/kit_part = /gm).length;
      assert.equal(r.figures.length, parts);
      for (const f of r.figures) {
        assert.ok(f.caption.length > 20, `${f.id} has a rule as its caption`);
        assert.equal(f.imgs, 2, `${f.id} shows the PC and the phone shot`);
      }
      assert.deepEqual(r.rendering, ["pixelated"]);
      assert.ok(r.loaded, "every shot loads");
      if (viewport.width === 1280) assert.ok(r.scroll <= 0, `no horizontal scroll (${r.scroll}px over)`);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
