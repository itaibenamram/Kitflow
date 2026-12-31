#!/usr/bin/env node
// Brings a project's copy of the Kitflow scripts to this plugin's version. Runs from the plugin, never from a kit:
//   node <plugin root>/assets/update.mjs kit            what an update would change, what's new, and what the project
//                                                       doesn't use yet. Builds a temporary copy of the project both
//                                                       ways to name the errors that would be new; the project stays
//   node <plugin root>/assets/update.mjs kit --apply    copies the scripts, rebuilds, and says what reads differently
//   --replace-edited   also overwrite scripts that were changed in the project
// A kit folder with no scripts yet gets its first copy the same way (kit-build step 1).
// A project with a build of its own around Kitflow keeps Kitflow's scripts in a folder below the kit's, such as
// kit/vendor/kitflow/: then only that folder is updated, and the project's own kit/build.mjs says how it went.
// It writes the scripts, a game's page look (kit.css) when nobody changed it, and what the kit's own build writes.
// The brief, stories, a web kit's kit.css and everything else in the project stay as they are.
// Exit code: 1 when nothing could be done, or when the build has errors after the update.
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ADAPTERS } from "./adapters.mjs";
import { decisionProblems } from "./decisions.mjs";
import { frontmatter, stylePath } from "./validate.mjs";
import { NEWS } from "./whats-new.mjs";

const assets = dirname(fileURLToPath(import.meta.url));

// The scripts a kit folder carries, so `node kit/build.mjs` runs without the plugin. The only list of them.
export const KIT_SCRIPTS = ["build.mjs", "validate.mjs", "adapters.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "decisions.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "play.mjs", "talk.mjs", "ask.mjs", "walk.mjs", "verify.mjs"];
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

// Where the kit keeps Kitflow's scripts: the kit folder, or a folder below it when the ones in the kit folder are the
// project's own and carry no Kitflow version.
function scriptsHome(dir) {
  const isHome = (d) => versionIn(join(d, "storybook.mjs")) !== null && existsSync(join(d, "validate.mjs"));
  if (isHome(dir)) return dir;
  const below = (d, depth) => readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(\.|node_modules$|src$|stories$|history$|shots$)/.test(e.name)).sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => { const sub = join(d, e.name); return isHome(sub) ? [sub] : depth > 1 ? below(sub, depth - 1) : []; });
  return below(dir, 3)[0] ?? dir;
}

// Every file the kit takes from the plugin: { name, body (the plugin's), now (the kit's, or null) }.
function wanted(dir, kit, whole) {
  const files = KIT_SCRIPTS.map((n) => [n, [n]]);
  if (kit.game) {
    files.push(...GAME_KIT_SCRIPTS.map((n) => [n, [n]]), ...(whole ? [["kit.css", ["kit.base.css", "game.css"]]] : []));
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
  const told = new Set([...errors.map((e) => `ERROR ${e}`), ...of("warn  ").map((w) => `warn  ${w}`)].flatMap((x) => x.split("\n")).map((l) => l.trim()));
  if (r.status !== 0 && (!ended || !errors.length)) errors.push(r.error?.code === "ETIMEDOUT" ? "the build ran for five minutes and was stopped" : lines.filter((l) => l.trim() && !told.has(l.trim())).slice(0, 12).join("\n        ") || `the build ended with code ${r.status}`);
  // A crash (a project's own script that imports what is gone) hides what the build checks later. The decisions need
  // only the briefs and the pages, so they are checked on their own, by this release.
  return { ok: r.status === 0, ...(r.status !== 0 && !ended ? { alone: decisionsAlone(dir) } : {}), errors, warnings: of("warn  "), statuses: statuses(dir) };
}
function decisionsAlone(dir) {
  if (existsSync(join(dir, ADAPTERS))) return { why: `${ADAPTERS} may change the pages first` };
  try { return decisionProblems(dir); } catch (e) { return { why: String(e.message).split("\n")[0] }; }
}
function aloneLines(run, then) {
  if (!run.alone) return [];
  if (run.alone.why) return ["", `The build stopped before it checked the decisions, and they can't be checked on their own: ${run.alone.why}.`];
  // A build of the project's own may have printed them before it stopped.
  const left = (kind) => run.alone[kind].filter((x) => !run[kind].includes(x));
  const errors = left("errors").filter((x) => !then.errors.includes(x)), warnings = left("warnings").filter((x) => !then.warnings.includes(x));
  if (!errors.length && !warnings.length && left("errors").length + left("warnings").length < run.alone.errors.length + run.alone.warnings.length) return [];
  if (!errors.length && !warnings.length) return ["", "The build stopped before it checked the decisions. Checked on their own, they bring no new error or warning."];
  const title = `The build stopped before it checked the decisions. Checked on their own, from the briefs and pages as they are in the kit: ${some(errors.length, "error")}, ${some(warnings.length, "warning")} more once it runs:`;
  return block(title, [...errors.map((x) => `ERROR ${x}`), ...warnings.map((x) => `warn  ${x}`)]);
}
// The update tried on a copy, so the errors it would bring are known before anything changes. The copy is a clone of the
// repository with today's uncommitted files on top: the build reads its history, and files beside the kit.
function rehearse(dir, home, write) {
  const top = git(dir, "rev-parse", "--show-toplevel");
  if (!top || git(top, "rev-parse", "HEAD") === null) return { why: "the project isn't in git, or has no commit yet" };
  const temp = mkdtempSync(join(tmpdir(), "kitflow-try-"));
  try {
    const copyTop = join(temp, basename(top));
    if (git(temp, "clone", "-q", "--", realpathSync(top), copyTop) === null) return { why: "git could not copy the project" };
    const names = (...args) => (git(top, ...args, "-z") ?? "").split("\0").filter(Boolean);
    for (const f of new Set([...names("diff", "--name-only", "--no-renames", "HEAD"), ...names("ls-files", "--others", "--exclude-standard")])) {
      const there = lstatSync(join(top, f), { throwIfNoEntry: false });
      rmSync(join(copyTop, f), { recursive: true, force: true });
      if (there && !there.isDirectory()) cpSync(join(top, f), join(copyTop, f), { verbatimSymlinks: true });
    }
    const inTop = (d) => relative(realpathSync(top), realpathSync(d));
    // What a project's own reader imports; ignored by git, so not in the clone.
    for (const d of new Set([top, dirname(dir), dir])) {
      const from = join(d, "node_modules"), to = join(copyTop, inTop(d), "node_modules");
      if (existsSync(from) && !existsSync(to)) symlinkSync(from, to, "junction");
    }
    const kit = join(copyTop, inTop(dir));
    if (!existsSync(join(kit, "build.mjs"))) return { why: "git ignores the kit's scripts" };
    const before = build(kit);
    copy(join(copyTop, inTop(home)), write);
    return { before, after: build(kit) };
  } catch (e) {
    return { why: String(e.message).split("\n")[0] };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
function statuses(dir) {
  const map = join(dir, "map/map.md");
  if (!existsSync(map)) return null;
  return new Map([...readFileSync(map, "utf8").matchAll(/^\S+\s+(.+) \(([\w-]+)\) · ([^·\n]+?)(?: ·.*)?$/gm)].map(([, name, slug, status]) => [slug, { name, status }]));
}

// Files outside the kit that list its scripts by name (a linter's ignore list, a copy step) and miss the new ones.
// A page or a text that only mentions them is no list.
function listers(dir, home, kept, added) {
  if (!added.length || !kept.length) return [];
  const top = git(dir, "rev-parse", "--show-toplevel");
  if (!top) return [];
  const folder = `${basename(dir)}${home === dir ? "" : `/${relative(dir, home).replaceAll("\\", "/")}`}`;
  const listed = (text, n) => new RegExp(`(^|["'\`\\s=(/])${`${folder}/${n}`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(["'\`\\s,;:)]|$)`, "m").test(text);
  const files = (git(top, "grep", "-lIF", "--untracked", "-e", `${folder}/build.mjs`, "-e", `${folder}/validate.mjs`) ?? "").split("\n").filter(Boolean);
  const inKit = `${relative(realpathSync(top), realpathSync(dir)).replaceAll("\\", "/")}/`;
  return files.filter((f) => !f.startsWith(inKit) && !/\.(html?|md|mdx|txt|svg)$/i.test(f)).flatMap((file) => {
    const text = readFileSync(join(top, file), "utf8");
    const missing = added.filter((n) => !listed(text, n));
    return kept.filter((n) => listed(text, n)).length >= 3 && missing.length ? [{ file, missing }] : [];
  });
}
// The same message about many places is one line: how often, one of them whole, and the files.
function grouped(messages) {
  const groups = new Map();
  for (const m of messages) {
    const [, file, rest] = m.match(/^(\S+?)(?::\d+)?: ([\s\S]*)$/) ?? [null, "", m];
    const shape = rest.split("\n")[0].replace(/"[^"]*"|“[^”]*”/g, "…").replace(/[A-Z]+-?\d+(\.\d+)?|\d+/g, "n");
    if (!groups.has(shape)) groups.set(shape, []);
    groups.get(shape).push({ m, file });
  }
  return [...groups.values()].sort((a, b) => b.length - a.length).flatMap((g) => {
    if (g.length < 4) return g.map((x) => x.m);
    const files = [...new Set(g.map((x) => x.file))].filter(Boolean);
    return [`${g.length} times: ${g[0].m}${files.length > 1 ? `\n  in ${list(files, 30)}` : ""}`];
  });
}
function git(cwd, ...args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout.trimEnd() : null;
}

function main(argv) {
  const bad = argv.find((a) => a.startsWith("--") && !["--apply", "--replace-edited"].includes(a));
  if (bad) return stop(`unknown option ${bad}. Options: --apply, --replace-edited`);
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
  const home = scriptsHome(dir);
  const homeShown = home === dir ? shown : `${shown}/${relative(dir, home).replaceAll("\\", "/")}`;
  const from = versionIn(join(home, "storybook.mjs"));
  if (from && newer(from, to)) return stop(`the kit is on Kitflow ${from}, newer than this plugin (${to}). Update the plugin first; nothing was changed`);

  const released = new Set(JSON.parse(readFileSync(join(assets, "releases.json"), "utf8")));
  const files = wanted(home, kit, home === dir);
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

  // Scripts from before 0.10 carry no version. So does a storybook.mjs the project wrote itself: then nobody can tell.
  const unknown = !from && edited.some((f) => f.name === "storybook.mjs");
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

  if (!write.length) return say([`Up to date: ${homeShown} is on Kitflow ${to}. Nothing to copy.`, ...ownCssLine, ...offerLines]);

  const title = from === to ? `Kitflow ${to}, repaired` : `Kitflow ${from ?? (unknown ? "of an unknown version" : "before 0.10")} to ${to}`;
  const counts = [changed.length - ownCss.length && `${some(changed.length - ownCss.length, "file")} changed`, added.length && `${added.length} new`].filter(Boolean).join(", ");
  const newsLines = unknown ? ["", "What's new can't be told: storybook.mjs is not one Kitflow released, and names no version."] : block("What's new:", news.filter((n) => n.say).map((n) => `${n.version}  ${n.say}`));
  const careLines = block("May need a hand:", news.filter((n) => n.care?.when(kit)).map((n) => `${n.version}  ${n.care.text}`));
  const lists = () => block("Lists the kit's scripts by name and misses the new ones:", listers(dir, home, KIT_SCRIPTS.filter((n) => !names(added).includes(n)), names(added)).map((l) => `${l.file}: add ${list(l.missing, 30)}`));
  const homeLine = home === dir ? [] : ["", `Kitflow's scripts are in ${homeShown}/, so only that folder is updated. ${shown}/build.mjs is the project's own and stays.`];
  const fresher = (now, then) => [...new Set(now)].filter((x) => !then.includes(x));
  const tried = () => {
    const r = rehearse(dir, home, write);
    if (r.why) return ["", `Not tried on a copy (${r.why}), so the errors it may bring aren't known.`];
    const errors = fresher(r.after.errors, r.before.errors), warnings = fresher(r.after.warnings, r.before.warnings);
    const how = edited.length ? "Tried on a copy, with the edited scripts replaced too" : "Tried on a copy";
    const today = r.before.errors.length ? `; the build has ${some(r.before.errors.length, "error")} today` : "";
    if (!errors.length && !warnings.length) return ["", `${how}: no new errors or warnings${today}.`, ...aloneLines(r.after, r.before)];
    const short = grouped(warnings);
    return [
      "", `${how}: ${some(errors.length, "new error")}, ${some(warnings.length, "new warning")}${today}.`,
      ...block("New errors:", grouped(errors)), ...block("New warnings:", short.slice(0, 10), short.length > 10 ? `and ${short.length - 10} more` : ""),
      ...aloneLines(r.after, r.before),
    ];
  };
  if (!apply) return say([`${title}: ${counts}. Nothing was changed; ${edited.length ? "--apply stops at the edited scripts" : "--apply does it"}.`, ...homeLine, ...editedLines, ...ownCssLine, ...tried(), ...newsLines, ...careLines, ...lists(), ...offerLines]);
  if (edited.length && !argv.includes("--replace-edited")) return stop([`Nothing was changed: ${edited.length === 1 ? "a script here was" : "some scripts here were"} edited, and an update would lose that.`, ...editedLines, "", "Look at what was changed (git log -p). A fix Kitflow needs belongs in the plugin: then run again with --replace-edited.", `Are they the project's own build around Kitflow's scripts? Keep them, and don't replace them: that turns on every rule they left out. Put Kitflow's scripts in a folder of their own, such as ${shown}/vendor/kitflow/, unedited, and import them from there. This command then updates only that folder.`].join("\n"));

  const before = build(dir);
  const undo = keep(home, homeShown, write, added, `${shown}/build.mjs`);
  copy(home, write);
  const after = build(dir);
  const errors = fresher(after.errors, before.errors);
  const warnings = fresher(after.warnings, before.warnings);
  const shortWarnings = grouped(warnings);
  const moved = before.statuses && after.statuses ? [...after.statuses].filter(([slug, s]) => before.statuses.has(slug) && before.statuses.get(slug).status !== s.status).map(([slug, s]) => `${s.name}: ${before.statuses.get(slug).status}, now ${s.status}`) : [];
  say([
    `${title}: ${counts}. ${after.ok ? `The build is valid, ${some(after.warnings.length, "warning")} (${before.warnings.length} before).` : `The build has ${some(after.errors.length, "error")}${before.ok ? "" : `; it had ${before.errors.length} before the update too`}.`}`,
    ...homeLine,
    ...block(edited.length ? `Errors the replaced scripts didn't report (${errors.length}). Not all are new in Kitflow ${to}: scripts edited here may have left older rules out:` : `Errors the update brought (${errors.length}):`, grouped(errors)),
    ...aloneLines(after, before),
    ...block(`Errors that were there before (${after.errors.length - errors.length}):`, grouped(after.errors.filter((e) => !errors.includes(e)))),
    ...block(`New warnings (${warnings.length}):`, shortWarnings.slice(0, 20), shortWarnings.length > 20 ? `and ${shortWarnings.length - 20} more: node ${shown}/build.mjs` : ""),
    ...block(`Stories whose status reads differently (${moved.length}):`, moved),
    ...ownCssLine, ...lists(),
    "", `To undo: ${undo}`,
  ]);
  process.exitCode = after.ok ? 0 : 1;
}

// Before anything is overwritten: how to get it back. Git has the old scripts when they are committed as they are;
// otherwise they are kept in a folder of their own.
function keep(dir, shown, write, added, builder) {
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
  return [...steps, `node ${q(builder)}`].join(" && ");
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
