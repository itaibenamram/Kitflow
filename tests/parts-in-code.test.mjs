// Kit parts linked to the component that draws them (K22): the panel, the cards and the count, a story's list, ask.mjs,
// a component that is gone, an app that isn't beside the kit, and a kit with no link. The app is made up here.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { codeHtml, codeLinks, readCode, readKit } from "../core/assets/parts.mjs";
import { ask, build, relayKit } from "./made-up-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const text = (html) => html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const put = (base, files) => { for (const [f, body] of Object.entries(files)) { mkdirSync(dirname(join(base, f)), { recursive: true }); writeFileSync(join(base, f), body); } };

// A project with its kit in kit/ and an app beside it. links: the part's class → what data-code says.
function project(links, files, prepare) {
  const base = mkdtempSync(join(tmpdir(), "kitflow-code-"));
  const made = relayKit(prepare);
  dirs.push(base, made);
  const kit = join(base, "kit");
  cpSync(made, kit, { recursive: true });
  const page = join(kit, "src/kit.html");
  let html = readFileSync(page, "utf8");
  for (const [key, code] of Object.entries(links)) {
    assert.ok(html.includes(`data-part="${key}"`), key);
    html = html.replace(`data-part="${key}"`, `data-part="${key}" data-code="${code}"`);
  }
  writeFileSync(page, html);
  put(base, files);
  return { base, kit, read: (f) => readFileSync(join(kit, f), "utf8"), build: () => build(kit), ask: (...a) => ask(kit, ...a).stdout };
}
// Only the links, for the rules about paths: one figure per link, no build.
function check(links, files, at = "kit") {
  const base = mkdtempSync(join(tmpdir(), "kitflow-code-"));
  dirs.push(base);
  put(base, files);
  mkdirSync(join(base, at), { recursive: true });
  const html = `<h2 id="parts">Parts</h2>${links.map((code, i) => `<figure data-part="p${i}" data-code="${code}"><h3>Part ${i}</h3><span class="p${i}">x</span><figcaption>A rule.</figcaption></figure>`).join("")}`;
  const seen = codeLinks(join(base, at), readKit(html));
  return { ...seen, states: [...seen.of.values()].map((l) => l.map((c) => c.state).join(",")) };
}

const APP = {
  "src/ui/button.tsx": "export function Button() {}\n",
  "src/room/message.tsx": "export const Message = () => null;\n",
  "src/ui/toast.tsx": "export function ToastList() {}\n",
};
const LINKS = { btn: "src/ui/button.tsx#Button", msg: "src/room/message.tsx#Message", toast: "src/ui/toast.tsx#Toast", wi: "src/work/work-card.tsx#WorkCard" };
let linked;
const app = () => (linked ??= (() => { const p = project(LINKS, APP); return { ...p, built: p.build() }; })());

test("K22.1 a part's card and panel name its component or say none is linked, and the top bar counts the linked parts", () => {
  const p = app();
  const page = p.read("kit.html");
  const card = (key) => { const at = page.indexOf(`data-part="${key}"`); return text(page.slice(at, page.indexOf("</figure>", at))); };
  assert.match(card("msg"), /In the code: Message src\/room\/message\.tsx/);
  assert.match(card("menu"), /In the code: none linked yet/);
  assert.match(card("toast"), /In the code: gone, no Toast in src\/ui\/toast\.tsx/);
  assert.match(card("btn"), /In the code: Button src\/ui\/button\.tsx/, "a foundation that is linked says so");
  assert.doesNotMatch(card("swatches"), /In the code/, "a color that isn't linked says nothing");
  const index = p.read("index.html");
  assert.match(index, /"linked":4/);
  assert.match(index, /linked to the code/);
  assert.match(index, /<b>In the code<\/b>/);
  assert.equal(text(codeHtml({ name: "A<b>", path: "src/a.tsx", state: "there" })), "A&lt;b> src/a.tsx", "what a figure says is text, never markup");
});

test("K22.2 a story's page and its markdown twin list the kit parts it draws, each with its component and its steps", () => {
  const p = app();
  const page = p.read("flow-hand-off.html");
  const row = page.match(/<details class="sp-row" id="kit-parts">[\s\S]*?<\/details>/)[0];
  assert.match(text(row), /^Kit parts in the code \d+ parts · 3 linked/);
  assert.match(text(row), /Message Message src\/room\/message\.tsx steps [\d, ]+ · estimate/);
  assert.match(text(row), /Icon buttons and buttons Button src\/ui\/button\.tsx steps [\d, ]+(?! · estimate)/);
  assert.ok(page.indexOf('id="kit-parts"') < page.indexOf("What this flow needs"), "first among the parts for builders");
  const twin = p.read("stories/hand-off.md");
  assert.match(twin, /## Kit parts in the code\n\nReuse the component a part names\. None linked\? Look in the code before you build one, then link it\./);
  assert.match(twin, /\| Message \(`msg`\) \| `Message` in `src\/room\/message\.tsx` \| [\d, ]+ \(estimate\) \|/);
  assert.match(twin, /\| Icon buttons and buttons \(`btn`\) \| `Button` in `src\/ui\/button\.tsx` \| [\d, ]+ \|/);
  assert.match(twin, /\| none linked \|/);
  assert.match(twin, /\| gone: `src\/work\/work-card\.tsx` isn't there \|/);
  assert.doesNotMatch(twin, /swatches/, "a color nobody linked isn't a component to look for");
});

test("K22.3 ask part prints the component and its file, that none is linked, or that it is gone", () => {
  const p = app();
  assert.match(p.ask("part", "msg"), /^Code +Message in src\/room\/message\.tsx$/m);
  assert.match(p.ask("part", "btn"), /^Code +Button in src\/ui\/button\.tsx$/m);
  assert.match(p.ask("part", "menu"), /^Code +none linked: look in the code before you build one, then add data-code to its figure$/m);
  assert.match(p.ask("part", "toast"), /^Code +gone: src\/ui\/toast\.tsx has no Toast\. Find it, then fix data-code on its figure$/m);
  assert.match(p.ask("part", "swatches"), /^Code +a foundation: link it only if the app has a component for it$/m);
  assert.deepEqual(JSON.parse(p.ask("part", "msg", "--json")).code, [{ file: "src/room/message.tsx", name: "Message", state: "there" }]);
});

test("K22.4 a file that isn't there or a name that isn't in it gives one warning per part and a line under Needs attention, and the build passes", () => {
  const p = app();
  assert.equal(p.built.status, 0, p.built.out);
  assert.match(p.built.out, /Toast \(toast\) is linked to src\/ui\/toast\.tsx, which has no Toast any more; fix data-code on its figure/);
  assert.match(p.built.out, /Work card \(wi\) is linked to src\/work\/work-card\.tsx, which isn't there; fix data-code on its figure/);
  assert.equal(p.built.out.match(/is linked to/g).length, 2);
  const page = text(p.read("kit.html"));
  assert.match(page, /Its component is gone from the code/);
  assert.match(page, /Toast no Toast in src\/ui\/toast\.tsx/);
  assert.match(page, /Work card no file src\/work\/work-card\.tsx/);
  assert.match(p.ask("attention"), /^gone +Toast +src\/ui\/toast\.tsx has no Toast: fix data-code on its figure$/m);

  // The name is a whole word, so a longer one that starts with it doesn't count.
  const css = { "styles/b.css": ".btn-primary { color: red }", "styles/ok.css": ".btn { color: red }\n" };
  assert.deepEqual(check(["styles/b.css#btn", "styles/ok.css#.btn", "styles/b.css#btn-primary"], css).states, ["gone", "there", "there"]);
  // Two components on one part, one gone: one is said, and only once.
  const two = check(["src/a.tsx#A, src/a.tsx#B"], { "src/a.tsx": "function A() {}" });
  assert.deepEqual([two.states, two.warnings.length], [["there,gone"], 1]);
  const none = check(["src/a.tsx#X, src/b.tsx, src/a.tsx#X"], { "src/a.tsx": "function A() {}" });
  assert.deepEqual(none.warnings, ["src/kit.html: Part 0 (p0) is linked to src/a.tsx, which has no X any more, and to src/b.tsx, which isn't there; fix data-code on its figure"]);
  // A link on the disk that leads nowhere, or round and round, is a file that is gone, and stops nothing.
  const odd = project({ msg: "src/gone.tsx#Message", toast: "src/loop.tsx#Toast" }, APP);
  symlinkSync("/nowhere/at/all.tsx", join(odd.base, "src/gone.tsx"));
  symlinkSync("loop.tsx", join(odd.base, "src/loop.tsx"));
  const still = odd.build();
  assert.equal(still.status, 0, still.out);
  assert.match(still.out, /linked to src\/gone\.tsx, which isn't there/);
  assert.match(still.out, /linked to src\/loop\.tsx, which isn't there/);
  assert.match(check(["Src/a.tsx#A"], { "src/a.tsx": "A" }).warnings[0], /is spelled src\/a\.tsx/);
  assert.deepEqual(check(["src/it&#39;s.tsx#A"], { "src/it's.tsx": "A" }).states, ["there"]);
  // Spelled in another case: a Mac opens it and Linux doesn't, so both say the same.
  assert.match(check(["src/toast.tsx#Toast"], { "src/Toast.tsx": "Toast" }).warnings[0], /src\/toast\.tsx, which is spelled src\/Toast\.tsx;/);
  assert.match(check(["src/ui"], { "src/ui/a.tsx": "" }).warnings[0], /is a folder/);
});

test("K22.4 a link is a path from the project's root, a name in the file is optional, and a package is listed and never checked", () => {
  const files = { ".git/HEAD": "", "apps/web/src/Toast.vue": "<template/>", "apps/web/src/[id]/+page.svelte": "Page", "packages/ui/toast.tsx": "export function Toast() {}" };
  const seen = check(["src/Toast.vue", "src/[id]/+page.svelte#Page", "../../packages/ui/toast.tsx#Toast", "package:@acme/ui#Button", "./src/Toast.vue"], files, "apps/web/kit");
  assert.deepEqual([seen.states, seen.warnings], [["there", "there", "there", "package", "there"], []]);
  for (const bad of ["/src/a.tsx#A", "https://acme.dev/a.tsx#A", "C:/src/a.tsx", "src\\a.tsx#A", "src/../../a.tsx"])
    assert.match(check([bad], {}).warnings[0], /is not a path; a link starts at the project's root/, bad);
  assert.match(check(["../../../elsewhere/a.tsx#A"], files, "apps/web/kit").warnings[0], /leaves the repository/);
  assert.deepEqual(readCode("a.tsx#A, package:@acme/ui#B"), [{ path: "a.tsx", name: "A" }, { from: "@acme/ui", path: "", name: "B" }]);
});

test("K22.5 links under a folder that isn't beside the kit are not checked, and the build prints one note per folder", () => {
  const p = project({ ...LINKS, "roster-row": "packages/ui/row.tsx#Row" }, {});
  const built = p.build();
  assert.equal(built.status, 0, built.out);
  assert.doesNotMatch(built.out, /is linked to/);
  assert.match(built.out, /note +code: 4 links under src\/ weren't checked: there is no src\/ beside the kit/);
  assert.match(built.out, /note +code: 1 link under packages\/ wasn't checked: there is no packages\/ beside the kit/);
  assert.match(p.ask("part", "toast"), /^Code +Toast in src\/ui\/toast\.tsx$/m, "what the kit says is still told");

  // One app of two is here: its links are checked, the other's aren't.
  const half = check(["web/a.tsx#Gone", "admin/b.tsx#B"], { "web/a.tsx": "A" });
  assert.deepEqual([half.states, half.warnings.length, half.notes.length], [["gone", "unchecked"], 1, 1]);
  // A file with no folder follows the others: with every folder away, so is the app.
  assert.deepEqual(check(["App.tsx#App", "src/a.tsx#A"], {}).states, ["unchecked", "unchecked"]);
  assert.deepEqual(check(["App.tsx#App"], {}).states, ["gone"]);
});

test("K22.7 a kit with no link builds the same pages as before, and a game's kit never reads one", () => {
  const p = project({}, APP);
  const built = p.build();
  assert.equal(built.status, 0, built.out);
  assert.doesNotMatch(built.out, /\bcode:|is linked to/);
  assert.doesNotMatch(text(p.read("kit.html")), /In the code/);
  assert.doesNotMatch(p.read("flow-hand-off.html"), /id="kit-parts"/);
  assert.doesNotMatch(p.read("stories/hand-off.md"), /Kit parts in the code/);
  assert.doesNotMatch(p.read("index.html"), /"linked":|"code":\[/);

  const game = '<h2 id="parts">Parts</h2><figure class="part" id="part-slot" data-code="src/gone.tsx#Gone"><h3>Slot</h3><figcaption>A rule.</figcaption></figure>';
  const shots = readKit(game);
  assert.ok(shots.parts[0].shot);
  assert.deepEqual([codeLinks(root, shots).linked, codeLinks(root, shots).warnings], [0, []]);
  for (const g of ["game-inventory", "three-inventory"])
    for (const f of readdirSync(join(root, "examples", g, "kit/stories")).filter((n) => n.endsWith(".md")))
      assert.doesNotMatch(readFileSync(join(root, "examples", g, "kit/stories", f), "utf8"), /Kit parts in the code/);
});

test("K22.1 the example kit links four parts, and each component is in its app", () => {
  const relay = join(root, "examples/relay");
  const seen = codeLinks(relay, readKit(readFileSync(join(relay, "src/kit.html"), "utf8")));
  assert.deepEqual([seen.linked, seen.warnings, seen.notes], [4, [], []]);
  assert.ok([...seen.of.values()].flat().every((c) => c.state === "there"));
  assert.ok(existsSync(join(relay, "app/room.jsx")));
});
