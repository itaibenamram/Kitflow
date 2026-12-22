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
stores_data: no
epic: 39
issues: [38]
status: for approval
version: 1
---

## Story

As a product owner, I open the storybook and read the rules my comments made, grouped the way the agents read them, each with my own words and where I said them. I see which stories bent a rule and why, and when the Designer has a question only I can answer, it waits for me under Needs you, so I never have to dig through PR comments to find it.

## Screens

Starts from: Storybook › sidebar › Decisions (the page beside it today)

1. **Style page, desktop.** A "Style" entry under Decisions in the sidebar opens the page. Its head says what it is in one line ("29 rules from your comments · 4 retired · STYLE.md @a1b2c3d") with a filter box and a sort (by group, the default, or most bent). The rules follow in their file's groups (Words, Layout, Look, Phone and feedback), each group folding. A rule is one row: its S-number as a small mono tag, its title in bold, its text, and its source in faint text under it, with a story the source names linked by that story's name. (K10.1, K10.2)
2. **A rule that was bent.** A rule some story deviated from carries "bent in 2 stories" at the end of its row; it opens to one line per deviation: the story's name, its version and the Designer's reason. Retired rules sit folded at the end, each with what replaced it, struck through. (K10.3)
3. **Needs you on home.** The Designer's open "for owner" questions show as one line each in Needs you ("Designer asks on Hand off work: Cancel and Not now both close the sheet. Keep both?"), opening the story. A question leaves Needs you once a newer review of that story is recorded. (K10.4)
4. **A story's design review.** On a story page inside the storybook, a chip row under the title reads "Designer: 6 fixed · 2 deviations · 1 for you · STYLE @fbdb371", opening a panel with the review's three lists. A review older than the story's screens reads "review out of date" in grey, never as a warning. (K10.5)
5. **Phone.** The Style page is the same list in one column: groups folded except the first, the filter on top, the rule's text under its title, "bent in" as a tap that opens the lines. Search (/ or ⌘K) finds a rule by its S-number or words from anywhere. (K10.6, K10.7)

## Code hygiene

- Changed: `core/assets/storybook.mjs` (the `#style` view, its sidebar entry, the Needs you lines, the design review chip and panel, search entries for rules), `core/assets/build.mjs` (passes the parsed rulebook and each story's reviews to `storyIndex`), `core/assets/validate.mjs` (`readDeviations`: splits a review's cells on " · " and reads the S-number each item starts with; one parser with `parseStyle` and `readDesignReviews`), synced copies in both plugins and the three kits.
- Tests: `tests/storybook.test.mjs` (K10.1 to K10.5 on the relay example: rules by group, sources linked, deviations counted per rule, retired folded, Needs you line, the chip and "out of date"), `tests/smoke.test.mjs` (K10.6, K10.7 in a browser at 1280×800 and 390×844, skipped without Playwright), `tests/style.test.mjs` (`readDeviations`).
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

## Open

- Approve this story brief, or tell me what to change.
- Should the Designer's questions sit in Needs you on home (proposed), or only on the story's own page? Proposed: Needs you, since a question that waits there gets answered.
- Should a rule's row show its full text (proposed), or only the title with the text on tap? Proposed: full text on desktop; on a phone the text is under the title too, because rules are short.
