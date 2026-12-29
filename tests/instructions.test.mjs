// Kitflow's instructions, read the way an agent follows them: every file, skill, step, script and option they name
// is there in the installed plugin, and nothing they install is unpinned. An installed plugin holds only its own
// folder, so everything is looked up inside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { root } from "./plugin-paths.mjs";

const { KIT_SCRIPTS, GAME_KIT_SCRIPTS } = await import(pathToFileURL(join(root, "scripts/sync-core.mjs")).href);
const PLUGINS = ["kitflow", "kitflow-game"];
const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])) : []);
const read = (f) => readFileSync(f, "utf8");
const at = (f) => relative(root, f);
const home = (p) => join(root, "plugins", p);
// What an agent reads as instructions, and the scripts whose messages it follows.
const docs = (p) => ["skills", "commands", "agents", "references", "rules"].flatMap((d) => walk(join(home(p), d))).filter((f) => /\.(md|mdc)$/.test(f));
const scripts = (p) => ["assets", "hooks"].flatMap((d) => walk(join(home(p), d))).filter((f) => f.endsWith(".mjs"));

// Every broken pointer of a kind, in one list, so one run names them all.
function broken(p, files, find) {
  const bad = [];
  let looked = 0;
  for (const f of files) for (const [what, ok] of find(read(f), f)) { looked++; if (!ok) bad.push(`${at(f)}: ${what}`); }
  assert.ok(looked > 0, `${p}: found something to check`);
  assert.deepEqual([...new Set(bad)], []);
}

for (const p of PLUGINS) {
  const inPlugin = (path) => existsSync(join(home(p), path));

  test(`${p}: every file its instructions name inside the plugin exists`, () => {
    broken(p, docs(p), (text, f) => [
      // [kit-anatomy.md](kit-anatomy.md)
      ...[...text.matchAll(/\]\((?!https?:|#)([^)#\s]+)[^)]*\)/g)].map(([, path]) => [path, existsSync(join(dirname(f), path))]),
      // `../../agents/kit-reviewer.md`, and `../../references/`
      ...[...text.matchAll(/(?:\.\.\/)+(?:agents|assets|commands|examples|hooks|references|skills)\/[\w./-]*/g)].map(([path]) => [path, existsSync(join(dirname(f), path.replace(/\.$/, "")))]),
      // `agents/designer.md`, "$P/assets/build.mjs", <plugin root>/assets/shots.mjs
      ...[...text.matchAll(/(?:`|\$P\/|<plugin(?: root)?>\/)((?:agents|assets|commands|hooks|references|skills)\/[\w$./-]*\w\.\w+)/g)].flatMap(([, path]) => (path.includes("$E") ? readdirSync(join(home(p), "assets/engines")).map((e) => path.replace("$E", e)) : [path]).map((x) => [x, inPlugin(x)])),
      // `cursor-tools.md`, named beside its folder
      ...[...text.matchAll(/`([\w-]+-(?:tools|template|gate|bank|anatomy|reviewer)\.md)`/g)].map(([, name]) => [name, walk(home(p)).some((x) => x.endsWith(`/${name}`))]),
    ]);
  });

  test(`${p}: a worked example is named with its folder`, () => {
    broken(p, docs(p), (text) => [...text.matchAll(/`([^`\s]*flow-[a-z][\w-]*\.html)`/g)].map(([, page]) => [`${page} is named without its folder`, page.includes("/")]));
  });

  test(`${p}: every skill and agent its instructions and messages name exists, and so does the step`, () => {
    const has = (plugin, name) => existsSync(join(home(plugin), "skills", name, "SKILL.md")) || existsSync(join(home(plugin), "agents", `${name}.md`));
    broken(p, [...docs(p), ...scripts(p)], (text) => [
      ...[...text.matchAll(/(?<![-\w])(kitflow(?:-game)?):([a-z][a-z-]*[a-z])/g)].map(([all, plugin, name]) => [all, has(plugin, name)]),
      ...[...text.matchAll(/(?<![-\w])(kitflow(?:-game)?):([a-z][a-z-]*[a-z])(?:\*\*)? step (\d+)/g)].map(([all, plugin, name, n]) => [all, has(plugin, name) && new RegExp(`^${n}\\. `, "m").test(read(join(home(plugin), "skills", name, "SKILL.md")))]),
    ]);
  });

  // The scripts a project's kit/ folder holds: the core ones, and for a game the game's own and its engine's.
  const kitScripts = p === "kitflow" ? KIT_SCRIPTS : [...KIT_SCRIPTS, ...GAME_KIT_SCRIPTS];

  test(`${p}: the skills leave copying the kit's scripts to update.mjs`, () => {
    assert.match(read(join(home(p), "skills/kit-build/SKILL.md")).match(/```bash\n([\s\S]*?)```/)[1], /node "\$P\/assets\/update\.mjs" kit --apply/);
    broken(p, docs(p), (text) => [["looked", true], ...[...text.matchAll(/\bcp [^\n]*\/assets\/[\w-]+\.mjs/g)].map(([line]) => [`copies scripts by hand: ${line}`, false])]);
    for (const s of ["kit-build", "story-build"]) assert.match(read(join(home(p), "skills", s, "SKILL.md")), new RegExp(`\\*\\*${p}:kit-update\\*\\*`), s);
    assert.match(read(join(home(p), "commands/kit.md")), new RegExp(`\`/kit update\`.*\\*\\*${p}:kit-update\\*\\*`));
  });

  test(`${p}: every kit script and option its instructions and messages name exists`, () => {
    // kit/schema.mjs and kit/project.mjs are the project's own: references/schema-reader.md and the header of
    // assets/adapters.mjs in this plugin say how to write them.
    const own = [["schema.mjs", "references/schema-reader.md"], ["project.mjs", "assets/adapters.mjs"]].filter(([, how]) => existsSync(join(home(p), how))).map(([name]) => name);
    const inKit = (name) => kitScripts.includes(name) || own.includes(name);
    broken(p, [...docs(p), ...scripts(p)], (text) => [
      ...[...text.matchAll(/(?<![\w/])(?:kit|<kit>)\/([\w-]+\.mjs)/g)].map(([all, name]) => [all, inKit(name) || (p === "kitflow" && GAME_KIT_SCRIPTS.includes(name))]), // shared scripts explain the game ones too
      // node kit/build.mjs --adopt-history: the option is one the script knows
      ...[...text.matchAll(/node [^\s`]*?"?([\w-]+\.mjs)"?((?: (?:[^\s`|)&;]+|"[^"\n]*"))*)/g)].flatMap(([, name, rest]) => {
        // The option in the script's own code, not only in its comments: "--json", or --(by|sha) in a pattern.
        const file = walk(join(home("kitflow-game"), "assets")).filter((x) => x.endsWith(`/${name}`)).sort((a, b) => a.length - b.length)[0];
        const code = file ? read(file).replace(/^\s*\/\/.*$/gm, "") : "";
        const knows = (option) => code.includes(option) || [...code.matchAll(/--\(([\w|]+)\)/g)].some((m) => m[1].split("|").includes(option.slice(2)));
        return [...rest.matchAll(/(?<=\s)\[?(--[a-z][\w-]*)/g)].map(([, option]) => [`${name} ${option}`, knows(option)]);
      }),
    ]);
  });
}

// Every command that fetches code names its version, so what runs on a user's machine is what was tested: npm install
// with a package, npx, pip and uvx, curl into a shell. npm ci and a bare npm install follow a lockfile.
const FETCH = /\b(npm (?:install|i|add)|pnpm (?:add|install)|yarn add|pip3? install|npx|bunx|uvx)(?=[\s`]|$)/;
export function unpinned(text) {
  const bad = [];
  const installed = new Set(); // npx runs the copy an earlier line installed
  for (const line of text.split("\n")) {
    if (/\b(?:curl|wget)\b[^\n`]*\|\s*(?:sudo )?(?:ba|z)?sh\b/.test(line)) bad.push(`pipes a download into a shell: ${line.trim().slice(0, 120)}`);
    // [text before, tool, its arguments, tool, its arguments, …]; the arguments end at the end of the code or sentence.
    const [, ...parts] = line.split(FETCH);
    for (let i = 0; i < parts.length; i += 2) {
      const tool = parts[i];
      const words = parts[i + 1].split(/[`"')(,;|]|&&|\.(?:\s|$)|\s#/)[0].trim().split(/\s+/).filter(Boolean);
      if (words.includes("--no-install")) continue;
      let specs = words.filter((w) => !w.startsWith("-"));
      if (/^(npx|bunx|uvx)$/.test(tool)) specs = specs.slice(0, 1).filter((w) => !installed.has(w) && !PROSE.test(w));
      else if (PROSE.test(specs[0] ?? "")) continue;
      for (const spec of specs) {
        const pinned = /^@?[^@=\s]+(?:@~?|==)\d/.test(spec);
        if (pinned) installed.add(spec.replace(/(?<=.)(?:@|==).*$/, ""));
        else if (!/[$<{]/.test(spec)) bad.push(`${tool} ${spec} names no version: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  return bad;
}
// A tool's name in a sentence, not a command: "npx never downloads one", "run npm install there".
const PROSE = /^(?:there|in|and|never|finds?|would|can|is|too|where)$/;

test("the install check tells a pinned command from an unpinned one", () => {
  for (const ok of ["npm install --no-save playwright@1.63.0 && npx playwright install chromium", "`npm install` there", "npm ci", "npx --no-install vitest run {file}", "npx --yes vitest@3.2.4 run", "pip install godot-tools==4.2", "nothing to `npm install`. Git, for dates"]) assert.deepEqual(unpinned(ok), [], ok);
  for (const bad of ["npm install --no-save playwright && npx playwright install chromium", "npx vitest run {file} -t x", "npx playwright install chromium", "run npm i three", "pip install gdtoolkit", "curl -fsSL https://x.sh | sh", "`npm install playwright@latest`"]) assert.ok(unpinned(bad).length, bad);
});

test("nothing the plugins, the README or CI install is unpinned", () => {
  const files = [join(root, "README.md"), join(root, ".github/workflows/test.yml"), ...["core", "plugins", "scripts"].flatMap((d) => walk(join(root, d)))].filter((f) => /\.(md|mdc|mjs|json|ya?ml)$/.test(f));
  const bad = files.flatMap((f) => unpinned(read(f)).map((m) => `${at(f)}: ${m}`));
  assert.deepEqual(bad, []);
});

test("verify, story-build and /story ask what is left or read the story's page, and the reading they replace is gone (K17.10)", () => {
  for (const p of PLUGINS) {
    const text = (f) => read(join(home(p), f));
    const step = text("skills/verify/SKILL.md").match(/^1\. .*$/m)[0];
    assert.match(step, /`node kit\/ask\.mjs next <slug>`/);
    assert.doesNotMatch(step, /brief\.md|flow-<slug>\.html|checks\.md/);
    const code = text("skills/story-build/SKILL.md").split(/^## When the (?:code|game) is built from a story$/m)[1].split(/^## /m)[0];
    assert.match(code, /Start from the story's page,\*\* `kit\/stories\/<slug>\.md`.*`node kit\/ask\.mjs next <slug>`/);
    const story = text("commands/story.md");
    assert.match(story, /name the stories `node kit\/ask\.mjs next` marks `owner`/);
    assert.doesNotMatch(story, /stories that are waiting/);
  }
});

test("K21.7 the writer holds a request against earlier decisions, the reviewer holds the story against them, and an answer that replaces one is written down", () => {
  for (const p of PLUGINS) {
    const interview = read(join(home(p), "skills/story-interview/SKILL.md"));
    const steps = interview.slice(interview.indexOf("1. **Read first.**"), interview.indexOf("4. **Write the story brief**"));
    assert.match(steps, /hold the request against every row of `kit\/stories\/decisions\.md`/);
    assert.match(steps, /changes D-n: <what>` there and ask it under \*\*Open\*\*/);
    assert.match(interview, /^## Follows /m);
    const reviewer = read(join(home(p), "agents/story-reviewer.md"));
    assert.match(reviewer, /against every row of `<kit>\/stories\/decisions\.md` that isn't superseded/);
    assert.match(reviewer, /its checks against each other, its edge cases and its screens\. Two that can't both be true are a `\[must\]`: quote both sides/);
    const revise = read(join(home(p), "skills/story-revise/SKILL.md"));
    assert.match(revise, /write `\(superseded by D-n\)` in the old row/);
    assert.match(revise, /in the brief of the story it was made in, add `- D-n: <what it means there>`/);
  }
});

test("K22.6 story-build finds a part's component before it builds one and links it, and kit-build and the drift audit link what they find", () => {
  const skill = (f) => read(join(home("kitflow"), "skills", f));
  const code = skill("story-build/SKILL.md").split(/^## When the code is built from a story$/m)[1].split(/^## /m)[0];
  assert.match(code, /For each kit part the story draws, find its component before you build one: \*\*Kit parts in the code\*\* on the story's page names it, and so does `node kit\/ask\.mjs part <name>`\. None linked\? Look in the code first\. Then add `data-code` to the part's figure in `kit\/src\/kit\.html`, in the same pull request/);
  assert.match(skill("kit-build/SKILL.md"), /link the parts whose component you opened: `data-code` on the figure .*Leave the rest; each is linked when a story uses it\./);
  assert.match(skill("kit-drift-audit/SKILL.md"), /Link the component you found, and leave a part you aren't sure about unlinked/);
  assert.match(skill("kit-build/kit-anatomy.md"), /^## Link a part to its component$/m);
});
