---
flow: verified-checks
title: Trust that every check was really verified
number: 2
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, data and contract, edge cases, file layout and gates]
sources:
  - Itai's comment on the Checks table (2026-12-01): "an agent didn't check, he doesn't get reprimanded, and we don't know if the product answers the check"
  - Sunup checks.md: 52 done, 50 not started, 4 partly; no story marked shipped
  - skills/story-build/SKILL.md "When the code is built from a story"
  - Independent review by Fable (2026-12-01), asked for by Itai: "a fine line between being helpful and being annoying"
  - Issues #17 and #18 (v3), seen in Sunup's story H12 with Kitflow 0.8.1 and proof: require
  - Issue #29 (v4), seen in Sunup flows 22 and 16 (watchlist): the publish went red after part 1 of a story merged
  - Itai (2026-12-28), "I agree with your recommendation" to the scope of the next version, and (2026-12-29) "ok." to its list; simpler proof first, seen as a story before any code
  - Sunup on Kitflow 0.31 (v5); all five code pull requests of one story were followed by a second one only for proof, and four finished stories still say approved
  - An agent's review of Kitflow on a real project (Itai, 2026-12-30): "Kitflow can create an illusion of completion"; reproduced on 0.44.1, issue #96
  - Itai (2026-12-30), "So just ensure that the scripts are repo agnostic. I think that's the most important thing, because some repos have their own scripts to run it"
  - Itai (2026-12-30), "I agree. so scope 0.45, lets develop it and ship it today", with proof you can believe as one of its three parts
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 9
section: proof
issues: [11, 17, 18, 29, 68, 96]
prs: [97]
status: for approval
version: 6
---

## Story

As a product owner, I see which checks are proven, how each one was proven, and whether a story is really finished, without anyone keeping its status up to date. As a coding agent, one command runs every check of my story, says what failed and what to do next. A result that somebody typed must never look like one that Kitflow ran.

## Screens

Starts from: Storybook › Checks

1. **See how each check was proven.** Run with nothing replaced reads proven; on stand-ins, picture and typed say so and are counted. (K2.1, K2.2, K2.9, K2.18, K2.21)
2. **See finished stories that nobody proved.** They read "built, not proven" and share one line under Needs you. (K2.4, K2.13, K2.16)
3. **Run a story's proof with one command.** One line per check, what went wrong, the next command. A line in the brief says how tests run in any other language. (K2.5, K2.17, K2.26)
4. **Press the story in the real app.** The path you play is a line in the brief; Kitflow presses it and looks for the result. (K2.19)
5. **Catch unproven work before the merge.** Under `proof: require`, plus one command that runs every proven check again. (K2.7, K2.8, K2.20)
6. **Watch the story ship by itself.** One merge, no edit to the story, and it reads shipped. (K2.3, K2.14)
7. **Follow a story built in parts.** In development until the last check is done and the last pull request has merged. (K2.12)
8. **Upgrade without rewriting anything.** Old records count, review pictures are safe, and generated pages fold away in a pull request. (K2.6, K2.11, K2.15, K2.22, K2.23, K2.24, K2.25)

## Checks

- K2.1 done without existing evidence shows as unproven and counts as not proven everywhere
- K2.2 a proof chip opens to its evidence, result, date and who ran it
- K2.3 a story shows proven, unproven and failed counts in one sentence, and its step chips match
- K2.4 built-but-unproven stories roll up into one Needs you line with their PRs, shown as soon as the PR merges
- K2.5 recording a pass writes the evidence, result, date and who ran it, needs no commit, and marks the check done
- K2.6 after upgrading, existing done rows read grey unproven and the build prints one summary line
- K2.7 under require, the build fails while a check marked done is unproven or any check failed, before the merge as well as after; a story that names no pull request or merged before require only warns
- K2.8 proof: off leaves proof out, show only warns, require adds the gate
- K2.9 evidence that doesn't exist (a test, a walk or a screenshot) makes the check unproven
- K2.11 in a clone without its history, proof reads the same, named pull requests are taken as merged, and one warning says so
- K2.12 a story built across several pull requests stays in development until its last check is done and its last pull request has merged
- K2.13 an approved story whose checks are all done, but not all proven, reads built, not proven, with nobody editing its brief
- K2.14 once every check is proven and its pull request merges, the next build reads shipped, with no edit to the story
- K2.15 a record that names a commit still counts, whether or not that commit exists
- K2.16 when every named pull request has merged and checks are still to build, the build and Being built say so
- K2.17 one command runs a story's tests and records what it saw them do, pass or fail; a pass on a test Kitflow can run can't be typed
- K2.18 each proven check says how: run, on stand-ins, by picture or typed, and the story counts all but the first
- K2.19 a walk presses the story's path in the running app and passes only on a result that wasn't there just before the last press
- K2.20 one command runs every proven check again, records nothing, and fails when one no longer passes
- K2.21 an empty or broken picture proves nothing
- K2.22 new review pictures replace the old ones only when all are taken, steps not retaken keep theirs, and a review made without pictures is offered again
- K2.23 in the clone a pull request is built in, that pull request counts as open
- K2.24 generated pages are marked as generated, and two stories' new checks and decisions merge without a conflict
- K2.25 checks that passed but aren't marked done get one line in the build
- K2.26 the project says how its tests run, its app starts and somebody signs in, by a line in the brief or a function in kit/project.mjs, so any language and any repository works

Dropped: K2.10, recording against another commit.

## Data model

- A **Story** has many **Checks** and is built in zero or more **Pull requests** (`prs`). Draft, for approval, approved, changed and reopened are written; every later status is worked out, and only once the story is approved.
- A **Check** is not started, partly or done, names zero or more pieces of **Evidence**, and has at most one **Last run**. A recorded pass marks it done.
- **Evidence** is a test (file and name), a walk from the brief, or a screenshot that exists. A new pass can't rest on a pull request number alone; old ones still count.
- A **Last run** has a result, a date, who ran it, and whether Kitflow saw it run, with what was replaced. A commit in an old one is read and ignored.
- A **Pull request** is merged when git has its merge or squash commit.

## Code hygiene

- Version 6 adds `core/assets/verify.mjs` and `core/assets/walk.mjs`, and changes `validate.mjs`, `shots.mjs`, `work.mjs`, `update.mjs`, `adapters.mjs` (the project's own runTests, startApp and signIn), `build.mjs` (writes `kit/.gitattributes` once), the proof chip in `storybook.mjs`, the verify, story-build, story-interview and story-reviewer instructions, and `tests/run-proof.test.mjs` (new). The rest below is version 5.
- Changed: `core/assets/validate.mjs` (parseVerified, proofOf, recordVerified, and storyState, one function for the status and the gate; commit lookups removed), `storybook.mjs`, `story-page.mjs`, `map.mjs`, `search.mjs`, `pages.mjs`, `build.mjs`, the verify, story-revise, story-build and story-interview skills in both plugins (text the build replaces goes), both `commands/story.md`, `.github/workflows/test.yml` (a comment), `README.md`, `kit/STYLE.md` (S2), `tests/verify.test.mjs`, `tests/lifecycle.test.mjs`, `tests/smoke.test.mjs`.
- After the code: base screens `storybook.v6`, `story.v5`.
- Migration: none. No row or brief is rewritten.
- The changed instructions are tried on the same story with two models before they ship.

## Modules

- **Key decisions:** what proven means, when it is recorded, who writes what, the dial.
- **Contract:** how the status is worked out; the Verified cell with an optional, ignored commit.
- **Edge cases:** old statuses, merges git can't recognise, a closed pull request, turning require on, `--sha`, code changed after a pass, no pull requests, a new version of a shipped story, stories from before require, games.

## Left out

- Knowing by itself that code changed since a check passed; running the proof again answers that.
- Judging whether a test is a good one; the reviewer reads it.
- Comparing the drawing with the app, picture against picture.
- Running a project's tests from the storybook page.
- Asking GitHub about a pull request; merges are read from git, as today.
- A reminder after each commit.

## Decided

- D-6 An unproven check counts as not verified everywhere.
- D-10 "Built, not proven" shows in Needs you as soon as the PR merges, as one rolled-up line.
- D-11 Proof is a kit setting, proof: off, show or require, show by default; Sunup uses require.
- D-12 No stale detection and no post-commit hook in this version; replaces D-5 and D-7.
- D-13 Existing done rows read as grey unproven, never amber; the owner-facing word is unproven, not claimed.
- D-42 A check is proven by a test, a walk or a screenshot that exists and a last run that passed. No commit is recorded; the one in an old record is read and ignored.
- D-43 The build works out where a story stands after its approval: in development, built (not proven) or shipped. Nobody writes those words.
- D-44 Under require, a check marked done and not proven fails the build at once, before the merge as well as after; checks still to build never do.
- D-45 In a clone without its history, proof reads the same, named pull requests are taken as merged, and one warning says so.
- D-60 A pass on a test or a walk comes from running it. Results typed before this version keep counting and read typed.
- D-61 Every proven check says how it was proven. Stand-ins and pictures are shown and counted, and never stop a build.
- D-62 A walk presses the story's path in the running app, and what it must see can't already be there just before the last press.
- D-63 Generated pages stay in Git, marked as generated.
- D-64 How a project runs its tests comes first: its own kit/project.mjs, then the command in its brief, then the runners Kitflow knows. Kitflow reads the report, not the tool.

Replaced: D-14, D-15, D-17, D-18, D-23.

## Open

- Approve this flow, or mark changes on it.

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-01 | approved | "A fine line between being helpful and being annoying": Fable's review cut stale and the hook, added the proof dial | 11 |
| v2 | 2026-12-01 | shipped | Issues #17 and #18 from Sunup: proof can't be recorded on the squash commit, and a shallow CI clone flips the result | 11 |
| v3 | 2026-12-01 | shipped | Issue #29 from Sunup: proof: require failed on a story whose part 1 merged, for checks not built yet | 11, 17, 18 |
| v4 | 2026-12-04 | shipped | Plan for the next version, approved 2026-12-29: proof recorded twice per story, and a status somebody has to type, so four finished Sunup stories still said approved | 11, 17, 18, 29 |
| v5 | 2026-12-29 | shipped | "This one hurts. so take it seriously" (Itai, 2026-12-30): a story read proven and shipped with nothing run | 11, 17, 18, 29, 68 |

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 5 | 2026-12-29 | fbdb371 | fe3aa324 3481:507f b815:eb0d d638:1f4b ee86:8045 50e8:6c6a fc36:f28a 307d:183f story@3=85a4 storybook@4=2033 | Step 2 phone: names were cut and the reason was missing, now the name wraps with its reason under it (new kit part) · S5 step 2: home had only 3 of its 8 sections and no sort, now whole · step 1 phone: folded stories say their counts, step links are 44 points tall · step 1: step links were larger than the check text, and the line saying what is missing was too faint · steps 3 and 7: the record was cut off before the result, now it wraps · steps 5 and 6: each check sits closer to its own heading · step 6: H2.6 says not started, so it no longer looks unproven · Open for you: the question broke into two columns | none | none |
| 6 | 2026-12-30 | 3bc5ea2 | a8f87fd8 f467:f13d b815:eb0d 1687:2eb7 272e:93ba ee86:fd32 50e8:6c6a fc36:f28a 307d:9f20 story@3=85a4 storybook@4=2033 storybook@6=6aa1 | Two rounds by a fresh story reviewer; the second at steps 1, 3 and 4 only, with step 1 the only new screen and no separate Designer run · steps 3 and 4: the samples now use the same checks as step 1 and print what the command prints · "in the real app" said too much: a test with nothing replaced reads the same | none | none |
