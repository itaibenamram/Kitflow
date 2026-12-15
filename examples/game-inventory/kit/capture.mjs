#!/usr/bin/env node
// Captures the Godot kit as screenshots: one PNG per part per frame, and kit/shots/manifest.json.
//   node kit/capture.mjs            (GODOT=<path> to use another Godot binary)
// Copied into the kit folder like build.mjs. Godot's --headless mode draws nothing, so this needs a real renderer:
// on a desktop it opens a window for a moment; on a server or in CI it runs under xvfb-run when DISPLAY is unset.
// Each frame is drawn at the base size (frame / whole-number scale) and scaled up with nearest filtering, so two runs
// with no change give the same bytes.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { frameScale, framePlatforms, frontmatter, gameDir, phoneMetrics, size } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// Which platform each frame stands for lives in validate.mjs, shared with drift.mjs and the stories.
export { framePlatforms };

export function readPng(file) {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

export function capture(kitDir, { log = console.log, run = spawnSync } = {}) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const game = gameDir(kitDir, brief);
  const engineKit = String(brief.engine_kit_dir ?? "ui/kit");
  const phone = phoneMetrics(brief);
  const bin = process.env.GODOT || "godot";
  const xvfb = !process.env.DISPLAY && spawnSync("which", ["xvfb-run"]).status === 0;
  // Shots are drawn into shots.new and replace kit/shots only when every frame succeeded, so a failed run never
  // leaves a kit page with some platforms missing.
  const final = join(kitDir, "shots");
  const shots = join(kitDir, "shots.new");
  rmSync(shots, { recursive: true, force: true });
  mkdirSync(shots, { recursive: true });
  if (!existsSync(join(game, ".godot"))) run(bin, ["--headless", "--path", game, "--import"], { encoding: "utf8", timeout: 300000 });
  const entries = [];
  const problems = [];
  let failed = false;
  for (const [frame, platform] of framePlatforms(brief)) {
    const k = frameScale(brief.base, frame, brief.orientation ?? "landscape") ?? Math.max(1, Math.floor(size(frame)[1] / size(brief.base)[1]));
    const out = join(shots, frame);
    const args = ["--path", game, "--rendering-driver", "opengl3", "-s", `res://${engineKit}/capture.gd`, "--", `--frame=${frame}`, `--scale=${k}`, `--platform=${platform}`, `--out=${out}`, `--inset=${phone.safe_inset}`, `--dpr=${phone.dpr}`, `--min-pt=${phone.min_tap_pt}`, `--scene=res://${engineKit}/kit.tscn`];
    const r = xvfb ? run("xvfb-run", ["-a", "-s", "-screen 0 2560x1440x24", bin, ...args], { encoding: "utf8", timeout: 300000 }) : run(bin, args, { encoding: "utf8", timeout: 300000 });
    const said = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    if (r.status !== 0 || /SCRIPT ERROR|Parse Error/.test(said) || !existsSync(join(out, "parts.json"))) {
      failed = true;
      log(`${frame}: Godot failed (exit ${r.status ?? r.error?.code})\n${said.split("\n").filter((l) => /ERROR|error/.test(l) && !/ALSA|audio/i.test(l)).slice(0, 10).join("\n")}`);
      continue;
    }
    const got = JSON.parse(readFileSync(join(out, "parts.json"), "utf8"));
    rmSync(join(out, "parts.json"));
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
  if (failed) {
    rmSync(shots, { recursive: true, force: true });
    log(`kit/shots left as it was: capture again once every frame draws`);
    return { failed, entries, problems };
  }
  writeFileSync(join(shots, "manifest.json"), JSON.stringify({ base: brief.base, frames: framePlatforms(brief).map(([frame, platform]) => ({ frame, platform, file: `shots/${frame}/_frame.png` })), parts: entries, problems }, null, 2) + "\n");
  rmSync(final, { recursive: true, force: true });
  renameSync(shots, final);
  return { failed, entries, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = capture(here);
  process.exit(r.failed ? 1 : 0);
}
