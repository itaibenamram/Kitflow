// Kitflow search: one list of entries over a kit's own files, and the one way words are matched and put in order.
// The build writes the functions in PAGE_SEARCH into kit/index.html and ask.mjs imports them, so the search box and
// `node kit/ask.mjs find` can't give different answers. Nothing is stored: the entries are made from the storybook's
// data each time. A function in PAGE_SEARCH runs in the browser too, so it uses only what is in that list.
// Owns the verbs find and section. Copied from the plugin, don't edit.

// The kinds of result, in the order they show. A new kind needs a line here and entries in
// searchEntries.
export const KINDS = [
  { kind: "section", one: "section", many: "Sections" },
  { kind: "story", one: "story", many: "Stories" },
  { kind: "check", one: "check", many: "Checks" },
  { kind: "decision", one: "decision", many: "Decisions" },
  { kind: "rule", one: "rule", many: "Rules" },
  { kind: "part", one: "kit part", many: "Kit parts" },
  { kind: "table", one: "table", many: "Tables" },
  { kind: "field", one: "field", many: "Fields" },
];

// What can be found. name is the word people use, second another name for it, where the place it belongs to, lines
// its text as [label, text, step]. data is storybookData() in storybook.mjs.
export function searchEntries(data) {
  const owner = new Map(data.stories.map((s) => [s.file, s]));
  const at = (file, step) => { const s = owner.get(file); return s ? `${s.short || s.title}${step ? ` · step ${step}` : ""}` : ""; };
  return [
    ...(data.sections ?? []).map((x) => ({ kind: "section", id: x.id, name: x.title, second: x.id, where: "", lines: [["", x.purpose]], n: x.stories.length, icon: x.icon })),
    ...data.stories.map((s) => ({ kind: "story", id: s.slug, num: s.num, name: s.short || s.title, second: s.short ? s.title : "", where: s.sectionTitle ?? "", lines: s.lines ?? [], tone: s.tone, status: s.status })),
    ...data.checks.map((c) => ({ kind: "check", id: c.id, name: c.id, second: "", where: at(c.file, c.step), lines: [["", c.check]], story: owner.get(c.file)?.slug ?? null, flow: c.flow })),
    ...data.decisions.map((d) => ({ kind: "decision", id: d.id, name: d.id, second: "", where: at(d.file) || d.from, lines: [["", d.decision], ...(d.about?.length ? [["About", d.about.join(", ")]] : [])] })),
    ...(data.style?.rules ?? []).map((r) => ({ kind: "rule", id: r.id, name: r.id, second: r.title, where: "", lines: [["", r.text]] })),
    ...(data.parts ?? []).map((p) => ({ kind: "part", id: p.id, name: p.name, second: "", where: p.section, lines: [["", p.rule]], n: p.uses ? p.uses.length : 0 })),
    // Tables and fields go by their plain and their real names; a field says which table it is in.
    ...(data.tables ?? []).map((t) => ({ kind: "table", id: t.name, name: t.plain, second: t.name, where: t.area, lines: [["", t.about], ["", t.name.replace(/[_.]/g, " ")]], icon: t.icon })),
    ...(data.tables ?? []).flatMap((t) => t.columns.map((c) => ({ kind: "field", id: `${t.name}.${c.name}`, table: t.name, name: `${t.plain}: ${c.label}`, second: `${t.name}.${c.name}`, where: t.area, lines: [["", c.name.replace(/_/g, " ")]], icon: t.icon }))),
  ];
}

// The words of a query, each as a test for the start of a word: "prices" also finds "price", "buy" never finds "rebuy".
export function searchWords(query) {
  return String(query).trim().toLowerCase().split(/\s+/).map((w) => w.replace(/^["'#(]+|["'),.;:?!]+$/g, "")).filter(Boolean).map((w) => {
    const stem = /^\p{L}{5,}$/u.test(w) ? w.replace(/(?:ing|es|s)$/, "") : w;
    return { word: w, re: new RegExp(`(^|[^\\p{L}\\p{N}])(${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "iu") };
  });
}

export function wordAt(text, w) {
  const m = w.re.exec(text);
  return m ? m.index + m[1].length : -1;
}

// The part of a line that holds the words: a piece around each match, joined where they are far apart.
export function searchExcerpt(text, words, room = 150) {
  const at = words.map((w) => wordAt(text, w)).filter((k) => k >= 0).sort((a, b) => a - b);
  if (text.length <= room) return text;
  if (!at.length) return `${text.slice(0, text.lastIndexOf(" ", room))}…`;
  const side = Math.floor(room / at.length / 2);
  const parts = [];
  for (const k of at) {
    let a = Math.max(0, k - side), b = Math.min(text.length, k + side);
    if (a > 0) a = text.indexOf(" ", a) + 1 || a;
    if (a > k) a = k;
    if (b < text.length) { const cut = text.lastIndexOf(" ", b); b = cut > k ? cut : text.indexOf(" ", k) < 0 ? text.length : text.indexOf(" ", k); }
    const last = parts[parts.length - 1];
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else parts.push([a, b]);
  }
  return parts.map(([a, b], i) => `${a > 0 && !i ? "…" : ""}${text.slice(a, b)}${b < text.length ? "…" : ""}`).join(" ");
}

// Every entry that holds every word, somewhere. Names come first, then a match that needs the section, then text;
// inside each, the entry whose name holds more of the words, then the one whose best line does.
export function searchFind(entries, query) {
  const words = searchWords(query);
  if (!words.length) return [];
  const raw = String(query).trim().toLowerCase().replace(/^#/, "");
  const hits = [];
  entries.forEach((e, order) => {
    const name = `${e.name} ${e.second}`;
    const exact = e.id.toLowerCase() === raw || e.name.toLowerCase() === raw || (e.num != null && String(e.num) === raw);
    const has = (text, w) => wordAt(text, w) >= 0;
    const rest = words.filter((w) => !has(name, w));
    const far = rest.filter((w) => !(e.where && has(e.where, w)));
    if (!exact && far.some((w) => !e.lines.some((l) => has(l[1], w)))) return;
    // The line to show is the one that says most of what the name doesn't.
    let line = null, best = 0;
    if (!exact && far.length) for (const l of e.lines) {
      const n = far.filter((w) => has(l[1], w)).length * 100 + words.filter((w) => has(l[1], w)).length;
      if (n % 100 && n > best) { best = n; line = l; }
    }
    const starts = words.some((w) => wordAt(e.name, w) === 0);
    const rank = exact ? 0 : !rest.length ? (starts ? 1 : 2) : !far.length ? 3 : 4;
    hits.push({ entry: e, line, rank, score: (words.length - rest.length) * 1000 + best, order });
  });
  return hits.sort((a, b) => a.rank - b.rank || b.score - a.score || a.order - b.order).map(({ entry, line }) => ({ entry, line }));
}

export const PAGE_SEARCH = [searchEntries, searchWords, wordAt, searchExcerpt, searchFind];

// The names closest to one that isn't there, for "No section … Closest: …".
export function closest(name, options, max = 3) {
  const grams = (s) => { const t = ` ${String(s).toLowerCase()} `; return new Set([...t].slice(1).map((_, i) => t.slice(i, i + 2))); };
  const want = grams(name);
  const like = (s) => { const g = grams(s); let n = 0; for (const x of g) if (want.has(x)) n++; return (2 * n) / (g.size + want.size); };
  return options.map((o) => ({ o, n: Math.max(...o.names.map(like)) })).sort((a, b) => b.n - a.n).slice(0, max).map((x) => x.o);
}

const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quoted = (value) => `"${value}"`;

// The verbs this file owns. run(words, { data, kitDir, flags }) returns { answer, rows, json, next, ok }: the answer
// is the first line, a row is one or more lines that are kept or left out together. ask.mjs prints them.
export const verbs = {
  find: {
    use: "find <words> [--kind story|check|decision|rule|part|table|field|section]",
    does: "every place that says the words, as the storybook's search box finds them",
    run(args, { data, flags }) {
      const query = args.join(" ");
      if (!query) return { ok: false, answer: "find needs words: node kit/ask.mjs find buy watchlist" };
      if (flags.kind && !KINDS.some((k) => k.kind === flags.kind)) return { ok: false, answer: `No kind ${quoted(flags.kind)}. Kinds: ${KINDS.map((k) => k.kind).join(", ")}` };
      const files = new Map(data.stories.map((x) => [x.slug, x.brief ? `stories/${x.slug}.brief.md` : `stories/${x.slug}.md`]));
      const found = searchFind(searchEntries(data), query);
      const groups = KINDS.filter((k) => !flags.kind || k.kind === flags.kind).map((k) => ({ ...k, hits: found.filter((h) => h.entry.kind === k.kind) })).filter((g) => g.hits.length);
      const words = searchWords(query);
      const file = (e) => ({ section: "stories/sections.md", story: files.get(e.id), check: "stories/checks.md", decision: "stories/decisions.md", rule: data.style?.file ?? "STYLE.md", part: "parts.md", table: `node kit/ask.mjs table ${e.id}`, field: `node kit/ask.mjs table ${e.table}` })[e.kind];
      const hits = groups.flatMap((g) => g.hits.map(({ entry: e, line }) => {
        const shown = line ?? (["check", "decision", "part"].includes(e.kind) ? e.lines[0] : null);
        return { kind: e.kind, id: e.id, name: e.name, title: e.second || null, where: e.where || null, status: e.status ?? null, step: line?.[2] ?? null, line: shown ? searchExcerpt(shown[1], words) : null, label: shown?.[0] || null, file: file(e) };
      }));
      const total = hits.length;
      return {
        ok: total > 0,
        answer: total ? `${s(total, "result")} for ${quoted(query)}: ${groups.map((g) => s(g.hits.length, g.one, g.one === "story" ? "stories" : undefined)).join(", ")}` : `Nothing${flags.kind ? ` of kind ${flags.kind}` : ""} says ${quoted(query)}. Every word must start a word somewhere in the same story, check, decision, rule or part; try fewer`,
        rows: hits.map((h) => [`${h.kind.padEnd(8)}  ${[h.name, h.title && ["rule", "table", "field"].includes(h.kind) ? h.title : null, h.where, h.status].filter(Boolean).join(" · ")}  ${h.file}`, ...(h.line ? [`          ${[h.label, h.line].filter(Boolean).join(" · ")}`] : [])]),
        json: { query, total, results: hits },
      };
    },
  },
  section: {
    use: "section [name]",
    does: "a part of the product: its stories, each with its status and file; without a name, every section",
    run(args, { data }) {
      const name = args.join(" ").trim();
      const sections = data.sections ?? [];
      if (!sections.length) return { ok: false, answer: "This kit has no sections. They are rows in stories/sections.md: | Section | Title | What it's for | Icon |" };
      const stories = (x) => data.stories.filter((st) => (st.section || null) === x.id);
      const unplaced = data.stories.filter((st) => !st.section);
      if (!name) {
        const width = Math.max(...sections.map((x) => x.id.length));
        return {
          ok: true,
          answer: `${s(sections.length, "section")}, ${s(data.stories.length, "story", "stories")}${unplaced.length ? `, ${unplaced.length} not yet placed: ${unplaced.map((x) => x.slug).join(", ")}` : ""}`,
          rows: sections.map((x) => [`${x.id.padEnd(width)}  ${x.title} · ${s(stories(x).length, "story", "stories")}${x.say ? `, ${x.say}` : ""} · ${x.purpose}`]),
          json: { sections: sections.map((x) => ({ id: x.id, title: x.title, purpose: x.purpose, stories: stories(x).map((st) => st.slug) })), unplaced: unplaced.map((x) => x.slug) },
          next: "node kit/ask.mjs section <name>",
        };
      }
      const same = (a) => String(a).trim().toLowerCase() === name.toLowerCase();
      const x = sections.find((y) => same(y.id) || same(y.title));
      if (!x) return { ok: false, answer: `No section ${quoted(name)}. Closest: ${closest(name, sections.map((y) => ({ ...y, names: [y.id, y.title] }))).map((y) => `${y.id} (${y.title})`).join(", ")}`, json: { error: "unknown section", name } };
      const mine = stories(x).map((st) => ({ num: st.num, slug: st.slug, name: st.short || st.title, title: st.title, status: st.status, proof: st.brief ? "no screens yet" : st.say, file: `stories/${st.slug}.brief.md` }));
      const w = (k) => Math.max(0, ...mine.map((m) => String(m[k] ?? "").length));
      return {
        ok: true,
        answer: `${x.title}: ${s(mine.length, "story", "stories")}${x.say ? `, ${x.say}` : ""}. ${x.purpose}`,
        rows: mine.map((m) => [`${String(m.num ?? "").padStart(w("num"))}  ${m.name.padEnd(w("name"))}  ${m.status.padEnd(w("status"))}  ${m.proof.padEnd(w("proof"))}  ${m.file}`]),
        json: { id: x.id, title: x.title, purpose: x.purpose, stories: mine },
      };
    },
  },
};
