// Story 19: the kit takes its colors, fonts, sizes and corners from the app's own style file. One test a check, on a
// made-up project; the theme test goes through every way an app switches between light and dark, in a real browser
// when Playwright is there, because only the browser says which of two rules wins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { put, project, read, run } from "./made-up-shop.mjs";
import { gameExample, root } from "./plugin-paths.mjs";
import { readApp } from "../core/assets/look.mjs";

let chromium = null;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  chromium = null;
}

// A project whose app has these files. links: { "--r": "app(--radius)" } go over the same lines of kit.css.
function app(t, files, { look, links = {} } = {}) {
  const dir = project();
  rmSync(join(dir, "kit/kit.html")); // built from the example, so it holds the example's values
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [f, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), body); }
  if (look !== null) setLook(dir, look ?? Object.keys(files).find((f) => f.endsWith(".css")));
  link(dir, links);
  return dir;
}
const setLook = (dir, look) => put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^look:.*\n/m, "").replace("product:", `look: ${look}\nproduct:`));
function link(dir, links) {
  let css = read(dir, "kit/kit.css");
  for (const [name, value] of Object.entries(links)) { const now = css.replace(new RegExp(`(\\n\\s*${name}: )[^;]+;`), (_, a) => `${a}${value};`); assert.notEqual(now, css, name); css = now; }
  put(dir, "kit/kit.css", css);
}
const build = (dir, ...args) => run(dir, "build.mjs", ...args);
const good = (dir) => { const r = build(dir); assert.equal(r.status, 0, r.out); return r.out; };
const bad = (dir) => { const r = build(dir); assert.equal(r.status, 1, r.out); return r.out; };
const ask = (dir, ...a) => run(dir, "ask.mjs", ...a);
// What a value of the kit is on a built page, as text.
const drawn = (dir, name, page = "kit.html") => read(dir, `kit/${page}`).match(new RegExp(`\\n\\s*${name}: ([^;]+);`))[1];

const TOKENS = `:root { color-scheme: light dark;
  --acc: light-dark(#5a57d6, #8d8aff); --r: 7px; --r-tile: 12px; --fs: 0.8125rem; --font: "Plex", sans-serif; --own: 1px; }`;

test("the kit page and ask attention show where the kit and the app differ, and it is no error (K19.1)", (t) => {
  const dir = app(t, { "src/tokens.css": TOKENS });
  const said = good(dir);
  assert.match(said, /valid/);
  const page = read(dir, "kit/kit.html");
  const card = page.slice(page.indexOf('id="kit-and-app"'), page.indexOf("</figure>", page.indexOf('id="kit-and-app"')));
  assert.match(card, /Compared with src\/tokens\.css\. 2 values differ\. Tell your agent which side is right\./);
  assert.match(card, /Card corners<\/b><code>--r<\/code>[\s\S]*?Kit<\/span>[^]*?8px[\s\S]*?App<\/span>[^]*?7px/);
  assert.match(card, /Main font<\/b><code>--font<\/code>[\s\S]*?App<\/span><span class="kit-lk-f" style="font-family:&quot;Plex&quot;, sans-serif">Plex</);
  assert.match(card, /4 other values are the same in both\. \d+ are used only by the kit, such as /, "the accent and what is set to it, 0.8125rem that is 13px, and a corner under another name");
  assert.match(page.slice(page.indexOf('id="kit-attention"')), /2 values differ from the app<\/b><i>main font, card corners</);
  const attention = ask(dir, "attention");
  assert.equal(attention.status, 0);
  assert.match(attention.out, /needs? attention: 2 values differ from the app/);
  assert.match(attention.out, /^differs +2 values differ from the app +ask the owner/m);

  // Several files, in the order the app loads them: the last one wins, and then nothing differs.
  put(dir, "src/theme.css", ':root { --r: 8px; --font: -apple-system, "Segoe UI"; }');
  setLook(dir, "[src/tokens.css, src/theme.css]");
  good(dir);
  assert.match(read(dir, "kit/kit.html"), /Compared with src\/tokens\.css and src\/theme\.css\. Nothing differs\./);
  assert.doesNotMatch(ask(dir, "attention").out, /differ/);
});

test("ask look says of every kit value where it stands, with the line that links it, and changes nothing (K19.2)", (t) => {
  const dir = app(t, { "app/look.css": `:root { --primary: oklch(from red l c h); --brand-main: #5a57d6; --r: 7px; --radius-card: 12px; --fs: 13px; --bg: #f7f7f9; --odd: #123456; }
    .dark { --brand-main: #8d8aff; --bg: #0f1014; }` });
  const before = ["kit/kit.css", "kit/kit.brief.md", "app/look.css"].map((f) => read(dir, f));
  const r = ask(dir, "look");
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^The kit and app\/look\.css: 1 value differs, \d+ can be linked, \d+ are used only by the kit/);
  assert.match(r.out, /Differ, so ask the owner which is right\n  --r   kit 8px  app 7px\n/);
  assert.match(r.out, /Same name, same value\n  --bg: app\(--bg\);\n  --fs: app\(--fs\);\n/);
  assert.match(r.out, /Same value under another name; check that it means the same\n  --acc: app\(--brand-main\); +#5a57d6 \(dark #8d8aff\)/);
  assert.match(r.out, /  --r-lg: app\(--radius-card\); +12px/);
  assert.match(r.out, /Only in the kit\n.*--h-control/);
  assert.match(r.out, /Only in the app\.[^\n]*\n[^]*--odd  #123456/);
  const j = JSON.parse(ask(dir, "look", "--json").stdout);
  const all = [...j.linked, ...j.differ, ...j.same, ...j.other].map((x) => x.name).concat(j.onlyKit).sort();
  const own = [...new Set([...read(dir, "kit/kit.css").match(/:root \{([\s\S]*?)\n\}/)[1].matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]))].sort();
  assert.deepEqual(all, own, "every value of the kit is in one of the lists");
  assert.deepEqual(["kit/kit.css", "kit/kit.brief.md", "app/look.css"].map((f) => read(dir, f)), before);
  // A value set to a linked one follows it, so there is nothing to link.
  link(dir, { "--acc": "app(--brand-main)" });
  assert.match(ask(dir, "look", "--all").out, /Linked\n[^]*  --sel: var\(--acc\);/);
  // The lines work as printed.
  link(dir, Object.fromEntries([...j.same, ...j.other].filter((x) => x.name !== "--acc").map((x) => [x.name, x.link])));
  good(dir);
  assert.match(ask(dir, "look").out, /: \d+ linked, 1 value differs, 0 can be linked/);
});

test("app(--name) is drawn with the app's value on every page, through variables and imports, and the rule the browser uses wins (K19.3)", (t) => {
  const dir = app(t, {
    "src/app.css": `@import "./colors.css"; @import "@acme/look";
      @layer base, late;
      @layer late { :root { --r: 3px; } }
      @layer base { :root { --r: 2px; --fs: 20px; } }
      :root { --r-lg: calc(var(--step) * 2 + 4px); --fs: 13px; }
      @layer late { :root { --fs: 30px; } }
      /* :root { --step: 99px; } */
      @media (min-width: 900px) { :root { --r-lg: 40px; } }
      @media print { :root { --fs: 9px; } }
      .card { --step: 50px; }`,
    "src/colors.css": ":root { --blue: #0a66c2; --primary: var(--blue); --gone: var(--not-here, #112233); }",
    "node_modules/@acme/look/package.json": '{ "name": "@acme/look", "exports": { ".": { "style": "./dist/look.css" } } }',
    "node_modules/@acme/look/dist/look.css": ":root { --step: 8px; --blue: #ff0000; }",
  }, { look: "src/app.css", links: { "--acc": "app(--primary)", "--r-lg": "app(--r-lg)", "--r": "app(--r)", "--fs": "app(--fs)", "--ink": "app(--gone)" } });
  good(dir);
  for (const page of ["kit.html", "index.html"]) {
    assert.equal(drawn(dir, "--acc", page), "#ff0000", "the package comes later than the file beside it");
    assert.equal(drawn(dir, "--r-lg", page), "20px", "sums are worked out, and a value for wide screens is not taken");
    assert.equal(drawn(dir, "--r", page), "3px", "the later layer");
    assert.equal(drawn(dir, "--fs", page), "13px", "no layer beats every layer");
    assert.equal(drawn(dir, "--ink", page), "#112233");
    assert.doesNotMatch(read(dir, `kit/${page}`), /:\s*app\(/);
  }
  assert.match(ask(dir, "look").out, /changes with the width of the screen; the kit takes the one without a width\n  --r-lg  20px/);
});

const THEMES = {
  "a class": ["L", ":root { V } .dark { W }", "dark"],
  "a class, from shadcn/ui": ["L", ":root { V } .dark:root { W }", "dark"],
  "a class with the media query beside it": ["L", ":root { V } @media (prefers-color-scheme: dark) { :root:not(.light) { W } } :root.dark { W }", "dark"],
  "a data attribute": ["L", ":root, [data-theme=light] { V } [data-theme='dark'] { W }", 'data-theme="dark"'],
  "a data attribute on body": ["L", "body { V } body[data-mode=\"dark\"] { W }", null],
  "the system setting": ["L", ":root { V } @media (prefers-color-scheme: dark) { :root { W } }", ""],
  "light-dark()": ["L", ":root { color-scheme: light dark; --a: light-dark(#ffffff, #101010); --s: 0 1px 2px light-dark(#cccccc, #000000); --b: 0 0% 100%; } .dark { --b: 0 0% 6%; }", "dark"],
  "nested rules": ["L", ":root { V &.dark { W } }", "dark"],
  "dark as the default": ["D", ":root { W } :root[data-theme=\"light\"] { V }", "dark"],
  "dark as the default, by class": ["D", ":root { W } @media (prefers-color-scheme: light) { :root { V } } .light { V }", "dark"],
};
const V = "--a: #ffffff; --s: 0 1px 2px #cccccc; --b: 0 0% 100%;", W = "--a: #101010; --s: 0 1px 2px #000000; --b: 0 0% 6%;";

test("light and dark follow the app, however it switches; colors, shadows and bare numbers work, a size or font by theme stops the build (K19.4)", async (t) => {
  for (const [how, [, css]] of Object.entries(THEMES)) {
    const { values } = readApp([{ css: css.replaceAll("V", V).replaceAll("W", W) }]);
    assert.deepEqual(values.get("--a"), { light: "#ffffff", dark: "#101010" }, how);
    assert.deepEqual(values.get("--s"), { light: "0 1px 2px #cccccc", dark: "0 1px 2px #000000" }, how);
    assert.deepEqual(values.get("--b"), { light: "0 0% 100%", dark: "0 0% 6%" }, how);
  }
  const dir = app(t, { "a.css": `:root { ${V} --deep: 0 1px 2px #cccccc; --size: 10px; --f: "One"; --all: 4px; } .dark { ${W} --deep: 0 8px 30px #000000, inset 0 1px 0 #333333; --size: 12px; --f: "Two"; }` }, {
    links: { "--bg": "app(--a)", "--panel": "hsl(app(--b))", "--sh": "app(--s)", "--r": "app(--all)" },
  });
  good(dir);
  assert.equal(drawn(dir, "--bg"), "light-dark(#ffffff, #101010)");
  assert.equal(drawn(dir, "--panel"), "light-dark(hsl(0 0% 100%), hsl(0 0% 6%))");
  assert.equal(drawn(dir, "--sh"), "0 1px 2px light-dark(#cccccc, #000000)");
  assert.equal(drawn(dir, "--r"), "4px");
  link(dir, { "--sh": "app(--deep)" });
  good(dir);
  assert.equal(drawn(dir, "--sh"), "0 1px 2px light-dark(#cccccc, transparent), 0 8px 30px light-dark(transparent, #000000), inset 0 1px 0 light-dark(transparent, #333333)");

  link(dir, { "--r": "app(--size)" });
  assert.match(bad(dir), /ERROR kit\.css: --r: --size is 10px in light and 12px in dark, and only a color or a shadow can differ by theme/);
  link(dir, { "--r": "4px", "--font": "app(--f)" });
  assert.match(bad(dir), /ERROR kit\.css: --font: --f is "One" in light and "Two" in dark/);
  link(dir, { "--font": "serif", "--panel": "app(--b)" });
  assert.match(bad(dir), /ERROR kit\.css: --panel: --b is a color as bare numbers, light 0 0% 100% and dark 0 0% 6%; write hsl\(app\(--b\)\)/);

  // One theme in the app: the kit has the same one.
  const one = app(t, { "a.css": ":root { --bg: #0b0b0f; --acc: #ff8800; --r: 4px; }" }, { links: { "--bg": "app(--bg)", "--acc": "app(--acc)" } });
  assert.match(good(one), /^look  the app has only a dark theme, so the kit is drawn in dark only$/m);
  assert.match(read(one, "kit/kit.html"), /:root \{ color-scheme: dark !important; \}/);
  link(one, { "--bg": "#ffffff", "--acc": "#5a57d6", "--r": "app(--r)" });
  assert.doesNotMatch(good(one), /only a/, "a corner says nothing about themes");
});

test("the values read are the ones a browser gives the app itself, in light and in dark (K19.4)", { skip: !chromium && "playwright is not installed" }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-themes-"));
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); rmSync(dir, { recursive: true, force: true }); });
  for (const [how, [start, css, dark]] of Object.entries(THEMES)) {
    const full = css.replaceAll("V", V).replaceAll("W", W);
    const { values } = readApp([{ css: full }]);
    for (const mode of ["light", "dark"]) {
      const say = dark === null ? "" : dark.startsWith("data-") || /\[data-theme/.test(css) ? `data-theme="${mode}"` : dark === "" ? "" : `class="${mode}"`;
      writeFileSync(join(dir, "p.html"), `<!doctype html><html ${say}><style>${full} p { color: var(--a); background: hsl(var(--b)); box-shadow: var(--s); } q { color: ${values.get("--a")[mode]}; background: hsl(${values.get("--b")[mode]}); box-shadow: ${values.get("--s")[mode]}; }</style><body ${dark === null ? `data-mode="${mode}"` : ""}><p>app</p><q>kit</q>`);
      const page = await browser.newPage({ colorScheme: mode });
      await page.goto(pathToFileURL(join(dir, "p.html")).href);
      const [a, b] = await page.evaluate(() => ["p", "q"].map((s) => { const c = getComputedStyle(document.querySelector(s)); return [c.color, c.backgroundColor, c.boxShadow]; }));
      assert.deepEqual(b, a, `${how}, ${mode} (starts ${start})`);
      await page.close();
    }
  }
});

test("the app's font files are copied into kit/fonts and used by every page; a font with no file is named in one line (K19.5)", (t) => {
  const face = (family, src) => `@font-face { font-family: ${family}; src: ${src}; font-weight: 400 700; font-display: swap; }`;
  const dir = app(t, {
    "web/src/look.css": `${face('"Plex"', 'url("/fonts/plex.woff") format("woff"), url("/fonts/plex.woff2") format("woff2")')} ${face("Mono One", "url(./mono.woff2)")} ${face("Unused", "url(./unused.woff2)")}
      :root { --font-sans: "Plex", system-ui; --font-mono: 'Mono One', monospace; --font-third: "Nowhere Sans", serif; --font-sys: system-ui, sans-serif; }`,
    "web/public/fonts/plex.woff2": "plex", "web/public/fonts/plex.woff": "old", "web/src/mono.woff2": "mono", "web/src/unused.woff2": "x",
  }, { links: { "--font": "app(--font-sans)", "--mono": "app(--font-mono)" } });
  assert.doesNotMatch(good(dir), /no font file/);
  assert.equal(read(dir, "kit/fonts/plex.woff2"), "plex");
  assert.equal(read(dir, "kit/fonts/mono.woff2"), "mono");
  assert.ok(!existsSync(join(dir, "kit/fonts/unused.woff2")) && !existsSync(join(dir, "kit/fonts/plex.woff")));
  for (const page of ["kit.html", "index.html"]) {
    assert.match(read(dir, `kit/${page}`), /@font-face \{ font-family: "Plex"; src: url\("fonts\/plex\.woff2"\); font-weight: 400 700; font-display: swap; \}/);
    assert.doesNotMatch(read(dir, `kit/${page}`), /url\((?!"fonts\/)[^)]*woff/, "nothing outside the kit's folder");
  }
  link(dir, { "--font": "app(--font-third)" });
  const said = good(dir).split("\n").filter((l) => l.includes("font file"));
  assert.equal(said.length, 1);
  assert.match(said[0], /^look  Nowhere Sans has no font file in web\/src\/look\.css/);
  assert.ok(!existsSync(join(dir, "kit/fonts/plex.woff2")), "a copy nothing uses any more goes");
  link(dir, { "--font": "app(--font-sys)" });
  assert.doesNotMatch(good(dir), /no font file/, "a font every machine has needs no file");
});

test("a change in the app's style file reaches every page with the next build, which prints before and after (K19.6)", (t) => {
  const dir = app(t, { "src/tokens.css": TOKENS }, { links: { "--acc": "app(--acc)", "--r-lg": "app(--r-tile)", "--r": "app(--r)" } });
  assert.doesNotMatch(good(dir), /changed in/, "no earlier page, nothing to compare with");
  assert.doesNotMatch(good(dir), /changed in/);
  put(dir, "src/tokens.css", TOKENS.replace("#5a57d6", "#4338ca").replace("--r-tile: 12px", "--r-tile: 1rem"));
  const said = good(dir);
  assert.match(said, /^look  2 values changed in src\/tokens\.css, and every page was drawn again\n {6}--acc    light #5a57d6, now #4338ca    dark #8d8aff, the same\n {6}--r-lg   12px, now 16px \(the app's --r-tile\)$/m);
  for (const page of ["kit.html", "index.html"]) { assert.equal(drawn(dir, "--acc", page), "light-dark(#4338ca, #8d8aff)"); assert.equal(drawn(dir, "--r-lg", page), "16px"); }
  link(dir, { "--r": "9px" });
  assert.doesNotMatch(good(dir), /changed in/, "a link the kit drops is no change of the app's");
});

test("after an edit to the app's style file, or one it imports, the hook builds the kit again (K19.6)", (t) => {
  const dir = app(t, { "src/app.css": '@import "./deep/colors.css";', "src/deep/colors.css": TOKENS, "src/other.css": ".a{}" }, { links: { "--acc": "app(--acc)" } });
  good(dir);
  const hook = (f) => spawnSync(process.execPath, [join(root, "core/hooks/rebuild.mjs")], { input: JSON.stringify({ tool_input: { file_path: join(dir, f) } }), encoding: "utf8" });
  put(dir, "src/deep/colors.css", TOKENS.replace("#5a57d6", "#4338ca"));
  assert.equal(hook("src/other.css").status, 0);
  assert.match(drawn(dir, "--acc"), /#5a57d6/, "a file the kit doesn't read");
  assert.equal(hook("src/deep/colors.css").status, 0);
  assert.match(drawn(dir, "--acc"), /#4338ca/);
  put(dir, "src/deep/colors.css", ":root { --accent: red; }");
  const r = hook("src/deep/colors.css");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--acc: the app has no --acc; closest: --accent/);
});

test("a missing file, an unknown name and a value only known while the app runs each stop the build, naming the kit's value (K19.7)", (t) => {
  const dir = app(t, { "app/globals.css": ":root { --primary: #123456; --primary-hover: #234567; --radius: 8px; } @theme inline { --font-sans: var(--font-geist-sans); --gap: --spacing(4); }" }, { links: { "--acc": "app(--primary)" } });
  good(dir);
  const before = read(dir, "kit/kit.html");
  link(dir, { "--acc": "app(--primry)", "--font": "app(--font-sans)", "--r": "app(--gap)" });
  const said = bad(dir);
  assert.match(said, /ERROR kit\.css: --acc: the app has no --primry; closest: --primary, --primary-hover/);
  assert.match(said, /ERROR kit\.css: --font: app\/globals\.css takes --font-sans from --font-geist-sans, which is only set while the app runs; write the font's name here/);
  assert.match(said, /ERROR kit\.css: --r: app\/globals\.css takes --gap from --spacing\(\), which is only worked out when the app is built; write the value here/);
  assert.match(said, /3 error\(s\)/);
  assert.equal(read(dir, "kit/kit.html"), before, "no page is drawn with an old value");
  const check = run(dir, "validate.mjs");
  assert.equal(check.status, 1);
  assert.match(check.out, /the app has no --primry/);

  setLook(dir, "app/moved.css");
  assert.match(bad(dir), /ERROR kit\.brief\.md: look: there is no app\/moved\.css in the project/);
  setLook(dir, "../elsewhere.css");
  assert.match(bad(dir), /must be a path inside the project/);
  put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^look:.*\n/m, ""));
  assert.match(bad(dir), /ERROR kit\.css: --acc: app\(--primry\) needs the app's style file; write look: <file> in kit\.brief\.md/);

  const pkg = app(t, { "a.css": '@import "tailwindcss"; :root { --r: 1px; }' }, { links: { "--r": "app(--radius-lg)" } });
  assert.match(bad(pkg), /the app has no --radius-lg; closest: --r\. It imports tailwindcss, which is not there: install the project's packages first/);
});

test("--start-look writes the kit's values to a new style file, links the kit, and every page looks the same (K19.8)", async (t) => {
  const dir = app(t, {}, { look: null });
  good(dir);
  const was = ["kit.html", "index.html"].map((p) => read(dir, `kit/${p}`));
  const values = read(dir, "kit/kit.css").match(/:root \{([\s\S]*?)\n\}/)[1].match(/^\s*--[\w-]+:/gm).length;
  const r = build(dir, "--start-look", "src/look.css");
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, new RegExp(`^Wrote src/look\\.css with ${values} values, and linked the kit to it\\. Load it in the app before its other styles\\.\\n`));
  assert.match(read(dir, "src/look.css"), /^\/\* The product's look\. The kit in kit\/ reads it from here\. \*\/\n:root \{\n  color-scheme: light dark;\n  --bg: light-dark\(#f7f7f9, #0f1014\);\n/);
  assert.match(read(dir, "kit/kit.brief.md"), /^look: src\/look\.css$/m);
  assert.match(read(dir, "kit/kit.css"), /--acc: app\(--acc\);/);
  assert.match(ask(dir, "look").out, new RegExp(`: ${values} linked, 0 values differ, 0 can be linked, 0 are used only by the kit`));
  const again = build(dir, "--start-look", "src/other.css");
  assert.equal(again.status, 1);
  assert.match(again.out, /this kit already takes its look from src\/look\.css/);

  const there = app(t, { "src/look.css": ":root { --a: red; }" }, { look: null });
  const stopped = build(there, "--start-look", "src/look.css");
  assert.equal(stopped.status, 1);
  assert.match(stopped.out, /src\/look\.css already exists/);
  assert.equal(read(there, "src/look.css"), ":root { --a: red; }");
  assert.doesNotMatch(read(there, "kit/kit.css"), /app\(--/);

  if (!chromium) return;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const shots = async (html, scheme) => {
    writeFileSync(join(dir, "kit/shot.html"), html);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
    await page.goto(pathToFileURL(join(dir, "kit/shot.html")).href);
    await page.evaluate(() => document.getElementById("kit-and-app")?.remove()); // the card is new; the rest is the same
    const out = await page.screenshot({ fullPage: true, animations: "disabled" });
    await page.close();
    return out;
  };
  const now = read(dir, "kit/kit.html");
  for (const scheme of ["light", "dark"]) assert.ok((await shots(was[0], scheme)).equals(await shots(now, scheme)), `the kit page in ${scheme}`);
});

test("a kit without look: builds as before; the build proposes the line once, and look: off, no style file and a game kit are quiet (K19.9)", (t) => {
  const note = /^note  this project keeps its look in app\/globals\.css: write "look: app\/globals\.css" in kit\.brief\.md/m;
  const bare = app(t, {}, { look: null });
  const quiet = good(bare);
  assert.doesNotMatch(quiet, /look/);
  const pages = ["kit.html", "index.html"].map((p) => read(bare, `kit/${p}`));
  assert.ok(pages[0].includes(read(bare, "kit/kit.css")), "kit.css goes into the page as it is");
  assert.doesNotMatch(pages.join(""), /kitflow-look|kit-and-app|kit-lk/);

  const dir = app(t, { "app/globals.css": ":root { --background: #fff; --foreground: #111; --radius: 8px; }", "app/page.css": ".a { color: red; }", "node_modules/x/x.css": ":root{--a:#fff;--b:#000;--c:#111}" }, { look: null });
  assert.match(good(dir), note);
  assert.deepEqual(["kit.html", "index.html"].map((p) => read(dir, `kit/${p}`)), pages, "the same pages");
  setLook(dir, "off");
  assert.doesNotMatch(good(dir), /keeps its look/);
  put(dir, "kit/kit.brief.md", read(dir, "kit/kit.brief.md").replace(/^look:.*\n/m, ""));
  put(dir, "app/second.css", ":root { --a: #fff; --b: #111; --c: 8px; }");
  assert.doesNotMatch(good(dir), /keeps its look/, "two files: nobody can say which");
  const game = spawnSync(process.execPath, ["-e", `import(${JSON.stringify(pathToFileURL(join(gameExample, "kit/look.mjs")).href)}).then((m) => console.log(JSON.stringify(m.drawLook(${JSON.stringify(join(gameExample, "kit"))}).lines)))`], { encoding: "utf8" });
  assert.equal(game.stdout.trim(), "[]", game.stderr);
});
