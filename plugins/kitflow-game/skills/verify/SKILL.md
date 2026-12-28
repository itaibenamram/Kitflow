---
name: verify
description: Use only when the user or the story's build asks to verify a Kitflow story's checks (kitflow-game:verify <story>), or when node kit/build.mjs says checks are unproven or failed and the user wants them proven. Never runs by itself.
---

# Verify

## Overview

Prove each check of one story with evidence that exists, and record the result in `kit/stories/checks.md`. A check is **proven** when its Evidence exists, the run passed, and the Verified commit resolves. A check marked done without that is **unproven** (grey); a run that fails is **failed** (the only red). Verify runs **only when asked**: there is no hook.

The kit decides how hard this is held, with `proof:` in `kit/kit.brief.md`: `off` (no proof), `show` (the default: chips, one sentence per story, one build line) or `require` (the build fails when a story's PR has merged or its checks are all done while any check is unproven or failed). A story still `in development` (or `changed`, `reopened`) is built across several PRs: only its delivered checks must be proven, those marked done whose `PR #N` evidence, if any, has merged. `shipped` holds every check.

## Steps

1. **Read.** The story's brief `kit/stories/<slug>.brief.md`, its page `kit/src/flow-<slug>.html`, and its rows in `kit/stories/checks.md` (the Flow column is `flow-<slug>`). Note the commit: `git rev-parse --short HEAD`. Commit your work first; a Verified commit that doesn't resolve on the merged code doesn't count under `require`.
2. **Find the evidence for each check.** In this order:
   - The Evidence cell, if it names one.
   - A test whose title names the check ID (for example `test("… (H11.3)")`). Write it as `tests/x.test.ts › the test's full title`.
   - For anything on screen, a **screenshot** is preferred: drive the app with Playwright to the state the check describes, at the kit's frame sizes, and save `shots/<ID>-<size>.png` (for example `shots/H11.3-phone.png`). If Playwright isn't installed, ask the user for the screenshot path and use that. Playwright can't open a Godot game: there, write a scripted UI test (`.gd` evidence, see below) or ask the user for a screenshot of the running game at each frame size.
   - A merged pull request (`PR #84`) only when nothing on screen or in a test can show it.
   - Nothing fits: leave the check unproven and say what test or screenshot would prove it. Never invent evidence.
3. **Run it.** Run each named test with the project's own test runner and only that test. **Game engine tests** (Kitflow-game, Godot: evidence like `tests/inventory_test.gd › stacks merge up to 20`) run with one command that also records each result: `node kit/validate.mjs --verify <slug>` (see Game engine tests below); so do three.js games' Node tests (`tests/inventory.test.js › stacks merge up to 20`). Look at each screenshot against the check's words. A check passes only when every piece of its evidence passes. **Read what the runner printed:** the named test must be listed as run and passed. No test matched, skipped, todo or pending is not a pass, even with exit code 0: record nothing. **A test that can't run is not a failed test:** when the runner or a dependency is missing or the app won't start, record nothing, so the check stays unproven, and report what stopped it. `fail` is for a test that ran and failed, or a screenshot that contradicts the check.
4. **Record it**, one call per check:

   ```
   node kit/validate.mjs --record <ID> pass|fail "<evidence>" --by agent
   ```

   A `pass` needs evidence that is there: with none, or a file or test that doesn't exist, it records nothing and says why. It writes the Evidence cell and the Verified cell, `pass 2026-12-01 @a1b2c3d by agent`, with today's date and HEAD. **After a squash merge**, the commit that counts is the squash commit on main, not the branch commit you ran on (that one can disappear with the branch): add `--sha <commit>` to record against it, without checking out main. The commit must resolve here; fetch main first. Use `--sha` only when that commit holds the same code you tested; otherwise run the evidence again on it. A four-column `checks.md` gets the two new columns in its header; other rows are left as they are. Join several pieces of evidence with ` · `. Use `--by <name>` when a person verified it by hand.
5. **Don't change the status to make it pass.** Status (`not started`, `partly`, `done`) is what was built; proof is whether it was shown. Fix a failed check in the code, then verify it again.
6. **Build and report.** Run `node kit/build.mjs`. Tell the user the story's sentence ("4 of 6 proven · 1 unproven · 1 failed"), each check that is not proven with the reason the build gives, and what would prove it.

## The contract

```
| ID | Check | Status | Flow | Evidence | Verified |
| H11.3 | … | done | flow-money-movements | shots/H11.3-phone.png | pass 2026-12-01 @a1b2c3d by agent |

Evidence := item (" · " item)*      item := path/to/test › test name | path/to/shot.png | path/to/file | PR #<n>
Verified := (pass | fail) " " YYYY-MM-DD " @" short-sha " by " who
```

Paths are read from `kit/`, then the repo root. The commit must resolve here, or the check is unproven. A test counts only if its file exists and holds the test's name.

## Game engine tests

In a game kit, a mechanic's checks are proven by the engine's tests: headless GDScript tests for Godot, Node tests for three.js. The Evidence names the test file and the test, `tests/inventory_test.gd › stacks merge up to 20`; the test is the function `test_stacks_merge_up_to_20()` (or a GUT test with that name). Paths are read from the game folder (`game_dir` in `kit/kit.brief.md`), then `kit/` and the repo root.

`node kit/validate.mjs --verify <slug>` runs every check of the story whose evidence is all tests of the kit's engine (the runner comes from `kit/engines/<engine>/engine.mjs`; for Godot, `.gd` tests), one test per run, and records `pass` or `fail` from the exit code. The command is the brief's `verify: { godot: "<template>" }`, with `{game}`, `{file}`, `{name}` and `{func}` (the test's function) filled in; without one, GUT (`godot --headless --path {game} -s addons/gut/gut_cmdln.gd -gtest=res://{file} -gunit_test_name={func} -gexit`) when the game has `addons/gut`, else Kitflow's own runner, `test_runner.gd` in the engine kit folder: the test file `extends RefCounted`, has `var failures: Array[String] = []` and one `func test_<name>()` per test, which appends a line to `failures` for each thing that is wrong; an empty array is a pass, and a plain `assert()` is not enough. A test may `await` frames. Add `var checks := 0`, counted up at each thing looked at, and a test that checked nothing fails too. A file without that function fails; to run a test of another shape, name its command in the brief's `verify: { godot: "<template>" }`. A GUT check fails when its file has no test of that name, or the test is pending or asserts nothing, because GUT exits 0 for those. A fresh clone is imported once first (`--import`).

Without Godot on PATH it prints `godot not found; run kitflow-game:verify on a machine with Godot` and records nothing: the checks stay unproven, never failed. For three.js the evidence is a `.js`/`.ts` test file and a test's name; verify runs that one test with Vitest when the game depends on it (`npx --no-install vitest run <file> -t "^<name>$"`), else with Node's runner (`node --test --test-name-pattern="^<name>$" <file>`), (a game whose Vitest isn't installed records nothing: run `npm install` there), or the brief's `verify: { three: "<template>" }` (`{game}`, `{file}`, `{name}`, `{pattern}`). A run where no test of that name passed is a fail, never a pass.

Checks with other evidence (a screenshot) are listed as not run; look at those yourself and record them with `--record`.

The exit code says how much was shown: `0` every check of the story ran and passed; `1` a check failed, or none ran (no runner on this machine, no engine test in the evidence, an unknown story); `2` incomplete, what ran passed but some checks were not run. After a `2`, verify the listed checks another way; it is not a failure, and it is not the whole story proven.

## Common mistakes

- **Running verify unasked**, or after every commit. It runs when the user or the build hand-over asks.
- **Typing `pass` by hand without running anything.** The build checks the evidence exists, but only running it proves the check.
- **A screenshot of the wrong state.** It must show what the check says, with the story's real content.
- **Verifying before committing.** The Verified commit must resolve; record on a commit that will survive the merge, or pass `--sha` with the merged commit.
- **A shallow CI clone.** Proof reads git: a CI job that builds the kit under `proof:` needs `actions/checkout` with `fetch-depth: 0`. In a shallow clone the build prints one line saying proof can't be checked, and doesn't judge proof by git.
