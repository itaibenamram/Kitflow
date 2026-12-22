#!/usr/bin/env node
// Compares a kit's freshly captured shots with the committed ones, pixel by pixel, and restores the committed files.
// Browser shots (three.js kits, drawn by Chromium's software GPU) can differ by a shade between machines while
// looking the same, so a byte diff is too strict there. A shot matches when its size is the same and no more than
// MAX_SHARE of its pixels differ by more than TOLERANCE in any channel.
//   node scripts/shots-match.mjs <kit dir>      (needs Playwright, which the capture already needs)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";

export const TOLERANCE = 8; // out of 255, per channel
export const MAX_SHARE = 0.002; // 0.2% of a shot's pixels

const kit = resolve(process.argv[2] || "kit");
const shots = join(kit, "shots");
const git = (...a) => execFileSync("git", a, { cwd: kit, encoding: "buffer", maxBuffer: 1 << 28 });
const top = git("rev-parse", "--show-toplevel").toString().trim();
const pngs = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? pngs(p) : n.endsWith(".png") ? [p] : [];
});

const req = createRequire(join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();

const changed = git("status", "--porcelain", "--", shots).toString().split("\n").filter(Boolean);
let bad = 0;
for (const file of pngs(shots)) {
  const rel = relative(top, file);
  let before;
  try { before = git("show", `HEAD:${rel}`); } catch { console.log(`new     ${rel}`); bad++; continue; }
  const after = readFileSync(file);
  if (before.equals(after)) continue;
  const r = await page.evaluate(async ([a, b, tol]) => {
    const load = async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height);
    };
    const [x, y] = [await load(a), await load(b)];
    if (x.width !== y.width || x.height !== y.height) return { size: `${x.width}x${x.height} → ${y.width}x${y.height}` };
    let over = 0, max = 0;
    for (let i = 0; i < x.data.length; i += 4) {
      let d = 0;
      for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(x.data[i + k] - y.data[i + k]));
      max = Math.max(max, d);
      if (d > tol) over++;
    }
    return { over, max, total: x.width * x.height };
  }, [before.toString("base64"), after.toString("base64"), TOLERANCE]);
  const share = r.size ? 1 : r.over / r.total;
  const ok = !r.size && share <= MAX_SHARE;
  if (!ok) bad++;
  console.log(`${ok ? "close  " : "DIFFERS"} ${rel}  ${r.size || `${r.over} px over ${TOLERANCE} (${(share * 100).toFixed(3)}%), max ${r.max}`}`);
}
await browser.close();

// Put the committed shots back, so the tree stays clean for the checks after this one.
for (const line of changed) {
  const rel = line.slice(3);
  if (line.startsWith("??")) continue;
  writeFileSync(join(top, rel), git("show", `HEAD:${rel}`));
}
console.log(bad ? `${bad} shot(s) differ from the committed ones` : "shots match the committed ones");
process.exit(bad ? 1 : 0);
