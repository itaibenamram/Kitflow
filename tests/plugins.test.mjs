// The marketplace lists two plugins over one core (#3). Every manifest names its plugin, all six carry one version,
// and every path a manifest points at exists, so an install never finds a missing skill or hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { root } from "./plugin-paths.mjs";

const json = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const market = json(".claude-plugin/marketplace.json");
const MANIFESTS = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".cursor-plugin/plugin.json"];

test("the marketplace lists kitflow and kitflow-game, each from its own folder", () => {
  assert.deepEqual(market.plugins.map((p) => p.name), ["kitflow", "kitflow-game"]);
  for (const p of market.plugins) {
    assert.equal(p.source, `./plugins/${p.name}`);
    assert.ok(existsSync(join(root, p.source)), `${p.source} exists`);
  }
});

test("all six manifests name their plugin and carry the same version as the storybook", async () => {
  const { KITFLOW_VERSION } = await import(pathToFileURL(join(root, "core/assets/storybook.mjs")).href);
  for (const p of market.plugins) for (const m of MANIFESTS) {
    const man = json(join(p.source, m));
    assert.equal(man.name, p.name, `${p.source}/${m} names ${p.name}`);
    assert.equal(man.version, KITFLOW_VERSION, `${p.source}/${m} is at ${KITFLOW_VERSION}`);
  }
});

test("every skills and hooks path a manifest names exists, and each skill's name matches its folder", () => {
  for (const p of market.plugins) {
    const dir = join(root, p.source);
    for (const m of MANIFESTS) {
      const man = json(join(p.source, m));
      for (const key of ["skills", "hooks"]) if (typeof man[key] === "string") assert.ok(existsSync(join(dir, man[key])), `${p.name} ${m}: ${key} ${man[key]} exists`);
    }
    const hooks = readFileSync(join(dir, "hooks/hooks.json"), "utf8");
    assert.match(hooks, /\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/rebuild\.mjs/);
    assert.ok(existsSync(join(dir, "hooks/rebuild.mjs")), `${p.name} carries the rebuild hook`);
    for (const c of ["kit.md", "story.md"]) assert.ok(existsSync(join(dir, "commands", c)), `${p.name} has /${c.replace(".md", "")}`);
    for (const s of readdirSync(join(dir, "skills"))) {
      const head = readFileSync(join(dir, "skills", s, "SKILL.md"), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
      assert.match(head, new RegExp(`^name: ${s}$`, "m"), `${p.name}/skills/${s} names itself`);
      assert.match(head, /^description: .{40,}$/m, `${p.name}/skills/${s} has a description`);
    }
  }
});

test("in a Godot project the game skills win: game descriptions name Godot, web ones step aside", () => {
  const desc = (plugin, s) => readFileSync(join(root, "plugins", plugin, "skills", s, "SKILL.md"), "utf8").match(/^description: (.*)$/m)[1];
  for (const s of ["kit-interview", "kit-build", "kit-drift-audit", "story-interview", "story-build"]) {
    assert.match(desc("kitflow-game", s), /Godot/);
    assert.match(desc("kitflow-game", s), /project\.godot/);
    assert.match(desc("kitflow-game", s), new RegExp(`instead of kitflow:${s}`));
    assert.match(desc("kitflow", s), /Not for games \(project\.godot, a three\.js game/);
  }
  const cmd = readFileSync(join(root, "plugins/kitflow-game/commands/kit.md"), "utf8");
  assert.match(cmd, /kitflow-game:kit-interview/);
  assert.doesNotMatch(cmd, /\bkitflow:kit/);
});

test("the rebuild hook is disclosed wherever it is installed, and Codex installs none", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  assert.match(readme, /^## Runs automatically$/m);
  for (const p of market.plugins) {
    assert.match(p.description, /hook rebuilds the kit/, `the marketplace entry of ${p.name} names the hook`);
    for (const m of [".claude-plugin/plugin.json", ".cursor-plugin/plugin.json"]) assert.match(json(join(p.source, m)).description, /hook rebuilds the kit/, `${p.source}/${m} names the hook`);
    // An empty object, not a missing key: without the key Codex would load hooks/hooks.json by default.
    assert.deepEqual(json(join(p.source, ".codex-plugin/plugin.json")).hooks, {});
  }
});

test("every Playwright install hint names the version CI tests with", () => {
  const tested = readFileSync(join(root, ".github/workflows/test.yml"), "utf8").match(/playwright@([\d.]+)/)[1];
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(join(dir, e.name))) : [join(dir, e.name)]));
  const hints = ["README.md", ...["core", "plugins", "examples"].flatMap(walk)].filter((f) => /\.(md|mjs)$/.test(f))
    .flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/npm install[^\n`"]*? playwright(\S*)/g)].map((m) => [f, m[1]]));
  assert.ok(hints.length >= 4);
  for (const [f, version] of hints) assert.equal(version, `@${tested}`, f);
});

test("the game plugin's instructions name its own skills and agents, never the web plugin's", () => {
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  for (const part of ["skills", "commands", "agents", "references"]) for (const f of walk(join("plugins/kitflow-game", part)).filter((n) => n.endsWith(".md"))) {
    // Naming the web plugin is right only to send a web project there, which the interview and "instead of" do.
    const text = readFileSync(join(root, f), "utf8").replace(/instead of kitflow:[a-z-]+/g, "").replace(/kitflow:kit-interview/g, "");
    assert.doesNotMatch(text, /(?<![-\w])kitflow:[a-z]/, f);
  }
});

test("every worked example a skill names in its instructions exists at that path", () => {
  for (const p of market.plugins) for (const s of readdirSync(join(root, p.source, "skills"))) {
    const dir = join(root, p.source, "skills", s);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".md"))) {
      const text = readFileSync(join(dir, f), "utf8");
      for (const [, path] of text.matchAll(/`(\.\.\/\.\.\/examples\/[^`]+)`/g)) assert.ok(existsSync(join(dir, path)), `${s}/${f}: ${path}`);
      for (const [, page] of text.matchAll(/`(flow-[\w-]+\.html)`/g)) assert.fail(`${s}/${f}: ${page} is named without its folder`);
    }
  }
});

test("the Cursor rule allows the reasons the build accepts, so it never contradicts the story contract", () => {
  const rule = readFileSync(join(root, "plugins/kitflow/rules/kit-only.mdc"), "utf8");
  const anatomy = readFileSync(join(root, "plugins/kitflow/skills/story-build/story-anatomy.md"), "utf8");
  for (const reason of ["data-no-screen", "data-bare"]) {
    assert.ok(anatomy.includes(reason), `story-anatomy.md documents ${reason}`);
    assert.ok(rule.includes(reason), `kit-only.mdc allows ${reason}`);
  }
  assert.match(rule, /drift:start/);
});

test("work that stops halfway is picked up where it stopped: approvals are in the briefs and the commands read them", () => {
  for (const { name, source } of market.plugins) {
    const read = (f) => readFileSync(join(root, source, f), "utf8");
    assert.match(read("skills/kit-interview/SKILL.md"), /^status: for approval/m, `${name}: a new kit brief starts unapproved`);
    assert.match(read("skills/kit-interview/SKILL.md"), /set `status: approved` in the brief/);
    assert.match(read("skills/kit-build/SKILL.md"), /`status: for approval` hasn't been approved/);
    assert.match(read("commands/kit.md"), new RegExp(`status: for approval[^\\n]*${name}:kit-interview`));
    const story = read("commands/story.md");
    assert.match(story, /\*\*A kit brief, but no kit yet\*\*/);
    assert.match(story, new RegExp(`no page yet[^\\n]*\`status: approved\`: use \\*\\*${name}:story-build`));
  }
});

test("where the web plugin says how to add kitflow-game, it first adds this repo as a source: other marketplaces list only kitflow", () => {
  const dir = join(root, "plugins/kitflow");
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".md"));
  const said = files.flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").filter((l) => l.includes("/plugin install kitflow-game@kitflow")).map((l) => [f, l]));
  assert.ok(said.length >= 3, "the commands and the kit interview say how");
  for (const [f, l] of said) assert.match(l, /`\/plugin marketplace add itaibenamram\/kitflow`, then `\/plugin install kitflow-game@kitflow`/, f);
});
