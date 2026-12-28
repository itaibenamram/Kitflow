#!/usr/bin/env node
// Compares a kit's freshly captured shots with the committed ones, pixel by pixel, and restores the committed files.
// Browser shots (three.js kits, drawn by Chromium's software GPU) can differ by a shade between machines while
// looking the same, so a byte diff is too strict there. A shot matches when its size is the same and no more than
// MAX_SHARE of its pixels differ by more than TOLERANCE in any channel.
//   node scripts/shots-match.mjs <kit dir>      (needs Playwright, which the capture already needs)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TOLERANCE = 8; // out of 255, per channel
export const MAX_SHARE = 0.002; // 0.2% of a shot's pixels

// Compares every shot under <kitDir>/shots with HEAD, then puts the committed files back.
// Returns one row per shot that changed: { file, ok, note }.
export async function matchShots(kitDir, { from = process.cwd() } = {}) {
  const shots = join(kitDir, "shots");
  const git = (...a) => execFileSync("git", a, { cwd: kitDir, encoding: "buffer", maxBuffer: 1 << 28 });
  const top = git("rev-parse", "--show-toplevel").toString().trim();
  const pngs = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? pngs(p) : n.endsWith(".png") ? [p] : [];
  });
  if (!existsSync(shots) || !pngs(shots).length) throw new Error(`no shots in ${shots}, so nothing was compared`);
  const { chromium } = createRequire(join(from, "package.json"))("playwright");
  const browser = await chromium.launch();
  const rows = [];
  try {
    const page = await browser.newPage();
    for (const file of pngs(shots)) {
      const rel = relative(top, file);
      let before;
      try { before = git("show", `HEAD:${rel}`); } catch { rows.push({ file: rel, ok: false, note: "new" }); continue; }
      const after = readFileSync(file);
      if (before.equals(after)) continue;
      const r = await page.evaluate(async ([a, b, tol]) => {
        const load = async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const g = new OffscreenCanvas(img.width, img.height).getContext("2d");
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
      rows.push({ file: rel, ok: !r.size && share <= MAX_SHARE, note: r.size || `${r.over} px over ${TOLERANCE} (${(share * 100).toFixed(3)}%), max ${r.max}` });
      writeFileSync(file, before); // the committed file goes back, so the tree stays clean for later checks
    }
  } finally {
    await browser.close();
  }
  return rows;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = await matchShots(resolve(process.argv[2] || "kit"));
  for (const r of rows) console.log(`${r.ok ? "close  " : "DIFFERS"} ${r.file}  ${r.note}`);
  const bad = rows.filter((r) => !r.ok).length;
  console.log(bad ? `${bad} shot(s) differ from the committed ones` : "shots match the committed ones");
  process.exit(bad ? 1 : 0);
}
