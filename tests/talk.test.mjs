// Talking to an agent from Play (K20.11, K20.12): the note reaches a waiting command, the answer comes back into Play.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { WEB_KIT_FILES, webAssets } from "./plugin-paths.mjs";
import { copyRelay } from "./relay.mjs";

const { listen, readTalk } = await import(join(webAssets, "talk.mjs"));
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { /* skipped below */ }
const skip = !chromium && "playwright is not installed";

function relay(t) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-talk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyRelay(dir);
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return dir;
}
const call = (port, path, { method = "GET", headers = {}, body } = {}) => new Promise((ok, no) => {
  const r = request({ host: "127.0.0.1", port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => { let text = ""; res.on("data", (d) => { text += d; }); res.on("end", () => ok({ code: res.statusCode, text })); });
  r.on("error", no); r.end(body);
});
// Runs talk.mjs and resolves its address once it waits; `ended` is everything it printed.
function talk(t, dir, ...args) {
  const run = spawn(process.execPath, [join(dir, "talk.mjs"), ...args]);
  t.after(() => run.kill());
  let out = "";
  const ended = new Promise((ok) => run.on("close", () => ok(out)));
  const ready = new Promise((ok, no) => { run.stdout.on("data", (d) => { out += d; const at = out.match(/http:\/\/127\.0\.0\.1:(\d+)/); if (at) ok(at[0]); }); run.stderr.on("data", (d) => no(new Error(String(d)))); });
  return { ready, ended };
}

test("only a page it served can send, and only the kit's own files are shown (K20.11)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-talk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "index.html"), "home"); writeFileSync(join(dir, "flow-a.html"), "a"); writeFileSync(join(dir, "kit.brief.md"), "brief");
  mkdirSync(join(dir, ".shots")); writeFileSync(join(dir, ".shots/x.png"), "x");
  let port;
  const sent = await new Promise((ok, no) => {
    listen(dir, { port: 0, minutes: 1, ready: async (url) => {
      try {
        port = Number(new URL(url).port);
        assert.equal((await call(port, "/")).text, "home");
        for (const path of ["/../../etc/passwd", "/%2e%2e/secret.html", "/.shots/x.png", "/kit.brief.md", "/talk/none", "/talk/..%2fflow-a"]) assert.equal((await call(port, path)).code, 404, path);
        assert.equal((await call(port, "/", { headers: { host: "evil.example" } })).code, 403, "a name that was pointed at this machine");
        const body = JSON.stringify({ lines: ["Step 1: too small\n- and a line of its own"] }), json = { "content-type": "application/json" };
        const post = (headers, b = body) => call(port, "/talk/a", { method: "POST", headers, body: b });
        assert.equal((await post(json)).code, 403, "no origin");
        assert.equal((await post({ ...json, origin: "https://evil.example" })).code, 403);
        assert.equal((await post({ "content-type": "text/plain", origin: `http://127.0.0.1:${port}` })).code, 403);
        assert.equal((await post({ ...json, origin: `http://127.0.0.1:${port}` }, '{"lines":[]}')).code, 400);
        assert.deepEqual(readTalk(dir, "a"), [], "none of those left anything");
        assert.equal((await post({ ...json, origin: `http://127.0.0.1:${port}` })).code, 200);
      } catch (e) { no(e); }
    } }).then(ok, no);
  });
  assert.deepEqual(sent, { slug: "a", lines: ["Step 1: too small - and a line of its own"] });
  assert.equal(readTalk(dir, "a").length, 1);
  assert.equal(readFileSync(join(dir, ".talk/.gitignore"), "utf8"), "*\n");
  await assert.rejects(call(port, "/"), "nothing runs between two notes");
  assert.equal(await listen(dir, { port: 0, minutes: 0.001 }), null, "nobody wrote in time");
});

test("a note sent in Play ends the agent's wait, and the answer shows in Play with the changed screen (K20.11, K20.12)", { skip }, async (t) => {
  const dir = relay(t);
  const one = talk(t, dir, "hand-off");
  const url = await one.ready;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(`${url}/#flow-hand-off`);
  const f = tab.frameLocator("#sb-frame");
  await f.locator(".pl-open").click();
  await f.locator("[data-do=point]").click();
  await f.locator(".pl-stage .hcard .g").click();
  await f.locator(".pl-side textarea").fill("too small");
  await f.locator("[data-do=add]").click();
  await f.locator("[data-do=send]", { hasText: "Send to your agent" }).click();
  const heard = await one.ended;
  assert.match(heard, /From Play, on hand-off:\n- Step 1, “[^”]+”: too small/);
  assert.match(heard, /talk\.mjs hand-off --say "/, "it says what to do next");
  await f.locator(".pl-side", { hasText: "Your agent is on it" }).waitFor();
  assert.match(await f.locator(".pl-talk .me").innerText(), /too small/);
  // The agent changes the story, builds and answers.
  const src = join(dir, "src/flow-hand-off.html");
  writeFileSync(src, readFileSync(src, "utf8").replace(/Not now<\/kit-part>/, "Later on</kit-part>"));
  assert.equal(spawnSync(process.execPath, [join(dir, "build.mjs")]).status, 0);
  const two = talk(t, dir, "hand-off", "--say", "Made it bigger. <b>Look</b>");
  await two.ready;
  await f.locator(".pl-talk .agent", { hasText: "Made it bigger. <b>Look</b>" }).waitFor();
  await f.locator(".pl-stage .btn", { hasText: "Later on" }).waitFor();
  assert.equal(await f.locator(".pl").isVisible(), true, "still playing, on the same screen");
  assert.equal(await f.locator("[data-do=send]").count(), 0, "nothing new to send");
  assert.deepEqual(errors, []);
  assert.match(spawnSync(process.execPath, [join(dir, "talk.mjs"), "hand-of"], { encoding: "utf8" }).stderr, /no story "hand-of"/);
  assert.ok(existsSync(join(dir, ".talk/hand-off.json")));
});

test("as a claude.ai artifact, Send goes to Claude as a comment, and its answer in the database shows in Play (K20.11, K20.12)", { skip }, async (t) => {
  const dir = relay(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // What claude.ai gives the page: only the outer page has it, and an anchor has to be one of that page's elements.
  await tab.addInitScript(() => {
    if (window !== top) return;
    const rows = [], heard = [], sent = [];
    const tell = () => heard.forEach((f) => f({ docs: [...rows].sort((a, b) => (a.at < b.at ? -1 : 1)).map((r) => ({ data: () => r })) }));
    Object.assign(window, { sent, put: (r) => { rows.push(r); tell(); } });
    window.claude = { use: async (name) => ({
      comments: { canSendToClaude: async () => "available", anchorFor: async (el) => { if (!document.contains(el)) throw new Error("not in this page"); return { path: "x", x: 0, y: 0 }; }, sendToClaude: async (m) => { sent.push(m); return { threadId: "t1", commentId: "c" }; } },
      db: { collection: () => ({ orderBy: () => ({ onSnapshot: (f) => { heard.push(f); tell(); } }) }), doc: () => ({ set: async (r) => { rows.push(r); tell(); } }) },
    })[name] ?? null };
  });
  // Served from a name that isn't this machine's, as a page on the web is.
  await tab.route("http://storybook.test/**", (r) => { const name = new URL(r.request().url()).pathname.slice(1) || "index.html"; return existsSync(join(dir, name)) ? r.fulfill({ path: join(dir, name) }) : r.fulfill({ status: 404, body: "" }); });
  await tab.goto("http://storybook.test/index.html#flow-hand-off");
  const f = tab.frameLocator("#sb-frame");
  await f.locator(".pl-open").click();
  for (const words of ["too small", "still too small"]) {
    await f.locator("[data-do=point]").click();
    await f.locator(".pl-stage .hcard .g").click();
    await f.locator(".pl-side textarea").fill(words);
    await f.locator("[data-do=add]").click();
    await f.locator("[data-do=send]").click();
    await f.locator(".pl-talk li", { hasText: `: ${words}` }).waitFor();
  }
  const sent = await tab.evaluate(() => window.sent);
  assert.match(sent[0].text, /^From Play, on hand-off:\n- Step 1, “[^”]+”: too small\n\n\(Change the story, update this artifact, then answer in its database/);
  assert.ok(sent[0].anchor && !sent[0].threadId && sent[1].threadId === "t1", "one thread");
  await tab.evaluate(() => window.put({ from: "agent", text: "Made it bigger.", at: new Date().toISOString() }));
  await f.locator(".pl-talk .agent", { hasText: "Made it bigger." }).waitFor();
});
