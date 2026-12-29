---
flow: follow-decisions
title: Write each story against the decisions already made
short: Follow decisions
number: 21
preset: blueprint
roles: [product owner, story writer, story reviewer]
sources:
  - Itai (2026-12-29), "we want to concentrate on the feedback and improve based on the feedback if it's good"
  - A review by an agent that used Kitflow on a large product, and a count of the contradictions it found
  - Itai (2026-12-29), "I approve the brief, build the story, review it, see that another Opus agent approves it, then let's build it"
depends_on: [flow-agent-commands, flow-data-model-page, flow-connected-stories]
stores_data: no
epic: 62
section: map
icon: info
issues: [87]
status: approved
prs: [88]
version: 2
screens_after: { storybook: same }
---

## Story

As a product owner, I answer a question once and every later story follows my answer, or tells me that it wants to change it. I never approve two stories that disagree without being told.

## Screens

Starts from: Storybook › Decisions

1. **Read a decision with what it touches.** The Decisions page shows each decision, what it is about, the decision it replaced, and the stories that follow it. (K21.1)
2. **See which earlier decisions a new story follows or changes.** Before you approve a story, it lists them in the main list's own words. A change to an earlier decision is asked as a question, never made quietly. (K21.2, K21.3)
3. **Replace a decision and see who still follows the old one.** Those stories are listed under Needs you until each one follows the new decision or says why nothing changes. Approved screens are never edited. (K21.4)
4. **Ask from the terminal.** A writer or reviewer asks for the decisions that touch a story, a table or a word, and gets each with its stories. It goes by words, and says so. The writer and the reviewer hold a story against the whole list. The reviewer also holds its checks against each other and its screens, and quotes both sides of any disagreement. (K21.5, K21.7)
5. **Stop a number that means two things.** The build fails when a story waiting for approval uses a decision's number for something else, and prints both. An approved story gets one summary line instead. (K21.6)

## How it is written

- A decision's row in `stories/decisions.md` gets one optional cell, **About**: tables or plain words, `limits, agents`. A list without the column works as before, and a decision without it is found by its own words and its story.
- A replaced decision says `(superseded by D-16)` in its own row, as today. Nothing else is written by hand: what it replaced and who follows it are worked out.
- A brief lists what it follows under `## Follows`, by number: `- D-12`, `- changes D-9: agents may lower a limit`. The words come from the main list; text after the number is a note.
- Numbers under Follows, Decided and Connects to, in depends_on, and at the start of an entry in the page's Decided list, count as followed. Numbers in sentences, samples and screens don't.
- Only an entry that starts with a number in a Decided list is compared with the main list. It fails when they share fewer than one word in five.
- A change is settled once a decision the story cites has replaced the old one. After a no, the story follows the old one.
- A story that cites both the old decision and the new one has dealt with it. `story-revise` adds that line to the story the old decision came from.

## Code hygiene

- `core/assets/decisions.mjs` (NEW) reads the list, who follows what, what was replaced and what a number means; owns the verb decisions
- `core/assets/ask.mjs` (changed) sends decisions there
- `core/assets/validate.mjs` (changed) the optional About cell; the errors and the summary line
- `core/assets/storybook.mjs` (changed) the Decisions page and Needs you
- `core/assets/story-page.mjs` (changed) the earlier decisions on a story's page
- `core/assets/build.mjs` (changed) hands the page and its markdown twin the list's words
- `core/assets/whats-new.mjs` (changed) one row for the release
- `core/assets/pages.mjs`, `core/assets/search.mjs` (changed) a number alone gets its words; search reads About
- `core/assets/update.mjs` (changed) decisions.mjs joins the kit's scripts, in both plugins and the examples
- `story-interview, story-reviewer, both plugins; core/skills/story-revise` (changed) what to hold against what, and what to write down
- `story-anatomy.md, kit-anatomy.md, README.md` (changed) the About cell, Follows and the command
- `kit/` (changed) kit 1.11: a decision with what it is about and who follows it
- `tests/decisions.test.mjs` (NEW) K21.1 to K21.6; `tests/instructions.test.mjs` (changed) K21.7
- No schema change, no migration and no index file.

## Follows

- D-1
- D-25: the same rule for approved stories, one summary line

## Connects to

- changes flow-storybook-shell: a decision on the Decisions page names what it is about and who follows it, and Needs you lists stories that follow a replaced one
- relates flow-context-scout: the same goal, reached by the writer and reviewer who already run, without another agent

## Left out

- A separate file of rules. It would repeat the decisions.
- A build that judges whether two decisions disagree. It can check numbers and links; meaning takes a reader.
- An extra agent. Story 7 proposed one that looks for contradictions, and it was dropped on December 28. The writer and reviewer who already run do it.
- Shared example people and numbers. They come later.

## Assumed

- A decision without data named is still found by its words and by the story it came from, so old lists work without edits.
- A story cites only the number. The page fills in the words.
- What a decision is about is written once, by whoever adds the row. Kitflow never guesses it.
- (added while drawing) The examples are made up for Relay, the example app that ships with Kitflow.

## Trial

Twelve runs on two made-up products: every run found all 16 planted contradictions, with and without the question, for 393,000 to 422,000 tokens. No clear difference, so the question left the instructions (D-53).

## Decided

- D-52
- D-53

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | 3734142d e695:9172 d535:09bd 0c14:8b3b 7447:5f4d 24b8:a631 storybook@6=6aa1 | S6 step 2: "would change" was a badge in a list, now an amber dot and the word · Steps 1 and 2: headlines moved sideways between D-9 and D-12, now every number takes the same width (`kit.css`) · Step 2: the small screens' limit bar was blue past 80% while the text says amber, now amber; the same spend read 82% of both $40 and $36, now 91% of $36 · Steps 4 and 5, phone: wrapped terminal lines fell under the wrong column, now they line up | none | none |
| 2 | 2026-12-29 | 3bc5ea2 | 535a363f e695:9172 d535:09bd 0c14:8b3b 7447:a89a 24b8:a631 storybook@6=6aa1 | Step 4: each decision and the facts under it were one grey block, now the facts are muted · Step 4, phone: the note beside the second command broke across two lines after a gap, now it has its own line above the command · Step 4: "It goes by words, and says so" now says what that means, it can miss a decision written in other words · Step 4: the line under the caption said a writer or reviewer asks the question, now anyone can | none | none |

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-29 | approved | The trial it asked for: "If the trial shows no clear difference, … the lookup leaves the instructions" (D-53), and it showed none | 87 |
