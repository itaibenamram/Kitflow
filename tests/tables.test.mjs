// Markdown tables the build reads: a backslash-escaped bar is a literal bar, and a registry row with more cells
// than its columns warns with its ID and the fix, while the storybook still shows it whole (K1.10).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyRelay } from "./relay.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { cells, readChecks, readDecisions, readEpics, registryProblems } = await import(join(root, "plugins/kitflow/assets/validate.mjs"));

function relayCopy() {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-tables-"));
  copyRelay(dir);
  for (const f of ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"]) cpSync(join(root, "plugins/kitflow/assets", f), join(dir, f));
  return dir;
}

const run = (dir) => spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });

function append(dir, file, line) {
  const p = join(dir, "stories", file);
  writeFileSync(p, `${readFileSync(p, "utf8").trimEnd()}\n${line}\n`);
}

// The page shows the check too: a row whose check no step shows is an error of its own.
function draw(dir, id) {
  const p = join(dir, "src/flow-local-api.html"), page = readFileSync(p, "utf8");
  writeFileSync(p, page.replace(/<span class="check" data-check=/, `<span class="check" data-check="${id}">${id} pipe a into b</span>$&`));
}

test("a row splits on bars, but a backslash-escaped bar is a literal bar", () => {
  assert.deepEqual(cells("| L6.9 | pipe `a \\| b` into it | done | flow-local-api |"), ["", "L6.9", "pipe `a | b` into it", "done", "flow-local-api", ""]);
  assert.deepEqual(cells("| a | b"), ["", "a", "b"]);
});

test("an escaped bar stays in the check, the decision and the epic, with no warning (K1.10)", () => {
  const dir = relayCopy();
  draw(dir, "L6.9");
  append(dir, "checks.md", "| L6.9 | pipe `a \\| b` into the key list | not started | flow-local-api |");
  append(dir, "decisions.md", "| D-8 | Keys print as prefix \\| label | 2026-11-02 | flow-local-api |");
  append(dir, "epics.md", "| 9 | Billing \\| invoices | What Relay costs |");
  assert.equal(readChecks(dir).get("L6.9").check, "pipe `a | b` into the key list");
  assert.equal(readChecks(dir).get("L6.9").status, "not started");
  assert.equal(readDecisions(dir).find((d) => d.id === "D-8").decision, "Keys print as prefix | label");
  assert.equal(readEpics(dir).get("9").title, "Billing | invoices");
  assert.deepEqual(registryProblems(dir), []);
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout);
  assert.doesNotMatch(r.stdout, /cells, expected/);
  rmSync(dir, { recursive: true });
});

test("a row with extra cells warns with its ID and the fix, and keeps its text, status and story (K1.10)", () => {
  const dir = relayCopy();
  draw(dir, "L6.9");
  append(dir, "checks.md", "| L6.9 | pipe a | b into the key list | not started | flow-local-api |");
  append(dir, "decisions.md", "| D-8 | Keys print as prefix | label | or | name | 2026-11-02 | flow-local-api |");
  assert.deepEqual(readChecks(dir).get("L6.9"), { check: "pipe a | b into the key list", status: "not started", flow: "flow-local-api", evidence: "", verified: "" });
  assert.deepEqual(readDecisions(dir).find((d) => d.id === "D-8"), { id: "D-8", decision: "Keys print as prefix | label | or | name", date: "2026-11-02", from: "flow-local-api", about: [] });
  assert.deepEqual(registryProblems(dir), [
    { file: "stories/checks.md", id: "L6.9", cells: 5, expected: 4 },
    { file: "stories/decisions.md", id: "D-8", cells: 7, expected: 4 },
  ]);
  const r = run(dir);
  assert.equal(r.status, 0, "a warning, not an error");
  assert.match(r.stdout, /warn {2}stories\/checks\.md: row L6\.9 has 5 cells, expected 4\. A "\|" in the text splits the row; write it as \\\|\./);
  assert.match(r.stdout, /warn {2}stories\/decisions\.md: row D-8 has 7 cells, expected 4\./);
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.match(html, /<div class="sb-warnbox" role="note">[\s\S]*?<b>stories\/checks\.md row L6\.9 has 5 cells, expected 4\.<\/b>/);
  assert.match(html, /<td class="txt">pipe a \| b into the key list<\/td>/);
  rmSync(dir, { recursive: true });
});

test("the markdown twin writes a bar in a table cell as \\|", () => {
  const dir = relayCopy();
  const p = join(dir, "src/flow-local-api.html");
  writeFileSync(p, readFileSync(p, "utf8").replace(/(<table class="needs">[\s\S]*?<tr><td[^>]*>)([^<]*)/, "$1a | b"));
  assert.equal(run(dir).status, 0);
  assert.match(readFileSync(join(dir, "stories/local-api.md"), "utf8"), /\| a \\\| b \|/);
  rmSync(dir, { recursive: true });
});
