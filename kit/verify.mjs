#!/usr/bin/env node
// Proves a story's checks by running them: each check's test, with the project's own way of running tests, and its walk
// through the real app (walk.mjs). It records only what it saw run, so nobody has to be believed.
//   node kit/verify.mjs <story> [ID ...] [--app http://localhost:3000] [--by <who>]
//   node kit/verify.mjs --all [--app …]     every proven check again, for a build server: records nothing
//   node kit/verify.mjs --setup             what it can run here, and what the project has to say
// A check needs no evidence named beforehand: a test with its ID in its name is found, "adds a note (H11.7)" or, where
// a name can't hold a dot, test_h11_7_adds_a_note.
// How a project runs its tests, the first that answers:
//   1. runTests() in kit/project.mjs   (adapters.mjs)
//   2. kit.brief.md   verify: { test: "./scripts/test.sh {file} --name {name} --junit {report}" }, or test_py, test_go, …
//      for files that end in that. {file}, {dir}, {name} and {report} are filled in; it runs from the top of the repository.
//      The report is JUnit XML, which nearly every test tool writes; report: <path> when the script picks its own place.
//   3. a game's engine; Vitest, Jest, Playwright Test and node:test by themselves
// The app a walk presses: startApp() and signIn() in kit/project.mjs, or in the brief
//   verify: { app: http://localhost:3000, start: npm run dev, state: tests/user.json }   (state: Playwright's sign-in file)
// What a test replaces (vi.mock, page.route, msw, …) is read from its file and recorded as stand-ins. A comment in the
// file says it better: "// stand-ins: bank feed", or "// stand-ins: none".
// Exit code: 0 all of it ran and passed; 1 something failed, or nothing ran; 2 what ran passed, and some did not run.
// Copied from the plugin, don't edit.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appProblem, loadPlaywright, reachable, readWalks, runWalks } from "./walk.mjs";
import { loadAdapters } from "./adapters.mjs";
import { closest } from "./search.mjs";
import { engineTest, evidenceFound, evidencePath, ID, idIn, uncommented, frontmatter, gitFacts, knownEngines, parseEvidence, readBrief, readChecks, readProofs, recordVerified } from "./validate.mjs";

const LIMIT = 10 * 60 * 1000;
const JS = /\.[cm]?[jt]sx?$/i;
const read = (f) => { try { return readFileSync(f, "utf8"); } catch { return ""; } };
const json = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const one = (s, n = 200) => { const t = String(s ?? "").replace(/\u001b\[[\d;]*m/g, "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const some = (n, a, b = `${a}s`) => `${n} ${n === 1 ? a : b}`;

function* above(dir) {
  for (let d = resolve(dir); ; d = dirname(d)) { yield d; if (d === dirname(d)) return; }
}

// ---- which runner a test file belongs to ----

const PACKAGES = { vitest: "vitest", jest: "jest", playwright: "@playwright/test" };
const LABEL = { vitest: "Vitest", jest: "Jest", playwright: "Playwright", node: "Node" };
const CONFIG = { vitest: /^vite(?:st)?\.config\./, jest: /^jest\.config\./, playwright: /^playwright\.config\./ };

// What the file imports says it, also through the project's own fixtures file; one on globals is a Playwright test when it
// lies in that config's testDir, else its nearest package's runner.
export function jsRunner(file, deep = 2) {
  if (!JS.test(file)) return null;
  const src = read(file);
  const from = (m) => new RegExp(`(?:from\\s*|require\\(\\s*|import\\s*)["']${esc(m)}["']`).test(src);
  if (from("node:test")) return "node";
  if (from("vitest")) return "vitest";
  if (from("@playwright/test")) return "playwright";
  if (from("@jest/globals")) return "jest";
  if (deep) for (const [, to] of src.matchAll(/(?:from|require\()\s*["'](\.{1,2}\/[^"']+)["']/g)) {
    const at = join(dirname(file), to), base = at.replace(/\.[cm]?js$/, "");
    const found = [at, ...["ts", "tsx", "mts", "js", "mjs", "cjs"].flatMap((x) => [`${base}.${x}`, join(at, `index.${x}`)])].find((f) => JS.test(f) && existsSync(f));
    const said = found && /\b(?:test|it)\b/.test(read(found)) && jsRunner(found, 0);
    if (said === "playwright" || said === "vitest") return said;
  }
  if (deep !== 2) return null;
  for (const d of above(dirname(file))) {
    const config = existsSync(d) && readdirSync(d).find((n) => CONFIG.playwright.test(n));
    const dirs = config ? [...read(join(d, config)).matchAll(/testDir:\s*["'`]([^"'`]+)["'`]/g)].map((m) => resolve(d, m[1])) : [];
    if (dirs.some((x) => file.startsWith(x + sep))) return "playwright";
    const pkg = json(join(d, "package.json"));
    const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
    for (const r of ["vitest", "jest", "playwright"]) if (PACKAGES[r] in deps) return r;
    if (existsSync(join(d, ".git"))) break;
  }
  return null;
}

// Where the runner is started: the nearest folder with its config, else the nearest package.
function homeOf(runner, file) {
  let pkg = null;
  for (const d of above(dirname(file))) {
    if (CONFIG[runner] && readdirSync(d).some((n) => CONFIG[runner].test(n))) return d;
    if (!pkg && existsSync(join(d, "package.json"))) pkg = d;
    if (existsSync(join(d, ".git"))) break;
  }
  return pkg ?? dirname(file);
}

// The runner's own script in node_modules, so no shell stands between.
function binOf(runner, home) {
  for (const d of above(home)) {
    const at = join(d, "node_modules", PACKAGES[runner]);
    const bin = json(join(at, "package.json"))?.bin;
    if (bin) return join(at, typeof bin === "string" ? bin : bin[runner] ?? Object.values(bin)[0]);
  }
  return null;
}

// ---- running, and reading what the runner says ----

// Everything started here is stopped with this command, however it ends: a server a test runner brought up too.
const alive = new Set();
const group = process.platform === "win32" ? {} : { detached: true };
function stopAll(p, signal = "SIGTERM") {
  alive.delete(p);
  try { process.platform === "win32" ? spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]) : process.kill(-p.pid, signal); } catch { /* gone */ }
}
process.on("exit", () => { for (const p of alive) stopAll(p); });
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => process.exit(code));

// NODE_TEST_CONTEXT: started from inside node --test, a test would report to that run instead of printing.
function start(bin, args, { cwd, env = {}, limit = Number(process.env.KITFLOW_LIMIT) || LIMIT, shell = false }) {
  const { NODE_TEST_CONTEXT: _c, ...clean } = process.env;
  return new Promise((done) => {
    const p = spawn(bin, args, { cwd, shell, ...group, env: { ...clean, CI: "1", FORCE_COLOR: "0", ...env }, stdio: ["ignore", "pipe", "pipe"] });
    alive.add(p);
    let stdout = "", stderr = "", late = false;
    const clock = setTimeout(() => { late = true; stopAll(p, "SIGKILL"); }, limit);
    p.stdout.on("data", (d) => { stdout += d; });
    p.stderr.on("data", (d) => { stderr += d; });
    const end = (more) => { clearTimeout(clock); stopAll(p); done({ stdout, stderr, late, ...more }); };
    p.on("error", (error) => end({ status: null, error }));
    p.on("exit", () => setTimeout(() => { if (alive.has(p)) stopAll(p); }, 2000).unref());
    p.on("close", (status) => end({ status }));
  });
}

// A test's name in a runner's pattern. Suite and test may be written "cart › adds"; runners join them their own way.
const SEP = /\s+(?:›|>)\s+/;
const pattern = (name) => ID.test(name) ? `${name.replace(".", "[._]")}(?![0-9])` : name.trim().split(SEP).map((p) => esc(p).replace(/\s+/g, "\\s+")).join("\\W{1,3}");
const patterns = (names) => { const p = [...new Set(names)].map(pattern).join("|"); return p.length > 6000 ? null : p; };

const flat = (s) => String(s).split(SEP).join(" ").replace(/\s+/g, " ").trim();
// Every test in these results that the name means: for a check's ID, each one that has it in its name or its suite's;
// else that title or full name, else each one that contains it as whole words.
function named(tests, name) {
  const full = (t) => flat([...t.path, t.title].join(" "));
  if (ID.test(name)) return tests.filter((t) => idIn(name).test(full(t)));
  const want = flat(name);
  const exact = tests.filter((t) => flat(t.title) === want || full(t) === want || t.path.some((_, i) => flat([...t.path.slice(i), t.title].join(" ")) === want));
  if (exact.length) return exact;
  const part = new RegExp(`(?<![\\p{L}\\p{N}])${esc(want)}(?![\\p{L}\\p{N}]|\\.\\d)`, "u");
  return tests.filter((t) => part.test(full(t)));
}
export function outcome(tests, name) {
  const mine = named(tests, name);
  const bad = mine.find((t) => t.state === "fail");
  if (bad) return { ok: false, why: one(bad.why) || "it failed" };
  if (mine.some((t) => t.state === "pass")) return { ok: true };
  if (ID.test(name) && !mine.length) return { missing: true, none: true, why: `no test with ${name} in its name ran` };
  return { missing: true, why: mine.length ? `"${one(name, 80)}" is switched off, so it didn't run` : `no test named "${one(name, 80)}" ran` };
}

// Vitest and Jest write the same report.
function readJestJson(report, home) {
  const out = new Map();
  for (const f of report?.testResults ?? []) {
    const tests = (f.assertionResults ?? []).map((t) => ({ path: t.ancestorTitles ?? [], title: t.title, state: t.status === "passed" ? "pass" : t.status === "failed" ? "fail" : "off", why: failureSays(t.failureMessages?.[0]) }));
    out.set(real(resolve(home, f.name)), { tests, broken: f.status === "failed" && !tests.some((x) => x.state === "fail") ? one(firstLine(f.message)) || (tests.length ? "something outside the tests failed" : "the file didn't load") : "" });
  }
  return out;
}
const firstLine = (s) => { const ls = String(s ?? "").replace(/\u001b\[[\d;]*m/g, "").split("\n").map((l) => l.trim()).filter(Boolean); return (ls[0] ?? "").replace(/^(?:\w*Error): (?=\S)/, ""); };
const real = (f) => { try { return realpathSync(f); } catch { return f; } };

function readPlaywrightJson(report) {
  const out = new Map();
  const root = report?.config?.rootDir ?? "";
  const walk = (suite, path, file) => {
    for (const s of suite.specs ?? []) for (const t of s.tests ?? []) {
      const at = real(resolve(root, s.file ?? file));
      if (!out.has(at)) out.set(at, { tests: [], broken: "" });
      const failed = t.results?.findLast?.((r) => r.error || r.errors?.length);
      out.get(at).tests.push({ path, title: s.title, state: t.status === "skipped" ? "off" : ["expected", "flaky"].includes(t.status) ? "pass" : "fail", why: failureSays(failed?.error?.message ?? failed?.errors?.[0]?.message) });
    }
    for (const x of suite.suites ?? []) walk(x, [...path, x.title], x.file ?? file);
  };
  for (const s of report?.suites ?? []) walk(s, [], s.file);
  return out;
}
// "expect(received).toBe(expected)" says nothing by itself, so the lines that say what come with it.
function failureSays(message) {
  const ls = String(message ?? "").replace(/\u001b\[[\d;]*m/g, "").split("\n").map((l) => l.trim());
  const facts = ls.filter((l) => /^(?:Locator|Expected[^:]*|Received[^:]*):/.test(l)).slice(0, 3);
  return [firstLine(message).replace(/\s*\/\/ [\w.]+ equality$/, ""), ...facts].join(" ");
}

// JUnit XML, the report nearly every test tool writes: <testcase classname name> with <failure>, <error> or <skipped>.
export function readJUnit(xml) {
  const un = (v) => String(v ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const attr = (tag, name) => un(tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((x) => x !== undefined));
  return [...xml.matchAll(/<testcase\b((?:"[^"]*"|'[^']*'|[^>"'])*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map(([, tag, body = ""]) => {
    const bad = body.match(/<(?:failure|error)\b((?:"[^"]*"|'[^']*'|[^>"'])*?)(?:\/>|>([\s\S]*?)<\/(?:failure|error)>)/);
    const off = /<skipped\b/.test(body) || /^(?:notrun|skipped|disabled|ignored)$/i.test(attr(tag, "status"));
    return { path: [attr(tag, "classname")].filter(Boolean), title: attr(tag, "name"), state: bad ? "fail" : off ? "off" : "pass", why: bad ? failureSays(attr(bad[1], "message") || un(bad[2])) : "" };
  });
}

// Node's TAP: "# Subtest: name" opens a level, "ok 1 - name # SKIP" closes it, a YAML block under a failure says why.
export function readTap(said) {
  const tests = [];
  const path = [];
  let last = null;
  const un = (s) => s.replace(/\\([#\\])/g, "$1");
  for (const line of said.split(/\r?\n/)) {
    const depth = line.match(/^ */)[0].length / 4;
    const sub = line.match(/^ *# Subtest: (.*)$/);
    if (sub) { path.length = Math.floor(depth); path.push(un(sub[1])); continue; }
    const m = line.match(/^ *(not ok|ok) \d+ - (.*?)(?:\s+(?<!\\)# (SKIP|TODO)\b.*)?$/i);
    if (m) {
      // A suite is what its tests are: node calls one with nothing in it, or with all of it skipped, ok.
      const at = Math.floor(depth), inside = tests.filter((t) => t.path.length > at && t.path[at] === un(m[2]) && t.path.slice(0, at).join("\0") === path.slice(0, at).join("\0"));
      const hollow = !m[3] && m[1] === "ok" && inside.length && !inside.some((t) => t.state === "pass");
      last = { path: path.slice(0, Math.floor(depth)), title: un(m[2]), state: m[3] || hollow ? "off" : m[1] === "ok" ? "pass" : "fail", why: "" };
      tests.push(last);
      continue;
    }
    // An empty describe says only what it is, in the block under it.
    if (/^ *type: ['"]?suite/.test(line) && last?.state === "pass" && !tests.some((t) => t !== last && t.path.length > last.path.length && t.path[last.path.length] === last.title)) last.state = "off";
    const e = line.match(/^ *error: (?:['"](.*)['"]|(\|-?)|(.*))$/);
    if (e && last?.state === "fail" && !last.why) { last.why = e[1] ?? e[3] ?? ""; last.block = Boolean(e[2]); continue; }
    if (last?.block && line.trim()) { last.why = line.trim(); last.block = false; }
  }
  return tests;
}

// Runs jobs [{ file, name }] of one runner, as few times as it takes. Answers are in the order of the jobs.
async function runJs(runner, jobs) {
  const out = jobs.map(() => null);
  const groups = new Map();
  jobs.forEach((j, i) => {
    // Node prints one report for all files, without saying which test is whose, so each file is a run of its own.
    const home = homeOf(runner, j.file), key = runner === "node" ? j.file : home;
    if (!groups.has(key)) groups.set(key, { home, at: [] });
    groups.get(key).at.push(i);
  });
  await pool([...groups.values()], runner === "playwright" ? 1 : 4, async ({ home, at }) => {
    const files = [...new Set(at.map((i) => jobs[i].file))], names = patterns(at.map((i) => jobs[i].name));
    const say = (why) => at.forEach((i) => { out[i] = { missing: true, why }; });
    if (runner === "node") {
      const run = (only) => start(process.execPath, ["--test", "--test-reporter=tap", ...(only ? [`--test-name-pattern=/${only.replace(/\//g, "\\/")}/`] : []), files[0]], { cwd: home });
      let r = await run(names), tests = readTap(r.stdout);
      // A test made while another runs (t.test) is only found when that one runs too.
      if (names && !r.late && at.some((i) => !named(tests, jobs[i].name).length)) { r = await run(null); tests = readTap(r.stdout); }
      // A file that throws while loading is one failed "test" named after the file.
      const broken = tests.find((t) => t.state === "fail" && !t.path.length && real(resolve(home, t.title)) === real(files[0]));
      const threw = broken && (r.stdout.match(/^# (\w*Error\b.*)$/m)?.[1] ?? broken.why);
      for (const i of at) { const o = outcome(tests, jobs[i].name); out[i] = r.late ? { missing: true, why: "it ran out of time" } : o.missing && broken ? { missing: true, why: `the file didn't run: ${one(threw)}` } : o; }
      return;
    }
    const bin = binOf(runner, home);
    if (!bin) return say(`${LABEL[runner]} isn't installed here; run the project's install first`);
    const tmp = mkdtempSync(join(tmpdir(), "kitflow-verify-"));
    try {
      const report = join(tmp, "report.json");
      const pick = (flag) => (names ? [flag, names] : []);
      const args = runner === "vitest" ? ["run", ...files.map((f) => relative(home, f).split(sep).join("/")), ...pick("-t"), "--reporter=json", `--outputFile=${report}`]
        : runner === "jest" ? ["--json", `--outputFile=${report}`, ...pick("-t"), "--coverage=false", "--runTestsByPath", ...files]
        : ["test", ...files.map((f) => esc(f.split(sep).join("/"))), ...pick("-g"), "--reporter=json"];
      const r = await start(process.execPath, [bin, ...args], { cwd: home, env: runner === "playwright" ? { PLAYWRIGHT_JSON_OUTPUT_NAME: report } : {} });
      if (r.late) return say("it ran out of time");
      const got = json(report);
      const seen = runner === "playwright" ? readPlaywrightJson(got) : readJestJson(got, home);
      const general = one(firstLine(got?.errors?.[0]?.message) || (got ? "" : firstLine(r.stderr) || firstLine(r.stdout) || r.error?.message));
      for (const i of at) {
        const f = seen.get(real(jobs[i].file));
        const o = outcome(f?.tests ?? [], jobs[i].name);
        // The runner says the run failed and no test does: an error nobody waited for, or one in afterAll.
        const loose = o.ok && r.status !== 0 && ![...seen.values()].some((x) => x.broken || x.tests.some((t) => t.state === "fail"));
        if (loose) { out[i] = { missing: true, why: `${LABEL[runner]} reports an error outside the tests: ${one(general || firstLine(r.stderr.split("\n").filter((l) => /Error/.test(l)).join("\n")) || `exit ${r.status}`)}` }; continue; }
        out[i] = (o.missing || f?.broken) && (f?.broken || general) ? { missing: true, why: `${LABEL[runner]} couldn't run it: ${f?.broken || general}` } : o;
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
  return out;
}

// What go test -v and cargo test print, one line for each test.
export function readLines(said) {
  const word = { pass: "pass", ok: "pass", fail: "fail", failed: "fail" };
  const out = [...said.matchAll(/^ *--- (PASS|FAIL|SKIP): (\S+)|^test (\S+)(?: - should panic)? \.\.\. (ok|FAILED|ignored)/gm)].map((m) => {
    const path = (m[2] ?? m[3]).split(m[2] ? "/" : "::"), state = word[(m[1] ?? m[4]).toLowerCase()] ?? "off";
    const after = m[2] ? said.slice(0, m.index).split(/^=== .*$/m).at(-1).match(/\.go:\d+: (.*)/)?.[1] ?? said.slice(m.index).match(/^.*\n\s+\S+\.go:\d+: (.*)/)?.[1] : said.split(`---- ${m[3]} stdout ----`)[1]?.split("\n").filter((l) => l.trim() && !/panicked at/.test(l)).slice(0, 3).join(" ");
    return { path: path.slice(0, -1), title: path.at(-1), state, why: state === "fail" ? one(after, 160) : "" };
  });
  return out.length ? out : null;
}

// The words of a command, quotes respected.
const words = (line) => [...String(line).matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g)].map((m) => m[1]?.replace(/\\(["\\])/g, "$1") ?? m[2] ?? m[3]);
const quote = (v) => (process.platform === "win32" ? `"${v}"` : `'${String(v).replace(/'/g, "'\\''")}'`);

// How many tests an output says ran, for a tool that writes no report. null: it doesn't say.
export function ranCount(said) {
  const n = (re, g = 1) => [...said.matchAll(re)].reduce((a, m) => a + Number(m[g]), 0);
  if (/\bTests run: \d/.test(said)) { const last = [...said.matchAll(/Tests run: (\d+)(?:.*?Skipped: (\d+))?/g)].pop(); return last[1] - (last[2] ?? 0); }
  if (/\b\d+ examples?, \d+ failures?/.test(said)) return n(/\b(\d+) examples?,/g) - n(/\b(\d+) pending/g);
  if (/\b\d+ (?:runs|tests), \d+ assertions/.test(said)) return n(/\b(\d+) (?:runs|tests), \d+ assertions/g) - n(/\b(\d+) skips/g);
  if (/\bOK \((\d+) tests?/.test(said)) return n(/\bOK \((\d+) tests?/g);
  if (/\b\d+ (?:tests? )?pass(?:ed|ing)?\b|\bPassed: +\d+/i.test(said)) return n(/\b(\d+) (?:tests? )?pass(?:ed|ing)?\b/gi) + n(/\bPassed: +(\d+)/g);
  return /\bno tests? (?:to run|found|ran|matched|match|matches|collected|executed|files)|\bcollected 0 items/i.test(said) ? 0 : null;
}

const commandFor = (brief, file) => {
  const v = typeof brief.verify === "object" ? brief.verify : {};
  return v[`test_${file.split(".").pop().toLowerCase()}`] ?? v.test ?? null;
};

// The project's own command, from the top of the repository. What it ran is read from its report, or from what it prints. With
// neither, it has to name the test and say how many passed: an exit code alone says nothing about which test ran.
async function runOwn(jobs, brief, top) {
  const out = jobs.map(() => null), runs = new Map();
  const tmp = mkdtempSync(join(tmpdir(), "kitflow-verify-"));
  jobs.forEach((j, i) => {
    const template = String(commandFor(brief, j.file)), rel = relative(top, j.file).split(sep).join("/");
    // A test's name as its file spells it, for a check found by its ID.
    const name = ID.test(j.name) ? read(j.file).match(idIn(j.name))?.[0] ?? j.name : j.name.split(SEP).pop();
    const fill = (w, q = (v) => v) => w.replace(/\{(file|dir|name)\}/g, (_, k) => q({ file: rel, dir: dirname(rel) === "." ? "." : `./${dirname(rel)}`, name }[k]));
    const key = fill(template);
    if (!runs.has(key)) runs.set(key, { template, fill, at: [], report: join(tmp, `report-${runs.size}.xml`) });
    runs.get(key).at.push(i);
  });
  try {
    // One after the other: nobody knows what a project's own script shares with itself.
    for (const { template, fill, at, report } of runs.values()) {
      const own = brief.verify.report ? join(top, brief.verify.report) : null, since = Date.now() - 1000;
      const put = (w, q = (v) => v) => fill(w.replaceAll("{report}", q(report)), q);
      const [bin, ...args] = words(template).map((w) => put(w));
      const r = /[|&;<>$`]/.test(template) ? await start(put(template, quote), [], { cwd: top, shell: true }) : await start(bin, args, { cwd: top });
      const said = `${r.stdout}\n${r.stderr}`.replace(/\u001b\[[\d;]*m/g, "");
      const file = [report, own].find((f) => f && existsSync(f) && statSync(f).mtimeMs >= since);
      const files = !file ? [] : statSync(file).isDirectory() ? readdirSync(file).filter((n) => n.endsWith(".xml")).map((n) => join(file, n)).filter((f) => statSync(f).mtimeMs >= since) : [file];
      const tests = files.length ? files.flatMap((f) => readJUnit(read(f))) : /^(?:TAP version|# Subtest:)/m.test(r.stdout) ? readTap(r.stdout) : readLines(said);
      const count = tests ? null : ranCount(said), lines = said.split("\n"), like = (re) => lines.filter((l) => re.test(l)).slice(0, 2).join(" ");
      const last = one(like(/^\W*(?:expected|actual|got)\b|\w(?:Error|Exception)\b|assertion failed/i) || like(/error|not found|cannot|fail(?!ures?,)/i) || said, 160);
      for (const i of at) {
        const missing = (why) => { out[i] = { missing: true, why }; };
        if (r.error) missing(`${bin} could not start: ${one(r.error.message, 80)}`);
        else if (r.late) missing("it ran out of time");
        else if (tests) {
          const o = outcome(tests, jobs[i].name);
          if (o.missing && !tests.length && r.status !== 0) missing(`the project's test command stopped: ${last || `exit ${r.status}`}`);
          else if (o.ok && r.status !== 0 && !tests.some((t) => t.state === "fail")) missing(`every test passed and the command still failed: ${last || `exit ${r.status}`}`);
          else out[i] = o;
        } else if (/\{report\}/.test(template) || own) missing(`the project's test command wrote no report: ${last || `exit ${r.status}`}`);
        else if (r.status === 127 || r.status === 126) missing(`the project's test command could not start: ${last}`);
        else if (!/\{name\}/.test(template)) missing(r.status !== 0 && count === null ? `the project's test command stopped: ${last || `exit ${r.status}`}` : "the project's test command doesn't say which test ran; add {name}, or {report} for a JUnit report, to verify: in kit.brief.md");
        else if (count === 0) missing(`no test named "${one(jobs[i].name, 80)}" ran`);
        // A script that ends in "| tee" or "|| true" exits 0 whatever happened.
        else if (r.status !== 0 || /\b[1-9]\d* (?:tests? )?(?:failed|failing|failures?|errors?)\b|\b(?:Failures|Errors|Failed): +[1-9]/i.test(said)) out[i] = { ok: false, why: last || `exit ${r.status}` };
        else if (count === null) missing("the project's test command doesn't say how many tests ran; have it write a JUnit report to {report}, in verify: in kit.brief.md");
        else out[i] = { ok: true };
      }
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return out;
}

// runTests() of kit/project.mjs. It answers each test with { state: "pass" | "fail" | "skipped", why }, or null for one
// it leaves to Kitflow.
async function runAdapter(own, jobs, top) {
  if (!own.runTests || !jobs.length) return jobs.map(() => null);
  const bad = (why) => jobs.map(() => ({ missing: true, why: `project.mjs: ${why}` }));
  try {
    const said = await own.runTests(jobs.map((j) => ({ file: relative(top, j.file).split(sep).join("/"), name: j.name })), { root: top });
    if (!Array.isArray(said) || said.length !== jobs.length) return bad(`runTests() must answer with a list, one entry for each of the ${jobs.length} tests`);
    return said.map((a) => a === null || a === undefined ? null : a.state === "pass" ? { ok: true } : a.state === "fail" ? { ok: false, why: one(a.why) || "it failed" } : { missing: true, why: a.state === "skipped" ? one(a.why) || "it didn't run" : `project.mjs: runTests() answered "${one(a.state, 30)}"; it is pass, fail or skipped` });
  } catch (e) { return bad(`runTests() failed: ${one(e?.message ?? e)}`); }
}

async function pool(xs, n, f) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) await f(xs[i++]); }));
}

// ---- what a check has to run ----

// What a test file replaces. Only what is in the file itself: mocks in a setup file need the comment.
export function standInsOf(src) {
  const said = [...src.matchAll(/^\s*(?:\/\/|\/?\*+|#)\s*stand-ins?:\s*([^\n*]+)/gim)].flatMap((m) => m[1].split(",")).map((s) => s.trim().replace(/\.$/, "")).filter(Boolean);
  if (said.length) return said.filter((s) => !/^none$/i.test(s));
  const code = src.replace(/^\s*(?:\/\/|\*).*$/gm, "");
  const names = [...code.matchAll(/\b(?:vi|jest|mock)\.(?:do)?(?:mock|module|unstable_mockModule)\(\s*(?:import\(\s*)?["'`]([^"'`]+)["'`]/g)].map((m) => m[1].split("/").filter((p) => p && !/^\.+$|^[@~]$|^index(?:\.\w+)?$/.test(p)).pop()?.replace(/\.[cm]?[jt]sx?$/, "") ?? m[1]);
  if (/\b(?:page|context)\.route(?:FromHAR)?\(|\bsetup(?:Server|Worker)\(|\bnock\(|\bfetchMock\b|(?:global|globalThis|window)\.fetch\s*=|stubGlobal\(\s*["']fetch["']/.test(code)) names.push("network");
  if (/\b(?:sinon\.(?:stub|fake|mock)|mock\.method|(?:vi|jest)\.spyOn)\(/.test(code) && /\bmock(?:Return|Resolved|Rejected|Implementation)|\bsinon\.|\bmock\.method\(/.test(code)) names.push("some functions");
  else if (/\bpatch(?:\.object|\.dict)?\(|\bmonkeypatch\.set|\bgomock\.|\)\.to receive|\bMockito\.|@Mock\b|\bcreateMock\(|\bMockery::/.test(code)) names.push("some functions");
  return [...new Set(names)];
}

// Where tests live, in any language: a folder or a file named for them.
const TESTS = /(?:^|\/)(?:tests?|__tests__|e2e|specs?|features|cypress)\/|(?:^|[._-])(?:tests?|spec|e2e|cy)\.\w+$|(?:^|\/)test_[^/]*$|(?:Tests?|Spec|IT)\.\w+$|\.rs$/;
const NOT_CODE = /\.(?:md|mdx|txt|html?|xml|json|ya?ml|snap|svg|css|csv|lock|png|jpe?g|webp|gif|pdf|pyc|class|jar|dll|so|o|map)$|(?:^|\/)(?:__pycache__|node_modules|vendor|target|dist)\//i;
function testFiles(top, kitDir) {
  const ls = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: top, encoding: "utf8", maxBuffer: 1 << 28 });
  const walk = (dir) => readdirSync(join(top, dir), { withFileTypes: true }).flatMap((d) => (/^(?:\.|node_modules$|vendor$|target$|dist$)/.test(d.name) ? [] : d.isDirectory() ? walk(`${dir}${d.name}/`) : [`${dir}${d.name}`]));
  const files = ls.status === 0 ? ls.stdout.split("\0") : walk("");
  const inKit = `${relative(real(top), real(kitDir)).split(sep).join("/")}/`;
  return files.filter((n) => TESTS.test(n) && !NOT_CODE.test(n) && !(inKit !== "/" && n.startsWith(inKit) && /^(?:src|stories|history|map)\//.test(n.slice(inKit.length))) && existsSync(join(top, n)));
}
// The test files that name each of these checks: { ID: [file] }. Which of them hold a test of that name, their run says.
function filesById(top, kitDir, ids) {
  const out = new Map(ids.map((id) => [id, []]));
  for (const f of testFiles(top, kitDir)) {
    const src = uncommented(read(join(top, f)));
    if (/[a-z]\d+[._]\d/i.test(src)) for (const id of ids) if (idIn(id).test(src)) out.get(id).push(f);
  }
  return out;
}

async function engineRunner(kitDir, brief) {
  const engine = String(brief.engine ?? "");
  if (!engine || !knownEngines().includes(engine)) return null;
  return (await import(pathToFileURL(join(kitDir, "engines", engine, "engine.mjs")).href)).runner ?? null;
}

// How a test would be run here: "engine", "own", a JavaScript runner's name, or null when nothing here knows.
function howToRun(e, { engine, brief, file }) {
  if (file && commandFor(brief, file)) return "own";
  if (engine?.matches(e)) return "engine";
  return file ? jsRunner(file) : null;
}

// Why --record may not take this pass: a test or a walk that can be run is run, never typed.
export async function typedPassRefused(kitDir, id, evidence) {
  const items = parseEvidence(evidence);
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const engine = await engineRunner(kitDir, brief), own = await loadAdapters(kitDir);
  const facts = gitFacts(kitDir);
  const slug = readChecks(kitDir).get(id)?.flow?.replace(/^flow-/, "") ?? "<story>";
  const walk = items.some((e) => e.kind === "walk") || readWalks(kitDir, slug).some((w) => w.id === id);
  if (!walk && !items.some((e) => e.kind === "test" && (own.runTests || howToRun(e, { engine, brief, file: evidencePath(e, kitDir, facts) })))) return "";
  return `${id}: a ${walk ? "walk" : "test"} is run, not typed: node ${under(kitDir)}/verify.mjs ${slug} ${id}; nothing was recorded`;
}

const under = (kitDir) => { const r = relative(process.cwd(), kitDir).split(sep).join("/"); return !r ? "." : r.startsWith("..") ? kitDir : r; };

// ---- the app a walk presses ----

async function appUp(kitDir, brief, flag, own, top) {
  const v = typeof brief.verify === "object" ? brief.verify : {};
  if (!flag && own.startApp) {
    try {
      const up = await own.startApp({ root: top });
      if (typeof up?.url !== "string") return { why: "project.mjs: startApp() must answer { url, stop }" };
      const bad = appProblem(up.url, v.app);
      const stop = async () => { try { await up.stop?.(); } catch { /* its own to clean */ } };
      if (!bad && await reachable(up.url)) return { app: up.url, stop, ask: "" };
      await stop();
      return { why: bad || `project.mjs: startApp() answered ${up.url}, and nothing answers there` };
    } catch (e) { return { why: `project.mjs: startApp() failed: ${one(e?.message ?? e)}` }; }
  }
  const app = flag || v.app;
  if (!app) return { why: "no app to press", next: "start the app", app: "http://localhost:<port>" };
  const bad = appProblem(app, v.app);
  if (bad) return { why: bad };
  if (await reachable(app)) return { app, stop() {} };
  if (!v.start) return { why: `nothing answers at ${app}`, next: "start the app" };
  const p = spawn(String(v.start), { cwd: top, shell: true, ...group, stdio: "ignore" });
  alive.add(p);
  let ended = false;
  p.on("exit", () => { ended = true; });
  p.on("error", () => { ended = true; });
  const stop = () => stopAll(p);
  for (const until = Date.now() + 120000; Date.now() < until && !ended; ) {
    if (await reachable(app, 1000)) return { app, stop };
    await new Promise((r) => setTimeout(r, 300));
  }
  stop();
  return { why: `"${v.start}" ${ended ? "ended" : "ran for two minutes"} and nothing answers at ${app}` };
}

// The folders that may hold the project's Playwright: the top, the kit, and each package of a monorepo.
const packages = (top, kitDir) => [top, kitDir, ...(spawnSync("git", ["ls-files", "-z", "--", "*package.json"], { cwd: top, encoding: "utf8", maxBuffer: 1 << 28 }).stdout ?? "").split("\0").filter(Boolean).map((f) => join(top, dirname(f)))].filter((d, i, all) => i < 2 || (all.indexOf(d) === i && existsSync(join(d, "node_modules"))));

// ---- all of it ----

// Runs what these checks name. checks: [{ id, slug, evidence }]. Answers each check with
//   { id, slug, state: "pass" | "fail" | "not run" | "picture" | "typed", why, items, standIns, walked, shot }
async function runChecks(kitDir, checks, { app: flag, find = true } = {}) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const facts = gitFacts(kitDir);
  const engine = await engineRunner(kitDir, brief);
  const top = facts.top ?? dirname(kitDir);
  const own = await loadAdapters(kitDir);
  if (own.errors.length) throw new Error(own.errors.join("\n"));
  const lacks = find ? checks.filter((c) => !parseEvidence(c.evidence).some((e) => e.kind === "test" && (evidencePath(e, kitDir, facts) || engine?.matches(e)))).map((c) => c.id) : [];
  const byId = lacks.length ? filesById(top, kitDir, lacks) : new Map();
  const walks = new Map();
  for (const slug of new Set(checks.map((c) => c.slug))) for (const w of readWalks(kitDir, slug)) if (w.id) walks.set(w.id, w);
  const plan = checks.map((c) => {
    let items = parseEvidence(c.evidence).filter((e) => e.kind !== "walk");
    // Found by its ID when no test is named, or when the named one is gone.
    const found = (byId.get(c.id) ?? []).map((f) => ({ kind: "test", file: f, name: c.id, label: `${f} › ${c.id}`, found: true }));
    if (found.length) items = [...items.filter((e) => e.kind !== "test"), ...found];
    const tests = items.filter((e) => e.kind === "test").map((e) => { const file = e.found ? join(top, e.file) : evidencePath(e, kitDir, facts); return { ...e, file, given: e.file, how: howToRun(e, { engine, brief, file }) }; });
    return { ...c, items, tests, walk: walks.get(c.id) && (find || /\bwalk [0-9a-f]{6}\b/.test(c.evidence)) ? walks.get(c.id) : null };
  });
  // Every test once, however many checks name it.
  const jobs = new Map();
  for (const p of plan) for (const t of p.tests) {
    const key = `${t.how}\0${t.file}\0${t.name}`;
    if (!jobs.has(key)) jobs.set(key, { ...t, key, answer: !t.file && t.how !== "engine" ? { missing: true, why: `${t.given} does not exist` } : null });
    t.key = key;
  }
  let open = [...jobs.values()].filter((j) => !j.answer && j.file);
  (await runAdapter(own, open, top)).forEach((a, i) => { open[i].answer = a; });
  for (const j of jobs.values()) if (!j.answer && !j.how) j.answer = { missing: true, unknown: true, why: `Kitflow doesn't know how ${j.given} is run here` };
  open = [...jobs.values()].filter((j) => !j.answer);
  const pressing = plan.filter((p) => p.walk && !p.walk.error);
  await Promise.all([
    ...["vitest", "jest", "node", "playwright"].map(async (r) => {
      const mine = open.filter((j) => j.how === r);
      if (mine.length) (await runJs(r, mine)).forEach((a, i) => { mine[i].answer = a; });
    }),
    (async () => { const mine = open.filter((j) => j.how === "own"); if (mine.length) (await runOwn(mine, brief, top)).forEach((a, i) => { mine[i].answer = a; }); })(),
    // One at a time: a game's engine opens the same project folder each time.
    (async () => { const say = engineTest(kitDir, engine, brief); for (const j of open.filter((x) => x.how === "engine")) j.answer = say({ ...j, file: j.given }); })(),
  ]);
  // After the tests, so they and the app don't fight over one port or one database.
  let next = "", ask = flag;
  if (pressing.length) {
    const playwright = loadPlaywright(...packages(top, kitDir));
    const up = playwright ? await appUp(kitDir, brief, flag, own, top) : { why: "Playwright is not installed: npm install --no-save playwright@1.63.0 && npx playwright install chromium", next: "install Playwright" };
    if (up.why) { next = up.next ?? ""; ask ||= up.next ? up.app : ask; for (const p of pressing) p.pressed = { missing: true, why: up.why }; }
    else {
      const state = brief.verify?.state ? [top, kitDir].map((d) => join(d, brief.verify.state)).find(existsSync) : undefined;
      const lost = brief.verify?.state && !state ? `the sign-in file ${brief.verify.state} does not exist` : "";
      if (lost) for (const p of pressing) p.pressed = { missing: true, why: lost };
      try { if (!lost) (await runWalks(pressing.map((p) => p.walk), { app: up.app, state, signIn: own.signIn, playwright, shots: join(kitDir, ".shots", "walks") })).forEach((a, i) => { pressing[i].pressed = a; }); } finally { await up.stop(); }
    }
  }
  const results = plan.map((p) => {
    // A file that only mentions the ID holds no test of that name: it counts when no other does.
    const none = p.tests.filter((t) => t.found && jobs.get(t.key).answer?.none);
    if (none.length && (none.length < p.tests.length || p.walk || p.items.some((e) => e.kind === "shot"))) { p.tests = p.tests.filter((t) => !none.includes(t)); p.items = p.items.filter((e) => !none.some((t) => t.label === e.label)); }
    const parts = [
      ...p.tests.map((t) => ({ what: "test", where: ID.test(t.name) ? t.given : `${basename(t.given)} › ${one(t.name, 60)}`, standIns: t.file ? standInsOf(read(t.file)) : [], ...jobs.get(t.key).answer })),
      ...(p.walk ? [p.walk.error ? { what: "walk", missing: true, why: `line ${p.walk.line} of its brief: ${p.walk.error}` } : { what: "walk", standIns: p.walk.standIns, ...p.pressed }] : []),
    ];
    const base = { id: p.id, slug: p.slug, walk: p.walk, standIns: [...new Set(parts.flatMap((x) => x.standIns ?? []))] };
    const wrong = p.items.filter((e) => !["test", "pr"].includes(e.kind)).map((e) => evidenceFound(e, kitDir, facts)).find((e) => !e.ok);
    if (!parts.length) return p.items.some((e) => e.kind === "shot") ? (wrong ? { ...base, state: "not run", why: wrong.why, items: p.items } : { ...base, state: "picture", why: "" }) : { ...base, state: "not run", nothing: true, why: "names no test, walk or picture" };
    const bad = parts.find((x) => x.ok === false), off = parts.find((x) => x.missing);
    const say = (x) => `${x.what}: ${x.why}${x.where ? ` (${x.where})` : ""}`;
    if (bad) return { ...base, state: "fail", why: say(bad), shot: bad.shot, items: p.items };
    if (off) return { ...base, state: "not run", unknown: off.unknown, why: say(off), items: p.items };
    if (wrong) return { ...base, state: "not run", why: wrong.why, items: p.items };
    return { ...base, state: "pass", why: [...new Set(parts.map((x) => x.what))].join(" and "), items: p.items };
  });
  return { results, next, app: ask };
}

const evidenceOf = (r) => [...r.items.map((e) => e.label), ...(r.walk && !r.walk.error ? [`walk ${r.walk.print}`] : [])].join(" · ");

async function verifyStory(kitDir, slug, ids, { app, by, log }) {
  const all = [...readChecks(kitDir).entries()].filter(([, c]) => c.flow === `flow-${slug}`);
  if (!all.length) {
    const flows = [...new Set([...readChecks(kitDir).values()].map((c) => c.flow?.replace(/^flow-/, "")).filter(Boolean))];
    const like = closest(slug, flows.map((s) => ({ slug: s, names: [s] }))).map((x) => x.slug);
    log(`ERROR no checks in stories/checks.md for "${slug}"${like.length ? `; closest: ${like.join(", ")}` : ""}`);
    return 1;
  }
  const lost = ids.find((id) => !all.some(([x]) => x === id));
  if (lost) { log(`ERROR ${lost} is not a check of ${slug}; it has ${all.map(([id]) => id).join(", ")}`); return 1; }
  const rows = all.filter(([id]) => !ids.length || ids.includes(id)).map(([id, c]) => ({ id, slug, evidence: c.evidence, status: c.status }));
  const { results, next, app: at } = await runChecks(kitDir, rows, { app });
  const wide = Math.max(...results.map((r) => r.id.length));
  for (const r of results) {
    if (["pass", "fail"].includes(r.state)) {
      try { recordVerified(kitDir, r.id, { result: r.state, evidence: evidenceOf(r), by, ran: true, standIns: r.standIns }); } catch (e) { r.state = "not run"; r.why = e.message.replace(`${r.id}: `, ""); }
    }
    if (r.state === "picture") continue;
    const same = r.state === "not run" ? results.filter((x) => x.state === "not run" && x.why === r.why) : [r];
    if (same[0] !== r) continue;
    const word = { pass: "pass", fail: "FAIL", "not run": "not run" }[r.state];
    log(`${same.map((x) => x.id).join(", ").padEnd(wide)}  ${word.padEnd(7)}  ${r.why}${r.state === "pass" && r.standIns.length ? `, on stand-ins: ${r.standIns.join(", ")}` : ""}${r.shot ? `\n${" ".repeat(wide + 11)}picture: ${under(kitDir)}/${relative(kitDir, r.shot).split(sep).join("/")}` : ""}`);
  }
  const of = (s) => results.filter((r) => r.state === s);
  const [pass, fail, off, pictures] = ["pass", "fail", "not run", "picture"].map(of);
  const tried = pass.length + fail.length + off.length;
  if (tried) log(`${pass.length} of ${tried} passed${fail.length ? `, ${fail.length} failed` : ""}${off.length ? `, ${off.length} not run` : ""}. ${pictures.length ? `${pictures.map((r) => r.id).join(", ")} ${pictures.length === 1 ? "has a picture only, so it isn't" : "have pictures only, so they aren't"} run` : ""}`.trimEnd());
  else log(`Nothing to run: ${pictures.map((r) => r.id).join(", ")} ${pictures.length === 1 ? "has a picture" : "have pictures"} only`);
  const again = (rs) => `node ${under(kitDir)}/verify.mjs ${slug}${!ids.length && rs.length === results.length ? "" : ` ${rs.map((r) => r.id).join(" ")}`}${at ? ` --app ${at}` : ""}`;
  const bare = off.filter((r) => r.nothing), unknown = off.filter((r) => r.unknown);
  const say = fail.length ? `fix ${fail[0].id}, then ${again(fail)}`
    : unknown.length ? `node ${under(kitDir)}/verify.mjs --setup says how this project's tests can be run; then ${again(unknown)}`
    : bare.length ? `${bare[0].id}: write a test with (${bare[0].id}) in its title, or a line under "## Walks" in ${under(kitDir)}/stories/${slug}.brief.md, once it is built; then ${again([bare[0]])}`
    : off.length ? `${next || `see why ${off[0].id} didn't run`}, then ${again(off)}`
    : `node ${under(kitDir)}/build.mjs`;
  log(`\nNext: ${say}`);
  return fail.length || (!pass.length && off.length) || !tried ? 1 : off.length ? 2 : 0;
}

async function verifyAll(kitDir, { app, log }) {
  const { checks, proofs } = readProofs(kitDir, { level: "show" });
  const every = [...checks.entries()].filter(([id, c]) => ["proven", "failed"].includes(proofs.get(id).state) || (c.status === "done" && proofs.get(id).verified?.result === "pass"));
  // Proven once, and what it rests on is gone: a test deleted or switched off, a walk whose line changed.
  const gone = every.filter(([id]) => proofs.get(id).state === "unproven").map(([id, c]) => ({ id, slug: c.flow?.replace(/^flow-/, "") ?? "", state: "not run", why: proofs.get(id).why }));
  const rows = every.filter(([id]) => proofs.get(id).state !== "unproven");
  const typed = rows.filter(([id]) => ["picture", "typed"].includes(proofs.get(id).how) && !proofs.get(id).evidence.some((e) => ["test", "walk"].includes(e.kind)));
  const run = rows.filter((r) => !typed.includes(r)).map(([id, c]) => ({ id, slug: c.flow?.replace(/^flow-/, "") ?? "", evidence: c.evidence }));
  if (!run.length && !gone.length) { log(`No check has a test or a walk to run again${typed.length ? `; ${some(typed.length, "picture")} can't be` : ""}.`); return typed.length || !rows.length ? 0 : 1; }
  // A walk written since has never passed here, so it is not one of the proven ones.
  const { results, next, app: at } = run.length ? await runChecks(kitDir, run, { app, find: false }) : { results: [], next: "" };
  results.push(...gone);
  const bad = results.filter((r) => r.state === "fail"), off = results.filter((r) => r.state === "not run");
  const wide = Math.max(0, ...[...bad, ...off].map((r) => r.id.length));
  for (const r of bad) log(`${r.id.padEnd(wide)}  FAIL     ${r.slug}: ${r.why}`);
  // The same reason for many is said once.
  const why = Map.groupBy ? Map.groupBy(off, (r) => r.why) : off.reduce((m, r) => m.set(r.why, [...(m.get(r.why) ?? []), r]), new Map());
  for (const [w, rs] of why) log(`${rs.length === 1 ? rs[0].id.padEnd(wide) : some(rs.length, "check")}  not run  ${rs.length === 1 ? `${rs[0].slug}: ` : ""}${w}${rs.length === 1 ? "" : ` (${rs.slice(0, 6).map((r) => r.id).join(", ")}${rs.length > 6 ? ", …" : ""})`}`);
  const good = results.length - bad.length - off.length;
  log(`${good} of ${some(results.length, "check")} still pass${results.length === 1 ? "es" : ""}${bad.length ? `, ${bad.length} ${bad.length === 1 ? "doesn't" : "don't"}` : ""}${off.length ? `, ${off.length} not run` : ""}. Nothing was recorded${typed.length ? `; ${some(typed.length, "picture")} can't be run again` : ""}`);
  const first = bad[0] ?? off[0];
  if (first) log(`\nNext: ${bad.length ? `fix ${first.id}` : next || `see why ${first.id} didn't run`}, then node ${under(kitDir)}/verify.mjs ${first.slug} ${first.id}${at ? ` --app ${at}` : ""}`);
  return bad.length || !good ? 1 : off.length ? 2 : 0;
}

// What can be run here, and what the project has to say. For the agent that sets it up once.
async function setup(kitDir, { log }) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {}, facts = gitFacts(kitDir), top = facts.top ?? dirname(kitDir);
  const own = await loadAdapters(kitDir), engine = await engineRunner(kitDir, brief), v = typeof brief.verify === "object" ? brief.verify : {};
  const kinds = new Map();
  for (const f of testFiles(top, kitDir)) {
    const file = join(top, f), src = uncommented(read(file));
    if (!/test|describe|scenario|should|assert|expect/i.test(f.endsWith(".rs") ? src.match(/#\[\w*:*test/)?.[0] ?? "" : src)) continue;
    const how = howToRun({ kind: "test", file: f, name: "" }, { engine, brief, file });
    const says = how === "own" ? `the brief's command: ${commandFor(brief, file)}` : how === "engine" ? `the game's engine (${engine.label})` : how ? LABEL[how] + (how !== "node" && !binOf(how, homeOf(how, file)) ? ", which isn't installed here yet" : "") : `nothing Kitflow knows (.${f.split(".").pop()})`;
    if (!kinds.has(says)) kinds.set(says, { how, files: [] });
    kinds.get(says).files.push(f);
  }
  if (own.errors.length) log(`ERROR ${own.errors.join("\nERROR ")}`);
  if (own.runTests) log("tests      runTests() in project.mjs goes first");
  for (const [says, { files }] of kinds) log(`tests      ${some(files.length, "file")} by ${says}, such as ${files[0]}`);
  if (!kinds.size) log("tests      none found");
  log(`app        ${own.startApp ? "startApp() in project.mjs" : v.app ? `${v.app}${v.start ? `, started with "${v.start}"` : ", started by whoever runs this"}` : "not said"}`);
  log(`sign-in    ${own.signIn ? "signIn() in project.mjs" : v.state ?? "none"}`);
  log(`browser    ${loadPlaywright(...packages(top, kitDir)) ? "Playwright" : "no Playwright here, so no walks: npm install --no-save playwright@1.63.0 && npx playwright install chromium"}`);
  // The project's own scripts, so nobody has to guess them.
  const scripts = [...new Set(packages(top, kitDir).concat(top))].flatMap((d) => Object.entries(json(join(d, "package.json"))?.scripts ?? {}).filter(([n]) => /^(?:test|e2e|dev|start|serve)\b/.test(n)).map(([n, c]) => `${relative(top, join(d, "package.json")).split(sep).join("/")} ${n}: ${one(c, 70)}`));
  for (const f of ["Makefile", "justfile", "Taskfile.yml"]) for (const m of read(join(top, f)).matchAll(/^\s*((?:test|e2e|check|dev|start|serve|run)[\w:-]*)(?:\s[^:\n]*)?:/gm)) scripts.push(`${f} ${m[1]}`);
  for (const d of ["scripts", "bin", "script"]) if (existsSync(join(top, d))) scripts.push(...readdirSync(join(top, d)).filter((n) => /test|e2e|dev|start|server/i.test(n)).map((n) => `${d}/${n}`));
  if (scripts.length) log(`\nThe project's own scripts:\n${scripts.slice(0, 14).map((x) => `  ${x}`).join("\n")}`);
  const unknown = [...kinds.values()].some((k) => !k.how) && !own.runTests, noApp = !own.startApp && !v.app && !engine;
  if (unknown || noApp) log(`\nNext: in kit.brief.md, one line${unknown ? `
  verify: { test: "<command> {file} {name} {report}" }
    how one test is run here. {file}, {dir} (its folder), {name}, and {report}: where the tool writes JUnit XML
    pytest {file} -k {name} --junitxml={report}  ·  go test {dir} -v  ·  bundle exec rspec {file} -e {name}
    test_py: "…" and so on, for one kind of file only` : ""}${noApp ? `
  verify: { app: http://localhost:<port>, start: <command> }
    where the running app answers, for walks` : ""}
  More than a command can say: runTests, startApp or signIn in kit/project.mjs (adapters.mjs, at the top)`);
  else log("\nNext: nothing, it is set up");
  return own.errors.length || unknown ? 1 : 0;
}

const USE = "usage: node kit/verify.mjs <story> [ID ...] [--app http://localhost:3000] [--by <who>], --all to run every proven check again, or --setup for what can run here";
export async function main(argv, { kitDir, log = console.log } = {}) {
  const flags = { by: "agent" }, rest = [];
  for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--(app|by|all|setup)(?:=(.*))?$/);
    if (["all", "setup"].includes(m?.[1])) flags[m[1]] = true;
    else if (m) flags[m[1]] = m[2] ?? argv[++i] ?? "";
    else if (argv[i].startsWith("-")) { log(`ERROR unknown option ${argv[i]}\n${USE}`); return 1; }
    else rest.push(argv[i]);
  }
  if (flags.setup) return setup(kitDir, { log });
  if (!flags.all && !rest.length) { log(USE); return 1; }
  if (flags.all) return verifyAll(kitDir, { ...flags, log });
  return verifyStory(kitDir, rest[0].replace(/^flow-/, ""), rest.slice(1), { ...flags, log });
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(script) === realpathSync(process.argv[1]))
  main(process.argv.slice(2), { kitDir: dirname(script) }).then((code) => process.exit(code), (e) => { console.error(`ERROR ${e.stack ?? e}`); process.exit(1); });
