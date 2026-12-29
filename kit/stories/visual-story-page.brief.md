---
flow: visual-story-page
title: Open a story on its screens, with what needs me first and the builder's parts folded
short: Visual story page
number: 11
preset: delta
roles: [product owner, coding agent]
modules: [key decisions, contract, edge cases, file layout and gates]
sources:
  - Itai (2026-12-22), "The story structure itself can be more visualized, provide more benefits for the user", and "should be also mobile friendly"
  - Sunup's 35 stories, measured; the first screen starts 3.5 screens down on a desktop and 5.3 on a phone (median)
  - Sunup's 35 stories, compared with their records; 17 show the wrong status in the header, and 95 of 266 check labels (in 17 stories) are out of date
  - Trial, a throwaway script that rearranges the built pages; all 35 stories take the new layout without touching their source, and each shows its screens on the first view at 1280x800 and 390x844
  - Stories connected-stories (K5) and style-page (K10), which each add a line to the same page
depends_on: [flow-storybook-shell, flow-verified-checks, flow-reusable-screens]
stores_data: no
epic: 35
section: pages
issues: [43]
status: shipped
prs: [44]
screens_after: { story: same }
version: 1
---

## Story

As a product owner, I open a story and see its screens at once, in order, on my phone or my desktop, with its true status above them and whatever needs my answer right below. I can judge a story in a minute, and I open the technical parts only when I want them. As a coding agent, I write the story's content and never its status labels, so the page can't say "approved" about something that shipped.

## Screens

Starts from: Storybook › sidebar › a story (Sunup's "See every spending category and compare months")

1. **The top of a story, desktop.** The name, one line of facts, the story in its own words, then a strip of small pictures of every screen, numbered and titled, each with its check count and how many are proven. The facts line reads "For approval, version 2 · 0 of 8 proven, 8 not started · Epic The everyday Sunup app". (K11.1, K11.2)
2. **What needs me.** Under the strip, "For you" holds the open questions, and "Approve this story, or mark changes on it" while it waits for approval. With nothing to answer, the box isn't there. (K11.3)
3. **From a small screen to the full one.** Pressing a picture goes to that step at full size, with its caption and checks as today. A small bar with the step numbers stays at the top while reading the steps, so going to another screen or back to the strip is one press. (K11.4)
4. **After the screens.** What changed, what was decided and what was left out, then "For builders": one closed row for each technical part, such as "Edge cases, 6 cases" and "Code hygiene, 9 files". A link or a search result that points inside a closed row opens it. Printing opens them all. (K11.5)
5. **Phone.** The same page in one column. The strip shows phone screens and swipes sideways; the first ones are visible without scrolling down. Rows and pictures are easy to tap. (K11.6)
6. **Status that is always true.** The build writes the story's status and version from its brief, and every check's word from the checks list, on the page, in the needs table and in the markdown twin. A page that was approved, built and shipped says so without anyone editing it. (K11.7)
7. **The stories I already have.** Rebuilding a kit gives every story the new page, with no change to its source. The strip, the order and the folding come from the build. Past versions stay as they were kept. (K11.8)

## Code hygiene

- Added: `core/assets/story-page.mjs` (takes a finished page, returns it in the new order with the facts, strip, "For you" and folded rows; the only place that knows the layout), `tests/story-page.test.mjs` (K11.1 to K11.5, K11.7, K11.8).
- Changed: `core/assets/build.mjs` (runs every web flow page through it after screens and proof; status words from the brief and `checks.md`), `core/assets/storybook.mjs` (its facts bar goes, because the page now carries those facts; links into a folded row), `core/assets/validate.mjs` (`kit:status` and `kit:version` on the page become optional; when written they must still match the brief), `scripts/sync-core.mjs`, `scripts/release.mjs` if it lists the kit scripts, web `story-anatomy.md`, story-build and story-revise (stop writing status chips and check words), kit-build (copies the new script), `agents/story-reviewer.md`, `README.md`, the three kits and `tests/fixtures/web-output.json`.
- Tests: `tests/smoke.test.mjs` opens every kit page at 1280, 390 and 360 wide and checks that the first screen picture is on the first view (K11.1, K11.6).
- Removed: the hand-written chips in `.flow-head`, once the build writes them. Old ones in a source page are replaced, not an error.
- Migration: none. No new package and no outside link; the page still opens offline.

## Modules

- **Key decisions:** the build arranges the page, not the agent, so all stories look the same and old ones get it for free. The pictures are the step's own screen drawn small when the page opens, so the file stays about the same size and there are no image files to go stale. Without scripts, the strip is a numbered list of links.
- **One place for facts.** Status, proof, epic, issues, pull requests and past versions sit in the page's facts line and are gone from the storybook's bar, so nothing is said twice. Two other stories have a reserved place there: "Builds on" and "Built on by" (K5) follow the facts, and the Designer's row (K10.5) comes under them. A row with nothing to say isn't drawn. Whichever of the three stories is built first, the others add their row in `story-page.mjs`.
- **Contract:** the page keeps the parts and ids agents write today. The build knows a part by its id or class (`.story`, `.steps`, `#open`, `#changed`, `#decided`, `#left-out`, `.needs`, `section.module`); a part it doesn't know goes under "For builders" with its own heading, never lost.
- **Edge cases:** a step with no screen shows its reason in the strip; a story with one device uses that one; a part between two known ones keeps its text; a brief with no screens yet keeps today's page with the same facts line; a Designer review stays valid, because the screens don't change.
- **Games:** a game's screen flow gets the same page. A mechanic keeps its order, because its rule and numbers are what the owner reads, and gets only the true status words.

## Left out

- Marking on each screen what the story changed. It is possible for stories drawn from full screens, and is a good next step once more stories use them.
- Before and after pictures between two versions of a story.
- Approving or answering a question inside the page.
- Moving a story to "shipped" by itself. The build shows the recorded status; people and agents still set it, in the brief only.

## Assumed

- "Left out" stays open, because it matters for an approval. Roles and key decisions go with the builder's parts, because the story sentence already says who and what.

## Open

- Approved.

## Decided

- D-30 The full-size screens stay on the page under the strip: one scroll reads the whole story, and the strip is the shortcut.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | b4416fa4 | story@3, step 1 phone: "For you" was missing while the story waits for approval, now under the strip · step 3: the strip says 2 checks and the step showed 1, now both · step 4: the row said 8 edge cases over a table of 4, now 4; the phone's What changed had lost a row and its Was and Now, now the same table as the desktop · step 6: the desktop bar marked screen 1 before the owner reached it; the phone ended at the strip, now goes on to the bar and first screen · kit 1.5: "Screens" in the bar, and the checks under a picture, now line up with what is above them; connected stories no longer run together | none | none |
