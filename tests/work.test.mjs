// What is left to do (K17), asked in kits of different kinds: Relay halfway through a story, a
// game, a kit in another folder, one with no git, no tracker and no pull requests, and merges by four code hosts.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mergedNumber } from "../core/assets/validate.mjs";
import { ask, build, relayKit } from "./made-up-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (dir, f) => readFileSync(join(dir, f), "utf8");
const edit = (dir, f, change) => writeFileSync(join(dir, f), change(read(dir, f)));
const json = (dir, ...args) => JSON.parse(ask(dir, ...args, "--json").stdout);
const flat = (t) => t.replace(/\s+/g, " ");
const git = (dir, ...args) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
const merge = (dir, message) => git(dir, "commit", "-q", "--allow-empty", "-m", message);
const status = (dir, slug, value, prs) => edit(dir, `stories/${slug}.brief.md`, (t) => t.replace(/^status:.*$/m, `status: ${value}`).replace(/^version:/m, `${prs === undefined ? "" : `prs: ${prs}\n`}version:`));
const row = (dir, id, cells) => edit(dir, "stories/checks.md", (t) => {
  assert.match(t, new RegExp(`^\\| ${id.replace(".", "\\.")} \\|`, "m"));
  return t.replace(new RegExp(`^(\\| ${id.replace(".", "\\.")} \\|[^|]*\\|)[^|]*\\|([^|]*)\\|.*$`, "m"), `$1 ${cells.status} |$2| ${cells.evidence ?? ""} | ${cells.verified ?? ""} |`);
});
const PASS = "pass 2026-12-20 by agent", FAIL = "fail 2026-12-20 by agent";
const proven = (dir, id) => row(dir, id, { status: "done", evidence: `tests/api.test.mjs › ${id} works`, verified: PASS });

// Relay with its API key story halfway: two checks proven, one done and not proven, two to build.
function halfway(prs = "[31]") {
  const dir = relayKit((d) => {
    edit(d, "stories/checks.md", (t) => t.replace("| ID | Check | Status | Flow |\n| --- | --- | --- | --- |", "| ID | Check | Status | Flow | Evidence | Verified |\n| --- | --- | --- | --- | --- | --- |").replace(/^(\| L[^\n]*)$/gm, "$1  |  |"));
    mkdirSync(join(d, "tests"));
    writeFileSync(join(d, "tests/api.test.mjs"), ["L6.1", "L6.2", "L6.5", "L6.6"].map((id) => `test("${id} works")`).join("\n"));
    status(d, "local-api", "approved", prs);
    proven(d, "L6.1");
    proven(d, "L6.2");
    row(d, "L6.3", { status: "done", evidence: "tests/api.test.mjs › L6.3 shows the key once", verified: PASS });
  });
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "start");
  return dir;
}

let relay, game;
const dirs = [];
const keep = (dir) => (dirs.push(dir), dir);
before(() => {
  relay = keep(halfway());
  game = keep(mkdtempSync(join(tmpdir(), "kitflow-game-work-")));
  cpSync(join(root, "examples/game-inventory"), game, { recursive: true, filter: (p) => !p.includes("/.godot") });
});
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

// Six stories, one of each kind of work, as briefs with a page made from Relay's own.
function sixStories() {
  const dir = halfway();
  const add = (slug, n, state, prs, cells = [], more = "") => {
    edit(dir, "stories/checks.md", (t) => `${t.trimEnd()}\n${cells.map((c, i) => `| L${n}.${i + 1} | ${slug} ${i + 1} | ${c.status} | flow-${slug} | ${c.evidence ?? ""} | ${c.verified ?? ""} |`).join("\n")}\n`);
    writeFileSync(join(dir, `stories/${slug}.brief.md`), `---\nflow: ${slug}\ntitle: The ${slug} story\nnumber: ${n}\npreset: ux\n${more}status: ${state}\n${prs ? `prs: ${prs}\n` : ""}version: 1\n---\n## Story\nAs a developer, I use ${slug}.\n`);
    if (cells.length) writeFileSync(join(dir, `src/flow-${slug}.html`), `<meta name="kit:type" content="flow"><h1>Flow · The ${slug} story</h1><p class="story">As a developer, I use ${slug}.</p>${cells.map((_, i) => `<section class="step"><div class="cap"><span class="num">${i + 1}</span><div><h3>Step ${i + 1}</h3><p>Words.</p><span class="check" data-check="L${n}.${i + 1}">L${n}.${i + 1} ${slug} ${i + 1}</span></div></div></section>`).join("")}`);
  };
  const good = { status: "done", evidence: "tests/api.test.mjs › L6.1 works", verified: PASS };
  add("new-work", 10, "approved", "", [{ status: "not started" }, { status: "not started" }, { status: "not started" }], "depends_on: [flow-to-prove]\n");
  add("merged", 11, "approved", "[9]", [good, { status: "not started" }]);
  add("to-prove", 12, "approved", "[8]", [good, { status: "done" }]);
  add("broken", 13, "approved", "[27]", [good, { status: "done", evidence: good.evidence, verified: FAIL }, { status: "not started" }]);
  add("undrawn", 14, "approved", "");
  add("finished", 15, "approved", "[7]", [good]);
  add("waits-for-merge", 16, "approved", "[40]", [good]);
  for (const n of [7, 8, 9]) merge(dir, `Merge pull request #${n} from x/y`);
  return dir;
}

test("next lists each story with something left once, in the order fix, prove, build, owner (K17.5)", () => {
  const dir = keep(sixStories());
  const out = ask(dir, "next").stdout;
  assert.match(out, /^8 of 9 stories have something left: 1 check to fix, 2 to prove, 7 to build, 1 story to draw, 2 stories wait for the owner\n/);
  const rows = out.split("\n\n")[1].split("\n").map((l) => l.replace(/ {2,}/g, " | "));
  assert.deepEqual(rows, [
    "fix | broken | in development, PR #27 open | L13.2; to build: L13.3",
    "prove | to-prove | built, not proven, PR #8 merged | L12.2",
    "build | local-api | in development, PR #31 open | L6.5, L6.6; to prove: L6.3",
    "build | merged | in development, PR #9 merged | L11.2; its pull requests merged, so look in the code first",
    "build | new-work | approved, no pull request named | L10.1 to L10.3; builds on to-prove",
    "build | undrawn | approved, no pull request named | its screens aren't drawn yet",
    "owner | waits-for-merge | in development, PR #40 open | every check is proven, so it waits for the merge",
    "owner | hand-off | for approval | 2 open questions",
  ]);
  assert.match(out, /Next: node .*ask\.mjs next broken/);
  assert.doesNotMatch(out, /finished/);
  for (let i = 0; i < 80; i++) writeFileSync(join(dir, `stories/idea-${i}.brief.md`), `---\nflow: idea-${i}\ntitle: Idea ${i}\nnumber: ${i + 20}\nstatus: for approval\nversion: 1\n---\n## Story\nAs a developer, I wait.\n`);
  const long = ask(dir, "next").stdout;
  assert.ok(long.split("\n").length < 70 && long.indexOf("broken") < long.indexOf("hand-off"), "a long list is cut from the end, where the owner's stories are");
  assert.match(long, /\d+ more: add --all/);
  assert.match(ask(dir, "next", "merged").stdout, /Next: look in the code first/);
});

test("owner is every story that waits for approval, and with nothing left next says so in one line (K17.6)", () => {
  for (const word of ["for approval", "changed", "reopened", "draft"]) {
    const dir = keep(relayKit((d) => status(d, "hand-off", word)));
    assert.match(ask(dir, "next").stdout, new RegExp(`^owner {2}hand-off +${word}`, "m"));
  }
  const briefOnly = keep(relayKit((d) => rmSync(join(d, "src/flow-hand-off.html"))));
  assert.match(ask(briefOnly, "next").stdout, /^owner {2}hand-off +for approval +a brief, no screens yet/m);
  const done = mkdtempSync(join(tmpdir(), "kitflow-done-"));
  cpSync(join(root, "examples/three-inventory"), keep(done), { recursive: true });
  assert.equal(ask(join(done, "kit"), "next").stdout, "Nothing is left: the one story is shipped\n");
});

test("a story's status and its checks left are the same in next, in next <story>, on its page and on the storybook's home (K17.7)", () => {
  const dir = keep(sixStories());
  build(dir);
  const home = JSON.parse(read(dir, "index.html").match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const all = json(dir, "next").stories;
  for (const s of home.stories) {
    const one = json(dir, "next", s.slug), listed = all.find((x) => x.story === s.slug);
    assert.deepEqual([one.status, listed?.status ?? "shipped"], [s.status, s.status], s.slug);
    if (s.brief || !s.proof || ["for approval", "draft"].includes(s.status)) continue;
    const left = s.proof.total - s.proof.proven;
    assert.equal(one.checks.filter((c) => c.left).length, left, s.slug);
    assert.equal(Object.values(listed?.left ?? {}).flat().length, left, s.slug);
    assert.match(read(dir, `flow-${s.slug}.html`), new RegExp(`${s.proof.proven} of ${s.proof.total} proven`));
  }
});

test("next <story> lists each check left with its step, its words and why, names the proven ones and ends with what to do (K17.8)", () => {
  const out = ask(relay, "next", "local-api").stdout;
  assert.match(out, /^3 of 5 checks left: 1 to prove, 2 to build\. In development, PR #31 open\n/);
  assert.match(out, /^prove {2}L6\.3 {2}step 3 {2}the secret is shown once; only its hash is stored\n +tests\/api\.test\.mjs has no test named "L6\.3 shows the key once"\nbuild {2}L6\.5 {2}step 4 .*\nbuild {2}L6\.6 {2}step 4 .*\nproven L6\.1, L6\.2\n/m);
  assert.match(out, /Next: write a test with \(L6\.3\) in its title, or its walk, then prove it with node \S*verify\.mjs local-api; then build L6\.5\. The whole story: \S*stories\/local-api\.md\n$/);
  assert.match(ask(relay, "next", "hand-off").stdout, /^For approval, so nothing to build yet: it waits for the owner\n\nNext: the owner answers and approves\. The whole story: \S*stories\/hand-off\.md\n$/);
  const failed = keep(halfway());
  row(failed, "L6.5", { status: "done", evidence: "tests/api.test.mjs › L6.5 works", verified: FAIL });
  const fix = ask(failed, "next", "local-api").stdout;
  assert.match(flat(fix), /fix L6\.5 step 4 the workspace owner revokes any key with a reason failed on 2026-12-20: tests\/api\.test\.mjs › L6\.5 works/);
  assert.match(fix, /Next: fix L6\.5, then node \S*verify\.mjs local-api L6\.5/);
});

const snapshot = (dir) => readdirSync(dir, { recursive: true }).filter((f) => !String(f).startsWith(".git") && statSync(join(dir, String(f))).isFile()).map((f) => [f, read(dir, String(f))]);
test("next only reads, says the same with --json, answers a wrong name with the closest and exits 1, in a web kit and a game's (K17.9)", () => {
  for (const [dir, slug, wrong] of [[relay, "local-api", "local-apy"], [join(game, "kit"), "inventory-rules", "inventory-rule"]]) {
    const was = snapshot(dir);
    for (const args of [["next", slug], ["next"]]) {
      const run = ask(dir, ...args), data = json(dir, ...args);
      assert.equal(run.status, 0, run.stderr);
      assert.equal(typeof data.answer, "string");
      if (args.length === 2 && dir === relay) for (const c of data.checks.filter((c) => c.left)) assert.ok(flat(run.stdout).includes(flat(c.check)) && run.stdout.includes(c.id));
    }
    const miss = ask(dir, "next", wrong);
    assert.equal(miss.status, 1);
    assert.match(miss.stdout, new RegExp(`^No story "${wrong}"\\. Closest: ${slug}`));
    assert.deepEqual(snapshot(dir), was);
  }
  for (const name of ["6", "flow-local-api", "Read room status from scripts with a personal API key"]) assert.equal(json(relay, "next", name).story, "local-api");
});

test("next works in any project: any folder and prefix, no tracker, no pull requests, no git, and four hosts' merges (K17.11)", () => {
  // Merges, as each host writes them.
  assert.deepEqual([
    "Merge pull request #31 from a/b", "Add keys (#31)", "Merged in keys (pull request #31)\n\nKeys", "Merged PR 31: Keys",
    "Merge branch 'keys' into 'main'\n\nKeys\n\nSee merge request group/sub/relay!31", "Keys (!31)",
  ].map(mergedNumber), Array(6).fill("31"));
  assert.deepEqual(["Fix #31", "Revert \"Keys (#31)\"", "Keys\n\nCloses group/relay!31", ""].map(mergedNumber), Array(4).fill(undefined));
  const gitlab = keep(halfway("[!31]"));
  for (const id of ["L6.3", "L6.5", "L6.6"]) row(gitlab, id, { status: "done", evidence: "tests/api.test.mjs › L6.5 works", verified: PASS });
  assert.equal(json(gitlab, "next", "local-api").status, "in development");
  merge(gitlab, `${"A long message. ".repeat(100000)}\n\nx`.slice(0, 100000));
  merge(gitlab, "Merge branch 'keys' into 'main'\n\nSee merge request group/relay!31");
  assert.equal(json(gitlab, "next", "local-api").status, "shipped");
  // No git, no tracker, no pull requests, another prefix, and the kit two folders down under another name.
  const plain = keep(halfway("none"));
  rmSync(join(plain, ".git"), { recursive: true });
  for (const f of ["kit.brief.md", "stories/checks.md", "stories/local-api.brief.md", "src/flow-local-api.html", "tests/api.test.mjs"]) edit(plain, f, (t) => t.replace(/^tracker:.*\n/m, "").replace(/\bL6\./g, "SHOP6.").replace(/check_prefix: L\b/, "check_prefix: SHOP"));
  const home = keep(mkdtempSync(join(tmpdir(), "kitflow-elsewhere-")));
  mkdirSync(join(home, "docs"));
  cpSync(plain, join(home, "docs/design system"), { recursive: true });
  const run = (...args) => spawnSync(process.execPath, ["docs/design system/ask.mjs", ...args], { cwd: home, encoding: "utf8" });
  const one = run("next", "local-api");
  assert.equal(one.status, 0, one.stderr);
  assert.match(one.stdout, /^3 of 5 checks left: 1 to prove, 2 to build\. In development, no pull requests\n/);
  assert.match(one.stdout, /SHOP6\.5[\s\S]*The whole story: docs\/design system\/stories\/local-api\.md/);
  assert.match(run("next").stdout, /Next: node "docs\/design system\/ask\.mjs" next local-api/);
  // A new kit, before its first story.
  const fresh = keep(relayKit((d) => { for (const s of ["hand-off", "local-api"]) for (const f of [`src/flow-${s}.html`, `stories/${s}.brief.md`]) rmSync(join(d, f)); }));
  assert.equal(ask(fresh, "next").stdout, "This kit has no stories yet\n");
  assert.match(ask(fresh, "next", "x").stdout, /^No story "x"\. This kit has no stories yet/);
});
