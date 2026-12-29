---
flow: storybook-shell
title: Find any story by name in one calm storybook that scales
number: 1
preset: delta
roles: [product owner]
sources:
  - Itai's 9 comments on the Sunup storybook (2026-12-01), see /mnt/project-files/storybook/improvements.md items 1-7
  - assets/storybook.mjs, assets/build.mjs, assets/validate.mjs (Kitflow 0.6.1)
  - Sunup kit/index.html as built on 2026-12-01 (11 stories, 110 checks, 53 decisions)
  - Issue #15 (v2), from Itai's review of the Sunup storybook: "those are the briefs.md and they're not on the storybook"
depends_on: []
stores_data: yes
epic: 9
section: shell
issues: [10, 15]
status: shipped
prs: [12, 19]
version: 2
---

## Story

As a product owner, I open my app's storybook and it reads like one calm product: one bar, one theme switch, a sidebar I can collapse and search with a key, and every story called by its name. When the book grows past a dozen stories I still find my way: numbers on top, filters, dates, and groups I can fold. Nothing on the page may look broken or wrap into nonsense.

## Screens

Starts from: Finder › kit/index.html (opened offline)

1. **Home, desktop.** Sidebar with one line per story and a colored status strip instead of badges; a KPI row (stories, checks verified, open questions, waiting on you); a filter bar (status, epic, preset, platform); epic groups that fold, each story with created and last-changed dates. (K1.1, K1.2, K1.3)
2. **Sidebar collapsed.** `[` or the collapse button shrinks it to a rail of status dots with names on hover; the choice is remembered. (K1.4)
3. **Search palette.** `/` or ⌘K opens one search over story names, check IDs and text, and decisions; Enter jumps there. (K1.5)
4. **Kit page in the shell.** The kit fills the whole page height; the storybook's top bar holds the only theme switch and the page's own bar is hidden while it is inside the storybook. (K1.6, K1.7)
5. **Story page in the shell.** Header shows the story name, facts and the pager by name ("← Read the dashboard at a glance"); the width toggle lives in the storybook's top bar. Links inside pages ("Flow 7") read as names. A story that is only a brief opens to the brief, rendered; once its flow page is drawn, it opens to that. (K1.8, K1.15)
6. **Checks.** ID, Status and Story columns never wrap and shrink to fit; Story reads "Money movements · step 3". A row with too many cells is a build warning, and `\|` is a literal bar. (K1.9, K1.10)
7. **Decisions.** Grouped by story, folded, newest first; each decision has a bold headline and its reasoning below, the date as quiet meta; a replaced decision says "superseded by D-x". Filter and search on top. (K1.11, K1.12)
8. **Phone.** The sidebar is a drawer behind the menu button, KPI row is two by two, tables become stacked rows. (K1.13)
9. **A brief from the start (v2).** Every `stories/*.brief.md` is a story, with or without a flow page. A brief-only story sits in its epic's chapter and under Needs you while it waits for approval, marked "brief, no screens yet", with its title, version, epic, issues and planned screens and checks. The build never fails or warns on it. (K1.14, K1.16)

## Data model

Read only; nothing new is stored except two optional brief fields.
- An **Epic** has many **Stories**.
- A **Story** has a title, an optional short name (`short:`), a status, a version, whether it is only a brief so far, created and changed dates (from git, `created:` overrides), many **Checks**, many **Decisions** and many **Versions** (history).
- A **Decision** may be superseded by a later Decision.

## Code hygiene

- v2 (#15): `assets/storybook.mjs` (`briefOnly()`, `briefSource()`, `markdown()`; brief-only marks in the sidebar, chapter and Needs you), `assets/build.mjs` (builds each brief-only page to `flow-<slug>.html`, no twin, no checks), `tests/storybook.test.mjs` (K1.14 to K1.16), `README.md`. No migration.
- Changed: `assets/storybook.mjs` (shell, sidebar, rail, palette, home KPI and filters, checks and decisions views, phone drawer), `assets/build.mjs` (git dates, `\|` in tables, embed mode: pages hide their `.kit-bar` and take theme and width from the storybook through `postMessage`), `assets/validate.mjs` (row cell count warning, `short:` field), `assets/kit.base.css` (embedded page rule), `skills/story-interview/SKILL.md` (brief shape: `short:`, `created:`), `README.md`.
- Removed: per-row badges in the sidebar; the second theme control inside the storybook.
- Migration: none. Existing kits rebuild as is; `short:` and `created:` are optional. Projects copy the new `assets/*.mjs` into `kit/` (kit-build update mode).
- Tests: `tests/storybook.test.mjs` (status strip, names in cross-refs, KPI counts, decisions grouping, embedded page has no bar, body fills height when facts are hidden), new `tests/tables.test.mjs` (`\|` and the cell count warning), a Playwright smoke run of `examples/relay/index.html` at 1280x800 and 390x844.

## Left out

- Editing anything from the storybook (status, decisions). It stays read only.
- Check verification and evidence: that is story 2, "Trust that every check was really verified".
- A light/dark choice per page. The storybook's choice applies to every page.

## Assumed

- Theme and width pass into the page frame with `postMessage`, so pages still work opened on their own.
- Dates come from git at build time; without git the build leaves them out, it doesn't fail.
- The sidebar remembers collapsed state and folded groups in `localStorage`.

## Decided
- D-1 Decisions are grouped by the story they were made in, not by product area.
- D-2 Created dates come from git; `created:` in the brief overrides it.
- D-3 An optional `short:` name per brief for tight columns; the title is the fallback.
- D-4 The folded sidebar is a 56px rail with a status dot per story.
- D-8 In a shallow clone only "changed" is shown; "created" comes from the brief's `created:` field.
- D-9 Checks are grouped by story, with "Group by Status" as the alternative.
- D-16 A brief with no flow page is a story from the start; it opens to its rendered brief where the flow page will be, and never fails the build.

## Open
- Approved 2026-12-01 (Itai, "All 3, as one PR", for issues #15, #17 and #18).

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-01 | shipped | Issue #15: "those are the briefs.md and they're not on the storybook" | 10 |
