#!/usr/bin/env node
// Talk about a story from inside Play. It shows the storybook on this machine and waits; when the owner presses Send in
// Play, their notes are printed for the agent and the command ends. The agent changes the story, builds, and answers
// with --say: Play shows the answer under the notes, draws the changed screens, and the wait starts again. Nothing runs
// between two notes, so waiting costs an agent nothing, and any agent that can run a command can do it.
//   node kit/talk.mjs [<story>] [--say "<answer>"] [--minutes 60] [--port 4700]
// What was said stays in kit/.talk/<story>.json, which carries its own .gitignore: what a note decided goes in the story.
// Only this machine can reach it, and only a page it served can send. Copied from the plugin, don't edit.
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const MOST = 64 * 1024; // bytes in one send
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };
const SLUG = /^[a-z0-9][a-z0-9-]*$/i;

const fileOf = (kitDir, slug) => join(kitDir, ".talk", `${slug}.json`);
export const readTalk = (kitDir, slug) => { try { return JSON.parse(readFileSync(fileOf(kitDir, slug), "utf8")); } catch { return []; } };
function addTalk(kitDir, slug, from, text) {
  mkdirSync(join(kitDir, ".talk"), { recursive: true });
  writeFileSync(join(kitDir, ".talk", ".gitignore"), "*\n");
  writeFileSync(fileOf(kitDir, slug), `${JSON.stringify([...readTalk(kitDir, slug), { from, text, at: new Date().toISOString() }], null, 1)}\n`);
}
const pageOf = (kitDir, slug) => (SLUG.test(slug) ? join(kitDir, `flow-${slug}.html`) : "");
// The same address for a kit each time, so the page that is open finds the agent again.
export const portOf = (kitDir) => 4700 + (parseInt(createHash("sha256").update(realpathSync(kitDir)).digest("hex").slice(0, 6), 16) % 1000);

function fileFor(kitDir, path) {
  const name = path === "/" ? "index.html" : path.slice(1);
  if (name.split("/").some((x) => x.startsWith(".")) || !TYPES[extname(name)]) return null;
  const full = resolve(kitDir, name);
  if (!existsSync(full) || !statSync(full).isFile()) return null;
  const from = relative(realpathSync(kitDir), realpathSync(full));
  return from.startsWith("..") || from.startsWith(sep) || /^[a-z]:/i.test(from) ? null : full;
}

// Resolves with { slug, lines } on a send, or null when nobody sent anything in time.
export function listen(kitDir, { port = portOf(kitDir), minutes = 60, ready = () => {} } = {}) {
  return new Promise((done, fail) => {
    let timer;
    const server = createServer((req, res) => {
      const answer = (code, body, type = "application/json") => { res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" }); res.end(body); };
      const mine = [`${HOST}:${server.address()?.port}`, `localhost:${server.address()?.port}`];
      // Another site open in the same browser must not read the storybook or put words in front of the agent.
      if (!mine.includes(req.headers.host)) return answer(403, "{}");
      let path;
      try { path = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname); } catch { return answer(400, "{}"); }
      const slug = path.match(/^\/talk\/([^/]+)$/)?.[1];
      if (slug === undefined) {
        const file = req.method === "GET" && fileFor(kitDir, path);
        return file ? answer(200, readFileSync(file), TYPES[extname(file)]) : answer(404, "not here", "text/plain");
      }
      const page = pageOf(kitDir, slug);
      if (!page || !existsSync(page)) return answer(404, "{}");
      if (req.method === "GET") return answer(200, JSON.stringify({ built: statSync(page).mtimeMs, talk: readTalk(kitDir, slug) }));
      if (req.method !== "POST" || !mine.some((m) => req.headers.origin === `http://${m}`) || !/^application\/json\b/.test(req.headers["content-type"] ?? "")) return answer(403, "{}");
      const got = [];
      let size = 0;
      req.on("data", (d) => { size += d.length; if (size <= MOST) got.push(d); });
      req.on("end", () => {
        let lines;
        try { lines = JSON.parse(Buffer.concat(got).toString("utf8")).lines; } catch { /* below */ }
        lines = Array.isArray(lines) ? lines.filter((x) => typeof x === "string").map((x) => x.replace(/\p{Cc}+/gu, " ").trim()).filter(Boolean) : [];
        if (size > MOST || !lines.length) return answer(400, "{}");
        addTalk(kitDir, slug, "owner", lines.join("\n"));
        res.on("finish", () => end({ slug, lines }));
        answer(200, JSON.stringify({ talk: readTalk(kitDir, slug) }));
      });
    });
    const end = (value) => { clearTimeout(timer); server.close(() => done(value)); server.closeAllConnections?.(); };
    server.on("error", fail);
    server.listen(port, HOST, () => { timer = setTimeout(() => end(null), minutes * 60000); ready(`http://${HOST}:${server.address().port}`); });
  });
}

async function main() {
  const kitDir = dirname(fileURLToPath(import.meta.url));
  const at = relative(process.cwd(), kitDir) || ".";
  const stop = (m) => { console.error(m); process.exit(1); };
  const args = process.argv.slice(2);
  const take = (name) => { const k = args.indexOf(name); return k < 0 ? undefined : args.splice(k, 2)[1] ?? stop(`${name} needs a value`); };
  const said = take("--say"), minutes = Number(take("--minutes") ?? 60), port = Number(take("--port") ?? portOf(kitDir));
  const [story = "", extra] = args;
  if (extra || story.startsWith("-") || !(minutes > 0) || !Number.isInteger(port)) stop('usage: node kit/talk.mjs [<story>] [--say "<answer>"] [--minutes 60] [--port 4700]');
  const slug = story.replace(/^flow-/, "");
  if (slug && !existsSync(pageOf(kitDir, slug) || "-")) stop(`no story "${slug}" here; node ${join(at, "build.mjs")} makes its page first`);
  if (said !== undefined && !slug) stop('say which story the answer is for: node kit/talk.mjs <story> --say "…"');
  if (said) addTalk(kitDir, slug, "agent", said);
  let sent;
  try {
    sent = await listen(kitDir, { port, minutes, ready: (url) => console.log(`${said ? "Answered in Play. " : ""}Waiting for a note, up to ${minutes} minutes. The owner opens ${url}/${slug ? `#flow-${slug}` : ""} and presses Play.`) });
  } catch (e) {
    stop(e.code === "EADDRINUSE" ? `port ${port} is in use: another talk.mjs is waiting for this kit's notes, or --port <another>` : e.message);
  }
  if (!sent) return console.log("No note yet. Run it again to keep waiting.");
  console.log(`\nFrom Play, on ${sent.slug}:\n${sent.lines.map((l) => `- ${l}`).join("\n")}\n\nChange the story as kitflow:story-revise says, build it, then answer and wait for the next note:\nnode ${join(at, "talk.mjs")} ${sent.slug} --say "<what changed, in a sentence or two>"`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
