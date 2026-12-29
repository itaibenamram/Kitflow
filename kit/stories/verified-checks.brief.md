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
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 9
section: proof
issues: [11, 17, 18, 29]
status: shipped
prs: [14, 19, 30]
version: 4
---

## Story

As a product owner, I look at a story and see which checks were proven, with the screenshot or test that proves them, and which are unproven. I see one sentence and one red, never a wall of warnings. As a coding agent, once the kit asks for proof, I can't close out a story until its checks are proven, and the build tells me exactly which ones. A check must never read as done just because someone typed "done"; and turning this on must never make a working kit look broken.

## Screens

Starts from: Storybook › Checks

1. **Checks with proof.** One proof chip per check: proven (green), unproven (grey), failed (red); the evidence is behind the chip. "done" with no evidence is unproven. (K2.1, K2.2)
2. **Story facts.** The story header reads "4 of 6 proven · 1 unproven · 1 failed", and each step's check chips show the same states. (K2.3)
3. **Needs you.** One rolled-up line, "2 stories built, not proven", that expands to the stories with their PR numbers. (K2.4)
4. **Verify run.** `kitflow:verify <story>`, run on request only, runs each check's evidence and writes pass or fail, the date, the commit and who ran it into checks.md. (K2.5)
5. **Turning it on.** `proof: off | show | require` in kit.brief.md, `show` by default. On the first build, existing done rows read grey "unproven" with one console line and one command, never 52 warnings. (K2.6, K2.8)
6. **The gate (`proof: require`).** When a story's checks are all done or its PR has merged, the build fails while any check is unproven or failed, and names each one. Evidence must exist: the test file and name, the screenshot file, the commit. (K2.7, K2.9)
7. **After a squash merge, and in CI (v3).** `--record <ID> pass "<evidence>" --sha <commit>` records proof against the squash commit on main without checking it out, and refuses a commit that doesn't resolve. In a shallow clone (CI's default `fetch-depth: 1`) the build says in one line that proof can't be checked by git and to fetch with depth 0, instead of calling checks unproven. (K2.10, K2.11)
8. **A story built across several PRs (v4).** The story stays `in development` with each PR in `prs` until its last part ships. Until then the gate holds only delivered checks: marked done, and any `PR #N` they name as evidence has merged. The rest are still to build; the build names them and never fails for them. `shipped` holds every check; an `approved` story with a merged PR is held to every check and told to set `in development`. (K2.12)

## Data model

- A **Story** has many **Checks**, is built in one or more **PRs** (`prs`), and the kit has one **proof** setting.
- A **PR** is merged when git has its merge or squash commit. While the story is in development, a Check whose Evidence names an unmerged PR waits for it.
- A **Check** has a status (not started, partly, done), zero or more **Evidence** and at most one latest **Verification**.
- **Evidence** is a screenshot path, a test (file and name), or a PR number. Screenshots are preferred for anything on screen.
- A **Verification** has a result (pass, fail), a date, the commit it ran on (HEAD, or the one `--sha` names), and who ran it.
- checks.md becomes: `| ID | Check | Status | Flow | Evidence | Verified |`, where Verified is `pass 2026-12-01 @abc1234 by agent` or blank.

## Code hygiene

- v4 (#29): `assets/validate.mjs` (`storyGate()` holds only delivered checks while a story is in development, changed or reopened; the error names what is still to build, and tells an approved story with a merged PR to set in development), `skills/story-build/SKILL.md`, `skills/verify/SKILL.md`, `README.md`, `tests/verify.test.mjs` (K2.12; K2.7 updated), `tests/storybook.test.mjs` (the marketplace entry may leave out the version). Four manifests 0.12.0. No migration.
- v3 (#17, #18): `assets/validate.mjs` (`gitFacts()` knows a shallow clone; proof and the gate don't judge by git there, one line says so; `recordArgs()` and `--sha` through `git rev-parse --verify`), `skills/verify/SKILL.md` (when to use `--sha`; CI needs `fetch-depth: 0`), `tests/verify.test.mjs` (K2.10, K2.11), `README.md`. No migration.
- Added: `skills/verify/SKILL.md` (the verify step), `tests/verify.test.mjs`.
- Changed: `assets/validate.mjs` (proof states, evidence must exist, the gate under `proof: require`), `assets/build.mjs` (reads `proof:`; one summary line), `assets/storybook.mjs` (proof chip, story counts, rolled-up Needs you), `skills/kit-interview/SKILL.md` (the `proof:` question), `skills/story-build/SKILL.md` (agents name evidence when they build), `README.md`.
- Not added: no hook. The build line after each edit is the reminder.
- Migration: checks.md gains two optional columns; nothing is rewritten. Existing done rows read as grey "unproven". `proof:` missing means `show`.
- Tests: unproven vs proven, evidence existence, the rolled-up Needs you line, `off` changes nothing, the gate fires on merged PRs under `require` only, four-column checks.md still builds.

## Modules

- **Key decisions:** one `proof:` dial like the tracker toggle; friction lands on the agent at build time, the owner sees one sentence; no stale detection and no hook in this version.
- **Contract:** the Verified cell `pass|fail <date> @<short sha> by <who>`.
- **Edge cases:** a story built across several PRs (in development: only delivered checks held), a check done on a PR not merged yet (waits for it), an evidence file that doesn't exist (unproven), a commit that doesn't resolve (unproven; record again with `--sha`), a shallow clone (one line, proof not judged by git), no Playwright (verify asks for a screenshot path), a kit with `proof: off` (today's behaviour).

## Left out

- Stale detection when code changes after a check was proven. Shared files and squash-merges make it noisy; it can come back as an opt-in once the verified commit survives a merge.
- A hook that reminds after each commit.
- Running the product's tests from the storybook page.

## Assumed

- Playwright is available where verify drives the app; when it isn't, verify asks for a screenshot instead.

## Decided

- D-6 An unproven check counts as not verified everywhere.
- D-10 "Built, not proven" shows in Needs you as soon as the PR merges, as one rolled-up line.
- D-11 Proof is a kit setting, proof: off, show or require, show by default; Sunup uses require.
- D-12 No stale detection and no post-commit hook in this version; replaces D-5 and D-7.
- D-13 Existing done rows read as grey unproven, never amber; the owner-facing word is unproven, not claimed.
- D-14 Under require, the gate fires when all checks are done or the story's PR has merged, not only on shipped.
- D-15 Evidence must exist: the test file and name, the screenshot file, the commit; otherwise the check is unproven.
- D-17 In a shallow clone proof doesn't judge by git: the build says so in one line, and under require the gate is off for that build.
- D-18 --record --sha records proof against a given commit, such as the squash commit on main; it must resolve.
- D-23 A story built across several PRs stays in development until the last part ships; until then the gate holds only checks marked done whose PR evidence, if any, has merged. Shipped holds every check.

## Open
- Issue #29 asked for this (2026-12-04, Itai: "Handle issue 29"). v4 takes the in-development state and keeps the per-check option small: a check names the PR that delivers it as evidence, and waits for it.

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-01 | approved | "A fine line between being helpful and being annoying": Fable's review cut stale and the hook, added the proof dial | 11 |
| v2 | 2026-12-01 | shipped | Issues #17 and #18 from Sunup: proof can't be recorded on the squash commit, and a shallow CI clone flips the result | 11 |
| v3 | 2026-12-01 | shipped | Issue #29 from Sunup: proof: require failed on a story whose part 1 merged, for checks not built yet | 11, 17, 18 |
