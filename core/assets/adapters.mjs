// The project's own part in Kitflow's build: kit/project.mjs, optional, written by the project and never touched by an
// update. It may export
//   page(source, { name, slug, type })   the page of src/ Kitflow reads in place of the file: for markup the project
//                                        fills in itself. Every script reads pages through it, and every rule still
//                                        holds for what it returns. The kit page (src/kit.html) is not passed.
//   check({ pages, stories, checks, decisions, tables })   → { errors, warnings }, lists of plain sentences, added to
//                                        Kitflow's own; it can't take one away. May be async.
// and for proof (verify.mjs), where a command in kit.brief.md isn't enough:
//   runTests([{ file, name }], { root })   → a list as long, { state: "pass" | "fail" | "skipped", why } for each test, or
//                                        null for one Kitflow runs itself. name is a test's name, or a check's ID
//                                        ("H11.7"): then every test in the file with that ID in its name.
//   startApp({ root })                   → { url, stop() }: brings the real app up for walks.
//   signIn(page, { app })                signs in on a Playwright page before each walk.
// Copied from the plugin, don't edit.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ADAPTERS = "project.mjs";
const HOOKS = ["page", "check", "runTests", "startApp", "signIn"];
const loaded = new Map(); // kit folder → what its project.mjs exports, and what went wrong
const none = { errors: [] };
const slugOf = (file) => file?.replace(/^flow-|\.html$/g, "") ?? null;
const say = (e) => String(e?.message ?? e).split("\n")[0];

// Read once, before the first page. Nothing awaits it while validate.mjs itself is still loading: a project.mjs may import that.
export async function loadAdapters(kitDir) {
  const file = join(resolve(kitDir), ADAPTERS);
  if (!existsSync(file)) return none;
  const own = { errors: [], sources: new Map() };
  loaded.set(resolve(kitDir), own);
  try {
    const made = await import(`${pathToFileURL(file).href}?at=${statSync(file).mtimeMs}`);
    for (const name of HOOKS) {
      if (made[name] === undefined) continue;
      if (typeof made[name] !== "function") own.errors.push(`${ADAPTERS}: ${name} must be a function`);
      else own[name] = made[name];
    }
    if (!HOOKS.some((name) => own[name]) && !own.errors.length) own.errors.push(`${ADAPTERS}: exports none of ${HOOKS.join(", ")}, so it does nothing`);
  } catch (e) { own.errors.push(`${ADAPTERS}: can't be loaded: ${say(e)}`); }
  return own;
}

function adapters(kitDir) {
  const own = loaded.get(resolve(kitDir));
  // Reading the pages without the project's part would give other answers than the build, so that stops.
  if (!own && existsSync(join(kitDir, ADAPTERS))) throw new Error(`${ADAPTERS} was not loaded: call loadAdapters(kitDir) first`);
  return own ?? none;
}
export const adapterErrors = (kitDir) => [...new Set(adapters(kitDir).errors)];

// A page of src/ as Kitflow reads it.
export function pageSource(kitDir, name) {
  const source = readFileSync(join(kitDir, "src", name), "utf8");
  const own = adapters(kitDir);
  if (!own.page || name === "kit.html") return source;
  const had = own.sources.get(name);
  if (had?.source === source) return had.page;
  let page = source;
  const type = source.match(/<meta[^>]*name="kit:type"[^>]*content="([^"]*)"/i)?.[1] ?? "";
  try {
    const made = own.page(source, { name, slug: name.replace(/^(?:flow|screen)-|\.html$/g, ""), type });
    if (typeof made === "string") page = made;
    else own.errors.push(`${ADAPTERS}: page() gave ${made instanceof Promise ? "a promise" : typeof made} for src/${name}; it must return the page as text`);
  } catch (e) { own.errors.push(`${ADAPTERS}: page() failed on src/${name}: ${say(e)}`); }
  own.sources.set(name, { source, page });
  return page;
}

// The project's own checks, over plain facts that keep their shape from release to release. index is storyIndex()'s.
export async function projectChecks(kitDir, index, pages) {
  const own = adapters(kitDir);
  if (!own.check) return { errors: [], warnings: [] };
  const facts = {
    pages: pages.map(({ name, raw }) => ({ name, html: raw })),
    stories: index.stories.map((s) => ({ slug: s.slug, title: s.title, number: s.num ?? null, status: s.status, version: Number(s.version) || null, steps: s.steps.map((x) => ({ number: x.num, title: x.title, checks: [...x.checks] })) })),
    checks: index.checks.map((c) => ({ id: c.id, check: c.check, status: c.status, story: slugOf(c.file) })),
    decisions: index.decisions.map((d) => ({ id: d.id, decision: d.decision, story: slugOf(d.file) })),
    tables: [...(index.model?.tables.values() ?? [])].map((t) => ({ name: t.name, built: Boolean(t.built), columns: t.columns.map((c) => c.name) })),
  };
  const bad = (what) => ({ errors: [`${ADAPTERS}: ${what}`], warnings: [] });
  try {
    const said = (await own.check(facts)) ?? {};
    const { errors = [], warnings = [], ...more } = said;
    if (typeof said !== "object" || Array.isArray(said) || Object.keys(more).length || ![errors, warnings].every((l) => Array.isArray(l) && l.every((m) => typeof m === "string"))) return bad("check() must return { errors: [\"…\"], warnings: [\"…\"] }");
    return { errors, warnings };
  } catch (e) { return bad(`check() failed: ${say(e)}`); }
}
