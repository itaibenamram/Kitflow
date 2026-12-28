// Kitflow-game's Godot adapter: what the kit page, capture, the drift audit and verify need from a Godot game.
// The kit lives in the engine: a Theme (theme.tres) and a kit scene (kit.tscn) whose part nodes carry
// metadata/kit_part, kit_family, kit_rule and kit_new. assets/engine.mjs loads this file from kit.brief.md's
// engine: godot. Copied into the kit folder (kit/engines/godot/) with drift.mjs, like build.mjs.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, relative, sep } from "node:path";
import { frontmatter, gameDir } from "../../validate.mjs";

export const label = "Godot";
export { drift } from "./drift.mjs";

const kitDirOf = (brief) => String(brief.engine_kit_dir ?? "ui/kit");
const RAW = /Color\s*\(|Color\.[A-Z_]{3,}\b|theme_override_|add_theme_\w+_override/;

// The nodes of a .tscn, with their metadata. Comment lines (;) are skipped.
export function sceneParts(text) {
  const parts = [];
  let cur = null;
  text.split("\n").forEach((line, i) => {
    if (line.startsWith(";")) return;
    const n = line.match(/^\[node name="([^"]+)"/);
    if (n) { cur = { node: n[1], line: i + 1, meta: {} }; parts.push(cur); return; }
    if (line.startsWith("[")) { cur = null; return; }
    const m = cur && line.match(/^metadata\/(kit_\w+) = (.*)$/);
    if (m) cur.meta[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  });
  return parts.filter((p) => p.meta.kit_part !== undefined);
}

// Raw colours and theme overrides in the kit's own files, by line.
export function rawLines(text, file) {
  return text.split("\n").flatMap((line, i) => (line.trim().startsWith(";") || line.trim().startsWith("#") || !RAW.test(line) ? [] : [`${file}:${i + 1} ${line.match(RAW)[0].startsWith("Color") ? "raw colour" : "theme override"} ${line.trim().slice(0, 60)}; use the theme`]));
}

// The kit's parts as the kit page reads them ({ id, node, family, rule, where }), where they come from, and the
// engine's own errors: a missing scene, raw colours or theme overrides in the scene or its script.
export function kitParts(kitDir, brief) {
  const ek = kitDirOf(brief);
  const dir = join(gameDir(kitDir, brief), ek);
  const source = `${ek}/kit.tscn`;
  const scene = join(dir, "kit.tscn");
  if (!existsSync(scene)) return { source, parts: [], errors: [`no kit scene at ${source}: run kitflow-game:kit-build`], missing: true };
  const text = readFileSync(scene, "utf8");
  const parts = sceneParts(text).map((p) => ({ id: p.meta.kit_part, node: p.node, family: p.meta.kit_family, rule: p.meta.kit_rule, where: `${source}:${p.line}` }));
  const errors = rawLines(text, source);
  if (existsSync(join(dir, "kit.gd"))) errors.push(...rawLines(readFileSync(join(dir, "kit.gd"), "utf8"), `${ek}/kit.gd`));
  return { source, parts, errors };
}

// The kit's version: metadata/kit_version in theme.tres, which kit-gen writes.
export function kitVersion(kitDir, brief) {
  const t = join(gameDir(kitDir, brief), kitDirOf(brief), "theme.tres");
  return existsSync(t) ? (readFileSync(t, "utf8").match(/^metadata\/kit_version = "([^"]+)"/m) || [])[1] ?? "1.0" : "1.0";
}

// The line under the kit page's title: what the screenshots are of. esc escapes text for HTML.
export function kitSource(brief, frames, esc) {
  return `Screenshots of <span class="mono">${esc(kitDirOf(brief))}/kit.tscn</span>, drawn by Godot with <span class="mono">theme.tres</span>: base ${esc(brief.base ?? "")}, ${esc(frames)}. What you approve here is what the game draws.`;
}

// Capture. Godot's --headless mode draws nothing, so this needs a real renderer: on a desktop it opens a window for
// a moment; on a server or in CI it runs under xvfb-run when DISPLAY is unset. A fresh clone imports once first.
export function prepareCapture({ game, run }) {
  importOnce(game, run, process.env.GODOT || "godot");
}

function importOnce(game, run, bin) {
  if (existsSync(join(game, ".godot"))) return;
  const r = run(bin, ["--headless", "--path", game, "--import"], { encoding: "utf8", timeout: 300000 });
  // No status and an error: the engine couldn't start, which the capture or the test itself reports.
  if (r?.status) throw new Error(`Godot could not import the game (exit ${r.status}):\n${errorLines(`${r.stdout ?? ""}${r.stderr ?? ""}`)}`);
}

const errorLines = (said) => said.split("\n").filter((l) => /ERROR|error/.test(l) && !/ALSA|audio/i.test(l)).slice(0, 10).join("\n");
// A font, icon or scene that didn't load: Godot logs it, draws something else and still exits 0.
const NOT_LOADED = /^\s*(?:ERROR|WARNING): .*(?:Failed loading resource|No loader found for resource|Cannot open file|Kitflow: no icon)/m;

// One frame: kit.tscn drawn at the base size (frame / scale) and scaled up with nearest filtering by capture.gd,
// which writes <out>/<part>.png and <out>/parts.json ({ parts: [{ part, family, rule, new, base_w, base_h }], problems }).
export function captureFrame({ brief, game, frame, platform, scale, out, phone, run }) {
  const engineKit = kitDirOf(brief);
  const bin = process.env.GODOT || "godot";
  const xvfb = !process.env.DISPLAY && spawnSync("which", ["xvfb-run"]).status === 0;
  const args = ["--path", game, "--rendering-driver", "opengl3", "-s", `res://${engineKit}/capture.gd`, "--", `--frame=${frame}`, `--scale=${scale}`, `--platform=${platform}`, `--out=${out}`, `--inset=${phone.safe_inset}`, `--dpr=${phone.dpr}`, `--min-pt=${phone.min_tap_pt}`, `--scene=res://${engineKit}/kit.tscn`];
  const r = xvfb ? run("xvfb-run", ["-a", "-s", "-screen 0 2560x1440x24", bin, ...args], { encoding: "utf8", timeout: 300000 }) : run(bin, args, { encoding: "utf8", timeout: 300000 });
  const said = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const lost = NOT_LOADED.test(said);
  const ok = r.status === 0 && !lost && !/SCRIPT ERROR|Parse Error/.test(said) && existsSync(join(out, "parts.json"));
  return { ok, why: lost ? "a file the kit uses did not load" : `exit ${r.status ?? r.error?.code}`, detail: errorLines(said) };
}

// Tests. Evidence "tests/inventory_test.gd › stacks merge up to 20" names a GDScript test; verify runs it with
// Godot, headless. The command comes from kit.brief.md (verify: { godot: "<template>" }) with {game} (the game
// folder), {file} (the test file, from the game folder), {name} (the test's name, as written) and {func} (its
// function: test_ and the name with underscores) filled in, one argument per word of the template so a name with
// spaces stays one argument. Without a template: GUT when the game has addons/gut; else Kitflow-game's runner
// (kit-gen copies it to <engine_kit_dir>/test_runner.gd), which fails when no test matches; else the file runs as
// a SceneTree script, exit code 0 is a pass, and the file must still have the test's function.
export const GUT_COMMAND = "godot --headless --path {game} -s addons/gut/gut_cmdln.gd -gtest=res://{file} -gunit_test_name={func} -gexit";
export const RUNNER_COMMAND = "godot --headless --path {game} -s res://{kit}/test_runner.gd -- --file={file} --name={name}";
export const SCRIPT_COMMAND = "godot --headless --path {game} -s res://{file}";

export function godotCommand(kitDir, e, brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}) {
  const game = gameDir(kitDir, brief);
  const kit = kitDirOf(brief).replace(/^res:\/\/|\/+$/g, "");
  const template = (typeof brief.verify === "object" && brief.verify?.godot) || (existsSync(join(game, "addons/gut/gut_cmdln.gd")) ? GUT_COMMAND : existsSync(join(game, kit, "test_runner.gd")) ? RUNNER_COMMAND : SCRIPT_COMMAND);
  const found = [game, kitDir, dirname(kitDir)].map((b) => join(b, e.file)).find((p) => existsSync(p)) ?? join(game, e.file);
  const file = relative(game, found).split(sep).join("/");
  const func = `test_${e.name.trim().replace(/\s+/g, "_")}`;
  const source = existsSync(found) ? readFileSync(found, "utf8") : "";
  const funcs = [...source.matchAll(/^[ \t]*func\s+(test_\w+)\s*\(/gm)].map((m) => m[1]);
  const argv = String(template).trim().split(/\s+/).map((w) => w.replaceAll("{game}", game).replaceAll("{file}", file).replaceAll("{kit}", kit).replaceAll("{func}", func).replaceAll("{name}", e.name));
  // GUT's -gunit_test_name matches by substring, so other tests that contain this one's name would run too.
  const gut = String(template).includes("-gunit_test_name=");
  // GUT, and a script run on its own, exit 0 when no test matched, so a test that isn't in the file fails the check
  // without a run. Only a command the brief spells out may name a test some other way.
  const own = typeof brief.verify === "object" && brief.verify?.godot;
  const noTest = (!own || gut) && !funcs.includes(func) ? `no ${func}() in ${file}` : null;
  const ambiguous = gut && !noTest ? funcs.filter((f) => f !== func && f.includes(func)) : [];
  return { bin: argv[0], args: argv.slice(1), file, game, func, ambiguous, noTest };
}

export const hasGodot = (bin = "godot") => spawnSync(bin, ["--version"], { encoding: "utf8" }).status === 0;

export const runner = {
  label: "Godot",
  matches: (e) => e.kind === "test" && e.file.endsWith(".gd"),
  command: godotCommand,
  available: hasGodot,
  // A fresh clone has no .godot/ cache yet, so class_name scripts don't resolve: import once first.
  prepare(kitDir, brief, run, bin) {
    importOnce(gameDir(kitDir, brief), run, bin);
  },
  // A test that crashes logs SCRIPT ERROR and can still exit 0: that is never a pass. Nor is a GUT run that ran
  // nothing, or whose test is pending or asserted nothing: GUT exits 0 for those too.
  crashed: (said) => /SCRIPT ERROR/.test(said) || (/Nothing was run\./.test(said) ? "GUT ran no test" : /^\s*Risky\/Pending\b/m.test(said) ? "the test is pending or asserts nothing" : false),
  ambiguousFix: "GUT matches test names by their start; rename the test or set verify.godot in kit.brief.md",
};
