// The story rules from 0.3.0: a brief that matches its page, a Code hygiene section, a data model
// whenever the flow stores data, and an entry point on step 1. An approved flow written before them warns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-rules-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

function edit(dir, file, from, to) {
  const p = join(dir, file);
  const before = readFileSync(p, "utf8");
  const after = before.replace(from, to);
  assert.notEqual(after, before, `${file}: nothing matched ${from}`);
  writeFileSync(p, after);
}

function setStatus(dir, slug, status) {
  edit(dir, `src/flow-${slug}.html`, /(?:<meta name="kit:status"[^>]*>\n)?(?=<title>)/, `<meta name="kit:status" content="${status}">\n`);
  edit(dir, `stories/${slug}.brief.md`, /^status: .*$/m, `status: ${status}`);
}

function validate(dir) {
  const run = spawnSync(process.execPath, [join(dir, "validate.mjs")], { encoding: "utf8" });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}

const HYGIENE = /<section class="module" id="code-hygiene">[\s\S]*?<\/section>/;
const DATA_MODEL = /<section class="module" id="data-model">[\s\S]*?<\/section>/;

test("the Relay example passes every rule", () => {
  const dir = relayCopy();
  const { ok, out } = validate(dir);
  assert.ok(ok, out);
  assert.match(out, /valid · 0 warning/);
  rmSync(dir, { recursive: true });
});

test("the validator runs when invoked through a symlink", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  const alias = join(dir, "linked-kit");
  symlinkSync(dir, alias, "dir");
  const { ok, out } = validate(alias);
  assert.ok(ok, out);
  assert.match(out, /valid · 0 warning/);
});

test("URLs shown as prose and code pass validation and build", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  edit(dir, "src/kit.html", "</body>", `
<p title="Example: src='https://example.test/image'" data-src="https://example.test/photo">Help at https://example.test/help</p>
<pre class="code">curl https://example.test/api
&lt;img src="https://example.test/photo"&gt;
background: url(https://example.test/bg)</pre>
<!-- <img src="https://example.test/ignored"> -->
<style>/* url(https://example.test/ignored) */ .example::after { content: "url(https://example.test/text)"; }</style>
<svg xmlns="http://www.w3.org/2000/svg"></svg>
<a href="https://www.w3.org/TR/SVG2/">SVG specification</a>
</body>`);
  for (const script of ["validate.mjs", "build.mjs"]) {
    const run = spawnSync(process.execPath, [join(dir, script)], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /valid · 0 warning/);
  }
  assert.match(readFileSync(join(dir, "kit.html"), "utf8"), /curl https:\/\/example\.test\/api/);
});

test("URL attributes and CSS references to outside resources fail validation", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "src/kit.html");
  const page = readFileSync(file, "utf8");
  for (const resource of [
    '<img src="https://example.test/photo">',
    "<a HREF='http://example.test/help'>Help</a>",
    '<img srcset="data:image/svg+xml,local 1x, https://example.test/photo 2x">',
    '<img srcset="local.png, https://example.test/photo 2x">',
    '<img srcset="data:image/svg+xml,<svg/>, https://example.test/photo 2x">',
    '<form action=https://example.test/submit></form>',
    '<video poster="https://example.test/poster"></video>',
    '<style>div { background: url(https://example.test/background); }</style>',
    '<style>@import "https://example.test/style.css";</style>',
    "<style>@import 'https://example.test/style.css';</style>",
    `<div style="background: url('https://example.test/background')"></div>`,
    `<div style="content: 'a < b'; background: url(https://example.test/bg); content: 'c > d'"></div>`,
    '<svg><use xlink:href="https://example.test/icons.svg#a"/></svg>',
    '<button formaction="https://example.test/submit">Submit</button>',
    '<img/src="https://example.test/photo">',
  ]) {
    writeFileSync(file, page.replace("</body>", `${resource}\n</body>`));
    const { ok, out } = validate(dir);
    assert.equal(ok, false, resource);
    assert.match(out, /outside link found; pages must be self-contained/, resource);
  }
});

test("relative stylesheets and scripts with a src still fail validation", (t) => {
  const dir = relayCopy();
  t.after(() => rmSync(dir, { recursive: true }));
  for (const resource of ['<link rel="stylesheet" href="local.css">', '<script src="local.js"></script>']) {
    edit(dir, "src/kit.html", "</head>", `${resource}\n</head>`);
    const { ok, out } = validate(dir);
    assert.equal(ok, false);
    assert.match(out, /external stylesheet or script; use kit.css only/);
    edit(dir, "src/kit.html", `${resource}\n`, "");
  }
});

test("a brief whose version or status differs from its page fails the build", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-hand-off.html", "<title>", '<meta name="kit:version" content="1">\n<title>');
  edit(dir, "src/flow-local-api.html", "<title>", '<meta name="kit:status" content="for approval">\n<title>');
  edit(dir, "stories/hand-off.brief.md", /^version: 1$/m, "version: 2");
  edit(dir, "stories/local-api.brief.md", /^status: .*$/m, "status: approved");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR stories\/hand-off\.brief\.md: version 2 doesn't match the page \(kit:version 1\)/);
  assert.match(out, /ERROR stories\/local-api\.brief\.md: status "approved" doesn't match the page \(kit:status "for approval"\)/);
  rmSync(dir, { recursive: true });
});

test("a brief with no version fails, even on an approved flow", () => {
  const dir = relayCopy();
  setStatus(dir, "hand-off", "approved");
  edit(dir, "stories/hand-off.brief.md", /^version: 1\n/m, "");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR stories\/hand-off\.brief\.md: needs version: 1/);
  rmSync(dir, { recursive: true });
});

test("a brief must say whether the flow stores data", () => {
  const dir = relayCopy();
  edit(dir, "stories/hand-off.brief.md", /^stores_data: no\n/m, "");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR stories\/hand-off\.brief\.md: needs stores_data: yes or no/);
  rmSync(dir, { recursive: true });
});

test("a blueprint with no Code hygiene section fails", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", HYGIENE, "");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR src\/flow-local-api\.html: blueprint\/delta needs a Code hygiene section/);
  rmSync(dir, { recursive: true });
});

test("an older section title still counts as Code hygiene", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", '<section class="module" id="code-hygiene">\n    <h2 class="sec-hd">Code hygiene</h2>', '<section class="module" id="layout">\n    <h2 class="sec-hd">Files touched</h2>');
  const { ok, out } = validate(dir);
  assert.ok(ok, out);
  rmSync(dir, { recursive: true });
});

test("Code hygiene must name files, tests, and the migration when the flow stores data", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", HYGIENE, '<section class="module" id="code-hygiene"><h2 class="sec-hd">Code hygiene</h2><p>Keep it tidy.</p></section>');
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /Code hygiene names no files/);
  assert.match(out, /Code hygiene says nothing about tests/);
  assert.match(out, /Code hygiene: the flow stores data, so say what the migration is, or "no schema change"/);
  rmSync(dir, { recursive: true });
});

test("a flow that stores data needs a Data model diagram", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", DATA_MODEL, "");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR src\/flow-local-api\.html: stores or reads data but has no Data model diagram/);
  rmSync(dir, { recursive: true });
});

test("the data model's key thing must appear on a screen, in the screens' words", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", "*API key | label", "*Credential | label");
  edit(dir, "src/flow-local-api.html", "Person -> API key : makes", "Person -> Credential : makes");
  edit(dir, "src/flow-local-api.html", "API key -> Room : reads", "Credential -> Room : reads");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /data model: Credential never appears on a screen/);
  rmSync(dir, { recursive: true });
});

test("a data model with no key thing fails", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-local-api.html", "*API key | label", "API key | label");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /data model: mark the thing the screens are built on with \*/);
  rmSync(dir, { recursive: true });
});

test("step 1 must say where the person starts", () => {
  const dir = relayCopy();
  edit(dir, "src/flow-hand-off.html", / data-from="[^"]*"/, "");
  const { ok, out } = validate(dir);
  assert.equal(ok, false);
  assert.match(out, /ERROR src\/flow-hand-off\.html: step 1 needs data-from=/);
  rmSync(dir, { recursive: true });
});

test("an approved flow written before the rules only warns, until its next version", () => {
  const dir = relayCopy();
  setStatus(dir, "local-api", "approved");
  edit(dir, "src/flow-local-api.html", HYGIENE, "");
  edit(dir, "src/flow-local-api.html", / data-from="[^"]*"/, "");
  const approved = validate(dir);
  assert.ok(approved.ok, approved.out);
  assert.match(approved.out, /warn {2}src\/flow-local-api\.html: blueprint\/delta needs a Code hygiene section.*\(fix it in the next version\)/);
  assert.match(approved.out, /warn {2}src\/flow-local-api\.html: step 1 needs data-from=/);
  setStatus(dir, "local-api", "for approval");
  assert.equal(validate(dir).ok, false);
  rmSync(dir, { recursive: true });
});

test("the markdown twin says where the flow starts", () => {
  const dir = relayCopy();
  const run = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /## Screens\n\nStarts from: Settings › API keys\n/);
  rmSync(dir, { recursive: true });
});
