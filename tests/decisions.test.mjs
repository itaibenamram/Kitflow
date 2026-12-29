// A story held against the decisions already made (K21), in made-up kits: the Decisions page, a story's earlier
// decisions, a change that has to be asked, who still follows a replaced one, the question, and a number that means
// two things. The words come from Relay, the example product; nothing here is from a real one.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decisionProblems, meansSomethingElse, readFollowing, stillFollowing } from "../core/assets/decisions.mjs";
import { mechanicWithEarlier } from "../core/assets/story-page.mjs";
import { ask, build, relayKit } from "./made-up-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (dir, f) => readFileSync(join(dir, f), "utf8");
const edit = (dir, f, change) => writeFileSync(join(dir, f), change(read(dir, f)));
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const kits = [];
after(() => kits.forEach((d) => rmSync(d, { recursive: true, force: true })));

const HEAD = "| ID | Decision | Date | From | About |\n|---|---|---|---|---|\n";
const ROWS = [
  "| D-4 | The agent that takes over gets a summary, not the whole room | 2026-10-08 | flow-hand-over | messages, agents |",
  "| D-5 | A limit counts the whole workspace (superseded by D-8) | 2026-10-14 | flow-watch-spend | limits |",
  "| D-8 | A limit counts one room and starts again each month | 2026-10-20 | flow-watch-spend | limits, spend |",
  "| D-9 | Only a person changes a room's limit. An agent sees the limit and never sets it. | 2026-10-20 | flow-watch-spend | limits, agents |",
  "| D-12 | Only the workspace owner revokes an API key | 2026-10-18 | flow-api-keys | |",
  "| D-13 | An agent says in the room what it stopped doing, and why | 2026-10-21 | flow-review-change | agents, messages |",
];
const brief = (slug, { title = slug, status = "approved", follows = [], decided = [], open = [], story = "As a developer, I see what a room spends.", head = "" } = {}) => `---
flow: ${slug}
title: ${title}
number: ${20 + slug.length}
preset: ux
status: ${status}
version: 1
${head}---
## Story
${story}

## Screens
Starts from: Home
1. **Open it.** The room opens.

${follows.length ? `## Follows\n\n${follows.map((x) => `- ${x}`).join("\n")}\n\n` : ""}${decided.length ? `## Decided\n\n${decided.map((x) => `- ${x}`).join("\n")}\n\n` : ""}## Open

- Approve this flow, or mark changes on it.
${open.map((x) => `- ${x}`).join("\n")}
`;
const STORIES = {
  "watch-spend": { title: "Watch the spend", status: "shipped", decided: ["D-8", "D-9"] },
  "hand-over": { title: "Hand over", decided: ["D-4"], follows: ["D-9"] },
  "api-keys": { title: "API keys", decided: ["D-12: only the owner of a workspace can revoke a key"] },
  "review-change": { title: "Review a change", status: "in development", decided: ["D-13"] },
  "pause-early": { title: "Pause agents at the limit", status: "for approval", follows: ["D-8", "D-4", "changes D-9: agents may lower a limit"], open: ["Should an agent be allowed to lower a limit? That changes D-9. Proposed: yes."], story: "As a developer, I let agents slow down near a limit. The agent posts messages in the room." },
};
function kit({ rows = ROWS, stories = {}, head = HEAD } = {}) {
  const dir = relayKit((d) => {
    writeFileSync(join(d, "stories/decisions.md"), `# Decisions\n\n${head}${rows.join("\n")}\n`);
    for (const [slug, s] of Object.entries({ ...STORIES, ...stories })) if (s) writeFileSync(join(d, `stories/${slug}.brief.md`), brief(slug, s));
  });
  kits.push(dir);
  return dir;
}
const NEW = "| D-16 | Agents may lower a room's limit. Only a person raises it. | 2026-11-03 | flow-pause-early | limits, agents |";
const replaced = [...ROWS.map((r) => r.replace("never sets it. |", "never sets it. (superseded by D-16) |")), NEW];
const decRow = (dir, id) => read(dir, "index.html").match(new RegExp(`<div class="sb-dec[^>]*data-dec-id="${id}"[\\s\\S]*?</div>`))[0];
const needs = (dir) => { const html = read(dir, "index.html"); const from = html.indexOf('id="sb-needs"'); return html.slice(from, html.indexOf('id="sb-f', from)); };
const snapshot = (dir) => readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile()).sort().map((f) => `${f} ${statSync(join(dir, f)).mtimeMs}`).join("\n");

const base = kit();
const built = build(base);

test("K21.1 the Decisions page shows what a decision is about, what it replaced and who follows it or would change it", () => {
  assert.equal(built.status, 0, built.out);
  assert.match(text(decRow(base, "D-9")), /About limits, agents Followed by Hand over , Watch the spend Pause agents at the limit would change it/);
  assert.match(decRow(base, "D-9"), /<a href="#flow-hand-over">Hand over<\/a>/);
  assert.match(decRow(base, "D-8"), /Replaces <a href="#decisions-D-5">D-5<\/a>/);
  const old = decRow(base, "D-5");
  assert.match(text(old), /superseded by D-8$/, "a replaced one names only what replaced it");
  assert.doesNotMatch(old, /class="of"/);
  assert.doesNotMatch(text(decRow(base, "D-12")), /About/);
});

test("K21.1 a list without the About column reads as before", () => {
  const plain = kit({ head: "| ID | Decision | Date | From |\n|---|---|---|---|\n", rows: ROWS.map((r) => r.replace(/\|[^|]*\|$/, "|")) });
  const r = build(plain);
  assert.equal(r.status, 0, r.out);
  assert.match(text(decRow(plain, "D-9")), /Only a person changes a room's limit .*Followed by/);
  assert.doesNotMatch(text(decRow(plain, "D-9")), /About/);
});

test("K21.2 a story's page lists the earlier decisions it follows or would change, in the list's words", () => {
  const fold = read(base, "flow-pause-early.html").match(/<details class="sp-earlier"[\s\S]*?<\/details>/)[0];
  assert.match(fold, /^<details class="sp-earlier" id="earlier" open>/, "open while it waits for approval");
  const said = text(fold);
  assert.match(said, /Earlier decisions follows 2 · would change 1 D-9 Only a person changes a room's limit would change An agent sees the limit and never sets it\. From Watch the spend This story: agents may lower a limit D-8 A limit counts one room and starts again each month follows/);
  assert.match(fold, /href="flow-watch-spend\.html"/);
  const own = read(base, "flow-watch-spend.html");
  assert.doesNotMatch(own, /class="sp-earlier"/, "decisions made in the story aren't earlier ones");
  assert.match(read(base, "flow-hand-over.html"), /<details class="sp-earlier" id="earlier">/, "closed once it is approved");
});

test("K21.2 a number alone in a page's Decided list gets the list's words, there and in its markdown", () => {
  const dir = kit();
  edit(dir, "src/flow-hand-off.html", (t) => t.replace('<section id="open">', '<section id="decided"><h2 class="sec-hd">Decided</h2><ol class="decided"><li><b>D-12</b></li></ol></section>\n<section id="open">'));
  const r = build(dir);
  assert.equal(r.status, 0, r.out);
  assert.match(read(dir, "flow-hand-off.html"), /<li><b>D-12<\/b> Only the workspace owner revokes an API key<\/li>/);
  assert.match(read(dir, "stories/hand-off.md"), /^- D-12 Only the workspace owner revokes an API key$/m);
  assert.match(read(dir, "src/flow-hand-off.html"), /<li><b>D-12<\/b><\/li>/, "the source keeps the number");
});

test("K21.3 a story for approval that changes a decision needs an open question that names it", () => {
  const quiet = { ...STORIES["pause-early"], open: ["May an agent lower a limit?"] };
  const problems = (o) => decisionProblems(kit(o)).errors;
  const [error, ...rest] = problems({ stories: { "pause-early": quiet } });
  assert.match(error, /pause-early\.brief\.md: changes D-9 .*nobody is asked/);
  assert.equal(rest.length, 0);
  assert.equal(build(kit({ stories: { "pause-early": quiet } })).status, 1);
  assert.deepEqual(problems(), [], "asked");
  assert.deepEqual(problems({ rows: replaced, stories: { "pause-early": quiet } }), [], "answered: the decision made here replaced it");
  assert.deepEqual(problems({ stories: { "pause-early": { ...quiet, follows: ["D-9"] } } }), [], "a no: it follows D-9");
  assert.deepEqual(problems({ stories: { "pause-early": { ...quiet, status: "draft" } } }), [], "a draft isn't asked yet");
  const page = kit({ rows: replaced });
  build(page);
  assert.match(text(read(page, "flow-pause-early.html").match(/<details class="sp-earlier"[\s\S]*?<\/details>/)[0]), /D-9 Only a person changes a room's limit changed, now D-16/);
});

test("K21.4 approved stories that follow a replaced decision are under Needs you until they cite the new one", () => {
  const one = kit({ rows: replaced, stories: { "watch-spend": { ...STORIES["watch-spend"], follows: ["D-16: a person still sets it here"] } } });
  assert.equal(build(one).status, 0);
  assert.match(text(needs(one)), /Hand over follows D-9, which D-16 replaced: Agents may lower a room's limit/);
  assert.doesNotMatch(text(needs(one)), /Watch the spend follows/, "a story that says what the new one means has dealt with it");
  assert.match(text(read(one, "flow-hand-over.html")), /follows the old one, now D-16/);

  edit(one, "stories/hand-over.brief.md", (t) => t.replace("- D-9", "- D-16: nothing changes here"));
  build(one);
  assert.doesNotMatch(text(needs(one)), /which D-16 replaced/);

  const two = kit({ rows: replaced });
  build(two);
  assert.match(needs(two), /<details class="sb-roll"><summary class="sb-need">[\s\S]*?2 stories still follow D-9/, "several share one row");

  const waits = kit({ rows: replaced, stories: { "hand-over": { ...STORIES["hand-over"], status: "for approval" }, "watch-spend": { ...STORIES["watch-spend"], follows: ["D-16"] } } });
  build(waits);
  const rows = needs(waits).match(/<a class="sb-need"[\s\S]*?<\/a>/g).filter((r) => r.includes("Hand over"));
  assert.equal(rows.length, 1, "a story that waits says it on its own row");
  assert.match(text(rows[0]), /waits for your approval .*follows D-9, which D-16 replaced/);
});

test("K21.4 a decision replaced twice points at the last one; a circle or a lost number is a warning", () => {
  const twice = [...replaced.map((r) => r.replace("raises it. |", "raises it. (superseded by D-20) |")), "| D-20 | Nobody sets a limit by hand | 2026-11-09 | flow-api-keys | limits |"];
  assert.equal(readFollowing(kit({ rows: twice })).list.get("D-9").now, "D-20");
  const circle = kit({ rows: replaced.map((r) => r.replace("raises it. |", "raises it. (superseded by D-9) |")) });
  const found = decisionProblems(circle);
  assert.deepEqual([found.errors.length, found.warnings.length], [0, 1]);
  assert.match(found.warnings[0], /D-9 and D-16 replace each other|D-16 and D-9 replace each other/);
  assert.equal(readFollowing(circle).list.get("D-9").by, null);
  const lost = decisionProblems(kit({ rows: ROWS.map((r) => r.replace("(superseded by D-8)", "(superseded by D-80)")) }));
  assert.deepEqual([lost.errors.length, lost.warnings], [0, ["stories/decisions.md: D-5 is superseded by D-80, which isn't in the list"]]);
});

test("K21.5 ask decisions with a story: what it changes and follows, then what may touch it, and nothing is written", () => {
  const before = snapshot(base);
  const r = ask(base, "decisions", "pause-early");
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trimEnd().split("\n");
  assert.equal(lines[0], "3 decisions touch this story: it follows 2 and would change 1");
  assert.match(r.stdout, /^changes  D-9   Only a person changes a room's limit\. An agent sees the limit and never sets it\.\n +about limits, agents · from watch-spend · followed by hand-over, watch-spend · here: agents may lower a limit$/m);
  assert.match(r.stdout, /Not in the story yet, and may touch it: 1\nlook     D-13  .*\n +about agents, messages · from review-change · followed by review-change · matches agents, messages\n\nMatched by words, and a decision can touch this in other words: node .*decisions lists them all\n$/m);
  assert.doesNotMatch(r.stdout, /D-5 /, "a replaced decision isn't offered");
  const j = JSON.parse(ask(base, "decisions", "pause-early", "--json").stdout);
  assert.deepEqual(j.decisions.map((d) => [d.id, d.how]), [["D-9", "changes"], ["D-8", "follows"], ["D-4", "follows"]]);
  assert.deepEqual(j.maybe.map((d) => d.id), ["D-13"]);
  assert.match(ask(base, "decisions", "watch-spend").stdout, /made 2/);
  assert.equal(snapshot(base), before);
});

test("K21.5 ask decisions with words, a number or nothing", () => {
  const ids = (...a) => JSON.parse(ask(base, "decisions", ...a, "--json").stdout).decisions.map((d) => d.id);
  assert.deepEqual(ids("agent spending limit").slice(0, 2), ["D-9", "D-8"], "the best match first");
  assert.ok(!ids("agent spending limit").includes("D-5"));
  assert.deepEqual(ids("revoke key"), ["D-12"], "found by its own words, with nothing said about it");
  assert.deepEqual(ids("D-5"), ["D-5", "D-8"], "a replaced one with what replaced it");
  assert.equal(ids().length, 6);
  const none = ask(base, "decisions", "invoices");
  assert.equal(none.status, 0);
  assert.equal(none.stdout.trim(), 'No decision shares words with "invoices". node ask.mjs decisions lists all 6'.replace("node ask.mjs", none.stdout.match(/node \S+/)[0]));
  const slip = ask(base, "decisions", "pause-erly");
  assert.equal(slip.status, 1);
  assert.match(slip.stdout, /No story "pause-erly"\. Closest: pause-early/);
  // Two decisions share every word they have; words still find them.
  const small = kit({ rows: ROWS.slice(2, 4), stories: Object.fromEntries(Object.keys(STORIES).map((k) => [k, null])) });
  assert.deepEqual(JSON.parse(ask(small, "decisions", "limit", "--json").stdout).decisions.map((d) => d.id).sort(), ["D-8", "D-9"]);
});

test("K21.5 asked by its number, a replaced decision still names who follows it", () => {
  const dir = kit({ rows: replaced, stories: { "watch-spend": { ...STORIES["watch-spend"], follows: ["D-16"] } } });
  assert.match(ask(dir, "decisions", "D-9").stdout, /replaced by D-16 · still followed by hand-over$/m);
});

test("K21.5 a long answer stops at eight and says how many are left", () => {
  const many = Array.from({ length: 12 }, (_, i) => `| D-${30 + i} | Rule ${"abcdefghijkl"[i]} for the invoice of a ${["shop", "room", "team", "user"][i % 4]} | 2026-11-01 | flow-api-keys | invoices |`);
  const dir = kit({ rows: [...ROWS, ...many] });
  assert.match(ask(dir, "decisions", "invoices").stdout, /^12 decisions touch[\s\S]*\n4 more: add --all\nMatched by words/);
  assert.doesNotMatch(ask(dir, "decisions", "invoices", "--all").stdout, /more: add/);
});

test("K21.6 a number that means two things fails the build with both texts; approved stories get one line", () => {
  const share = { title: "Share a room", status: "for approval", decided: ["D-12: A shared room leaves out side messages between agents"] };
  const dir = kit({ stories: { "share-room": share } });
  const r = build(dir);
  assert.equal(r.status, 1);
  assert.match(r.out, /ERROR stories\/share-room\.brief\.md: D-12 means two things\n +here +“A shared room leaves out side messages between agents”\n +list +“Only the workspace owner revokes an API key” \(from api-keys\)\n +New decision\? Give it its own number, D-14,/);
  const settled = decisionProblems(kit({ stories: { "share-room": { ...share, status: "approved" }, "name-room": { title: "Name", decided: ["D-77"] } } }));
  assert.deepEqual(settled.errors, []);
  assert.deepEqual(settled.notes, [
    "note  decisions: 1 approved story uses a number for something else: share-room (D-12). Its next version must not.",
    "note  decisions: 1 approved story cites a number that isn't in the list: name-room (D-77). Its next version must not.",
  ]);
  assert.match(decisionProblems(kit({ stories: { "share-room": { ...share, decided: [], follows: ["D-77"] } } })).errors[0], /D-77 isn't in stories\/decisions\.md[\s\S]*D-77 is free/);
});

test("K21.6 rewording passes, in any script, and a note, an example or a drawn screen is never compared", () => {
  const list = "Only a person changes a room's limit. An agent sees the limit and never sets it.";
  for (const same of ["People alone may change the limit of a room", "Limits are changed by a person, never by agents", "A person sets it", "Yes", "as proposed, approved by Dana on December 23", list]) assert.equal(meansSomethingElse(same, list), false, same);
  assert.equal(meansSomethingElse("Exports leave out private messages between workers", list), true);
  assert.equal(meansSomethingElse("Approved exports leave out private messages", list), true);
  assert.equal(meansSomethingElse("רק בעל סביבת העבודה מבטל מפתח", "בעל סביבת עבודה הוא היחיד שיכול לבטל את המפתח"), false);
  assert.equal(meansSomethingElse("הודעות פרטיות אינן נכללות בייצוא החדר", "בעל סביבת עבודה הוא היחיד שיכול לבטל את המפתח"), true);
  assert.equal(meansSomethingElse("部屋の上限は人だけが変更できる", "上限を変更できるのは人だけ"), false);
  assert.equal(meansSomethingElse("書き出しには非公開の会話を含めない", "上限を変更できるのは人だけ"), true);
  assert.equal(meansSomethingElse("Только владелец отзывает ключ", list), false, "two alphabets can't be compared");
  const dir = kit({ stories: { "share-room": { title: "Share", status: "for approval", follows: ["D-12: exports never hold private messages between workers"], decided: ["`D-99` is how a number is written", "D-4, D-8 hold"], story: "As a developer, I share a room. Another product's D-53 is only an example." } } });
  assert.deepEqual(decisionProblems(dir).errors, []);
});

test("K21.6 a number another story gave out is a question when only everyday words match; a story's own number isn't", () => {
  const rows = [...ROWS, "| D-14 | A message field that changes in a room raises a notice for its team, and an owner picks which text counts | 2026-10-22 | flow-review-change | messages |"];
  const says = "D-14: Files move with their room when the order changes; their names and every field stay as they are";
  const other = decisionProblems(kit({ rows, stories: { "move-files": { title: "Move files", status: "for approval", decided: [says] } } }));
  assert.deepEqual(other.errors, []);
  assert.equal(other.warnings.length, 1, other.warnings.join("\n"));
  assert.match(other.warnings[0], /D-14 may mean two things\n +here +“Files move[^\n]*\n +list +“A message field[^\n]*\(from review-change\)\n +The same decision\? Write only the number\. A new one\? Give it its own number and a row in stories\/decisions\.md; D-15 is free\./);
  const approved = decisionProblems(kit({ rows, stories: { "move-files": { title: "Move files", status: "approved", decided: [says] } } }));
  assert.deepEqual([approved.errors, approved.warnings], [[], []]);
  const own = decisionProblems(kit({ rows: rows.map((r) => r.replace("flow-review-change | messages |", "flow-move-files | messages |")), stories: { "move-files": { title: "Move files", status: "for approval", decided: [says] } } }));
  assert.deepEqual([own.errors, own.warnings], [[], []]);
});

test("K21.6 each new decision is offered a number of its own, and only the same words share one", () => {
  const story = (decided) => ({ title: "S", status: "for approval", decided });
  const { errors } = decisionProblems(kit({ stories: {
    "a-share": story(["D-12: A shared room leaves out side messages between agents", "D-4: Exports are kept for thirty days on the server"]),
    "b-export": story(["D-12: A shared room leaves out side messages between agents."]),
    "c-print": story(["D-12: Printed pages always show the date in the corner"]),
  } }));
  const offered = Object.fromEntries(errors.map((e) => [`${e.match(/stories\/(\S+)\.brief/)[1]} ${e.match(/D-\d+/)[0]}`, e.match(/its own number, (D-\d+)/)[1]]));
  assert.equal(errors.length, 4);
  assert.equal(offered["a-share D-12"], offered["b-export D-12"]);
  assert.deepEqual([...new Set(Object.values(offered))].sort(), ["D-14", "D-15", "D-16"]);
  assert.doesNotMatch(errors.join("\n"), /May be/);
});

test("K21.6 two new decisions that read alike are offered two numbers, and a reader is asked whether they are one", () => {
  const story = (decided) => ({ title: "S", status: "for approval", decided });
  const { errors } = decisionProblems(kit({ stories: {
    "a-merge": story(["D-12: Merging a branch into main needs approval of the exact result"]),
    "b-archive": story(["D-12: Archiving a file on main needs approval of the exact result"]),
    "c-link": story(["D-12: A merge into main cannot skip approval, also when only a link changed"]),
  } }));
  assert.match(errors[0], /its own number, D-14,/);
  assert.doesNotMatch(errors[0], /May be/);
  assert.match(errors[1], /its own number, D-15, and a row in stories\/decisions\.md\.\n +May be D-14, offered to a-merge: “Merging a branch into main needs approval of the exact result”\n +One decision\? Use one number for both\.\n +The same one\?/);
  assert.match(errors[2], /D-16[\s\S]*D-14, offered to a-merge[\s\S]*D-15, offered to b-archive/, "every one that reads alike is shown, not only the closest");
  const bare = decisionProblems(kit({ stories: { "a-one": { ...story([]), follows: ["D-77"] }, "b-two": { ...story([]), follows: ["D-77"] } } })).errors;
  assert.match(bare[1], /D-14 is free\.\n +a-one cites D-77 too\. Two decisions\? Give each its own number\./);
  const apart = decisionProblems(kit({ stories: { "a-one": story(["D-77: Merging a branch into main needs approval"]), "b-two": story(["D-77: Archived files stay visible with a badge"]) } })).errors;
  assert.match(apart[0], /D-14 is free/);
  assert.match(apart[1], /D-15 is free\.$/);
});

test("K21.6 words in backticks and signs tell two new decisions apart", () => {
  const two = (a, b) => decisionProblems(kit({ stories: { "a-one": { title: "S", status: "for approval", ...a }, "b-two": { title: "S", status: "for approval", ...b } } })).errors;
  for (const [x, y] of [["Only the owner may call `delete_room` in a room", "Only the owner may call `rename_room` in a room"], ["Rooms with spend > $5 are paused overnight", "Rooms with spend < $5 are paused overnight"]]) {
    const errors = two({ decided: [`D-77: ${x}`] }, { decided: [`D-77: ${y}`] });
    assert.match(errors[0], /D-14 is free/);
    assert.match(errors[1], /D-15 is free[\s\S]*One decision\?/);
    assert.ok(errors[1].includes(x.replaceAll("`", "")), errors[1]);
  }
  assert.match(two({ decided: ["D-77: Rooms close at night"] }, { decided: ["D-77: rooms close  at night."] })[1], /D-14 is free\.$/);
  // One story follows it and the other makes it: probably one decision whose row was forgotten.
  assert.match(two({ follows: ["D-77"] }, { decided: ["D-77: Archived files stay visible with a badge"] })[1], /D-15 is free\.\n +May be D-14, offered to a-one, which gives only the number\n +One decision\?/);
});

test("K21.6 a number another story uses isn't offered, and a story keeps the new number only it uses", () => {
  const share = { title: "S", status: "for approval" };
  for (const status of ["for approval", "approved"]) {
    const { errors } = decisionProblems(kit({ stories: {
      "a-one": { ...share, decided: ["D-12: Side messages between agents are left out of a shared room"] },
      "b-two": { ...share, status, decided: ["D-14: Archived files stay visible with a badge"] },
    } }));
    assert.match(errors[0], /its own number, D-15,/, status);
    if (status === "for approval") assert.match(errors[1], /D-14 is free/);
  }
});

test("K21.3 a Follows line is read however it is written, and one that can't be is a warning", () => {
  const reads = (line) => { const c = readFollowing(kit({ stories: { "share-room": { title: "Share", status: "for approval", follows: [line] } } })).stories.get("share-room").cites.get("D-9"); return c && [c.changes, c.note]; };
  for (const line of ["changes D-9: lower it", "would change `D-9`: lower it", "changes: **D-9** lower it", "D-9 changes: lower it"]) assert.deepEqual(reads(line), [true, "lower it"], line);
  assert.deepEqual(reads("[D-9]"), [false, ""]);
  assert.deepEqual(reads("D-9: changes: none"), [false, "changes: none"]);
  assert.deepEqual(reads("D-8 / D-9"), [false, ""]);
  assert.match(decisionProblems(kit({ stories: { "share-room": { title: "Share", follows: ["lowers what D-9 set"] } } })).warnings[0], /## Follows can't read "lowers what D-9 set"/);
});

test("K21.4 an entry that says what replaced its decision has dealt with it, in the brief and on the page", () => {
  for (const says of ["D-9 Only a person changes a room's limit (superseded by D-16)", "D-9 replaced by D-16"]) {
    const dir = kit({ rows: replaced, stories: { "hand-over": { title: "Hand over", decided: [says] }, "watch-spend": { ...STORIES["watch-spend"], follows: ["D-16"] } } });
    edit(dir, "src/flow-hand-off.html", (t) => t.replace('<section id="open">', `<section id="decided"><h2 class="sec-hd">Decided</h2><ol class="decided"><li>${says}</li></ol></section>\n<section id="open">`));
    const { groups, waiting } = stillFollowing(readFollowing(dir));
    assert.deepEqual([groups, waiting.size], [[], 0], says);
  }
});

test("K21.4 a decision cited only on a story's page counts, and a bar in a row with an About column is still caught", () => {
  const dir = kit({ rows: [...replaced, "| **D-21** | Rooms are open | or closed | 2026-11-04 | flow-api-keys |"] });
  edit(dir, "src/flow-hand-off.html", (t) => t.replace('<section id="open">', '<section id="decided"><h2 class="sec-hd">Decided</h2><ol class="decided"><li><b>D-9</b></li></ol></section>\n<section id="open">'));
  const { list } = readFollowing(dir);
  assert.ok(list.get("D-9").followers.includes("hand-off"));
  assert.deepEqual([list.get("D-21").says, list.get("D-21").date, list.get("D-21").from], ["Rooms are open | or closed", "2026-11-04", "api-keys"]);
  assert.match(build(dir).out, /row \S*D-21\S* has 5 cells, expected 4/);
});

test("K21.2 a game mechanic, whose page keeps its own order, lists its earlier decisions too", () => {
  const page = mechanicWithEarlier('<div class="page"><section id="open"></section></div>', { story: { status: "for approval" }, earlier: [{ id: "D-9", headline: "Only a person changes a limit", how: "follows", from: "watch-spend", story: "Watch", note: "" }] });
  assert.match(page, /<style>\.sp-earlier[\s\S]*<details class="sp-earlier"[\s\S]*Only a person changes a limit[\s\S]*<section id="open">/);
});

test("K21.6 Kitflow's own stories and list raise nothing", () => {
  assert.deepEqual(decisionProblems(join(root, "kit")), { errors: [], warnings: [], notes: [] });
});
