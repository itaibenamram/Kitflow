---
flow: parts-in-code
title: Link each kit part to its code
short: Parts in code
number: 22
preset: blueprint
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-29), "Yes" to the brief, both proposed answers, and a separate Opus agent reviewing the drawing before the code
  - Itai (2026-12-29), approved the round of improvements, item 4, "Link each kit part to its component in the code"
  - A review by an agent that used Kitflow on a large product, "Production component reuse", rated a major opportunity
  - A count on an app with 69 named parts and 145 screen files
depends_on: [flow-kit-in-storybook (K15.11), flow-named-parts (K18.2), flow-agent-commands (D-49)]
stores_data: no
epic: 62
section: style
issues: [89]
status: approved
prs: [90]
screens_after: { storybook: same }
version: 1
---

## Story

As a coding agent, I know which component draws each part of a story before I write any code, so I reuse it and don't build a second one. As a product owner, I see which parts of the kit exist in the app, and I hear about it when one is gone.

## Screens

Starts from: Storybook › Design kit › Toast

1. **See where a part lives in the app.** The part's panel names its component and file. A part that nobody has linked says so. On desktop, the Design kit page counts the linked ones. (K22.1)
2. **Build a story from the parts that exist.** The story's own page, which code starts from, lists the kit parts its screens draw. Each has its component, or says that it is gone or that none is linked yet. (K22.2)
3. **Ask for a part.** The answer an agent gets today also names the component to reuse. (K22.3)
4. **Hear about a component that is gone.** When its file or its name is no longer there, the build says which part lost it, and the part is listed under what needs attention. A kit opened without the app's code checks nothing, and says which folder it missed. (K22.4, K22.5)
5. **Link a part when its component is built.** Whoever builds the component adds the link in the same pull request. An older app is linked a few parts at a time, as stories use them. A kit with no links builds as before. (K22.6, K22.7)

## Modules

- **The link is one attribute** on the part's figure on the kit page: `data-code="src/ui/toast.tsx#Toast"`, a file from the project's root, the folder the kit is in, and a name in it. It may go up to a shared package in the same repository. A part with two versions, such as web and phone, lists both with a comma.
- **It works with any technology.** The name can be a component, a template or a class in a style file. A component from an installed package is named as `package:@acme/ui#Button`, and is listed but never checked. Kitflow opens only the files that are named, and only looks for the name.
- **It is written once and checked at every build,** so it can't quietly go out of date.
- **The list on a story's page is worked out,** from the parts its screens draw. Parts placed by name are exact, and hand-drawn ones are an estimate, as today.

## What we measured

On an app with 69 named parts:

- 49 have their class name somewhere in the app's screen code, but only 24 in a single file. The button's is in 41 files.
- Only 7 have a component with the same name.
- So a search doesn't settle which component draws a part, and Kitflow can't work the link out by itself. Someone has to write it once.

## Code hygiene

- `core/assets/parts.mjs` (changed) reads the link, checks it, and prints it in `ask part` and `ask attention`
- `core/assets/storybook.mjs` (changed) the part's panel and the counts on the Design kit page
- `core/assets/build.mjs`, `core/assets/story-page.mjs` (changed) the list on a story's page and in its markdown twin
- `core/assets/whats-new.mjs` (changed) one row for the release
- `kit-build, story-build, kit-drift-audit` (changed) when to write a link; the audit writes the ones it finds
- `kit-anatomy.md, story-anatomy.md` (changed) the attribute and the list
- `scripts/release.mjs`, `tests/relay.mjs` (changed) the examples' twins reach the plugins, and the test copy of Relay has no links
- `examples/relay` (changed) a few parts linked to a small sample app
- `tests/parts-in-code.test.mjs` (NEW) one test per check
- No schema change and no migration.

## The trial

- Same small story, two projects (one real, one made up), with and without the list. Haiku ran it six times each way, Sonnet twice. 45 linked parts to reuse for Haiku, 15 for Sonnet.
- Without the list, Haiku rebuilt 8 of 45, in 4 of 6 runs; with it, none. Sonnet rebuilt none either way. The list stays (D-55).
- Agents seldom add the links themselves: one run of four did, and a longer instruction didn't change it.

## Follows

- D-49: the list goes on the story's page, where code starts
- D-51: a difference between the kit and the app is listed, and doesn't stop the build

## Connects to

- changes flow-kit-in-storybook: the part's panel and `ask part` name the component
- changes flow-named-parts: `ask part` has one more line (K18.2)
- changes flow-visual-story-page: one more closed row for builders (K11.5)

## Left out

- Drawing the app's real components inside the kit. It means running each project's own build. It gets its own trial later.
- Guessing the component. A wrong link is worse than none.
- Checking that the component looks like the part. The drift audit does that when asked.
- Games. Their parts are already pictures from the engine.

## Assumed

- Paths start at the project's root, as for `look:`.
- A foundation, such as a color, isn't counted unless somebody links it.
- One agent with the list and one without build the same small story, on two projects and with two models. We count the parts that were rebuilt instead of reused.

## Decided

- D-54 A linked component that is gone gives a warning and doesn't stop the build.
- D-55 If the trial shows no clear difference, the link, its check and ask part stay, and the list leaves the story's page.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | ba426bd2 d105:37da 5e9f:5789 3941:7525 313d:2a6d 83d0:6f10 storybook@6=6aa1 | Step 2: the list of parts sat in a card above the closed rows; it is now one of those rows, open, as its caption says · step 2: a component ran into its file name; it is now bold with a gap, as on the part's card · step 2, phone: the steps have their own line, so "estimate" no longer wraps alone · steps 2 and 4: less empty space under section headings · step 4, phone: part names line up with the label above them · steps 1, 2 and 4, phone: frame heights now fit the content | none | none |
| 1 | 2026-12-29 | 3bc5ea2 | ee16ef40 d105:37da 5e9f:5789 3941:e05c 313d:0bd6 83d0:6f10 storybook@6=6aa1 | Steps 3 and 4 only · step 4: the toast's card said its missing component in other words than its panel; both now say "gone, no Toast in src/ui/toast.tsx", as the app does | none | none |
