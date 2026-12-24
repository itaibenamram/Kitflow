// STYLE.md, the rulebook: numbered rules every story follows, each citing the comment it came from. The build
// reads it with one parser and warns when it stops being usable (a number twice, a rule with no source, a number
// dropped instead of retired, too long to read before every story).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { parseStyle, readStyle, styleProblems } from "../core/assets/validate.mjs";
import { root, webAssets, WEB_KIT_FILES } from "./plugin-paths.mjs";

const SAMPLE = `# Style

## Words

- **S1. Everyday words.** Bucket, not sleeve. *(Itai, Nov 30: "naming convention is critical")*
- **S4. A title names a real thing**: the goal, the month. A label fits every row.
  *(Itai, Dec 2, flow 13 #116: "why nov 23? be generic")*

## Layout

- **S3. Every group is an object.** One tile per section. *(Flow 36, Dec 10)*

## Retired

A retired rule keeps its number here.

- **S3, page as the canvas (to Dec 10):** no tiles. Now soft tiles.
- **S2, shekels only (to Dec 4):** replaced by S1.

## Keeping this file short

- **Update before adding.** A comment that sharpens a rule changes that rule.
`;

function relayCopy() {
  const dir = join(mkdtempSync(join(tmpdir(), "kitflow-style-")), "kit");
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of WEB_KIT_FILES) cpSync(join(webAssets, f), join(dir, f));
  return dir;
}

const validate = (dir) => {
  const run = spawnSync(process.execPath, [join(dir, "validate.mjs")], { encoding: "utf8" });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
};

test("parseStyle reads rules by group, with their sources, and keeps retired rules apart", () => {
  const s = parseStyle(SAMPLE);
  assert.deepEqual(s.rules.map((r) => [r.id, r.group]), [["S1", "Words"], ["S4", "Words"], ["S3", "Layout"]]);
  const s4 = s.rules.find((r) => r.id === "S4");
  assert.equal(s4.title, "A title names a real thing");
  assert.match(s4.text, /^the goal, the month/);
  assert.deepEqual(s4.sources, ['Itai, Dec 2, flow 13 #116: "why nov 23? be generic"']);
  assert.deepEqual(s.retired.map((r) => r.id), ["S3", "S2"]);
  assert.deepEqual(styleProblems(s), [], "a rewritten rule may share its number with its retired version");
});

test("styleProblems: a number twice, a rule with no source, a dropped number, too long", () => {
  const bad = parseStyle(`## Words\n\n- **S1. One.** text *(Itai, Dec 1)*\n- **S1. Two.** text\n- **S4. Four.** text *(Itai, Dec 2)*\n`);
  const problems = styleProblems(bad);
  assert.ok(problems.some((p) => /^S1 is used twice/.test(p)), problems.join("\n"));
  assert.ok(problems.some((p) => /^S1 cites no source/.test(p)), problems.join("\n"));
  assert.ok(problems.some((p) => /^S2 is missing/.test(p)) && problems.some((p) => /^S3 is missing/.test(p)), problems.join("\n"));
  const long = parseStyle(`## Words\n\n- **S1. One.** text *(Itai, Dec 1)*\n${"\n".repeat(160)}`);
  assert.ok(styleProblems(long).some((p) => /over 150; merge or retire/.test(p)));
});

test("every STYLE.md in this repo parses with no problems", () => {
  for (const kit of ["kit", "examples/relay", "examples/game-inventory/kit"]) {
    const s = readStyle(join(root, kit));
    assert.ok(s && s.rules.length >= 5, `${kit}: no rules read`);
    assert.deepEqual(styleProblems(s), [], kit);
  }
});

test("the build warns about a broken STYLE.md, notes a missing one, and fails a style: path that isn't there", () => {
  const dir = relayCopy();
  try {
    assert.doesNotMatch(validate(dir).out, /STYLE\.md/);
    const p = join(dir, "STYLE.md");
    writeFileSync(p, readFileSync(p, "utf8").replace(/^- \*\*S4\./m, "- **S1."));
    let r = validate(dir);
    assert.ok(r.ok, r.out);
    assert.match(r.out, /warn {2}STYLE\.md: S1 is used twice/);
    assert.match(r.out, /warn {2}STYLE\.md: S4 is missing/);

    rmSync(p);
    r = validate(dir);
    assert.ok(r.ok, r.out);
    assert.match(r.out, /style: no STYLE\.md yet/);

    const brief = join(dir, "kit.brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace(/^---\n/, "---\nstyle: ../STYLE.md\n"));
    r = validate(dir);
    assert.ok(!r.ok);
    assert.match(r.out, /ERROR kit\.brief\.md: style: \.\.\/STYLE\.md not found/);

    writeFileSync(join(dir, "..", "STYLE.md"), SAMPLE);
    r = validate(dir);
    assert.ok(r.ok, r.out);
    assert.doesNotMatch(r.out, /STYLE/);
  } finally { rmSync(join(dir, ".."), { recursive: true, force: true }); }
});

test("the style template parses, and both kit-build skills start the rulebook from it", () => {
  const t = readFileSync(join(root, "core/references/style-template.md"), "utf8");
  assert.equal(parseStyle(t).rules.length, 1);
  for (const p of ["kitflow", "kitflow-game"]) {
    assert.match(readFileSync(join(root, "plugins", p, "skills/kit-build/SKILL.md"), "utf8"), /references\/style-template\.md/);
    assert.ok(readFileSync(join(root, "plugins", p, "references/style-template.md")));
  }
});

test("readDeviations reads each item of a design review's cell: its rule, its steps and its words", async () => {
  const { readDeviations } = await import(join(root, "core/assets/validate.mjs"));
  assert.deepEqual(readDeviations("S5 step 2: two primaries show · Steps 1, 2, 4: plainer words · S6: no step · Ask about L6.1–L6.4: or not?"), [
    { rule: "S5", steps: "2", text: "two primaries show" },
    { rule: null, steps: "1, 2, 4", text: "plainer words" },
    { rule: "S6", steps: "", text: "no step" },
    { rule: null, steps: "", text: "Ask about L6.1–L6.4: or not?" },
  ]);
  assert.deepEqual(readDeviations("none"), []);
  assert.deepEqual(readDeviations(""), []);
});
