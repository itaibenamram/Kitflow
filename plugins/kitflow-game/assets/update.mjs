#!/usr/bin/env node
// Brings a project's copy of the Kitflow scripts to this plugin's version. Runs from the plugin, never from a kit:
//   node <plugin root>/assets/update.mjs kit            what an update would change, what's new, and what the project
//                                                       doesn't use yet; writes nothing
//   node <plugin root>/assets/update.mjs kit --apply    copies the scripts, rebuilds, and says what reads differently
//   --replace-edited   also overwrite scripts that were changed in the project
// A kit folder with no scripts yet gets its first copy the same way (kit-build step 1).
// It writes the scripts, a game's page look (kit.css) when nobody changed it, and what the kit's own build writes.
// The brief, stories, a web kit's kit.css and everything else in the project stay as they are.
// Exit code: 1 when nothing could be done, or when the build has errors after the update.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter, stylePath } from "./validate.mjs";
import { NEWS } from "./whats-new.mjs";

const assets = dirname(fileURLToPath(import.meta.url));

// The scripts a kit folder carries, so `node kit/build.mjs` runs without the plugin. The only list of them.
export const KIT_SCRIPTS = ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "decisions.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"];
// The game plugin's own, and its engine's adapter in engines/<engine>/: every .mjs but the generator and the repo
// scan, which only run from the plugin.
export const GAME_KIT_SCRIPTS = ["kit-render.mjs", "capture.mjs", "drift.mjs", "engine.mjs"];
export const engineScripts = (from, engine) => readdirSync(join(from, "engines", engine)).filter((n) => n.endsWith(".mjs") && !["gen.mjs", "scan.mjs"].includes(n)).sort();

const lf = (text) => text.replace(/\r\n/g, "\n");
// Git's own id of a file's content, shortened, with one kind of line end: releases.json lists every released copy's.
export const contentId = (text) => { const body = Buffer.from(lf(text)); return createHash("sha1").update(`blob ${body.length}\0`).update(body).digest("hex").slice(0, 10); };
const versionIn = (file) => (existsSync(file) ? readFileSync(file, "utf8").match(/KITFLOW_VERSION = "([^"]+)"/)?.[1] ?? null : null);
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split(".").map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const list = (names, max = 12) => names.slice(0, max).join(", ") + (names.length > max ? ` and ${names.length - max} more` : "");
const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// What a kit folder is, for the scripts it needs and the news it hears.
function readKit(dir) {
  const brief = frontmatter(join(dir, "kit.brief.md"));
  const has = (file) => existsSync(join(dir, file));
  const stories = has("stories") ? readdirSync(join(dir, "stories")).filter((n) => n.endsWith(".brief.md")).length : 0;
  return { brief, has, stories, game: Boolean(brief?.engine) || has("kit-render.mjs"), style: brief && existsSync(stylePath(dir, brief)), page: has("src/kit.html") ? readFileSync(join(dir, "src/kit.html"), "utf8") : "" };
}

// Every file the kit takes from the plugin: { name, body (the plugin's), now (the kit's, or null) }.
function wanted(dir, kit) {
  const files = KIT_SCRIPTS.map((n) => [n, [n]]);
  if (kit.game) {
    files.push(...GAME_KIT_SCRIPTS.map((n) => [n, [n]]), ["kit.css", ["kit.base.css", "game.css"]]);
    files.push(...engineScripts(assets, kit.brief.engine).map((n) => [`engines/${kit.brief.engine}/${n}`, [`engines/${kit.brief.engine}/${n}`]]));
  }
  return files.map(([name, from]) => ({ name, body: from.map((f) => readFileSync(join(assets, f), "utf8")).join(""), now: existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8") : null }));
}

// The kit's own build: what it prints, sorted, and each story's status as the map it writes lists it.
function build(dir) {
  const r = spawnSync(process.execPath, [join(dir, "build.mjs")], { cwd: dirname(dir), encoding: "utf8", timeout: 300000, maxBuffer: 1 << 28 });
  const lines = `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n");
  // One message each: the indented lines under an error or a warning belong to it.
  const of = (mark) => lines.flatMap((l, i) => (l.startsWith(mark) ? [[l.slice(mark.length).trim(), ...lines.slice(i + 1, i + 1 + Math.max(0, lines.slice(i + 1).findIndex((x) => !/^\s+\S/.test(x))))].join("\n")] : []));
  const errors = of("ERROR ");
  const ended = lines.some((l) => /^valid · |^\d+ error\(s\)/.test(l)); // a script that crashed never gets to its verdict
  if (r.status !== 0 && (!ended || !errors.length)) errors.push(r.error?.code === "ETIMEDOUT" ? "the build ran for five minutes and was stopped" : lines.filter((l) => l.trim()).slice(0, 12).join("\n        ") || `the build ended with code ${r.status}`);
  return { ok: r.status === 0, errors, warnings: of("warn  "), statuses: statuses(dir) };
}
function statuses(dir) {
  const map = join(dir, "map/map.md");
  if (!existsSync(map)) return null;
  return new Map([...readFileSync(map, "utf8").matchAll(/^\S+\s+(.+) \(([\w-]+)\) · ([^·\n]+?)(?: ·.*)?$/gm)].map(([, name, slug, status]) => [slug, { name, status }]));
}

// Files outside the kit that list its scripts by name (a linter's ignore list, a copy step) and miss the new ones.
function listers(dir, kept, added) {
  if (!added.length || !kept.length) return [];
  const top = git(dir, "rev-parse", "--show-toplevel");
  if (!top) return [];
  const folder = basename(dir);
  const names = (text, n) => text.includes(`${folder}/${n}`);
  const files = (git(top, "grep", "-lIF", "--untracked", "-e", `${folder}/build.mjs`, "-e", `${folder}/validate.mjs`) ?? "").split("\n").filter(Boolean);
  const inKit = `${relative(realpathSync(top), realpathSync(dir)).replaceAll("\\", "/")}/`;
  return files.filter((f) => !f.startsWith(inKit)).flatMap((file) => {
    const text = readFileSync(join(top, file), "utf8");
    const missing = added.filter((n) => !names(text, n));
    return kept.filter((n) => names(text, n)).length >= 3 && missing.length ? [{ file, missing }] : [];
  });
}
function git(cwd, ...args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout.trimEnd() : null;
}

function main(argv) {
  const unknown = argv.find((a) => a.startsWith("--") && !["--apply", "--replace-edited"].includes(a));
  if (unknown) return stop(`unknown option ${unknown}. Options: --apply, --replace-edited`);
  const dir = resolve(argv.find((a) => !a.startsWith("--")) ?? "kit");
  const shown = relative(process.cwd(), dir).replaceAll("\\", "/") || ".";
  const apply = argv.includes("--apply");
  const kit = readKit(dir);
  if (!kit.brief) return stop(`${shown}/kit.brief.md is missing, so ${shown} is no kit folder. Name the kit's folder, or make a kit first with /kit`);
  const gamePlugin = existsSync(join(assets, "game.css"));
  if (kit.game !== gamePlugin) return stop(`this is a ${kit.game ? "game's" : "web or app"} kit: run the ${kit.game ? "kitflow-game" : "kitflow"} plugin's assets/update.mjs`);
  if (kit.game && !existsSync(join(assets, "engines", String(kit.brief.engine), "engine.mjs"))) return stop(`engine: ${kit.brief.engine ?? "(missing)"} in ${shown}/kit.brief.md is no engine this plugin knows: ${readdirSync(join(assets, "engines")).join(", ")}`);

  const to = versionIn(join(assets, "storybook.mjs"));
  const first = !existsSync(join(dir, "build.mjs"));
  const from = versionIn(join(dir, "storybook.mjs"));
  if (from && newer(from, to)) return stop(`the kit is on Kitflow ${from}, newer than this plugin (${to}). Update the plugin first; nothing was changed`);

  const released = new Set(JSON.parse(readFileSync(join(assets, "releases.json"), "utf8")));
  const files = wanted(dir, kit);
  const added = files.filter((f) => f.now === null);
  const changed = files.filter((f) => f.now !== null && lf(f.now) !== lf(f.body));
  // A game's kit.css may carry the project's own rules: then it stays, and the answer says so.
  const ownCss = changed.filter((f) => f.name === "kit.css" && !released.has(contentId(f.now)));
  const edited = changed.filter((f) => f.name !== "kit.css" && !released.has(contentId(f.now)));
  const write = [...added, ...changed.filter((f) => !ownCss.includes(f))];
  const names = (of) => of.map((f) => f.name);

  if (first) {
    if (!apply) return say([`${shown} has no Kitflow scripts yet. --apply copies ${some(files.length, "file")} of Kitflow ${to}.`]);
    copy(dir, write);
    return say([`Copied Kitflow ${to}: ${some(write.length, "file")} into ${shown}/.`]);
  }

  const since = from ?? "0.0.0";
  const news = NEWS.filter((n) => newer(n.version, since) && !newer(n.version, to));
  const offers = (rows) => rows.filter((n) => n.offer?.missing(kit)).map((n) => n.offer);
  const fresh = offers(news);
  const older = offers(NEWS.filter((n) => !newer(n.version, since)));
  const offerLines = [
    ...block(`New and not used here yet (${fresh.length}). Offer them one at a time:`, fresh.map((o) => `${o.name}: ${o.why}. [${o.how}]`)),
    ...block(`Available before this update and not used here (${older.length}):`, older.map((o) => `${o.name}: ${o.why}. [${o.how}]`)),
  ];
  const ownCssLine = ownCss.length ? ["", `${shown}/kit.css has the project's own rules, so it stays as it is. The plugin's is assets/kit.base.css followed by assets/game.css.`] : [];
  const editedLines = block(`${some(edited.length, "script")} changed in this project, so ${edited.length === 1 ? "it matches" : "they match"} no Kitflow release (an edit, or a formatter):`, names(edited));

  if (!write.length) return say([`Up to date: ${shown} is on Kitflow ${to}. Nothing to copy.`, ...ownCssLine, ...offerLines]);

  const title = from === to ? `Kitflow ${to}, repaired` : `Kitflow ${from ?? "before 0.10"} to ${to}`;
  const counts = [changed.length - ownCss.length && `${some(changed.length - ownCss.length, "file")} changed`, added.length && `${added.length} new`].filter(Boolean).join(", ");
  const newsLines = block("What's new:", news.filter((n) => n.say).map((n) => `${n.version}  ${n.say}`));
  const careLines = block("May need a hand:", news.filter((n) => n.care?.when(kit)).map((n) => `${n.version}  ${n.care.text}`));
  const lists = () => block("Lists the kit's scripts by name and misses the new ones:", listers(dir, KIT_SCRIPTS.filter((n) => !names(added).includes(n)), names(added)).map((l) => `${l.file}: add ${list(l.missing, 30)}`));
  if (!apply) return say([`${title}: ${counts}. Nothing was changed; --apply does it.`, ...editedLines, ...ownCssLine, ...newsLines, ...careLines, ...lists(), ...offerLines]);
  if (edited.length && !argv.includes("--replace-edited")) return stop([`Nothing was changed: ${edited.length === 1 ? "a script here was" : "some scripts here were"} edited, and an update would lose that.`, ...editedLines, "", "Look at what was changed (git log -p). A fix Kitflow needs belongs in the plugin. Then run again with --replace-edited."].join("\n"));

  const before = build(dir);
  const undo = keep(dir, shown, write, added);
  copy(dir, write);
  const after = build(dir);
  const fresher = (now, then) => now.filter((x) => !then.includes(x));
  const errors = fresher(after.errors, before.errors);
  const warnings = fresher(after.warnings, before.warnings);
  const moved = before.statuses && after.statuses ? [...after.statuses].filter(([slug, s]) => before.statuses.has(slug) && before.statuses.get(slug).status !== s.status).map(([slug, s]) => `${s.name}: ${before.statuses.get(slug).status}, now ${s.status}`) : [];
  say([
    `${title}: ${counts}. ${after.ok ? `The build is valid, ${some(after.warnings.length, "warning")} (${before.warnings.length} before).` : `The build has ${some(after.errors.length, "error")}${before.ok ? "" : `; it had ${before.errors.length} before the update too`}.`}`,
    ...block(`Errors the update brought (${errors.length}):`, errors),
    ...block(`Errors that were there before (${after.errors.length - errors.length}):`, after.errors.filter((e) => !errors.includes(e))),
    ...block(`New warnings (${warnings.length}):`, warnings.slice(0, 20), warnings.length > 20 ? `and ${warnings.length - 20} more: node ${shown}/build.mjs` : ""),
    ...block(`Stories whose status reads differently (${moved.length}):`, moved),
    ...ownCssLine, ...lists(),
    "", `To undo: ${undo}`,
  ]);
  process.exitCode = after.ok ? 0 : 1;
}

// Before anything is overwritten: how to get it back. Git has the old scripts when they are committed as they are;
// otherwise they are kept in a folder of their own.
function keep(dir, shown, write, added) {
  const old = write.filter((f) => f.now !== null);
  const q = (path) => (/[^\w./-]/.test(path) ? `"${path}"` : path);
  const steps = [];
  if (old.length) {
    const committed = git(dir, "status", "--porcelain", "--", ...old.map((f) => f.name)) === "" && git(dir, "ls-files", "--error-unmatch", "--", ...old.map((f) => f.name)) !== null;
    if (committed) steps.push(`git restore --source=${git(dir, "rev-parse", "--short", "HEAD")} -- ${old.map((f) => q(`${shown}/${f.name}`)).join(" ")}`);
    else {
      const safe = mkdtempSync(join(tmpdir(), "kitflow-before-update-"));
      copy(safe, old.map((f) => ({ name: f.name, body: f.now })));
      steps.push(`cp -R ${q(safe)}/. ${q(shown)}/`);
    }
  }
  if (added.length) steps.push(`rm ${added.map((f) => q(`${shown}/${f.name}`)).join(" ")}`);
  return [...steps, `node ${q(`${shown}/build.mjs`)}`].join(" && ");
}
function copy(dir, files) {
  for (const f of files) { mkdirSync(dirname(join(dir, f.name)), { recursive: true }); writeFileSync(join(dir, f.name), f.body); }
}
const block = (title, lines, last = "") => (lines.length ? ["", title, ...lines.map((l) => `  - ${l}`), ...(last ? [`  ${last}`] : [])] : []);
const say = (lines) => console.log(lines.join("\n"));
function stop(message) {
  console.error(message);
  process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
