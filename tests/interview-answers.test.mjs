// Every answer the kit interviews offer leads to a kit that builds. The brief is the interview's own template, the
// answers are its question bank's, and the kit is a new one (no scene yet), as in a user's first run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gameAssets, gameExample, root, threeEngine, threeExample } from "./plugin-paths.mjs";
import { relayCss } from "./relay.mjs";
import { answered, GAME_ANSWERS, GAME_FILL, ONLY, questions, templateBrief, WEB_ANSWERS, WEB_FILL } from "./interview-answers.mjs";

const load = (f) => import(pathToFileURL(join(gameAssets, f)).href);
const T = await import(pathToFileURL(join(threeEngine, "engine.mjs")).href);
const G = await load("engines/godot/engine.mjs");
const { kitPrint } = await load("kit-render.mjs");
const V = await load("validate.mjs");
const { KIT_SCRIPTS, GAME_KIT_SCRIPTS } = await import(pathToFileURL(join(root, "scripts/sync-core.mjs")).href);
const example = { godot: gameExample, three: threeExample };
const NEW_FAMILIES = ["hud", "touch", "menus"];

// A kit in a temporary folder can't see this repo's node_modules, where CI installs Playwright.
const env = { ...process.env };
try { env.NODE_PATH = [dirname(dirname(createRequire(join(root, "package.json")).resolve("playwright/package.json"))), env.NODE_PATH].filter(Boolean).join(delimiter); } catch { /* not installed: the tests that need it skip */ }

function run(args) {
  return new Promise((done) => {
    const p = spawn(process.execPath, args, { env });
    let said = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { said += d; });
    p.on("close", (status) => done({ status, said }));
  });
}
// Each job in turn on a few lanes, so a machine with few cores isn't flooded.
async function lanes(n, jobs) {
  const left = [...jobs];
  await Promise.all(Array.from({ length: n }, async () => { while (left.length) await left.shift()(); }));
}
const allAnswers = (engine) => Object.entries(GAME_ANSWERS).filter(([q]) => !ONLY[q] || ONLY[q] === engine)
  .flatMap(([q, options]) => Object.entries(options).map(([o, patch]) => ({ name: `${q} ${o}`, patch })));

// A new game project: the example's game without its kit, the kit scripts and the brief.
function newGame(engine, brief) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-answer-"));
  const from = example[engine];
  const uiKit = join(from, "game/ui/kit");
  cpSync(join(from, "game"), join(dir, "game"), { recursive: true, filter: (s) => !s.startsWith(uiKit) && !/node_modules|\/\.godot$/.test(s) });
  if (existsSync(join(from, "game/node_modules"))) symlinkSync(join(from, "game/node_modules"), join(dir, "game/node_modules"));
  mkdirSync(join(dir, "game/assets/ui"), { recursive: true });
  cpSync(join(gameExample, "game/assets/items/buckler.png"), join(dir, "game/assets/ui/panel.png"));
  mkdirSync(join(dir, "kit/src"), { recursive: true });
  for (const f of ["kit.css", "icons.svg", "engines", "shots", ...KIT_SCRIPTS, ...GAME_KIT_SCRIPTS]) cpSync(join(from, "kit", f), join(dir, "kit", f), { recursive: true });
  writeFileSync(join(dir, "kit/kit.brief.md"), `---\n${brief}\n---\n\n## House rules\n\n- One rule.\n`);
  return dir;
}

// The part kit-build has the agent write for a family with no ready parts: a node with the four kit_ values.
function addPart(engine, dir, family) {
  const f = join(dir, "game/ui/kit", engine === "godot" ? "kit.tscn" : "kit.html");
  const s = readFileSync(f, "utf8");
  if (engine === "godot") writeFileSync(f, `${s.trimEnd()}\n\n[node name="Sample" type="Label" parent="Sheet/Families"]\nlayout_mode = 2\ntext = "Sample"\nmetadata/kit_part = "${family}-sample"\nmetadata/kit_family = "${family}"\nmetadata/kit_rule = "**One** sample."\nmetadata/kit_new = false\n`);
  else writeFileSync(f, s.replace("</main>", `<section class="kit-family" data-family="${family}"><div data-kit-part="${family}-sample" data-kit-family="${family}" data-kit-new="false" data-kit-rule="**One** sample.">Sample</div></section>\n</main>`));
}

// Stands in for the capture (it needs the engine, and "photographs" below runs it for real): the example's pictures,
// filed as this kit's, one per part and frame that the answers ask for.
function photographed(kit) {
  const manifest = join(kit, "shots/manifest.json");
  const m = JSON.parse(readFileSync(manifest, "utf8"));
  const brief = V.frontmatter(join(kit, "kit.brief.md"));
  const { file } = m.parts[0];
  const parts = [...new Map(m.parts.map((p) => [p.part, p])).values()];
  const frames = V.framePlatforms(brief).map(([frame, platform]) => ({ frame, platform, file }));
  const family = NEW_FAMILIES.find((f) => brief.include?.[f] === "true");
  if (family) parts.push({ ...parts[0], part: `${family}-sample`, family });
  writeFileSync(manifest, JSON.stringify({ ...m, made_from: kitPrint(kit, brief), problems: [], frames, parts: frames.flatMap((f) => parts.map((p) => ({ ...p, ...f }))) }));
}

// What a first run does with a brief: check it, write the kit, (photograph it,) build. Returns what went wrong.
async function firstRun(engine, patch, { capture = false } = {}) {
  const dir = newGame(engine, answered(templateBrief("kitflow-game", GAME_FILL(engine)).text, patch));
  const kit = join(dir, "kit");
  try {
    const step = async (what, args) => { const r = await run(args); return r.status === 0 ? null : `${what}: ${r.said.trim().slice(-1200)}`; };
    const early = await step("the brief's check", [join(gameAssets, "validate.mjs"), "--brief", join(kit, "kit.brief.md")]) ?? await step("kit-gen", [join(gameAssets, "kit-gen.mjs"), kit]);
    if (early) return early;
    const family = NEW_FAMILIES.find((f) => patch[`include.${f}`] === "true");
    if (family) {
      const r = await run([join(kit, "build.mjs")]);
      if (r.status === 0 || !r.said.includes(`switches on ${family}`)) return `build: a kit with no ${family} part should fail and name the family`;
      addPart(engine, dir, family);
    }
    if (!capture) photographed(kit);
    if (capture) { const bad = await step("capture", [join(kit, "capture.mjs")]); if (bad) return bad; }
    return await step("build", [join(kit, "build.mjs")]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const [plugin, answers] of [["kitflow", WEB_ANSWERS], ["kitflow-game", GAME_ANSWERS]]) {
  const engines = plugin === "kitflow" ? [null] : ["godot", "three"];
  const shape = templateBrief(plugin, plugin === "kitflow" ? WEB_FILL : GAME_FILL("three"));

  test(`${plugin}: every question and option of the interview is in the list these tests build from`, () => {
    const asked = questions(plugin);
    assert.ok(asked.length >= 10, "the bank's tables were read");
    assert.deepEqual([...new Set(asked.map((q) => q.question))].sort(), Object.keys(answers).sort(), "update tests/interview-answers.mjs");
    for (const [q, known] of Object.entries(answers)) {
      const used = new Set();
      for (const option of asked.filter((a) => a.question === q).flatMap((a) => a.options)) {
        const hit = Object.keys(known).filter((k) => option.startsWith(k));
        assert.equal(hit.length, 1, `"${q}" offers "${option}"; say in tests/interview-answers.mjs what it writes into the brief`);
        used.add(hit[0]);
      }
      assert.deepEqual([...used].sort(), Object.keys(known).sort(), `"${q}" no longer offers every listed answer`);
    }
  });

  test(`${plugin}: no option is one the plugin says it doesn't support`, () => {
    for (const { question, options } of questions(plugin)) for (const o of options) assert.doesNotMatch(o, /not supported|unsupported|not yet|coming soon/i, question);
  });

  test(`${plugin}: every answer writes a key the brief's template has, with a value the template lists`, () => {
    for (const [q, options] of Object.entries(answers)) for (const [o, patch] of Object.entries(options)) for (const [path, value] of Object.entries(patch)) {
      const [key, sub] = path.split(".");
      const line = shape.shape.find((l) => l.startsWith(`${key}:`));
      assert.ok(line, `"${q}" → ${o}: the template has no ${key}:`);
      if (sub) assert.ok(new RegExp(`\\b${sub}\\b`).test(line), `"${q}" → ${o}: the template's ${key}: line doesn't name ${sub}`);
      if (typeof value === "string" && shape.choices[path]) assert.ok(shape.choices[path].includes(value), `"${q}" → ${o}: ${path}: ${value} is not one of ${shape.choices[path].join(", ")}`);
    }
  });

  if (plugin === "kitflow") continue;
  for (const engine of engines) test(`${engine}: a new kit builds from the interview's template, and from every answer`, async () => {
    const failed = [];
    const jobs = [{ name: "the template as it is", patch: {} }, ...allAnswers(engine)];
    await lanes(3, jobs.map(({ name, patch }) => async () => { const bad = await firstRun(engine, patch); if (bad) failed.push(`${name}\n  ${bad}`); }));
    assert.deepEqual(failed, []);
  });
}

test("a new web kit builds from the interview's template, and from every answer", async () => {
  const failed = [];
  const { text } = templateBrief("kitflow", WEB_FILL);
  const jobs = [{ name: "the template as it is", patch: {} }, ...Object.entries(WEB_ANSWERS).flatMap(([q, options]) => Object.entries(options).map(([o, patch]) => ({ name: `${q} ${o}`, patch })))];
  await lanes(3, jobs.map(({ name, patch }) => async () => {
    const kit = mkdtempSync(join(tmpdir(), "kitflow-answer-"));
    try {
      mkdirSync(join(kit, "src"));
      writeFileSync(join(kit, "kit.css"), relayCss());
      for (const f of ["icons.svg", "src/kit.html", ...KIT_SCRIPTS]) cpSync(join(root, "examples/relay", f), join(kit, f));
      writeFileSync(join(kit, "kit.brief.md"), `---\n${answered(text, patch)}\n---\n`);
      const r = await run([join(kit, "build.mjs")]);
      if (r.status !== 0) failed.push(`${name}\n  ${r.said.trim().slice(-1200)}`);
    } finally {
      rmSync(kit, { recursive: true, force: true });
    }
  }));
  assert.deepEqual(failed, []);
});

// The answers that change what is drawn, drawn for real. The others can't reach the picture.
const DRAWN = /^(Where does it run|What base size|Draw the UI|What are panels|Rarity tiers|Which part families)/;
const noThree = T.playwright(join(threeExample, "kit")) && T.threeBuild(join(threeExample, "game")) ? false : "needs Playwright and three (npm ci in examples/three-inventory/game)";
test("three.js: the kit photographs without errors for every answer that changes the picture", { skip: noThree }, async () => {
  const failed = [];
  await lanes(3, allAnswers("three").filter((a) => DRAWN.test(a.name)).map(({ name, patch }) => async () => { const bad = await firstRun("three", patch, { capture: true }); if (bad) failed.push(`${name}\n  ${bad}`); }));
  assert.deepEqual(failed, []);
});

// Godot starts slowly, so only the answers that change the scene or its theme's types.
test("Godot: the kit photographs without errors with fewer tiers, the artist's panels, and no inventory", { skip: !G.hasGodot() && "godot is not on PATH" }, async () => {
  const pick = ["Rarity tiers? Two", "What are panels made of? Wood", "Which part families does v1 need? Items"];
  const jobs = allAnswers("godot").filter((a) => pick.includes(a.name));
  assert.equal(jobs.length, pick.length);
  const failed = [];
  await lanes(3, jobs.map(({ name, patch }) => async () => {
    const bad = await firstRun("godot", patch, { capture: true });
    if (bad) failed.push(`${name}\n  ${bad}`);
  }));
  assert.deepEqual(failed, []);
});
