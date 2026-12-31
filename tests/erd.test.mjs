import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FLOW = "src/flow-local-api.html";

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-erd-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

function withModule(dir, html) {
  const p = join(dir, FLOW);
  writeFileSync(p, readFileSync(p, "utf8").replace(/<section class="module" id="data-model">[\s\S]*?<\/section>/, () => html));
}

const build = (dir) => spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });

const MODEL = `<section class="module" id="data-model">
    <h2 class="sec-hd">Data model</h2>
    <pre class="model">
*Room | agents talk here | 0,0
Message | text · who · when | 1,0
Agent | own token
Room -> Message : holds
Agent -> Message : writes
    </pre>
  </section>`;

test("a data model written as things and links is drawn as an SVG diagram, one box per thing and one arrow per link", () => {
  const dir = relayCopy();
  withModule(dir, MODEL);
  const run = build(dir);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  const svg = (page.match(/<svg class="erd"[\s\S]*?<\/svg>/) || [])[0];
  assert.ok(svg, "page has an .erd diagram");
  assert.doesNotMatch(page, /<pre class="model">/);
  assert.equal((svg.match(/<rect /g) || []).length, 3);
  assert.equal((svg.match(/marker-end=/g) || []).length, 2);
  assert.match(svg, /<g class="key"><rect[^>]*\/><text class="t"[^>]*>Room</);
  assert.match(svg, /aria-label="Data model: room holds message; agent writes message\."/);
  rmSync(dir, { recursive: true });
});

test("the markdown twin carries the data model as a Mermaid diagram, not indented text", () => {
  const dir = relayCopy();
  withModule(dir, MODEL);
  assert.equal(build(dir).status, 0);
  const twin = readFileSync(join(dir, "stories/local-api.md"), "utf8");
  assert.match(twin, /## Data model\n\n```mermaid\nflowchart LR\n/);
  assert.match(twin, /T0 -->\|holds\| T1/);
  rmSync(dir, { recursive: true });
});

test("a Data model section written as text fails the build", () => {
  const dir = relayCopy();
  withModule(dir, `<section class="module" id="data-model"><h2 class="sec-hd">Data model</h2><pre class="code">rooms (id PK, name)
  messages (id, room_id → rooms)</pre></section>`);
  const run = build(dir);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /Data model must be a diagram/);
  rmSync(dir, { recursive: true });
});

test("a link naming a thing that is not in the model fails the build", () => {
  const dir = relayCopy();
  withModule(dir, MODEL.replace("Agent -> Message", "Bot -> Message"));
  const run = build(dir);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /names "Bot", which is not a thing in the model/);
  rmSync(dir, { recursive: true });
});

test("two decisions with the same D- number fail validation", () => {
  const dir = relayCopy();
  const decisions = readFileSync(join(dir, "stories/decisions.md"), "utf8");
  const first = decisions.split("\n").find((l) => /^\| D-\d+ \|/.test(l));
  appendFileSync(join(dir, "stories/decisions.md"), `${first}\n`);
  const run = build(dir);
  assert.equal(run.status, 1);
  assert.match(run.stdout, new RegExp(`${first.split("|")[1].trim()} is used twice`));
  rmSync(dir, { recursive: true });
});

test("model markup quoted in kit.css is left alone; only the page's own model blocks are drawn", () => {
  const dir = relayCopy();
  appendFileSync(join(dir, "kit.css"), '\n/* data models are written in <pre class="model"> */\n');
  withModule(dir, MODEL);
  assert.equal(build(dir).status, 0);
  const page = readFileSync(join(dir, "flow-local-api.html"), "utf8");
  assert.match(page, /written in <pre class="model"> \*\//);
  assert.match(page, /<summary><b>Data model<\/b>[\s\S]*?<section class="module" id="data-model">\s*<div class="erd-wrap"><svg class="erd"/);
  rmSync(dir, { recursive: true });
});

test("a straight link that would run through another box fails the build and says what to move", () => {
  const dir = relayCopy();
  withModule(dir, MODEL.replace("Agent | own token", "Agent | own token | 2,0").replace("Agent -> Message : writes", "Agent -> Room : joins"));
  const run = build(dir);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /link "Agent -> Room" runs through "Message"; move one of them/);
  rmSync(dir, { recursive: true });
});

test("the diagram is drawn at its own size, wide enough for every name and label", () => {
  const dir = relayCopy();
  withModule(dir, MODEL.replace("text · who · when", "text, who wrote it and exactly when it was sent"));
  assert.equal(build(dir).status, 0);
  const svg = readFileSync(join(dir, "flow-local-api.html"), "utf8").match(/<svg class="erd" width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
  assert.ok(svg, "svg has width and height equal to its viewBox");
  assert.equal(svg[1], svg[3]);
  const rect = readFileSync(join(dir, "flow-local-api.html"), "utf8").match(/<rect x="\d+" y="\d+" width="(\d+)"[^>]*\/><text class="t"[^>]*>Message</);
  assert.ok(+rect[1] > 280, `Message's box widened for its long note (${rect[1]})`);
  rmSync(dir, { recursive: true });
});

test("an L-shaped link takes the bend that clears every box, and fails only when both bends are blocked", async () => {
  const { checkModel, renderModel } = await import(join(root, "plugins/kitflow/assets/erd.mjs"));
  const around = "A | one | 0,0\nB | two | 1,0\nC | three | 0,1\nD | four | 1,1\nA -> D : reaches";
  assert.match(checkModel(around).join("\n"), /link "A -> D" runs through/);
  const clear = "A | one | 0,0\nB | two | 1,1\nC | three | 0,1\nA -> B : reaches\nC -> B : sits by";
  assert.deepEqual(checkModel(clear), []);
  const path = renderModel(clear).svg.match(/<path d="(M[^"]+)"/)[1];
  const [, , , cornerY] = path.match(/M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)/);
  const c = renderModel(clear).svg.match(/<rect x="[\d.]+" y="([\d.]+)"[^>]*\/><text class="t"[^>]*>C</);
  assert.ok(+cornerY < +c[1], "the bend runs along the top row instead of down through C");
});
