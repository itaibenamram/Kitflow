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
depends_on: [flow-storybook-shell]
stores_data: yes
epic: 9
issues: [11]
status: approved
prs: []
version: 1
---

## Story

As a product owner, I look at a story and see which checks were proven, with the test or screenshot that proves them and when, and which ones an agent only claimed. As a coding agent, I can't mark a story shipped until its checks are verified, and when my PR lands without them the story shows up in Needs you with my PR on it. A check must never read as done just because someone typed "done".

## Screens

Starts from: Storybook › Checks

1. **Checks with proof.** New Evidence and Verified columns; "done" without evidence shows as amber "claimed"; each evidence links to the test, PR or screenshot. (K2.1, K2.2)
2. **Story facts.** The story header reads "6 of 8 verified · 2 claimed", and each step's check chips show the same states. (K2.3)
3. **Needs you.** A story whose PR merged with unverified checks appears as "Built, not verified" with the PR number. (K2.4)
4. **Verify run.** `kitflow:verify <story>` runs the named tests or drives the app with Playwright, and writes pass or fail, the date and the commit into checks.md. (K2.5)
5. **Going stale.** A verified check turns "stale" when files listed in the story's Code hygiene changed after the verified commit. (K2.6)
6. **The gate.** `node kit/build.mjs` fails a story marked `shipped` with checks not verified, and names them. (K2.7)

## Data model

- A **Story** has many **Checks**.
- A **Check** has a status (not started, partly, done), zero or more **Evidence** and at most one latest **Verification**.
- **Evidence** is a test (file and name), a PR number, or a screenshot path.
- A **Verification** has a result (pass, fail), a date, the commit it ran on, and who ran it.
- checks.md becomes: `| ID | Check | Status | Flow | Evidence | Verified |`, where Verified is `pass 2026-12-01 @abc1234` or blank.

## Code hygiene

- Added: `skills/verify/SKILL.md` (the verify step), `tests/verify.test.mjs`.
- Changed: `assets/validate.mjs` (claimed, stale, shipped gate), `assets/storybook.mjs` (Evidence and Verified columns, story facts, Needs you line), `assets/build.mjs` (reads git to find stale checks), `skills/story-build/SKILL.md` (agents add evidence and run verify before shipped), `hooks/` (after a commit that cites a story, remind the agent to verify), `README.md`.
- Migration: old checks.md with four columns still parses; existing "done" rows show as claimed until evidence is added. The build only warns for stories approved before this rule.
- Tests: claimed vs done, stale after a file change, shipped gate fails, four-column checks.md still builds.

## Modules

- **Key decisions:** evidence lives in checks.md, not a new file, so one table stays the source of truth; staleness is computed at build time from git, never stored.
- **Contract:** the Verified cell format `pass|fail <date> @<short sha>`.
- **Edge cases:** no git (no stale state), a check with no possible test (a screenshot is enough), a failed verification (red only here, it's the one real alarm).
- **Gates:** the shipped gate in the build; the hook reminder; CI is optional and left to the project.

## Left out

- Running the product's tests from the storybook page. Verification runs in the agent's session or CI.
- Reprimanding by name beyond showing the PR on the Needs you line.

## Assumed

- Playwright is available where verify drives the app; when it isn't, verify asks for a screenshot instead.

## Decided
- D-5 A check goes stale when the files in its story's Code hygiene change.
- D-6 A claimed check counts as not verified everywhere.
- D-7 The verify reminder is a hook now; CI is a later opt-in.

## Open
- Approved 2026-12-01.
- (added while drawing) Should "built, not verified" wait a grace period after the PR merges? Proposed: no, show it at once; it leaves as soon as verify passes.

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
