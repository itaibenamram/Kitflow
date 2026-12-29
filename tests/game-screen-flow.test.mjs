// The screen-flow preset (#10): every step shows the PC and the phone frame from kit screenshots, names the input
// on each, and points only at kit parts and checks that exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample } from "./plugin-paths.mjs";

const V = await import(pathToFileURL(join(gameAssets, "validate.mjs")).href);
let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}

const kit = join(gameExample, "kit");
const src = join(kit, "src/flow-equip-sword.html");

function withPage(change) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-flow-"));
  cpSync(gameExample, dir, { recursive: true, filter: (p) => !p.includes("/.godot") });
  const f = join(dir, "kit/src/flow-equip-sword.html");
  writeFileSync(f, change(readFileSync(f, "utf8")));
  const r = spawnSync(process.execPath, [join(dir, "kit/build.mjs")], { encoding: "utf8" });
  rmSync(dir, { recursive: true, force: true });
  return { status: r.status, out: r.stdout + r.stderr };
}
// The nth step's markup, so a test can break one step and leave the rest.
const step = (html, n, change) => {
  const parts = html.split(/(?=<section class="step")/);
  parts[n] = change(parts[n]);
  return parts.join("");
};

test("the example screen flow builds valid, with a PC and a phone frame on every step", () => {
  const r = withPage((html) => html); // built in a copy: other test files read the example's own pages at the same time
  assert.equal(r.status, 0, r.out);
  const flow = V.parseFlow(readFileSync(src, "utf8"));
  assert.equal(flow.preset, "screen-flow");
  for (const s of flow.steps) {
    assert.deepEqual(s.frames.map((f) => f.platform), ["pc", "phone"]);
    assert.ok(s.frames.every((f) => f.input), "every frame names its input");
    assert.ok(s.parts.length, "every step shows kit parts");
  }
});

test("the twin lists each step's inputs as PC: … / Phone: …, ready to paste into an issue", () => {
  const twin = readFileSync(join(kit, "stories/equip-sword.md"), "utf8");
  assert.match(twin, /^## Steps$/m);
  assert.match(twin, /^1\. \*\*Open the bag\.\*\* .*\n   PC: press I \/ Phone: tap the bag button$/m);
  assert.equal((twin.match(/^ {3}PC: .+ \/ Phone: .+$/gm) || []).length, 5);
});

test("a step without its phone input fails, naming the step", () => {
  const r = withPage((html) => step(html, 3, (s) => s.replace(/(data-platform="phone") data-input="[^"]*"/, "$1")));
  assert.notEqual(r.status, 0);
  assert.match(r.out, /equip-sword step 3: no phone input named/);
});

test("a part that is not in the kit fails, naming the part", () => {
  const r = withPage((html) => step(html, 2, (s) => s.replace('data-part="item-tooltip"', 'data-part="item-compare"')));
  assert.notEqual(r.status, 0);
  assert.match(r.out, /equip-sword step 2: part item-compare is not in the kit/);
});

test("\"see G1.5\" must point at a check that exists", () => {
  const r = withPage((html) => html.replace("see G1.5 for the swap", "see G1.55 for the swap"));
  assert.notEqual(r.status, 0);
  assert.match(r.out, /equip-sword step 4: "see G1\.55" points at a check that is not in stories\/checks\.md/);
});

test("the web plugin's kits still refuse screen-flow: it is a game preset", () => {
  assert.ok(V.GAME_PRESETS.includes("screen-flow"));
  assert.ok(!V.PRESETS.includes("screen-flow"));
});

test("the storybook lists the screen flow, and its page shows both frames at a whole-number zoom", { skip: !chromium && "playwright is not installed" }, async () => {
  const index = readFileSync(join(kit, "index.html"), "utf8");
  assert.match(index, /Equip a better sword from the bag/);
  const manifest = JSON.parse(readFileSync(join(kit, "shots/manifest.json"), "utf8"));
  const browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      await page.goto(pathToFileURL(join(kit, "flow-equip-sword.html")).href);
      const r = await page.evaluate(() => ({
        frames: [...document.querySelectorAll(".step")].map((s) => [...s.querySelectorAll(".shot-frame")].map((f) => f.dataset.platform).join("+")),
        imgs: [...document.querySelectorAll(".shot-frame img.shot")].map((i) => ({ part: i.dataset.part, platform: i.closest(".shot-frame").dataset.platform, w: i.getAttribute("width"), r: getComputedStyle(i).imageRendering, ok: i.complete && i.naturalWidth > 0 })),
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      assert.deepEqual([...new Set(r.frames)], ["pc+phone"]);
      for (const i of r.imgs) {
        const shot = manifest.parts.find((p) => p.part === i.part && p.platform === i.platform);
        const zoom = Number(i.w) / (shot.w / shot.scale);
        assert.ok(Number.isInteger(zoom) && zoom >= 1, `${i.part} on ${i.platform} at x${zoom}`);
        assert.equal(i.r, "pixelated");
        assert.ok(i.ok, `${i.part} loads`);
      }
      assert.ok(r.scroll <= 0, `no horizontal scroll at ${viewport.width} (${r.scroll}px over)`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
