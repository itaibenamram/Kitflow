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
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 9
issues: [11]
status: for approval
prs: []
version: 2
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

## Data model

- A **Story** has many **Checks**, and the kit has one **proof** setting.
- A **Check** has a status (not started, partly, done), zero or more **Evidence** and at most one latest **Verification**.
- **Evidence** is a screenshot path, a test (file and name), or a PR number. Screenshots are preferred for anything on screen.
- A **Verification** has a result (pass, fail), a date, the commit it ran on, and who ran it.
- checks.md becomes: `| ID | Check | Status | Flow | Evidence | Verified |`, where Verified is `pass 2026-12-01 @abc1234 by agent` or blank.

## Code hygiene

- Added: `skills/verify/SKILL.md` (the verify step), `tests/verify.test.mjs`.
- Changed: `assets/validate.mjs` (proof states, evidence must exist, the gate under `proof: require`), `assets/build.mjs` (reads `proof:`; one summary line), `assets/storybook.mjs` (proof chip, story counts, rolled-up Needs you), `skills/kit-interview/SKILL.md` (the `proof:` question), `skills/story-build/SKILL.md` (agents name evidence when they build), `README.md`.
- Not added: no hook. The build line after each edit is the reminder.
- Migration: checks.md gains two optional columns; nothing is rewritten. Existing done rows read as grey "unproven". `proof:` missing means `show`.
- Tests: unproven vs proven, evidence existence, the rolled-up Needs you line, `off` changes nothing, the gate fires on merged PRs under `require` only, four-column checks.md still builds.

## Modules

- **Key decisions:** one `proof:` dial like the tracker toggle; friction lands on the agent at build time, the owner sees one sentence; no stale detection and no hook in this version.
- **Contract:** the Verified cell `pass|fail <date> @<short sha> by <who>`.
- **Edge cases:** an evidence file that doesn't exist (unproven), a commit that doesn't resolve (unproven), no Playwright (verify asks for a screenshot path), a kit with `proof: off` (today's behaviour).

## Left out

- Stale detection when code changes after a check was proven. Shared files and squash-merges make it noisy; it can come back as an opt-in once the verified commit survives a merge.
- A hook that reminds after each commit.
- Running the product's tests from the storybook page.

## Assumed

- Playwright is available where verify drives the app; when it isn't, verify asks for a screenshot instead.

## Decided

- D-6 An unproven check counts as not verified everywhere.
- D-10 "Built, not proven" shows in Needs you as soon as the PR merges, as one rolled-up line.

## Open
- Approve this version, or mark changes on it.
- Proposed: Proof is a kit setting, `proof: off | show | require`, `show` by default; Sunup uses `require`.
- Proposed: No stale detection and no post-commit hook in this version (replaces D-5 and D-7).
- Proposed: Existing done rows read as grey "unproven", never amber; the owner-facing word is "unproven", not "claimed".
- Proposed: Under `require`, the gate fires when all checks are done or the story's PR has merged, not only on `shipped`.
- Proposed: Evidence must exist: the test file and name, the screenshot file, the commit; otherwise the check is unproven.

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-01 | approved | "A fine line between being helpful and being annoying": Fable's review cut stale and the hook, added the proof dial | 11 |
