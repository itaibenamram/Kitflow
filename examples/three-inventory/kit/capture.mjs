#!/usr/bin/env node
// Captures the game's kit as screenshots: one PNG per part per frame, and kit/shots/manifest.json.
//   node kit/capture.mjs
// Copied into the kit folder like build.mjs. The engine adapter (engines/<engine>/engine.mjs) draws each frame:
// the kit at the base size (frame / whole-number scale), scaled up with nearest filtering, so two runs with no
// change give the same bytes. This file checks the sizes and writes the manifest.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { loadEngine } from "./engine.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kitPrint } from "./kit-render.mjs";
import { frameScale, framePlatforms, frontmatter, gameDir, phoneMetrics, refuseUnknownOptions, size } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// Which platform each frame stands for lives in validate.mjs, shared with drift.mjs and the stories.
export { framePlatforms };

export function readPng(file) {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

export async function capture(kitDir, { log = console.log, run = spawnSync } = {}) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const engine = await loadEngine(kitDir, brief);
  const game = gameDir(kitDir, brief);
  const phone = phoneMetrics(brief);
  // Shots are drawn into shots.new and replace kit/shots only when every frame succeeded, so a failed run never
  // leaves a kit page with some platforms missing.
  const final = join(kitDir, "shots");
  const shots = join(kitDir, "shots.new");
  rmSync(shots, { recursive: true, force: true });
  mkdirSync(shots, { recursive: true });
  try {
    await engine.prepareCapture?.({ kitDir, brief, game, run, log });
    return await frames(kitDir, { brief, engine, game, phone, shots, final, run, log });
  } catch (e) {
    rmSync(shots, { recursive: true, force: true });
    log(`ERROR ${e.message}\nkit/shots left as it was: capture again once this is fixed`);
    return { failed: true, entries: [], problems: [] };
  } finally {
    await engine.finishCapture?.();
  }
}

async function frames(kitDir, { brief, engine, game, phone, shots, final, run, log }) {
  const entries = [];
  const problems = [];
  let failed = false;
  for (const [frame, platform] of framePlatforms(brief)) {
    const k = frameScale(brief.base, frame, brief.orientation ?? "landscape") ?? Math.max(1, Math.floor(size(frame)[1] / size(brief.base)[1]));
    const out = join(shots, frame);
    const r = await engine.captureFrame({ kitDir, brief, game, frame, platform, scale: k, out, phone, run, log });
    if (!r.ok) {
      failed = true;
      log(`${frame}: ${engine.label} failed (${r.why})\n${r.detail ?? ""}`);
      continue;
    }
    const got = JSON.parse(readFileSync(join(out, "parts.json"), "utf8"));
    rmSync(join(out, "parts.json"));
    // A frame with no parts photographed nothing: that is a failure, not a capture with 0 problems.
    if (!got.parts.length) {
      failed = true;
      log(`${frame}: the kit has no parts to photograph`);
      continue;
    }
    const mine = [...got.problems];
    for (const p of got.parts) {
      const file = join(out, `${p.part}.png`);
      const { w, h } = readPng(file);
      if (w % k || h % k || w !== p.base_w * k || h !== p.base_h * k) mine.push({ part: p.part, kind: "scale", message: `${frame}: ${p.part} is ${w}x${h}, not its base size ${p.base_w}x${p.base_h} times ${k}` });
      entries.push({ part: p.part, family: p.family, rule: p.rule, new: Boolean(p.new), frame, platform, file: `shots/${frame}/${p.part}.png`, w, h, scale: k });
    }
    problems.push(...mine.map((p) => ({ ...p, frame })));
    log(`${frame}: ${got.parts.length} parts, ${mine.length} problems`);
    for (const p of mine) log(`  ${p.message}`);
  }
  if (!framePlatforms(brief).length) { failed = true; log("no frames in kit.brief.md, so nothing was captured"); }
  if (failed) {
    rmSync(shots, { recursive: true, force: true });
    log(`kit/shots left as it was: capture again once every frame draws`);
    return { failed, entries, problems };
  }
  writeFileSync(join(shots, "manifest.json"), JSON.stringify({ base: brief.base, made_from: kitPrint(kitDir, brief), frames: framePlatforms(brief).map(([frame, platform]) => ({ frame, platform, file: `shots/${frame}/_frame.png` })), parts: entries, problems }, null, 2) + "\n");
  rmSync(final, { recursive: true, force: true });
  renameSync(shots, final);
  return { failed, entries, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  refuseUnknownOptions(process.argv.slice(2));
  // Problems (touch size, safe area, scale) fail the run too: the shots are saved so they can be looked at.
  try {
    const r = await capture(here);
    if (!r.failed && r.problems.length) console.log(`ERROR ${r.problems.length} problem(s) to fix in the kit or the brief; then capture again`);
    process.exit(r.failed || r.problems.length ? 1 : 0);
  } catch (e) {
    console.log(`ERROR ${e.message}`);
    process.exit(1);
  }
}
