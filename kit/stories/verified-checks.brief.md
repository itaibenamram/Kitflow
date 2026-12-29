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
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 9
section: proof
issues: [11, 17, 18, 29, 68]
status: approved
prs: [69]
screens_after: { storybook: 6, story: 5 }
version: 5
---

## Story

As a product owner, I see which checks are proven, with the test or screenshot that proves them, and whether a story is really finished, without anyone keeping its status up to date. As a coding agent, I record proof once, in the same pull request as the code, and the build tells me what is missing before the merge. A check must never read as done just because someone typed "done".

## Screens

Starts from: Storybook › Checks

1. **See what proves a check.** A chip opens to the test or screenshot, the result, the date and who ran it. No commit. (K2.1, K2.2, K2.9)
2. **See finished stories that nobody proved.** Four finished Sunup stories that still say approved read "built, not proven" and share one line under Needs you. Being built says when pull requests merged and checks are still to build. (K2.4, K2.13, K2.16)
3. **Record proof with the code.** Recorded on the branch, in the same pull request. A pass marks the check done. (K2.5)
4. **Catch unproven work before the merge.** Under `proof: require`, a check marked done must be proven at once; checks still to build never fail the build. (K2.7, K2.8)
5. **Watch the story ship by itself.** One merge, no edit to the story, and it reads shipped. (K2.3, K2.14)
6. **Follow a story built in parts.** In development until the last check is done and the last pull request has merged. (K2.12)
7. **Upgrade without rewriting anything.** Old records count, one summary line, and a clone without history takes merges as done and says so. (K2.6, K2.11, K2.15)

## Checks

- K2.1 done without existing evidence shows as unproven and counts as not proven everywhere
- K2.2 a proof chip opens to its evidence, result, date and who ran it
- K2.3 a story shows proven, unproven and failed counts in one sentence, and its step chips match
- K2.4 built-but-unproven stories roll up into one Needs you line with their PRs, shown as soon as the PR merges
- K2.5 recording a pass writes the evidence, result, date and who ran it, needs no commit, and marks the check done
- K2.6 after upgrading, existing done rows read grey unproven and the build prints one summary line
- K2.7 under require, the build fails while a check marked done is unproven or any check failed, before the merge as well as after; a story that names no pull request or merged before require only warns
- K2.8 proof: off leaves proof out, show only warns, require adds the gate
- K2.9 evidence that doesn't exist (a test or a screenshot) makes the check unproven
- K2.11 in a clone without its history, proof reads the same, named pull requests are taken as merged, and one warning says so
- K2.12 a story built across several pull requests stays in development until its last check is done and its last pull request has merged
- K2.13 an approved story whose checks are all done, but not all proven, reads built, not proven, with nobody editing its brief
- K2.14 once every check is proven and its pull request merges, the next build reads shipped, with no edit to the story
- K2.15 a record that names a commit still counts, whether or not that commit exists
- K2.16 when every named pull request has merged and checks are still to build, the build and Being built say so

Dropped: K2.10, recording against another commit.

## Data model

- A **Story** has many **Checks** and is built in zero or more **Pull requests** (`prs`). Draft, for approval, approved, changed and reopened are written; every later status is worked out, and only once the story is approved.
- A **Check** is not started, partly or done, names zero or more pieces of **Evidence**, and has at most one **Last run**. A recorded pass marks it done.
- **Evidence** is a test (file and name) or a screenshot that exists. A new pass can't rest on a pull request number alone; old ones still count.
- A **Last run** has a result, a date and who ran it. A commit in an old one is read and ignored.
- A **Pull request** is merged when git has its merge or squash commit.

## Code hygiene

- Changed: `core/assets/validate.mjs` (parseVerified, proofOf, recordVerified, and storyState, one function for the status and the gate; commit lookups removed), `storybook.mjs`, `story-page.mjs`, `map.mjs`, `search.mjs`, `pages.mjs`, `build.mjs`, the verify, story-revise, story-build and story-interview skills in both plugins (text the build replaces goes), both `commands/story.md`, `.github/workflows/test.yml` (a comment), `README.md`, `kit/STYLE.md` (S2), `tests/verify.test.mjs`, `tests/lifecycle.test.mjs`, `tests/smoke.test.mjs`.
- After the code: base screens `storybook.v6`, `story.v5`.
- Migration: none. No row or brief is rewritten.
- The changed instructions are tried on the same story with two models before they ship.

## Modules

- **Key decisions:** what proven means, when it is recorded, who writes what, the dial.
- **Contract:** how the status is worked out; the Verified cell with an optional, ignored commit.
- **Edge cases:** old statuses, merges git can't recognise, a closed pull request, turning require on, `--sha`, code changed after a pass, no pull requests, a new version of a shipped story, stories from before require, games.

## Left out

- Checking that a test still passes after the code changes. The project's own tests do that.
- Running a project's tests from the storybook page.
- Asking GitHub about a pull request; merges are read from git, as today.
- A reminder after each commit.

## Decided

- D-6 An unproven check counts as not verified everywhere.
- D-10 "Built, not proven" shows in Needs you as soon as the PR merges, as one rolled-up line.
- D-11 Proof is a kit setting, proof: off, show or require, show by default; Sunup uses require.
- D-12 No stale detection and no post-commit hook in this version; replaces D-5 and D-7.
- D-13 Existing done rows read as grey unproven, never amber; the owner-facing word is unproven, not claimed.
- D-42 A check is proven by a test or screenshot that exists and a last run that passed. No commit is recorded; the one in an old record is read and ignored.
- D-43 The build works out where a story stands after its approval: in development, built (not proven) or shipped. Nobody writes those words.
- D-44 Under require, a check marked done and not proven fails the build at once, before the merge as well as after; checks still to build never do.
- D-45 In a clone without its history, proof reads the same, named pull requests are taken as merged, and unproven checks only warn.

Replaced: D-14, D-15, D-17, D-18, D-23.

## Open

Approved (Itai, 2026-12-29).

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-01 | approved | "A fine line between being helpful and being annoying": Fable's review cut stale and the hook, added the proof dial | 11 |
| v2 | 2026-12-01 | shipped | Issues #17 and #18 from Sunup: proof can't be recorded on the squash commit, and a shallow CI clone flips the result | 11 |
| v3 | 2026-12-01 | shipped | Issue #29 from Sunup: proof: require failed on a story whose part 1 merged, for checks not built yet | 11, 17, 18 |
| v4 | 2026-12-04 | shipped | Plan for the next version, approved 2026-12-29: proof recorded twice per story, and a status somebody has to type, so four finished Sunup stories still said approved | 11, 17, 18, 29 |

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 5 | 2026-12-29 | fbdb371 | fe3aa324 3481:507f b815:eb0d d638:1f4b ee86:8045 50e8:6c6a fc36:f28a 307d:183f story@3=85a4 storybook@4=2033 | Step 2 phone: names were cut and the reason was missing, now the name wraps with its reason under it (new kit part) · S5 step 2: home had only 3 of its 8 sections and no sort, now whole · step 1 phone: folded stories say their counts, step links are 44 points tall · step 1: step links were larger than the check text, and the line saying what is missing was too faint · steps 3 and 7: the record was cut off before the result, now it wraps · steps 5 and 6: each check sits closer to its own heading · step 6: H2.6 says not started, so it no longer looks unproven · Open for you: the question broke into two columns | none | none |
