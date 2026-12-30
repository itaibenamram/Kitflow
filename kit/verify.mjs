#!/usr/bin/env node
// Proves a story's checks by running them: each check's test, with the project's own test runner, and its walk through
// the real app (walk.mjs). It records only what it saw run, so nobody has to be believed.
//   node kit/verify.mjs <story> [ID ...] [--app http://localhost:3000] [--by <who>]
//   node kit/verify.mjs --all [--app …]     every proven check again, for a build server: records nothing
// A check needs no evidence named beforehand: a test whose title holds its ID, such as "adds a note (H11.7)", is found.
// Runners: Vitest, Jest, Playwright Test and node:test by themselves, a game's engine tests through its adapter, and
// any other through kit.brief.md:
//   verify: { test: "pytest {file} -k {name}", app: http://localhost:3000, start: npm run dev, state: tests/user.json }
// start brings the app up when nothing answers at app, and stops it afterwards; state is a Playwright sign-in file.
// What a test replaces (vi.mock, page.route, msw, …) is read from its file and recorded as stand-ins. A comment in the
// file says it better: "// stand-ins: bank feed", or "// stand-ins: none".
// Exit code: 0 all of it ran and passed; 1 something failed, or nothing ran; 2 what ran passed, and some did not run.
// Copied from the plugin, don't edit.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appProblem, loadPlaywright, reachable, readWalks, runWalks } from "./walk.mjs";
import { closest } from "./search.mjs";
import { engineTest, evidencePath, frontmatter, gitFacts, knownEngines, parseEvidence, readBrief, readChecks, readProofs, recordVerified } from "./validate.mjs";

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

// What the file imports says it; a file on globals is its nearest package's runner.
export function jsRunner(file) {
  if (!JS.test(file)) return null;
  const src = read(file);
  const from = (m) => new RegExp(`(?:from\\s*|require\\(\\s*|import\\s*)["']${esc(m)}["']`).test(src);
  if (from("node:test")) return "node";
  if (from("vitest")) return "vitest";
  if (from("@playwright/test")) return "playwright";
  if (from("@jest/globals")) return "jest";
  for (const d of above(dirname(file))) {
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

// NODE_TEST_CONTEXT: started from inside node --test, a test would report to that run instead of printing.
function start(bin, args, { cwd, env = {}, limit = LIMIT }) {
  const { NODE_TEST_CONTEXT: _c, ...clean } = process.env;
  return new Promise((done) => {
    const p = spawn(bin, args, { cwd, env: { ...clean, CI: "1", FORCE_COLOR: "0", ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "", late = false;
    const clock = setTimeout(() => { late = true; p.kill("SIGKILL"); }, limit);
    p.stdout.on("data", (d) => { stdout += d; });
    p.stderr.on("data", (d) => { stderr += d; });
    p.on("error", (e) => { clearTimeout(clock); done({ status: null, stdout, stderr, late, error: e }); });
    p.on("close", (status) => { clearTimeout(clock); done({ status, stdout, stderr, late }); });
  });
}

// A test's name in a runner's pattern. Suite and test may be written "cart › adds"; runners join them their own way.
const SEP = /\s+(?:›|>)\s+/;
const pattern = (name) => name.trim().split(SEP).map((p) => esc(p).replace(/\s+/g, "\\s+")).join("\\W{1,3}");
const patterns = (names) => { const p = [...new Set(names)].map(pattern).join("|"); return p.length > 6000 ? null : p; };

const flat = (s) => String(s).split(SEP).join(" ").replace(/\s+/g, " ").trim();
// Every test in these results that the name means: that title or full name, else each one that contains it.
function named(tests, name) {
  const want = flat(name);
  const exact = tests.filter((t) => flat(t.title) === want || flat([...t.path, t.title].join(" ")) === want);
  return exact.length ? exact : tests.filter((t) => flat([...t.path, t.title].join(" ")).includes(want));
}
export function outcome(tests, name) {
  const mine = named(tests, name);
  const bad = mine.find((t) => t.state === "fail");
  if (bad) return { ok: false, why: one(bad.why) || "it failed" };
  if (mine.some((t) => t.state === "pass")) return { ok: true };
  return { missing: true, why: mine.length ? `"${one(name, 80)}" is switched off, so it didn't run` : `no test named "${one(name, 80)}" ran` };
}

// Vitest and Jest write the same report.
function readJestJson(report, home) {
  const out = new Map();
  for (const f of report?.testResults ?? []) {
    const tests = (f.assertionResults ?? []).map((t) => ({ path: t.ancestorTitles ?? [], title: t.title, state: t.status === "passed" ? "pass" : t.status === "failed" ? "fail" : "off", why: failureSays(t.failureMessages?.[0]) }));
    out.set(real(resolve(home, f.name)), { tests, broken: !tests.length && f.status === "failed" ? one(firstLine(f.message)) || "the file didn't load" : "" });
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
    if (m) { last = { path: path.slice(0, Math.floor(depth)), title: un(m[2]), state: m[3] ? "off" : m[1] === "ok" ? "pass" : "fail", why: "" }; tests.push(last); continue; }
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
        out[i] = o.missing && (f?.broken || general) ? { missing: true, why: `${LABEL[runner]} couldn't run it: ${f?.broken || general}` } : o;
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
  return out;
}

// A command of the project's own. Its exit code is all it says for sure, so a run that names no test passed, or says
// it skipped or found none, is no pass.
async function runOwn(template, job, cwd) {
  const argv = String(template).trim().split(/\s+/).map((w) => w.replaceAll("{file}", job.file).replaceAll("{name}", job.name));
  const r = await start(argv[0], argv.slice(1), { cwd });
  const said = `${r.stdout}\n${r.stderr}`;
  if (r.error) return { missing: true, why: `${argv[0]} could not start: ${one(r.error.message, 80)}` };
  if (r.late) return { missing: true, why: "it ran out of time" };
  if (/\bno tests? (?:to run|found|ran|matched|collected)|\bcollected 0 items|\b0 (?:tests?|passed|passing)\b/i.test(said) || (r.status === 0 && /\b[1-9]\d* skipped\b/i.test(said) && !/\b[1-9]\d* pass/i.test(said))) return { missing: true, why: "no test of that name ran" };
  return r.status === 0 ? { ok: true } : { ok: false, why: one(said.split("\n").filter((l) => /error|fail|expected|assert/i.test(l)).slice(0, 2).join(" ") || `exit ${r.status}`) };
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
  return [...new Set(names)];
}

const TESTS = /(?:\.|_|-)(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)(?:tests?|__tests__|e2e|specs?)\/.*\.[cm]?[jt]sx?$/i;
const TITLE = /\b(?:it|test)(?:\.(?!skip|todo|fixme)\w+)*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
// Every test in the project whose title holds a check's ID: { ID: [{ file, name }] }.
function testsById(top, kitDir) {
  const ls = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: top, encoding: "utf8", maxBuffer: 1 << 28 });
  const out = new Map();
  if (ls.status !== 0) return out;
  for (const f of ls.stdout.split("\0").filter((n) => TESTS.test(n))) {
    const src = read(join(top, f));
    if (!/\b[A-Z]+\d+\.\d+\b/.test(src)) continue;
    for (const m of src.matchAll(TITLE)) for (const id of new Set(m[2].match(/\b[A-Z]+\d+\.\d+\b/g) ?? [])) {
      if (m[1] === "`" && m[2].includes("${")) continue;
      if (!out.has(id)) out.set(id, []);
      out.get(id).push(`${f} › ${m[2].replace(/\\(.)/g, "$1").replace(/\s+·\s+/g, " - ")}`);
    }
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
  if (engine?.matches(e)) return "engine";
  if (typeof brief.verify === "object" && brief.verify?.test && !(file && jsRunner(file))) return "own";
  return file ? jsRunner(file) : null;
}

// Why --record may not take this pass: a test or a walk that can be run is run, never typed.
export async function typedPassRefused(kitDir, id, evidence) {
  const items = parseEvidence(evidence);
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const engine = await engineRunner(kitDir, brief);
  const facts = gitFacts(kitDir);
  const known = items.some((e) => e.kind === "walk" || (e.kind === "test" && howToRun(e, { engine, brief, file: evidencePath(e, kitDir, facts) })));
  if (!known) return "";
  const slug = readChecks(kitDir).get(id)?.flow?.replace(/^flow-/, "") ?? "<story>";
  return `${id}: a ${items.some((e) => e.kind === "walk") ? "walk" : "test"} is run, not typed: node ${under(kitDir)}/verify.mjs ${slug} ${id}; nothing was recorded`;
}

const under = (kitDir) => { const r = relative(process.cwd(), kitDir).split(sep).join("/"); return !r ? "." : r.startsWith("..") ? kitDir : r; };

// ---- the app a walk presses ----

async function appUp(kitDir, brief, flag) {
  const v = typeof brief.verify === "object" ? brief.verify : {};
  const app = flag || v.app;
  if (!app) return { why: "no app to press", next: "start the app", app: "http://localhost:<port>" };
  const bad = appProblem(app, v.app);
  if (bad) return { why: bad };
  if (await reachable(app)) return { app, stop() {} };
  if (!v.start) return { why: `nothing answers at ${app}`, next: "start the app" };
  const cwd = gitFacts(kitDir).top ?? dirname(kitDir);
  const p = spawn(String(v.start), { cwd, shell: true, detached: process.platform !== "win32", stdio: "ignore" });
  const stop = () => { try { process.platform === "win32" ? spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]) : process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } };
  let ended = false;
  p.on("exit", () => { ended = true; });
  p.on("error", () => { ended = true; });
  process.on("exit", stop);
  for (const until = Date.now() + 120000; Date.now() < until && !ended; ) {
    if (await reachable(app, 1000)) return { app, stop };
    await new Promise((r) => setTimeout(r, 300));
  }
  stop();
  return { why: `"${v.start}" ${ended ? "ended" : "ran for two minutes"} and nothing answers at ${app}` };
}

// ---- all of it ----

// Runs what these checks name. checks: [{ id, slug, evidence }]. Answers each check with
//   { id, slug, state: "pass" | "fail" | "not run" | "picture" | "typed", why, items, standIns, walked, shot }
async function runChecks(kitDir, checks, { app: flag, find = true } = {}) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const facts = gitFacts(kitDir);
  const engine = await engineRunner(kitDir, brief);
  const top = facts.top ?? dirname(kitDir);
  let byId = null;
  const walks = new Map();
  for (const slug of new Set(checks.map((c) => c.slug))) for (const w of readWalks(kitDir, slug)) if (w.id) walks.set(w.id, w);
  const plan = checks.map((c) => {
    const items = parseEvidence(c.evidence).filter((e) => e.kind !== "walk");
    if (find && !items.some((e) => ["test", "shot"].includes(e.kind))) {
      byId ??= testsById(top, kitDir);
      items.push(...parseEvidence((byId.get(c.id) ?? []).join(" · ")));
    }
    const tests = items.filter((e) => e.kind === "test").map((e) => { const file = evidencePath(e, kitDir, facts); return { ...e, file, given: e.file, how: howToRun(e, { engine, brief, file }) }; });
    return { ...c, items, tests, walk: walks.get(c.id) && (find || /\bwalk [0-9a-f]{6}\b/.test(c.evidence)) ? walks.get(c.id) : null };
  });
  // Every test once, however many checks name it.
  const jobs = new Map();
  for (const p of plan) for (const t of p.tests) {
    const key = `${t.how}\0${t.file}\0${t.name}`;
    if (!jobs.has(key)) jobs.set(key, { ...t, key, answer: !t.file && t.how !== "engine" ? { missing: true, why: `${t.given} does not exist` } : !t.how ? { missing: true, why: `no known runner for ${t.given}; name its command in kit.brief.md: verify: { test: "pytest {file} -k {name}" }` } : null });
    t.key = key;
  }
  const open = [...jobs.values()].filter((j) => !j.answer);
  const pressing = plan.filter((p) => p.walk && !p.walk.error);
  await Promise.all([
    ...["vitest", "jest", "node", "playwright"].map(async (r) => {
      const mine = open.filter((j) => j.how === r);
      if (mine.length) (await runJs(r, mine)).forEach((a, i) => { mine[i].answer = a; });
    }),
    pool(open.filter((j) => j.how === "own"), 2, async (j) => { j.answer = await runOwn(brief.verify.test, j, top); }),
    // One at a time: a game's engine opens the same project folder each time.
    (async () => { const say = engineTest(kitDir, engine, brief); for (const j of open.filter((x) => x.how === "engine")) j.answer = say({ ...j, file: j.given }); })(),
  ]);
  // After the tests, so they and the app don't fight over one port or one database.
  let next = "", ask = flag;
  if (pressing.length) {
    const playwright = loadPlaywright(top, kitDir);
    const up = playwright ? await appUp(kitDir, brief, flag) : { why: "Playwright is not installed: npm install --no-save playwright@1.63.0 && npx playwright install chromium", next: "install Playwright" };
    if (up.why) { next = up.next ?? ""; ask ||= up.app; for (const p of pressing) p.pressed = { missing: true, why: up.why }; }
    else {
      const state = brief.verify?.state ? [top, kitDir].map((d) => join(d, brief.verify.state)).find(existsSync) : undefined;
      try { (await runWalks(pressing.map((p) => p.walk), { app: up.app, state, playwright, shots: join(kitDir, ".shots", "walks") })).forEach((a, i) => { pressing[i].pressed = a; }); } finally { up.stop(); }
    }
  }
  const results = plan.map((p) => {
    const parts = [
      ...p.tests.map((t) => ({ what: "test", where: `${basename(t.given)} › ${one(t.name, 60)}`, standIns: t.file ? standInsOf(read(t.file)) : [], ...jobs.get(t.key).answer })),
      ...(p.walk ? [p.walk.error ? { what: "walk", missing: true, why: `line ${p.walk.line} of its brief: ${p.walk.error}` } : { what: "walk", standIns: p.walk.standIns, ...p.pressed }] : []),
    ];
    const base = { id: p.id, slug: p.slug, walk: p.walk, standIns: [...new Set(parts.flatMap((x) => x.standIns ?? []))] };
    if (!parts.length) return p.items.some((e) => e.kind === "shot") ? { ...base, state: "picture", why: "" } : { ...base, state: "not run", nothing: true, why: "names no test, walk or picture" };
    const bad = parts.find((x) => x.ok === false), off = parts.find((x) => x.missing);
    const lost = p.items.find((e) => e.kind !== "test" && e.kind !== "pr" && !evidencePath(e, kitDir, facts));
    const say = (x) => `${x.what}: ${x.why}${x.where ? ` (${x.where})` : ""}`;
    if (bad) return { ...base, state: "fail", why: say(bad), shot: bad.shot, items: p.items };
    if (off) return { ...base, state: "not run", why: say(off), items: p.items };
    if (lost) return { ...base, state: "not run", why: `evidence ${lost.file} does not exist`, items: p.items };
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
    if (["pass", "fail"].includes(r.state)) recordVerified(kitDir, r.id, { result: r.state, evidence: evidenceOf(r), by, ran: true, standIns: r.standIns });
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
  const bare = off.filter((r) => r.nothing);
  const say = fail.length ? `fix ${fail[0].id}, then ${again(fail)}`
    : bare.length ? `${bare[0].id}: write a test with (${bare[0].id}) in its title, or a line under "## Walks" in ${under(kitDir)}/stories/${slug}.brief.md, once it is built; then ${again([bare[0]])}`
    : off.length ? `${next || `see why ${off[0].id} didn't run`}, then ${again(off)}`
    : `node ${under(kitDir)}/build.mjs`;
  log(`\nNext: ${say}`);
  return fail.length || (!pass.length && off.length) || !tried ? 1 : off.length ? 2 : 0;
}

async function verifyAll(kitDir, { app, log }) {
  const { checks, proofs } = readProofs(kitDir, { level: "show" });
  const rows = [...checks.entries()].filter(([id]) => ["proven", "failed"].includes(proofs.get(id).state));
  const typed = rows.filter(([id]) => ["picture", "typed"].includes(proofs.get(id).how) && !proofs.get(id).evidence.some((e) => ["test", "walk"].includes(e.kind)));
  const run = rows.filter((r) => !typed.includes(r)).map(([id, c]) => ({ id, slug: c.flow?.replace(/^flow-/, "") ?? "", evidence: c.evidence }));
  if (!run.length) { log(`No check has a test or a walk to run again${typed.length ? `; ${some(typed.length, "picture")} can't be` : ""}.`); return typed.length || !rows.length ? 0 : 1; }
  // A walk written since has never passed here, so it is not one of the proven ones.
  const { results, next, app: at } = await runChecks(kitDir, run, { app, find: false });
  const bad = results.filter((r) => r.state === "fail"), off = results.filter((r) => r.state === "not run");
  const wide = Math.max(0, ...[...bad, ...off].map((r) => r.id.length));
  for (const r of bad) log(`${r.id.padEnd(wide)}  FAIL     ${r.slug}: ${r.why}`);
  // The same reason for many is said once.
  const why = Map.groupBy ? Map.groupBy(off, (r) => r.why) : off.reduce((m, r) => m.set(r.why, [...(m.get(r.why) ?? []), r]), new Map());
  for (const [w, rs] of why) log(`${rs.length === 1 ? rs[0].id.padEnd(wide) : some(rs.length, "check")}  not run  ${rs.length === 1 ? `${rs[0].slug}: ` : ""}${w}${rs.length === 1 ? "" : ` (${rs.slice(0, 6).map((r) => r.id).join(", ")}${rs.length > 6 ? ", …" : ""})`}`);
  const good = results.length - bad.length - off.length;
  log(`${good} of ${some(results.length, "check")} still pass${bad.length ? `, ${bad.length} ${bad.length === 1 ? "doesn't" : "don't"}` : ""}${off.length ? `, ${off.length} not run` : ""}. Nothing was recorded${typed.length ? `; ${some(typed.length, "picture")} can't be run again` : ""}`);
  const first = bad[0] ?? off[0];
  if (first) log(`\nNext: ${bad.length ? `fix ${first.id}` : next || `see why ${first.id} didn't run`}, then node ${under(kitDir)}/verify.mjs ${first.slug} ${first.id}${at ? ` --app ${at}` : ""}`);
  return bad.length || !good ? 1 : off.length ? 2 : 0;
}

const USE = "usage: node kit/verify.mjs <story> [ID ...] [--app http://localhost:3000] [--by <who>], or --all to run every proven check again";
export async function main(argv, { kitDir, log = console.log } = {}) {
  const flags = { by: "agent" }, rest = [];
  for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--(app|by|all)(?:=(.*))?$/);
    if (m?.[1] === "all") flags.all = true;
    else if (m) flags[m[1]] = m[2] ?? argv[++i] ?? "";
    else if (argv[i].startsWith("-")) { log(`ERROR unknown option ${argv[i]}\n${USE}`); return 1; }
    else rest.push(argv[i]);
  }
  if (!flags.all && !rest.length) { log(USE); return 1; }
  if (flags.all) return verifyAll(kitDir, { ...flags, log });
  return verifyStory(kitDir, rest[0].replace(/^flow-/, ""), rest.slice(1), { ...flags, log });
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(script) === realpathSync(process.argv[1]))
  main(process.argv.slice(2), { kitDir: dirname(script) }).then((code) => process.exit(code), (e) => { console.error(`ERROR ${e.stack ?? e}`); process.exit(1); });
