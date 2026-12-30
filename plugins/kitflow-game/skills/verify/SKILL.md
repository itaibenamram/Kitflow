---
name: verify
description: Use only when the user or the story's build asks to verify a Kitflow story's checks (kitflow-game:verify <story>), or when node kit/build.mjs says checks are unproven or failed and the user wants them proven. Never runs by itself.
---

# Verify

## Overview

Prove each check of one story by running it. `node kit/verify.mjs <story>` runs the story's tests and walks and records what it saw; nobody types a pass for something that can run. A check is **proven** when its evidence exists and its last run passed, **unproven** (grey) when it is marked done without that, and **failed** (the only red) when its last run failed. Verify runs **only when asked**: there is no hook.

The kit decides how hard this is held, with `proof:` in `kit/kit.brief.md`: `off` (no proof), `show` (the default: chips, one sentence per story, one build line) or `require` (the build fails while a check marked done is unproven or any check failed; checks still to build never fail it, and what is unproven only warns in a story that names no pull request yet, unless it says `prs: none`).

## Steps

1. **Ask.** No story named? `node kit/ask.mjs next` lists the stories with something to `fix` or `prove`; ask which one. `node kit/ask.mjs next <slug>` lists each check left, its step, its walk and why it isn't proven.
2. **Give each check something to run.** Say the check's promise as "when I do this, that happens", and prove the second half.
   - **A test** with the check's ID in its name, in the project's own test tool: `test("adds a note (H11.7)", …)`, or `test_h11_7_adds_a_note`. It is found by itself. For rules, sums, permissions, an API.
   - **A walk**, for anything a person does on screen: one line under `## Walks` in the story's brief, pressed in the real app (below).
   - **A picture**, only for how something looks: save `shots/<ID>-<size>.png` of the running app and look at it against the check's words. It never shows that a button works, so a check with a verb in it (opens, saves, filters) needs a test or a walk.
   - **In a game kit** (`engine:` in the brief) the engine's own tests take the place of walks: read `engine-tests.md`, beside this file in kitflow-game.
   - Nothing fits: leave the check unproven and say what would prove it. Never invent evidence, and never write a test that only repeats what the code returns.
3. **Run it.** `node kit/verify.mjs <slug>`, or with IDs for some checks: `node kit/verify.mjs <slug> H11.5`. It prints a line per check and the next command; do what it says. When you start the app yourself, give it a minute, and stop it afterwards. "Not run" is not a failed test, and records nothing. Only a picture is recorded by hand, once you have looked at it:

   ```
   node kit/validate.mjs --record <ID> pass|fail "<evidence>" --by agent
   ```

   `--by <name>` when a person looked. Record on the branch with the code, before the merge.
4. **Fix the code, not the check.** Never change a status, a test or a walk to make it pass. Still failing after three fixes? Leave it as `fail` and tell the user what you tried.
5. **Build and report.** `node kit/build.mjs`. Give the user the story's sentence ("4 of 6 proven (1 on stand-ins) · 1 unproven · 1 failed"), each check that isn't proven with why, and which ones rest on stand-ins or a picture alone.

## Walks

```
## Walks
- H11.1: press "Spending" > press "March" > see "Left over ₪4,210"
- H11.7: press "Add a note" > type "Note" "Dinner {new}" > press "Save" > reload > see "Dinner {new}"
- H11.9: press "Remove" in "Rent" > press "Yes, remove" > not see "Rent" (stand-ins: bank feed)
```

- Steps: `at "/path"` (first only), `press`, `type "Field" "text"`, `choose "Field" "option"`, `back`, `reload`, `see`, `not see`. Use the words on the screen, as the story draws them. `in "text beside it"` picks one of several.
- It ends on the **result**: words that weren't there before the last press. Words that already stood there prove nothing, and the run says so.
- For something saved, `reload` before the last `see`. `{new}` is a different word on every run.
- `(stand-ins: …)` names what isn't real in the app it runs on.
- It really presses, delete included, and may go down the path twice: only ever a local or test copy of the app, never the live one.

## Setting up a project

Once per project, or when a test or walk can't run: `node kit/verify.mjs --setup` prints what it can run here, the project's own scripts, and the one line still missing in `kit/kit.brief.md`. Use the project's own test script where it has one. Try the line on one check before you go on.

**In CI:** `node kit/verify.mjs --all` runs every proven check again, records nothing, and fails when one no longer passes. Check out with `fetch-depth: 0`, or merges can't be seen.

## The contract

```
| ID | Check | Status | Flow | Evidence | Verified |
| H11.7 | … | done | flow-money-movements | tests/notes.spec.ts › H11.7 · walk 3fa9c1 | pass 2026-12-30 by agent · ran, stand-ins: bank feed |
```

The run writes both cells. Without `ran` somebody typed it, and it reads `typed`. What a test replaces (`vi.mock`, `page.route` and the like) is read from its file; a stand-in set up elsewhere, or in another language, needs a line in it: `// stand-ins: bank feed`.
