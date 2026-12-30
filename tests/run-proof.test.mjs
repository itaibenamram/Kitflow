// Proof that comes from running (story 2, version 6): verify.mjs runs a story's tests with the project's own runner and
// its walks in the real app, and records only what it saw. Which runner says what is read from reports in the shapes
// Vitest, Jest and Playwright write, by stand-ins of theirs in node_modules, so nothing is installed for this.
// stand-ins: other test runners
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { relayKit } from "./made-up-kit.mjs";
import { appProblem, parseWalk, readWalks, walkId } from "../core/assets/walk.mjs";
import { jsRunner, outcome, ranCount, readJUnit, readLines, readTap, standInsOf } from "../core/assets/verify.mjs";
import * as V from "../core/assets/validate.mjs";
import { shoot } from "../core/assets/shots.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, KITFLOW_WAIT: "2000" };
delete env.GITHUB_REF;
let playwright = null;
try {
  const req = createRequire(join(root, "package.json"));
  playwright = req("playwright");
  env.NODE_PATH = [dirname(dirname(req.resolve("playwright/package.json"))), env.NODE_PATH].filter(Boolean).join(delimiter);
} catch { /* the walks are skipped */ }
const browser = { skip: !playwright && "playwright is not installed" };
const PNG = Buffer.from("\x89PNG\r\n", "latin1");

// A project with a kit in it, in git: Relay's local-api, its checks' evidence as given.
function project(t, evidence = {}, files = {}) {
  const top = mkdtempSync(join(tmpdir(), "kitflow-run-"));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const kit = relayKit((dir) => {
    const p = join(dir, "stories/checks.md");
    let md = readFileSync(p, "utf8").replace("| ID | Check | Status | Flow |\n| --- | --- | --- | --- |", "| ID | Check | Status | Flow | Evidence | Verified |\n| --- | --- | --- | --- | --- | --- |");
    for (const [id, [status, ev = "", verified = ""]] of Object.entries(evidence)) md = md.replace(new RegExp(`^\\| ${id.replace(".", "\\.")} \\| ([^|]+) \\|.*$`, "m"), (_, text) => `| ${id} | ${text.trim()} | ${status} | flow-local-api | ${ev} | ${verified} |`);
    writeFileSync(p, md);
  });
  t.after(() => rmSync(kit, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) { mkdirSync(dirname(join(kit, name)), { recursive: true }); writeFileSync(join(kit, name), body); }
  spawnSync("git", ["init", "-q"], { cwd: kit });
  return kit;
}
const run = (kit, ...args) => { const r = spawnSync(process.execPath, args, { cwd: kit, encoding: "utf8", env }); return { code: r.status, out: r.stdout + r.stderr }; };
const verify = (kit, ...args) => run(kit, "verify.mjs", ...args);
const later = (kit, ...args) => new Promise((done) => { let out = ""; const p = spawn(process.execPath, ["verify.mjs", ...args], { cwd: kit, env }); p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; }); p.on("close", (code) => done({ code, out })); });
const row = (kit, id) => readFileSync(join(kit, "stories/checks.md"), "utf8").match(new RegExp(`^\\| ${id.replace(".", "\\.")} \\|.*$`, "m"))[0];
const today = new Date().toISOString().slice(0, 10);

const NODE_TESTS = `import { test } from "node:test";
import assert from "node:assert";
test("keys list shows the label (L6.1)", () => {});
test("expiry is 30 days", () => { assert.equal(31, 30); });
test("the secret is hashed", { skip: true }, () => {});
test("the owner revokes", async (t) => { await t.test("with a reason", () => {}); });
// test("one switch", () => {});
`;

test("one command runs a story's tests, records only what ran and passed, and says what to do next (K2.17)", (t) => {
  const kit = project(t, {
    "L6.1": ["not started"], "L6.2": ["done", "tests/keys.test.mjs › expiry is 30 days"], "L6.3": ["done", "tests/keys.test.mjs › the secret is hashed"],
    "L6.5": ["not started", "tests/keys.test.mjs › with a reason"], "L6.6": ["not started"],
  }, { "tests/keys.test.mjs": NODE_TESTS });
  const r = verify(kit, "local-api");
  assert.equal(r.code, 1, r.out);
  assert.deepEqual(r.out.split("\n"), [
    "L6.1  pass     test",
    "L6.2  FAIL     test: 31 == 30 (keys.test.mjs › expiry is 30 days)",
    'L6.3  not run  test: "the secret is hashed" is switched off, so it didn\'t run (keys.test.mjs › the secret is hashed)',
    "L6.5  pass     test",
    "L6.6  not run  names no test, walk or picture",
    "2 of 5 passed, 1 failed, 2 not run.",
    "", "Next: fix L6.2, then node ./verify.mjs local-api L6.2", "",
  ]);
  // Found by its ID, with nobody naming it.
  assert.match(row(kit, "L6.1"), new RegExp(`\\| done \\| flow-local-api \\| tests/keys\\.test\\.mjs › L6\\.1 \\| pass ${today} by agent · ran \\|$`));
  assert.match(row(kit, "L6.2"), new RegExp(`\\| fail ${today} by agent · ran \\|$`));
  assert.match(row(kit, "L6.3"), /the secret is hashed \| +\|$/, "a test that is switched off leaves no record");
  // The next command works, and with everything asked for passing the exit code is 0.
  assert.equal(verify(kit, "local-api", "L6.1", "L6.5").code, 0);
  assert.equal(verify(kit, "local-api", "L6.1", "L6.6").code, 2, "some ran, some did not");
  assert.match(verify(kit, "local-ap").out, /ERROR no checks .* for "local-ap"; closest: local-api/);
  assert.match(verify(kit, "local-api", "L9.9").out, /ERROR L9\.9 is not a check of local-api; it has L6\.1/);
});

test("a pass on a test or a walk can't be typed; a picture, a fail, or a runner Kitflow doesn't know can (K2.17)", (t) => {
  const kit = project(t, {}, { "tests/keys.test.mjs": NODE_TESTS, "tests/keys_test.rb": 'it "revokes" do end\n', "shots/a.png": PNG });
  const record = (...a) => run(kit, "validate.mjs", "--record", ...a);
  const before = row(kit, "L6.1");
  for (const ev of ["tests/keys.test.mjs › keys list shows the label (L6.1)", "walk a1b2c3", "shots/a.png · tests/keys.test.mjs › expiry is 30 days"]) {
    const r = record("L6.1", "pass", ev);
    assert.equal(r.code, 1);
    assert.match(r.out, /^ERROR L6\.1: a (?:test|walk) is run, not typed: node \.\/verify\.mjs local-api L6\.1; nothing was recorded\n$/);
  }
  assert.equal(row(kit, "L6.1"), before);
  assert.equal(record("L6.1", "fail", "tests/keys.test.mjs › expiry is 30 days").code, 0);
  assert.equal(record("L6.2", "pass", "shots/a.png").code, 0);
  assert.equal(record("L6.3", "pass", "tests/keys_test.rb › revokes").code, 0);
});

// A stand-in runner: a package whose command writes the report it is told to, the way the real one does.
const runner = (name, bin, body) => ({ [`node_modules/${name}/package.json`]: JSON.stringify({ name, bin: { [bin]: "cli.js" } }), [`node_modules/${name}/cli.js`]: `const fs = require("fs"), path = require("path"), args = process.argv.slice(2);\n${body}` });
const JEST_SHAPE = (rows) => `const out = args.find((a) => a.startsWith("--outputFile=")).slice(13);
fs.writeFileSync(out, JSON.stringify({ testResults: ${JSON.stringify(rows)}.map((r) => ({ ...r, name: path.resolve(r.name) })) }));`;
const T = (title, status, message, ancestorTitles = ["keys"]) => ({ ancestorTitles, title, status, failureMessages: message ? [message] : [] });

test("Vitest, Jest, Playwright and a command of the project's own are each run and read (K2.17)", (t) => {
  const kit = project(t, {
    "L6.1": ["done", "tests/a.test.ts › keys › shows the label"], "L6.2": ["done", "tests/a.test.ts › expires"], "L6.3": ["done", "jest/b.test.js › hashes"],
    "L6.5": ["done", "e2e/c.spec.ts › revokes"], "L6.6": ["done", "tests/d_test.py › switches off"],
  }, {
    "package.json": '{"devDependencies":{"vitest":"5"}}', "jest/package.json": '{"devDependencies":{"jest":"30"}}',
    "tests/a.test.ts": 'import { test, vi } from "vitest";\nvi.mock("../src/bank-feed", () => ({}));\ndescribe("keys", () => { test("shows the label", () => {}); }); test("expires", () => {});\n',
    "jest/b.test.js": 'test("hashes", () => {});\n', "e2e/c.spec.ts": 'import { test } from "@playwright/test";\ntest("revokes", async ({ page }) => { await page.route("**/api", (r) => r.abort()); });\n',
    "tests/d_test.py": "def test_switches_off(): pass\n",
    ...runner("vitest", "vitest", JEST_SHAPE([{ name: "tests/a.test.ts", status: "failed", assertionResults: [T("shows the label", "passed"), T("expires", "failed", "AssertionError: expected 31 to be 30 // Object.is equality\n    at x")] }])),
    ...runner("jest", "jest", JEST_SHAPE([{ name: "jest/b.test.js", status: "passed", assertionResults: [T("hashes", "pending")] }]).replace("path.resolve(r.name)", 'path.resolve("..", r.name)')),
    ...runner("@playwright/test", "playwright", `fs.writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME, JSON.stringify({ config: { rootDir: path.resolve("e2e") }, suites: [{ title: "c.spec.ts", file: "c.spec.ts", specs: [{ title: "revokes", file: "c.spec.ts", tests: [{ status: "unexpected", results: [{ error: { message: "Error: expect(locator).toHaveText(expected) failed\\n\\nExpected: \\"Off\\"\\nReceived: \\"On\\"" } }] }] }] }] }));`),
  });
  writeFileSync(join(kit, "kit.brief.md"), readFileSync(join(kit, "kit.brief.md"), "utf8").replace(/^tracker:/m, `verify: { test_py: "${process.execPath} -e console.log(1,'passed') {file} {name}" }\ntracker:`));
  const r = verify(kit, "local-api");
  assert.deepEqual(r.out.split("\n").slice(0, 6), [
    "L6.1  pass     test, on stand-ins: bank-feed",
    "L6.2  FAIL     test: expected 31 to be 30 (a.test.ts › expires)",
    'L6.3  not run  test: "hashes" is switched off, so it didn\'t run (b.test.js › hashes)',
    'L6.5  FAIL     test: expect(locator).toHaveText(expected) failed Expected: "Off" Received: "On" (c.spec.ts › revokes)',
    "L6.6  pass     test",
    "2 of 5 passed, 2 failed, 1 not run.",
  ], r.out);
  assert.match(row(kit, "L6.1"), /by agent · ran, stand-ins: bank-feed \|$/);
  assert.match(row(kit, "L6.5"), /fail \S+ by agent · ran, stand-ins: network \|$/);
  // Not installed is not a failure, and leaves the record alone.
  rmSync(join(kit, "node_modules"), { recursive: true });
  const before = row(kit, "L6.1");
  assert.match(verify(kit, "local-api", "L6.1").out, /^L6\.1 {2}not run {2}test: Vitest isn't installed here; run the project's install first/);
  assert.equal(row(kit, "L6.1"), before);
});

test("a name that matches nothing, and an output that says nothing ran, are never a pass", () => {
  const tap = readTap(["# Subtest: outer \\# 1", "    # Subtest: inner", "    ok 1 - inner", "    1..1", "ok 1 - outer \\# 1", "ok 2 - off # SKIP", "not ok 3 - bad", "  ---", "  error: |-", "    Expected values to be equal:", "  ..."].join("\n"));
  assert.deepEqual(tap.map((x) => [x.path.join("/"), x.title, x.state, x.why]), [["outer # 1", "inner", "pass", ""], ["", "outer # 1", "pass", ""], ["", "off", "off", ""], ["", "bad", "fail", "Expected values to be equal:"]]);
  assert.equal(outcome(tap, "outer # 1 › inner").ok, true);
  assert.match(outcome(tap, "off").why, /switched off/);
  assert.match(outcome(tap, "nowhere").why, /no test named "nowhere" ran/);
  assert.equal(outcome([{ path: [], title: "adds 1", state: "pass" }, { path: [], title: "adds 2", state: "fail", why: "no" }], "adds").ok, false, "one of several failing fails them all");
});

test("what a test replaces is read from its file, and a comment there says it better", () => {
  assert.deepEqual(standInsOf('vi.mock("@/lib/bank-feed.ts"); jest.mock("../mail/index.js")'), ["bank-feed", "mail"]);
  assert.deepEqual(standInsOf("const server = setupServer();"), ["network"]);
  assert.deepEqual(standInsOf("const press = vi.fn(); // vi.mock later"), []);
  assert.deepEqual(standInsOf('// stand-ins: bank feed, mail\nvi.mock("x")'), ["bank feed", "mail"]);
  assert.deepEqual(standInsOf('// stand-ins: none\nvi.mock("next/navigation")'), []);
});

test("each proven check says how: run, on stand-ins, by picture or typed, and the story counts all but the first (K2.18)", (t) => {
  const ev = "tests/keys.test.mjs › expiry is 30 days", kit = project(t, {
    "L6.1": ["done", ev, "pass 2026-12-01 by agent · ran"], "L6.2": ["done", ev, "pass 2026-12-01 by agent · ran, stand-ins: bank feed, mail"],
    "L6.3": ["done", "shots/a.png", "pass 2026-12-01 by Dana"], "L6.5": ["done", ev, "pass 2026-12-01 @a1b2c3d by agent"], "L6.6": ["not started"],
  }, { "tests/keys.test.mjs": NODE_TESTS, "shots/a.png": PNG });
  assert.equal(run(kit, "build.mjs").code, 0);
  const html = readFileSync(join(kit, "index.html"), "utf8");
  assert.match(html, /4 of 5 proven \(1 on stand-ins, 1 by picture, 1 typed\) · 1 not started/);
  const cell = (id) => html.match(new RegExp(`<tr[^>]*><td class="fit id">${id.replace(".", "\\.")}</td>.*?</tr>`))[0];
  assert.doesNotMatch(cell("L6.1"), /sb-how/);
  for (const [id, how, says] of [["L6.2", "stand-ins", "pass · Dec 1 · ran by agent on stand-ins: bank feed, mail"], ["L6.3", "picture", "pass · Dec 1 · looked at by Dana"], ["L6.5", "typed", "pass · Dec 1 · typed by agent"]]) {
    assert.ok(cell(id).includes(`<span class="sb-how">${how}</span>`), id);
    assert.ok(cell(id).includes(says), cell(id));
  }
});

test("a walk's line is read, and what is wrong with one stops the build (K2.19)", (t) => {
  const w = parseWalk('at "/notes" > press "Add > more" in "Rent" > type “Note” "Say \\"hi\\"" > reload > not see "x" (stand-ins: bank feed, mail)');
  assert.deepEqual(w.steps.map((x) => [x.verb, x.name, x.value, x.beside]), [["at", "/notes", "", ""], ["press", "Add > more", "", "Rent"], ["type", "Note", 'Say "hi"', ""], ["reload", "", "", ""], ["not see", "x", "", ""]]);
  assert.deepEqual(w.standIns, ["bank feed", "mail"]);
  for (const [line, why] of [['press "Save"', /ends in see or not see/], ['click "Save" > see "x"', /"click "Save"" is not a step/], ["press Save > see \"x\"", /is not a step/], ['type "Note" > see "x"', /type takes 2 quoted texts/], ['press "a" > at "/x" > see "x"', /at comes first/]]) assert.match(parseWalk(line).error, why, line);
  const kit = project(t);
  const brief = join(kit, "stories/local-api.brief.md"), text = readFileSync(brief, "utf8");
  writeFileSync(brief, `${text}\n## Walks\n- L6.1: press "Save"\n- L4.1: see "x"\n- press "a"\n\n## Notes\n- not a walk\n`);
  assert.equal(readWalks(kit, "local-api").length, 3);
  const r = run(kit, "validate.mjs");
  assert.match(r.out, /ERROR stories\/local-api\.brief\.md: line \d+, the walk of L6\.1: it ends in see or not see/);
  assert.match(r.out, /a walk for L4\.1, which is not a check of this story/);
  assert.match(r.out, /under ## Walks: "press "a"" doesn't start with a check's ID/);
  // It presses real buttons, so another machine's address needs to be in the brief.
  assert.equal(appProblem("http://localhost:3000"), "");
  assert.match(appProblem("https://app.example.com"), /not on this machine/);
  assert.equal(appProblem("https://test.example.com/x", "https://test.example.com"), "");
});

const PAGE = `<nav><button onclick="p.hidden=false">Keys</button> <button>Dead</button> <button>Same</button><button>Same</button></nav>
<section id="p" hidden><label>Name <input id="n"></label><label>Kind <select id="k"><option>Read</option><option>Write</option></select></label>
<button onclick="fetch('/save?n='+encodeURIComponent(n.value+' '+k.value)).then(()=>location.reload())">Save key</button></section>`;
function app() {
  const saved = ["old Read"];
  const server = http.createServer((q, s) => {
    const url = new URL(q.url, "http://x");
    if (url.pathname === "/save") { saved.push(url.searchParams.get("n")); return s.end("ok"); }
    s.setHeader("content-type", "text/html");
    s.end(`${PAGE}<ul>${saved.map((n) => `<li><span>${n}</span> <button onclick="if(confirm('Sure?'))this.parentElement.remove()">Remove</button></li>`).join("")}</ul>`);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

test("a walk presses the real app and passes only on a result that wasn't there before (K2.19)", browser, async (t) => {
  const kit = project(t);
  const brief = join(kit, "stories/local-api.brief.md"), text = readFileSync(brief, "utf8");
  const saves = 'press "Keys" > type "Name" "ci {new}" > choose "Kind" "Write" > press "Save key" > reload > see "ci {new} Write" (stand-ins: mail)';
  writeFileSync(brief, `${text}\n## Walks\n- L6.1: ${saves}\n- L6.2: press "Dead" > see "Created"\n- L6.3: press "Dead" > see "Keys"\n- L6.5: press "Remove" in "old Read" > not see "old Read"\n- L6.6: press "Same" > see "x"\n`);
  const { server, url } = await app();
  t.after(() => server.close());
  const none = await later(kit, "local-api", "L6.1");
  assert.match(none.out, /^L6\.1 {2}not run {2}walk: no app to press\n[\s\S]*Next: start the app, then node \.\/verify\.mjs local-api L6\.1 --app http:\/\/localhost:<port>/);
  const r = await later(kit, "local-api", "--app", url);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^L6\.1 {2}pass {5}walk, on stand-ins: mail$/m);
  assert.match(r.out, /^L6\.2 {2}FAIL {5}walk: "Created" never appeared after press "Dead"\. On screen: Keys Dead/m, "a button that does nothing");
  assert.match(r.out, /^ +picture: \.\/\.shots\/walks\/L6\.2\.png$/m);
  assert.match(r.out, /^L6\.3 {2}not run {2}walk: "Keys" was already on the screen before press "Dead", so seeing it proves nothing/m);
  assert.match(r.out, /^L6\.5 {2}pass {5}walk$/m);
  assert.match(r.out, /^L6\.6 {2}not run {2}walk: press "Same": 2 of them on the screen; say which with in/m);
  assert.ok(existsSync(join(kit, ".shots/walks/L6.2.png")));
  assert.ok(row(kit, "L6.1").includes(`| walk ${walkId(saves)} | pass ${today} by agent · ran, stand-ins: mail |`), row(kit, "L6.1"));
  // It passes again on the same data, and records nothing.
  const all = await later(kit, "--all", "--app", url);
  assert.match(all.out, /L6\.2 +FAIL +local-api: walk/);
  // A walk whose line changed has to run again.
  writeFileSync(brief, readFileSync(brief, "utf8").replace('"Kind" "Write"', '"Kind" "Read"'));
  run(kit, "build.mjs");
  assert.match(readFileSync(join(kit, "index.html"), "utf8"), /its walk changed since it ran/);
});

test("one command runs every proven check again, records nothing, and fails when one no longer passes (K2.20)", (t) => {
  const ev = "tests/keys.test.mjs › the owner revokes", pass = "pass 2026-12-01 by agent · ran";
  const kit = project(t, { "L6.1": ["done", "tests/keys.test.mjs › keys list shows the label (L6.1)", pass], "L6.2": ["done", "shots/a.png", "pass 2026-12-01 by agent"], "L6.5": ["done", ev, pass], "L6.6": ["not started"] }, { "tests/keys.test.mjs": NODE_TESTS, "shots/a.png": PNG });
  const before = readFileSync(join(kit, "stories/checks.md"), "utf8");
  let r = verify(kit, "--all");
  assert.deepEqual([r.code, r.out], [0, "2 of 2 checks still pass. Nothing was recorded; 1 picture can't be run again\n"]);
  writeFileSync(join(kit, "tests/keys.test.mjs"), NODE_TESTS.replace('await t.test("with a reason", () => {});', 'assert.ok(false, "no reason asked");'));
  r = verify(kit, "--all");
  assert.equal(r.code, 1);
  assert.match(r.out, /^L6\.5 {2}FAIL {5}local-api: test: no reason asked[^\n]*\n1 of 2 checks still pass, 1 doesn't\. Nothing was recorded; 1 picture can't be run again\n\nNext: fix L6\.5, then node \.\/verify\.mjs local-api L6\.5\n$/);
  assert.equal(readFileSync(join(kit, "stories/checks.md"), "utf8"), before);
});

test("an empty or broken picture proves nothing (K2.21)", (t) => {
  const kit = project(t, {}, { "shots/a.png": "", "shots/b.png": "png", "shots/c.png": PNG, "shots/d.png": "version https://git-lfs.github.com/spec/v1\n" });
  const say = (f) => run(kit, "validate.mjs", "--record", "L6.1", "pass", `shots/${f}.png`).out;
  assert.match(say("a"), /shots\/a\.png is not a picture: the file is empty; nothing was recorded/);
  assert.match(say("b"), /shots\/b\.png is not a picture; nothing was recorded/);
  assert.match(say("c"), /marked done/);
  assert.match(say("d"), /marked done/, "a picture kept in Git LFS and not fetched here");
});

test("review pictures are replaced only when all new ones are taken, and steps not retaken keep theirs (K2.22)", async (t) => {
  const kit = project(t), out = join(kit, ".shots/local-api");
  run(kit, "build.mjs");
  const html = () => ({ $$: async () => [step(1), step(2)], goto: async () => {}, evaluate: async (f) => (/scrollWidth/.test(String(f)) ? { w: 390, h: 900 } : undefined), addStyleTag: async () => {}, screenshot: async ({ path }) => writeFileSync(path, now) });
  let now = "new", die = 0;
  const step = (n) => ({ getAttribute: async () => null, $$: async () => [{ getAttribute: async (a) => (a === "class" ? "frame phone" : null), scrollIntoViewIfNeeded: async () => {}, evaluate: async () => 0, screenshot: async ({ path }) => { if (die === n) throw new Error("the browser went away"); writeFileSync(path, now); } }] });
  const fake = { chromium: { launch: async () => ({ newPage: async () => html(), close: async () => {} }) } };
  mkdirSync(out, { recursive: true });
  for (const f of ["step-1-phone.png", "step-1-old.png", "step-2-phone.png", "step-2-phone-dark.png", "step-40-phone.png"]) writeFileSync(join(out, f), "old");
  const is = (f) => readFileSync(join(out, f), "utf8");
  die = 2;
  await assert.rejects(shoot(kit, "local-api", { playwright: fake }), /went away/);
  assert.deepEqual([is("step-1-phone.png"), is("step-2-phone.png"), readdirSync(join(kit, ".shots")).filter((n) => n.startsWith(".new"))], ["old", "old", []]);
  die = 0;
  await shoot(kit, "local-api", { playwright: fake, only: [2] });
  assert.deepEqual([is("step-1-phone.png"), is("step-1-old.png"), is("step-2-phone.png")], ["old", "old", "new"]);
  now = "newer";
  const r = await shoot(kit, "local-api", { playwright: fake });
  assert.deepEqual(readdirSync(out).sort(), ["page-phone.png", "step-1-phone.png", "step-2-phone-dark.png", "step-2-phone.png"], "a step that is gone, and a frame that is, go; the dark ones stay");
  assert.ok(r.files.every((f) => existsSync(f) && dirname(f) === out));
});

test("a review made without pictures doesn't count as having seen the screens (K2.22)", async (t) => {
  const kit = project(t), brief = join(kit, "stories/hand-off.brief.md");
  run(kit, "build.mjs");
  const { screens } = await shoot(kit, "hand-off", { playwright: null });
  const last = V.readDesignReviews(kit, "hand-off").at(-1);
  const text = readFileSync(brief, "utf8");
  writeFileSync(brief, text.replace(last.screens, `unseen ${screens}`));
  const r = await shoot(kit, "hand-off", { playwright: null, changed: true });
  assert.deepEqual([r.since.same, r.since.blind], [false, true], "every step is offered again");
});

test("in the clone a pull request is built in, that pull request counts as open (K2.23)", () => {
  assert.equal(V.pullRequestHere({ GITHUB_REF: "refs/pull/12/merge" }), "12");
  assert.equal(V.pullRequestHere({ CI_MERGE_REQUEST_IID: "7" }), "7");
  assert.equal(V.pullRequestHere({ GITHUB_REF: "refs/heads/main" }), null);
  const facts = { top: "/x", shallow: true, building: "12", merged: new Map(), requireSince: null };
  const proofs = new Map([["A1.1", { state: "proven" }]]), checks = new Map([["A1.1", { status: "done", evidence: "" }]]);
  const s = (prs) => V.storyState({ status: "approved", prs, ids: ["A1.1"], checks, proofs, facts });
  assert.equal(s(["12"]).status, "in development");
  assert.equal(V.prWords(s(["11", "12"]), facts), "PRs #11, #12 open");
  assert.equal(s(["11"]).status, "shipped", "another one can't be told, and counts as merged");
});

test("the build says how Git treats its pages, once, and two stories' new rows merge by themselves (K2.24)", (t) => {
  const kit = project(t);
  rmSync(join(kit, ".gitattributes"), { force: true });
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: kit, encoding: "utf8" });
  assert.match(run(kit, "build.mjs").out, /wrote \.gitattributes/);
  assert.match(git("check-attr", "linguist-generated", "merge", "--", "index.html", "history/flow-a.v1.html", "stories/checks.md", "stories/local-api.brief.md").stdout,
    /index\.html: linguist-generated: set\nindex\.html: merge: unset\nhistory\/flow-a\.v1\.html: linguist-generated: set[\s\S]*stories\/checks\.md: linguist-generated: unspecified\nstories\/checks\.md: merge: union\nstories\/local-api\.brief\.md: linguist-generated: unspecified/);
  git("checkout", "-qb", "main"); git("add", "-A"); git("commit", "-qm", "start");
  const add = (branch, line) => { git("checkout", "-qb", branch, "main"); const f = join(kit, "stories/checks.md"); writeFileSync(f, `${readFileSync(f, "utf8").trimEnd()}\n${line}\n`); git("commit", "-qam", branch); };
  add("one", "| L8.1 | one | not started | flow-one |"); add("two", "| L9.1 | two | not started | flow-two |");
  assert.equal(git("merge", "-q", "one").status, 0);
  assert.match(readFileSync(join(kit, "stories/checks.md"), "utf8"), /L8\.1 [\s\S]*L9\.1 |L9\.1 [\s\S]*L8\.1 /);
  // The project's own file stays.
  writeFileSync(join(kit, ".gitattributes"), "mine\n");
  assert.doesNotMatch(run(kit, "build.mjs").out, /gitattributes/);
  assert.equal(readFileSync(join(kit, ".gitattributes"), "utf8"), "mine\n");
});

test("checks that passed but aren't marked done get one line in the build (K2.25)", (t) => {
  const kit = project(t, { "L6.1": ["not started", "shots/a.png", "pass 2026-12-01 by agent"], "L6.2": ["partly", "shots/a.png", "pass 2026-12-01 by agent"], "L6.3": ["not started", "shots/a.png"] }, { "shots/a.png": PNG });
  assert.match(run(kit, "build.mjs").out, /^warn {2}stories\/checks\.md: L6\.1, L6\.2 passed and are not marked done, so they read as still to build\.\n {4}Run node kit\/verify\.mjs <story> again: a pass marks a check done\.$/m);
});

test("next prints the walk of a check still to build, and the command that proves it", (t) => {
  const kit = project(t);
  const brief = join(kit, "stories/local-api.brief.md");
  writeFileSync(brief, `${readFileSync(brief, "utf8").replace(/^status: .*$/m, "status: approved\nprs: [5]")}\n## Walks\n- L6.1: press "Keys" > see "ci-key"\n`);
  writeFileSync(join(kit, "src/flow-local-api.html"), readFileSync(join(kit, "src/flow-local-api.html"), "utf8").replace(/(kit:status" content=")[^"]*/, "$1approved"));
  const out = run(kit, "ask.mjs", "next", "local-api").out;
  assert.match(out, /^ +walk: press "Keys" > see "ci-key"$/m);
  assert.match(out, /Next: build L6\.1, then prove it: node verify\.mjs local-api L6\.1\./);
});

// ---- in any repository (K2.26) ----
const setBrief = (kit, line) => { const f = join(kit, "kit.brief.md"); writeFileSync(f, readFileSync(f, "utf8").replace(/^verify:.*\n/m, "").replace(/^tracker:/m, `${line}\ntracker:`)); };
// A project's own test script, for a language Kitflow doesn't know: it runs what a .x file lists, "<name> <result>".
const OWN = `import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const [file, name, report, mode] = process.argv.slice(2);
appendFileSync("runs.log", file + " " + name + "\\n");
const mine = readFileSync(file, "utf8").split("\\n").map((l) => l.split(" ")).filter(([n, r]) => r && (name === "-" || n.includes(name)));
if (report && report !== "-") { mkdirSync("out", { recursive: true }); writeFileSync(report, '<testsuites><testsuite name="s">' + mine.map(([n, r]) => '<testcase classname="keys" name="' + n + '"' + (r === "ok" ? "/>" : r === "skip" ? "><skipped/></testcase>" : '><failure message="expected &quot;30&quot; &amp; got 31">at x</failure></testcase>')).join("") + "</testsuite></testsuites>"); }
if (mode) console.log(mode.replace("N", mine.length));
process.exit(mine.some(([, r]) => r === "bad") ? 1 : 0);
`;
const X = "test_l6_1_label ok\ntest_l6_2_expiry bad\ntest_l6_3_hash skip\ntest_l6_10_other ok\n// test_l6_5_revoke ok\n";
const said = (r) => Object.fromEntries([...r.out.matchAll(/^((?:L6\.\d+(?:, )?)+) +(pass|FAIL|not run|picture)(?: +(.*))?$/gm)].flatMap(([, ids, state, why = ""]) => ids.split(", ").map((id) => [id, `${state} ${why}`.trim()])));

test("a project's own test command runs its tests, in any language, and its report says which ran (K2.26)", (t) => {
  const kit = project(t, {}, { "own.mjs": OWN, "tests/keys_test.x": X });
  let r = verify(kit, "local-api", "L6.1");
  assert.match(r.out, /^L6\.1 {2}not run {2}test: Kitflow doesn't know how tests\/keys_test\.x is run here/m);
  assert.match(r.out, /^Next: node \.\/verify\.mjs --setup says how/m);
  setBrief(kit, `verify: { test: "${process.execPath} own.mjs {file} {name} {report}" }`);
  r = verify(kit, "local-api");
  assert.deepEqual(said(r), { "L6.1": "pass test", "L6.2": 'FAIL test: expected "30" & got 31 (tests/keys_test.x)', "L6.3": 'not run test: "L6.3" is switched off, so it didn\'t run (tests/keys_test.x)', "L6.5": "not run names no test, walk or picture", "L6.6": "not run names no test, walk or picture" }, r.out);
  assert.ok(row(kit, "L6.1").includes(`| done | flow-local-api | tests/keys_test.x › L6.1 | pass ${today} by agent · ran |`), row(kit, "L6.1"));
  assert.match(readFileSync(join(kit, "runs.log"), "utf8"), /keys_test\.x l6_1\n/, "the name goes in as the file spells it");
  // Without git the test is found too.
  const plain = mkdtempSync(join(tmpdir(), "kitflow-run-"));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  for (const f of ["own.mjs", "tests"]) cpSync(join(kit, f), join(plain, f), { recursive: true });
  cpSync(kit, join(plain, "kit"), { recursive: true, filter: (f) => !/\/(?:\.git|tests)$/.test(f) });
  assert.equal(said(verify(join(plain, "kit"), "local-api", "L6.1"))["L6.1"], "pass test");
  // A report in a place of its own; one left from an earlier run is no answer. One command that names no test runs once.
  setBrief(kit, `verify:\n  test: "${process.execPath} own.mjs {file} - out/report.xml"\n  report: out/report.xml`);
  rmSync(join(kit, "runs.log"));
  r = verify(kit, "local-api");
  assert.equal(said(r)["L6.1"], "pass test", r.out);
  assert.equal(readFileSync(join(kit, "runs.log"), "utf8").split("\n").length, 2);
  setBrief(kit, `verify: { test: "${process.execPath} own.mjs {file} -", report: out/report.xml }`);
  writeFileSync(join(kit, "kit.brief.md"), readFileSync(join(kit, "kit.brief.md"), "utf8").replace(/^ {2}(?:test|report):.*\n/gm, ""));
  utimesSync(join(kit, "out/report.xml"), 1e9, 1e9);
  assert.match(said(verify(kit, "local-api", "L6.1"))["L6.1"], /^not run test: the project's test command wrote no report/);
  // Without a report an exit code isn't enough: the command has to name the test and say how many ran.
  const own = (args) => { setBrief(kit, `verify: { test_x: "${process.execPath} own.mjs {file} ${args}" }`); return said(verify(kit, "local-api", "L6.1"))["L6.1"]; };
  assert.match(own("- - '3 passed'"), /^not run test: the project's test command doesn't say which test ran/);
  assert.match(own("{name}"), /^not run test: the project's test command doesn't say how many tests ran/);
  assert.match(own("{name} - '0 passed'"), /^not run test: no test named "L6\.1" ran/);
  assert.equal(own("{name} - 'N passed'"), "pass test");
  assert.match(own("{name} - 'N passed' && echo"), /^pass test/, "a line for the shell");
  assert.match(own("{name} - '1 passed, 2 failed' || true"), /^FAIL test/, "a script that hides its exit code");
  setBrief(kit, 'verify: { test: "no-such-tool {file} {name}" }');
  assert.match(said(verify(kit, "local-api", "L6.1"))["L6.1"], /^not run test: no-such-tool could not start/);
});

test("runTests, startApp and signIn in project.mjs say what a command can't (K2.26)", async (t) => {
  const kit = project(t, {}, { "tests/keys_test.x": X, "tests/a.test.mjs": NODE_TESTS.replace("(L6.1)", "(L6.5)"),
    "project.mjs": 'export const runTests = (tests, { root }) => tests.map((x) => x.file.endsWith(".mjs") ? null : { state: { "L6.1": "pass", "L6.2": "fail" }[x.name] ?? "skipped", why: root ? "31" : "" });\n' });
  let r = verify(kit, "local-api");
  assert.deepEqual([said(r)["L6.1"], said(r)["L6.2"], said(r)["L6.3"], said(r)["L6.5"]], ["pass test", "FAIL test: 31 (tests/keys_test.x)", "not run test: 31 (tests/keys_test.x)", "pass test"], r.out);
  writeFileSync(join(kit, "project.mjs"), "export const runTests = () => true;\n");
  assert.match(verify(kit, "local-api", "L6.1").out, /not run {2}test: project\.mjs: runTests\(\) must answer with a list/);
  if (!playwright) return;
  const { server, url } = await app();
  t.after(() => server.close());
  writeFileSync(join(kit, "stories/local-api.brief.md"), `${readFileSync(join(kit, "stories/local-api.brief.md"), "utf8")}\n## Walks\n- L6.6: press "Keys" > type "Name" "ci {new}" > press "Save key" > see "ci {new}"\n`);
  const adapter = (signIn) => `import { appendFileSync } from "node:fs";\nexport const startApp = async () => ({ url: "${url}", stop: () => appendFileSync("log", "stopped") });\nexport async function signIn(page, { app }) { await page.goto(app); ${signIn} }\n`;
  writeFileSync(join(kit, "project.mjs"), adapter('appendFileSync("log", "in ");'));
  r = await later(kit, "local-api", "L6.6");
  assert.equal(said(r)["L6.6"], "pass walk", r.out);
  assert.equal(readFileSync(join(kit, "log"), "utf8"), "in stopped");
  writeFileSync(join(kit, "project.mjs"), adapter('throw new Error("wrong password");'));
  assert.match(said(await later(kit, "local-api", "L6.6"))["L6.6"], /^not run walk: project\.mjs: signIn\(\) failed: wrong password/);
  writeFileSync(join(kit, "project.mjs"), 'export const startApp = () => ({ url: "https://example.com" });\n');
  assert.match(said(await later(kit, "local-api", "L6.6"))["L6.6"], /^not run walk: .*example\.com/);
});

test("--setup says what runs each kind of test, the project's own scripts, and the one line still missing (K2.26)", (t) => {
  const kit = project(t, {}, { "tests/keys_test.x": X, "tests/a.test.mjs": NODE_TESTS, "package.json": '{"scripts":{"test":"make test","dev":"serve ."}}', "Makefile": "test:\n\tx\n", "scripts/test.sh": "x\n" });
  let r = verify(kit, "--setup");
  assert.equal(r.code, 1);
  assert.match(r.out, /^tests {6}1 file by Node, such as tests\/a\.test\.mjs$/m);
  assert.match(r.out, /by nothing Kitflow knows \(\.x\), such as tests\/keys_test\.x/);
  assert.match(r.out, /package\.json test: make test\n {2}package\.json dev: serve \.\n {2}Makefile test\n {2}scripts\/test\.sh/);
  assert.match(r.out, /Next: in kit\.brief\.md[\s\S]*verify: \{ test: [\s\S]*verify: \{ app: /);
  setBrief(kit, 'verify: { test_x: "own {file}", app: "http://localhost:3", start: "npm run dev" }');
  r = verify(kit, "--setup");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /by the brief's command: own \{file\}[\s\S]*app {8}http:\/\/localhost:3, started with "npm run dev"[\s\S]*Next: nothing, it is set up/);
});

test("what test tools print and report is read the same way, and nothing ran is never a pass (K2.26)", () => {
  assert.deepEqual(readJUnit(`<testsuite><testcase name="a &lt;b&gt;" classname='s'><failure><![CDATA[AssertionError: no > yes]]></failure></testcase><testcase name="c" time="0"/><testcase name="d"><skipped message="x"/></testcase><testcase name="e" status="notrun"/><testcase name="f"><error message="boom"/></testcase></testsuite>`).map((x) => [x.title, x.state, x.why]),
    [["a <b>", "fail", "no > yes"], ["c", "pass", ""], ["d", "off", ""], ["e", "off", ""], ["f", "fail", "boom"]]);
  const go = readLines("=== RUN   TestExpiry\n=== RUN   TestExpiry/L6.2_is_30\n    k_test.go:4: expected 30, got 31\n--- FAIL: TestExpiry (0.00s)\n    --- FAIL: TestExpiry/L6.2_is_30 (0.00s)\n--- SKIP: TestL6_3 (0.00s)\n--- PASS: TestL6_1Label (0.00s)\n");
  assert.deepEqual([outcome(go, "L6.1").ok, outcome(go, "L6.2").why, outcome(go, "L6.3").missing], [true, "expected 30, got 31", true]);
  const rust = readLines("test keys::l6_1_label ... ok\ntest l6_2_expiry ... FAILED\ntest l6_3_hash ... ignored\n\n---- l6_2_expiry stdout ----\nthread 'x' panicked at t.rs:1:\nassertion failed: a\n");
  assert.deepEqual([outcome(rust, "L6.1").ok, outcome(rust, "L6.2").why, outcome(rust, "L6.3").missing], [true, "assertion failed: a", true]);
  for (const [text, n] of [["Tests run: 3, Failures: 0, Errors: 0, Skipped: 3", 0], ["1 example, 0 failures", 1], ["1 examples, 0 failures, 1 pending", 0], ["1 runs, 2 assertions, 0 failures, 0 errors, 1 skips", 0], ["OK (2 tests, 3 assertions)", 2], ["No tests executed!", 0], ["collected 0 items / 4 deselected", 0], ["Passed: 4", 4], ["done", null]]) assert.equal(ranCount(text), n, text);
  // A check's ID is not in a longer one; every test that has it counts.
  const ids = [["adds (L6.1)", "pass"], ["adds (L6.10)", "fail"], ["TestL6_1_b", "pass"], ["XL6.1", "fail"], ["l6_12", "fail"]].map(([title, state]) => ({ path: [], title, state }));
  assert.equal(outcome(ids, "L6.1").ok, true);
  assert.equal(outcome([...ids, { path: ["keys L6.1"], title: "x", state: "fail", why: "no" }], "L6.1").ok, false);
  assert.equal(outcome(ids, "L6.9").none, true);
  assert.deepEqual(standInsOf("@patch('app.bank.fetch')\ndef test_x(): pass"), ["some functions"]);
  assert.deepEqual(standInsOf("# stand-ins: bank feed\ndef test_x(): pass"), ["bank feed"]);
  // A suite is what its tests are.
  const tap = readTap(["# Subtest: all off", "    # Subtest: a", "    ok 1 - a # SKIP", "    1..1", "ok 1 - all off", "  ---", "  type: 'suite'", "  ...", "# Subtest: empty", "ok 2 - empty", "  ---", "  type: 'suite'", "  ..."].join("\n"));
  assert.deepEqual([outcome(tap, "all off").missing, outcome(tap, "empty").missing], [true, true]);
});

test("a Playwright test that gets its test from the project's own fixtures file is one", (t) => {
  const kit = project(t, {}, { "package.json": '{"devDependencies":{"vitest":"5","@playwright/test":"1"}}', "e2e/fixtures.ts": 'import { test as base } from "@playwright/test";\nexport const test = base.extend({});\n', "e2e/a.spec.ts": 'import { test } from "./fixtures";\n', "src/b.test.ts": 'import { add } from "./add";\n', "pw/c.spec.ts": "test()", "playwright.config.ts": 'export default { testDir: "./pw" };' });
  assert.deepEqual(["e2e/a.spec.ts", "src/b.test.ts", "pw/c.spec.ts"].map((f) => jsRunner(join(kit, f))), ["playwright", "vitest", "playwright"]);
});

test("an error outside the tests is not a pass, whatever the tests say", (t) => {
  const one = [{ name: "tests/a.test.ts", status: "passed", assertionResults: [T("adds (L6.1)", "passed")] }];
  const kit = project(t, {}, { "package.json": '{"devDependencies":{"vitest":"5"}}', "tests/a.test.ts": 'import { test } from "vitest";\ntest("adds (L6.1)", () => {});\n', ...runner("vitest", "vitest", `${JEST_SHAPE(one)}\nconsole.error("Error: the database is closed"); process.exitCode = 1;`) });
  assert.match(verify(kit, "local-api", "L6.1").out, /^L6\.1 {2}not run {2}test: Vitest reports an error outside the tests: .*the database is closed/m);
});

test("a proven check whose test is gone or switched off fails --all, with why (K2.20)", (t) => {
  const pass = "pass 2026-12-01 by agent · ran", at = "tests/keys.test.mjs › ";
  const kit = project(t, { "L6.1": ["done", `${at}L6.1`, pass], "L6.2": ["done", `${at}L6.2`, pass], "L6.3": ["done", `${at}the secret is hashed`, pass] }, { "tests/keys.test.mjs": NODE_TESTS });
  const r = verify(kit, "--all");
  assert.notEqual(r.code, 0);
  assert.match(r.out, /^L6\.2 +not run +local-api: .*no test with L6\.2 in its name/m);
  assert.match(r.out, /^L6\.3 +not run +local-api: .*switched off, so it didn't run/m);
  assert.match(r.out, /^1 of 3 checks still pass, 2 /m);
});

test("a walk isn't fooled by part of a word, a slow page, a field still open, or a list that is loading (K2.19)", browser, async (t) => {
  const saved = [];
  const page = `<h1>Notes</h1><button onclick="o.textContent='Could not be Saved2'">Try</button><p id=o></p><p id=late></p><button>Idle</button>
<label>Title <input id=f></label><button onclick="0">Keep</button><label>Mail <input id=m value="SAVED"></label><button onclick="fetch('/set?v='+encodeURIComponent(m.value))">Store</button>
<ul id=l><li>old one <button onclick="l.hidden=true;setTimeout(()=>{l.hidden=false},500)">Drop</button></li></ul><a href="/tab" target=_blank>Open tab</a><script>setTimeout(()=>{late.textContent="Welcome"},1100)</script>`;
  const server = http.createServer((q, s) => { const u = new URL(q.url, "http://x"); if (u.pathname === "/set") { saved[0] = u.searchParams.get("v"); return s.end(); } s.setHeader("content-type", "text/html"); s.end(u.pathname === "/tab" ? "<h1>Second tab</h1>" : page.replace("SAVED", saved[0] ?? "")); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const kit = project(t), brief = join(kit, "stories/local-api.brief.md");
  writeFileSync(brief, `${readFileSync(brief, "utf8")}\n## Walks\n- L6.1: press "Try" > see "Saved"\n- L6.2: press "Idle" > see "Welcome"\n- L6.3: type "Title" "a {new}" > press "Keep" > see "a {new}"\n- L6.5: press "Drop" in "old one" > not see "old one"\n- L6.6: type "Mail" "m {new}" > press "Store" > reload > see "m {new}"\n`);
  const url = `http://127.0.0.1:${server.address().port}`;
  const r = await later(kit, "local-api", "--app", url);
  assert.match(said(r)["L6.1"], /^FAIL walk: "Saved" never appeared/, r.out);
  assert.match(said(r)["L6.2"], /^not run walk: "Welcome" (?:also comes without|was already on the screen)/, r.out);
  assert.match(said(r)["L6.3"], /^not run walk: "a [^"]+" only stands in a field/, r.out);
  assert.match(said(r)["L6.5"], /^FAIL walk: "old one" is still on the screen/, r.out);
  assert.equal(said(r)["L6.6"], "pass walk", r.out);
  writeFileSync(brief, readFileSync(brief, "utf8").replace('press "Try" > see "Saved"', 'press "Open tab" > see "Second tab"'));
  assert.equal(said(await later(kit, "local-api", "L6.1", "--app", url))["L6.1"], "pass walk");
  // What the walk itself saved stands there when it looks again without the last press, and doesn't count against it.
  writeFileSync(brief, readFileSync(brief, "utf8").replace('press "Open tab" > see "Second tab"', 'type "Mail" "kept" > press "Store" > reload > see "kept"'));
  const kept = await later(kit, "local-api", "L6.1", "--app", url);
  assert.equal(said(kept)["L6.1"], "pass walk", kept.out);
});

test("the app it started is gone when it is stopped halfway (K2.26)", { skip: process.platform === "win32" }, async (t) => {
  const kit = project(t, {}, { "app.mjs": 'import { writeFileSync } from "node:fs";\nwriteFileSync("pid", String(process.pid));\nsetInterval(() => {}, 1000);\n' });
  setBrief(kit, `verify: { app: "http://127.0.0.1:9", start: "${process.execPath} app.mjs" }`);
  const brief = join(kit, "stories/local-api.brief.md");
  writeFileSync(brief, `${readFileSync(brief, "utf8")}\n## Walks\n- L6.1: press "a" > see "b"\n`);
  const p = spawn(process.execPath, ["verify.mjs", "local-api", "L6.1"], { cwd: kit, env, stdio: "ignore" });
  for (let i = 0; i < 100 && !existsSync(join(kit, "pid")); i++) await new Promise((r) => setTimeout(r, 100));
  if (!existsSync(join(kit, "pid"))) { p.kill("SIGKILL"); return t.skip("no browser here, so nothing was started"); }
  const ended = new Promise((r) => p.on("close", r));
  p.kill("SIGTERM");
  assert.equal(await ended, 143);
  const up = () => { try { process.kill(Number(readFileSync(join(kit, "pid"), "utf8")), 0); return true; } catch { return false; } };
  for (let i = 0; i < 50 && up(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(up(), false);
});
