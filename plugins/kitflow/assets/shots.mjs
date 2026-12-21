#!/usr/bin/env node
// Screenshots of one story's screens, for a reviewer who looks at them (the Designer). Opens the built
// kit/flow-<slug>.html in headless Chromium and saves each step's frames as PNGs at 1x:
//   <kit>/.shots/<slug>/step-<n>-<frame>.png   (frame: phone, desktop, a game frame's data-platform, or its number in the step)
// The folder carries its own .gitignore, so shots never land in a commit. Needs Playwright; without it, says how to
// install it and exits 0, so nothing that calls it breaks.
//   node <plugin>/assets/shots.mjs <kit dir> <slug> [--dark]
// KITFLOW_CHROME=<path> launches that Chromium instead of Playwright's own (a cloud image with its browser elsewhere).
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Desktop frames are drawn at the kit's real width, so the page needs room for the widest one.
export const VIEWPORT = { width: 1600, height: 1000 };
const FRAMES = ".frame, .shot-frame";

export function frameName(className = "", index = 0, platform = "") {
  if (platform) return platform;
  const c = ` ${className} `;
  if (c.includes(" phone ")) return "phone";
  if (c.includes(" desktop ") || c.includes(" window ")) return "desktop";
  return String(index + 1);
}

function loadPlaywright(kitDir) {
  for (const from of [join(resolve(kitDir), "noop.js"), join(process.cwd(), "noop.js"), import.meta.url]) {
    try { return createRequire(from)("playwright"); } catch { /* next */ }
  }
  return null;
}

export async function shoot(kitDir, slug, { dark = false, playwright = loadPlaywright(kitDir) } = {}) {
  const page = join(kitDir, `flow-${slug}.html`);
  if (!existsSync(page)) throw new Error(`${page} not found; run node ${join(kitDir, "build.mjs")} first`);
  if (!playwright) return { skipped: "Playwright is not installed: npm install --no-save playwright && npx playwright install chromium", files: [] };
  const out = join(kitDir, ".shots", slug);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(kitDir, ".shots", ".gitignore"), "*\n");
  const browser = await playwright.chromium.launch(process.env.KITFLOW_CHROME ? { executablePath: process.env.KITFLOW_CHROME } : {});
  const files = [];
  try {
    const tab = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light" });
    await tab.goto(pathToFileURL(page).href);
    await tab.evaluate((scheme) => { document.documentElement.style.colorScheme = scheme; }, dark ? "dark" : "light");
    const steps = await tab.$$("section.step");
    for (const [s, step] of steps.entries()) {
      const frames = await step.$$(FRAMES);
      const seen = {};
      for (const [f, frame] of frames.entries()) {
        let name = frameName(await frame.getAttribute("class"), f, await frame.getAttribute("data-platform"));
        seen[name] = (seen[name] ?? 0) + 1;
        if (seen[name] > 1) name += `-${seen[name]}`;
        const file = join(out, `step-${s + 1}-${name}${dark ? "-dark" : ""}.png`);
        await frame.scrollIntoViewIfNeeded();
        await frame.screenshot({ path: file, animations: "disabled" });
        files.push(file);
      }
    }
  } finally {
    await browser.close();
  }
  return { files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kitDir, slug] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!kitDir || !slug) { console.error("usage: node shots.mjs <kit dir> <slug> [--dark]"); process.exit(1); }
  try {
    const r = await shoot(kitDir, slug, { dark: process.argv.includes("--dark") });
    if (r.skipped) console.log(`shots: skipped. ${r.skipped}`);
    else { for (const f of r.files) console.log(f); console.log(`shots: ${r.files.length} frame(s) of ${slug}`); }
  } catch (e) {
    console.error(`shots: ${e.message}`);
    process.exit(1);
  }
}
