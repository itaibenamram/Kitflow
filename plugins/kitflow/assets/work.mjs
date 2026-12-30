// What is left to do, for an agent: `next` says it for every story, or check by check for one. Where a story stands and
// which checks are left come from storyState() by way of storyIndex(), as on the pages; this file only puts them in
// words. It reads the kit's own files, never the app's code or a tracker. What a story needs is its own page,
// stories/<slug>.md, which the build writes.
// Copied from the plugin, don't edit.
import { closest } from "./search.mjs";
import { SETTLED } from "./validate.mjs";
import { readWalks } from "./walk.mjs";

const WIDTH = 116;
const KINDS = ["fix", "prove", "build"];
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const under = (at, path) => (at === "." ? path : `${at}/${path}`);
const list = (xs) => xs.filter(Boolean).join(", ");

// Text in lines of WIDTH, the first after `head`, the rest under it.
function fill(head, value) {
  const pad = " ".repeat(head.length);
  const out = [];
  let line = head;
  for (const word of String(value).split(/\s+/).filter(Boolean)) {
    if (line.length + word.length > WIDTH && line.trim() && line !== pad) { out.push(line.trimEnd()); line = pad; }
    line += `${word} `;
  }
  return [...out, line.trimEnd()];
}

// "L6.1", "L6.2", "L6.3" and "L6.5" in order: "L6.1 to L6.3, L6.5".
function idRange(ids) {
  const key = (id) => { const [, before, n] = id.match(/^(.*?)(\d+)$/) ?? [, id, NaN]; return { id, before, n: Number(n) }; };
  const runs = [];
  for (const k of ids.map(key).sort((a, b) => a.before.localeCompare(b.before) || a.n - b.n)) {
    const last = runs.at(-1)?.at(-1);
    if (last && last.before === k.before && k.n === last.n + 1) runs.at(-1).push(k);
    else runs.push([k]);
  }
  return runs.map((r) => (r.length > 2 ? `${r[0].id} to ${r.at(-1).id}` : r.map((k) => k.id).join(", "))).join(", ");
}

const ofStory = (story) => [...new Set(story.steps.flatMap((x) => x.checks))];
const leftOf = (story) => KINDS.flatMap((k) => story.left[k]);
const kindOf = (story, id) => KINDS.find((k) => story.left[k].includes(id)) ?? "proven";
// With proof: off nobody ran anything, so a check is done, never proven.
const proved = (index) => (index.proof === "off" ? "done" : "proven");
const settled = (story) => SETTLED.includes(story.status);
const counts = (left) => list(KINDS.map((k) => left[k].length && `${left[k].length} to ${k}`));
const stands = (story, prs = story.prWords) => list([story.status === "approved" ? "approved, no pull request named" : story.status || "draft", prs, story.status === "in development" && !story.prs.length && !story.noPr && "no pull requests"]);
// The same in one line of a list: three or more pull requests are counted.
const standsShort = (story) => {
  const n = story.prs.length, open = story.openPrs.length;
  return stands(story, n < 3 ? story.prWords : `${n} PRs${story.prWords.includes("merged") || open ? (open === n ? " open" : open ? `, ${open} open` : " merged") : ""}`);
};
// Its pull requests all merged and a check was never marked: the code may well be there.
const maybeBuilt = (story) => story.leftToBuild > 0;

// Why a check isn't proven, or when it failed and on what.
function why(check) {
  const p = check?.proof;
  if (!p) return "";
  const on = p.evidence.map((e) => e.label).join(" · ");
  return p.state === "failed" ? [p.why, on].filter(Boolean).join(": ") : p.why;
}

function find(index, args) {
  const name = args.join(" ").trim();
  const same = (v) => String(v ?? "").toLowerCase() === name.toLowerCase();
  const story = name && index.stories.find((x) => [x.slug, `flow-${x.slug}`, x.num, x.short, x.title].some(same));
  if (story) return { story };
  const like = name ? closest(name, index.stories.map((x) => ({ slug: x.slug, names: [x.slug, x.title, x.short || x.slug] }))).map((x) => x.slug) : [];
  return { miss: { ok: false, answer: name ? `No story "${name}".${like.length ? ` Closest: ${like.join(", ")}` : " This kit has no stories yet"}` : `Name a story: node kit/ask.mjs next <story>`, json: { error: "unknown story", name, closest: like } } };
}

// A story's checks, each once, with what is left to do on it and why.
function checksOf(story, { index, kitDir }) {
  const walks = new Map(readWalks(kitDir, story.slug).map((w) => [w.id, w.text]));
  const words = new Map(index.checks.map((c) => [c.id, c]));
  const seen = new Set();
  return story.steps.flatMap((x) => x.checks.map((id) => {
    const kind = kindOf(story, id);
    return { id, step: x.num, check: words.get(id)?.check ?? "", left: settled(story) && kind !== "proven" ? kind : null, why: why(words.get(id)), ...(walks.has(id) ? { walk: walks.get(id) } : {}) };
  })).filter((c) => !seen.has(c.id) && seen.add(c.id));
}

// Everything proven and still not shipped: what is missing isn't a check.
const lastThing = (story, file, good) =>
  story.asksPr ? `every check is ${good}: name the pull request in prs in ${file}, or prs: none`
  : story.openPrs.length ? `every check is ${good}: merge the pull request`
  : "";

function amount(story, good) {
  const total = ofStory(story).length, left = leftOf(story).length;
  if (story.brief) return `${story.status === "approved" ? "its screens aren't drawn yet" : "a brief, no screens yet"}`;
  if (!total) return "it has no checks";
  if (left) return `${left} of ${s(total, "check")} left: ${counts(story.left)}`;
  return total === 1 ? `its one check is ${good}` : `all ${total} checks are ${good}`;
}

// Where to read a story whole: the page the build writes, or its brief until its screens are drawn.
const page = (story, at) => `${under(at, "stories")}/${story.slug}${story.brief ? ".brief" : ""}.md`;

function whatToDo(story, checks, at, good) {
  const file = `${under(at, "stories")}/${story.slug}.brief.md`;
  const whole = `The whole story: ${page(story, at)}`;
  const verify = `node kit/verify.mjs ${story.slug}`;
  const { fix, prove, build } = story.left;
  if (fix.length) return `fix ${fix[0]}, then ${verify} ${fix.join(" ")}`;
  if (story.brief) return `draw its screens from ${file}`;
  if (prove.length) {
    const c = checks.find((x) => x.id === prove[0]);
    return `${/does not exist|has no test/.test(c.why) || (/no evidence/.test(c.why) && !c.walk) ? `write a test with (${c.id}) in its title, or its walk, then ` : ""}prove ${prove.length === 1 ? "it" : "them"} with ${verify}${build.length ? `; then build ${build[0]}. ${whole}` : ""}`;
  }
  if (build.length && maybeBuilt(story)) return `look in the code first: its pull requests merged, so ${idRange(build)} may be built and never marked. ${whole}`;
  if (build.length) return story.prs.length || story.noPr === false ? `build ${build[0]}, then prove it: ${verify} ${build[0]}. ${whole}` : `when the code starts, add its pull request to prs in ${file} (prs: none without pull requests). ${whole}`;
  return lastThing(story, file, good);
}

// The stories with something left, each once, under what has to happen first. Started work comes before new work.
function nextRows(index) {
  const by = new Map(index.stories.map((x) => [x.slug, x]));
  const out = [];
  for (const story of index.stories) {
    const { fix, prove, build } = story.left;
    const rest = (k) => KINDS.filter((x) => x !== k && story.left[x].length).map((x) => `to ${x}: ${idRange(story.left[x])}`);
    const on = settled(story) ? story.buildsOn.filter((x) => by.has(x) && by.get(x).status !== "shipped") : [];
    const add = (rank, kind, ...says) => out.push({ rank, kind, story, says: [...says, on.length ? `builds on ${on.join(", ")}` : ""].filter(Boolean).join("; "), buildsOn: on });
    if (!settled(story)) add(5, "owner", story.brief ? "a brief, no screens yet" : "", story.open ? s(story.open, "open question") : "");
    else if (fix.length) add(0, "fix", idRange(fix), ...rest("fix"));
    else if (story.brief) add(3, "build", "its screens aren't drawn yet");
    else if (build.length) add(story.status === "approved" ? 3 : 2, "build", idRange(build), ...rest("build"), maybeBuilt(story) ? "its pull requests merged, so look in the code first" : "");
    else if (prove.length) add(1, "prove", idRange(prove));
    else if (story.asksPr) add(1, "prove", `every check is ${proved(index)}, and prs names no pull request`);
    else if (story.openPrs.length && ofStory(story).length) add(4, "owner", `every check is ${proved(index)}, so it waits for the merge`);
  }
  return out.sort((a, b) => a.rank - b.rank);
}

const UNSURE = "Merges can't be seen in this clone, so named pull requests are taken as merged: check that they are";
const mergeUnsure = (story, index) => index.mergesUnseen && (story.prs ?? []).length > 0;

function allAnswer(index) {
  const rows = nextRows(index), total = index.stories.length;
  if (!total) return { ok: true, answer: "This kit has no stories yet", json: { stories: [] } };
  const checks = new Set(index.stories.flatMap(ofStory)).size;
  // Without git's history a named pull request is taken as merged, so "shipped" is not known.
  const unsure = index.stories.some((x) => mergeUnsure(x, index)) ? `\n\n${UNSURE}` : "";
  if (!rows.length) return { ok: true, answer: (total === 1 ? `Nothing is left: the one story is shipped` : `Nothing is left: all ${total} stories are shipped`) + unsure, json: { stories: [], total, checks } };
  const sum = (k) => rows.reduce((n, r) => n + (settled(r.story) ? r.story.left[k].length : 0), 0);
  const draw = rows.filter((r) => r.kind === "build" && r.story.brief).length, owner = rows.filter((r) => r.kind === "owner").length;
  const nums = KINDS.map((k) => [k, sum(k)]).filter(([, n]) => n).map(([k, n], i) => `${i ? n : s(n, "check")} to ${k}`);
  const all = [...nums, draw && `${s(draw, "story", "stories")} to draw`, owner && `${s(owner, "story waits", "stories wait")} for the owner`].filter(Boolean);
  const col = (f) => Math.max(...rows.map((r) => f(r).length));
  const a = col((r) => r.story.slug), b = col((r) => standsShort(r.story));
  const first = rows.find((r) => r.kind !== "owner");
  return {
    ok: true,
    answer: `${rows.length} of ${s(total, "story", "stories")} ${rows.length === 1 ? "has" : "have"} something left: ${all.join(", ")}`,
    rows: rows.map((r) => [`${r.kind.padEnd(5)}  ${r.story.slug.padEnd(a)}  ${standsShort(r.story).padEnd(b)}  ${r.says}`.trimEnd()]),
    json: { total, stories: rows.map((r) => ({ do: r.kind, story: r.story.slug, title: r.story.title, status: r.story.status, prs: r.story.prs, left: r.story.left, buildsOn: r.buildsOn, says: r.says })) },
    next: first ? `node kit/ask.mjs next ${first.story.slug}` : "nothing to build until the owner answers",
  };
}

function oneAnswer(story, { index, at, kitDir }) {
  const checks = checksOf(story, { index, kitDir });
  const json = { story: story.slug, status: story.status, prs: story.prs, checks };
  if (!settled(story)) return { ok: true, answer: `${capital(stands(story))}, so nothing to build yet: it waits for the owner`, json, next: `the owner answers and approves. The whole story: ${page(story, at)}` };
  const left = KINDS.flatMap((k) => checks.filter((c) => c.left === k));
  const proven = checks.filter((c) => !c.left).map((c) => c.id);
  const id = Math.max(0, ...left.map((c) => c.id.length)), step = Math.max(0, ...left.map((c) => String(c.step).length));
  const pad = " ".repeat(7 + id + 2 + 5 + step + 2);
  return {
    ok: true,
    answer: `${capital(amount(story, proved(index)))}. ${capital(stands(story))}${mergeUnsure(story, index) ? `. ${UNSURE}` : ""}`,
    rows: [
      ...left.map((c) => [...fill(`${c.left.padEnd(7)}${c.id.padEnd(id)}  step ${String(c.step).padEnd(step)}  `, c.check), ...(c.walk ? fill(`${pad}walk: `, c.walk) : []), ...(c.left !== "build" && c.why ? fill(pad, c.why) : [])]),
      ...(left.length && proven.length ? [[`${proved(index).padEnd(6)} ${idRange(proven)}`]] : []),
    ],
    json,
    next: story.status === "shipped" ? "node kit/ask.mjs next" : whatToDo(story, checks, at, proved(index)),
  };
}

export const verbs = {
  next: {
    use: "next [story]",
    does: "what is left to fix, prove or build, and what waits for the owner, in every story or check by check in one",
    run(args, kit) {
      if (!args.length) return allAnswer(kit.index);
      const { story, miss } = find(kit.index, args);
      return miss ?? oneAnswer(story, kit);
    },
  },
};
