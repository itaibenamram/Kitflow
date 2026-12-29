---
product: Kitflow storybook
status: approved
one_liner: The page a product owner opens to see every user story of their app, what needs them, and whether what was built matches what was agreed
starting_point: existing
platform: responsive
frames: [1280x800, 390x844]
theme: system
density: quiet
accent_means: where you are and what needs you (the current page, your selection, a story waiting on you)
brand: { logo: Kitflow mark (brand/icon-minimal.svg) as the tab icon and before the version tag only; the title stays the product's, accent: the product's own kit accent (the storybook is drawn in each product's kit) }
building_blocks: [storybook shell, sidebar, story row, status strip, search palette, needs-you list, epic chapter, KPI row, filter bar, story page frame, checks table, decisions list, evidence]
include: { skeletons: false, motion: state, data_viz: false, forms: false, tables: true, overlays: true, empty_error: true, rtl: false, drift_audit: true }
stories: { check_prefix: K, decision_prefix: D-, status: [not started, partly, done], approver: Itai (product owner) }
kit_dir: kit
tracker: { kind: github, repo: itaibenamram/kitflow }
proof: require               # off | show (default) | require
app_layout: { desktop: shell-side, phone: phone-body }   # what a full screen of the storybook holds
---

## Product

The Kitflow storybook (`kit/index.html`, built by `assets/storybook.mjs`) is where a product owner reads the story of their app: what needs them first, then a chapter per epic, then each story's screens, checks and decisions. It opens offline from one file and is drawn with the product's own kit, so Sunup's storybook looks like Sunup. What makes it different from a docs site: it holds agents to what was agreed. A check that was never verified, or a story that drifted from its brief, shows up as something that needs the owner.

## Design idea

One quiet shell around the product's pages, never a product inside a product: one top bar, one theme control, one search. A 240px sidebar that collapses to a 56px rail, one line per story with status as a thin colored strip on the leading edge, no badges. 13.5px body, 12px meta, the kit's own radius and accent. Names everywhere, numbers only as small mono tags. On phone the sidebar is a drawer and tables become stacked rows.

## House rules

- The storybook owns theme, width and navigation; an embedded page never shows its own bar inside the storybook.
- A story is always called by its name (or short name); a number is never the only label.
- Status is a color strip or dot plus a word on hover, never a badge in a list.
- Fixed-content columns (IDs, dates, status, story) never wrap; the text column takes the rest.
- A check is proven only by evidence that exists (a test or a screenshot) and a last run that passed; "done" without it reads as grey "unproven", never as a warning.
- Every list that can grow has a filter, a sort and collapsible groups.
- Keyboard first: / or ⌘K searches, [ collapses the sidebar, ← → page through stories.

## Story conventions

Checks are `K<flow number>.<n>` (K1.3). Decisions are `D-<n>`. Status words: not started, partly, done. Real content in frames comes from Sunup's storybook (11 stories, 110 checks, 53 decisions).
