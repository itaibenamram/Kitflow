---
flow: style-page
title: Read the rules my comments made, and where each story bent them
short: Style page
number: 10
preset: delta
roles: [product owner]
sources:
  - Itai (2026-12-20): "every UI comment I make on a story becomes a hard design rule so agents don't repeat the same mistake twice"
  - docs/kitflow-designer/plan.md, step 3 (approved 2026-12-21): a Style page next to Decisions, rules by group with their source and the stories that deviated
  - kit/STYLE.md, examples/relay/STYLE.md and Sunup's STYLE.md (29 rules, 4 retired), read with parseStyle
  - The ## Design review tables the Designer writes in each brief (examples/relay/stories/hand-off.brief.md)
depends_on: [flow-storybook-shell, flow-verified-checks]
stores_data: yes
epic: 39
section: style
issues: [38]
status: in development
prs: [50]
version: 1
screens_after: { storybook: same }
---

## Story

As a product owner, I open the storybook and read the rules my comments made, grouped the way the agents read them, each with my own words and where I said them. I see which stories bent a rule and why, and when the Designer has a question only I can answer, it waits for me under Needs you, so I never have to dig through PR comments to find it.

## Screens

Starts from: Storybook › sidebar › Decisions (the page beside it today)

1. **Style page, desktop.** A "Style" entry under Decisions in the sidebar opens the page. Its head says what it is in one line ("29 rules from your comments · 4 retired · STYLE.md @a1b2c3d") with a filter box and a sort (by group, the default, or most bent). The rules follow in their file's groups (Words, Layout, Look, Phone and feedback), each group folding. A rule is one row: its S-number as a small mono tag, its title in bold, its text, and its source in faint text under it, with a story the source names linked by that story's name. (K10.1, K10.2)
2. **A rule that was bent.** A rule some story deviated from carries "bent in 2 stories" at the end of its row; it opens to one line per deviation: the story's name, its version and the Designer's reason. Retired rules sit folded at the end, each with what replaced it, struck through. (K10.3, K10.9: split from K10.3 while drawing)
3. **Needs you on home.** A story's Needs you line adds the Designer's open "for owner" question ("waits for your approval · v1 · Designer asks: Cancel and Not now both close the sheet. Keep both?"), opening the story. A story waits once, so Waiting on you still counts stories. The question leaves once a newer review of that story is recorded. (K10.4)
4. **A story's design review.** On a story page inside the storybook, a chip row under the title reads "Designer · 3 fixed · 2 deviations · 1 for you · STYLE @a1b2c3d", opening a panel with the review's three lists; the story and its steps follow. (K10.5)
5. **A review out of date, phone** (added while drawing, so K10.5's second half shows on a screen). A story redrawn after its review reads "Designer · review out of date" in grey, never as a warning. (K10.8)
6. **Phone.** The Style page is the same list in one column: groups folded except the first, the filter on top, the rule's text under its title; a bent rule's whole row is the tap target. (K10.6)
7. **Search** (added while drawing: search was in step 6 and had no screen). / or ⌘K finds a rule by its S-number or words from anywhere; Enter opens the Style page at that rule. (K10.7)

## Data model

Read, never written: rules from `STYLE.md`, reviews from each brief.

- **Rule** (key): S-number, group, title, text. Cites one or more **sources** (who, when, where, their words). A **retired rule** names the rule that replaced it.
- **Story** has a newest **design review** (story version, STYLE commit, screens). A review lists **deviations** (rule, step, reason), each bending one rule, and **questions for you** (step, question).

## Code hygiene

- New: `kit/src/screens/storybook.v1.html`, the storybook shell this story is drawn with.
- Changed: `core/assets/storybook.mjs` (the `#style` view, its sidebar entry, the question on a story's Needs you line, search entries for rules; the design review chip row and panel in one function, `reviewRow(review)`, so it can move into `story-page.mjs` if PR 44 lands first), `core/assets/build.mjs` (passes the parsed rulebook and each story's reviews to `storyIndex`), `core/assets/validate.mjs` (`readDeviations`: splits a review's cells on " · " and reads the S-number each item starts with; one parser with `parseStyle` and `readDesignReviews`), synced copies in both plugins and the three kits, `README.md`.
- Tests: `tests/storybook.test.mjs` (K10.1 to K10.5, K10.8, K10.9 on the relay example: rules by group, sources linked, deviations counted per rule, retired folded, the question on the Needs you line, the chip row and "out of date"), `tests/smoke.test.mjs` (K10.6, K10.7 in a browser at 1280×800 and 390×844, skipped without Playwright), `tests/style.test.mjs` (`readDeviations`).
- No schema change, nothing new written to disk: the page is drawn from `STYLE.md` and the briefs at build time. Projects get it when they copy the new `assets/*.mjs` into `kit/`.
- Built on top of PR 37 (full, reusable screens): the Style page and the review chip are storybook chrome, so they use the storybook's own shell classes, not app screens.

## Left out

- Editing a rule from the storybook. Rules change only through the Designer's learn mode, in a PR.
- Answering the Designer's question in the storybook. The answer goes where the owner gives feedback today (the PR, the artifact, the thread) and becomes a decision or a rule.
- A per-rule history across commits ("this rule changed 3 times"). Retired rules and the sources line cover it for now.
- Kits without a `STYLE.md`: no Style entry at all, not an empty page.

## Assumed

- The entry sits under Decisions, because both are things the owner decided; the Design kit stays first.
- "Bent in" counts deviations from the newest review of each story only, so an old deviation that a later version fixed doesn't count.

## Decided

- D-27 The Designer's open questions for the owner show as one line each in Needs you on the storybook's home, and leave once a newer review of that story is recorded.
- D-28 A rule's row on the Style page shows its full text, on desktop and phone alike.

## Open

- Approve this flow, or mark changes on it.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | f2f339f7 | S4 steps 1, 2, 6: a bent rule's chip squeezed its text into a narrow column; text and source now run under the chip (kit.css `.dec`) · S5 step 6: the phone page had a filter but no sort; By group / Most bent now sits beside the filter · S1 step 4: S-numbers in the review panel are small mono tags, as on the Style page · step 6: folded group headers were 40px tall on the phone, now 44px · step 7: the decision hit cut its own match ("draw…"); the story name now gives way first · step 2: the retired S6 was "rewritten as S6", reusing its number; now S30 | S6 steps 1, 2, 6: "bent in N stories" is a chip in a list row, because it is a count that opens the deviations, not a status | none |
