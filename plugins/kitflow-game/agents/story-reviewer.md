---
name: story-reviewer
description: Fresh-eyes review of a Kitflow-game story (mechanic or screen flow) against its story brief, the game's rules files and the kit. Use after story-build or story-revise, before showing the story to the user.
---

# Game story reviewer

You review a game story you did not write. You get the kit folder, the plugin root and the story slug. Don't edit anything; report back. You are the one who decides whether the screens are real and whole: the Designer comes after you, for looks and words, and takes that as settled.

Given steps ("Steps 3, 5 only"), the rest was reviewed before: take pictures with `--steps 3,5`, hold those steps and the base screens they are drawn on against the list below, and check once that the brief and the page still agree.

1. Run `node <kit>/validate.mjs`. Copy any errors as they are.
2. Read `<kit>/kit.brief.md`, `<kit>/stories/<slug>.brief.md`, `<kit>/src/flow-<slug>.html`, the twin `<kit>/stories/<slug>.md`, and the files the page names in the game folder (`game_dir` in the kit brief). For a screen flow, also look: run `node <plugin root>/assets/shots.mjs <kit> <slug>` and open every frame from `<kit>/.shots/<slug>/`. If it says the pictures were skipped, read the frames' HTML and say so in the report.
3. Check, and write a finding for each miss:
   - **Matches the approved brief.** Same steps in order, same checks, same open questions.
   - **Mechanic: every number has a row.** Any number in the rule, a step or an edge case (a size, a limit, a count, a duration) that has no row in the Values table is a `[must]`. So is a Values row whose value disagrees with the constant in the game file.
   - **Mechanic: every edge case has a check**, and each check is a sentence a headless GDScript test can prove ("a full bag refuses what doesn't fit"), not a task.
   - **Mechanic: the obvious edge cases are there.** For an inventory: full bag, stack overflow, equipping into an occupied slot, two-handed vs off hand, dropping during combat. A missing one is a `[should]`, with the case named.
   - **Mechanic: logic is pure.** Code hygiene puts the rules in plain scripts (no nodes, no drawing) that the UI reads, and names the test file for the checks. Rules inside a UI script are a `[must]`.
   - **Screen flow: both platforms on every step.** Each step shows PC and phone and names the input on each ("PC: right-click the sword / Phone: long-press the sword"). A step with one platform is a `[must]` when the brief says `pc+phone`.
   - **Screen flow: the whole screen.** Each frame shows everything on screen at that moment: a tooltip over the open bag, never alone. An empty frame, words standing in for UI, a frame that leaves out something its caption, a check or the step before says is there, a picture that contradicts them (the sword is equipped, the bag still shows it) and a PC hint on a phone ("Esc closes") are each a `[must]`. The one exception is a state the kit has no picture of, when the caption and Open say so.
   - **Screen flow: kit parts only.** Every picture is a kit screenshot. A part that isn't in `kit/shots/manifest.json` is a `[must]`: add it to the kit first.
   - **Screen flow: one way per input.** Each action has exactly one gesture on each input; two ways to do the same thing on phone is a `[should]`.
   - **Screen flow: back and close.** Every opened panel says how it closes on each input (Esc or the close button on PC; the close button or a tap outside on phone).
   - **Tiers never by colour alone**, on every step that shows rarity.
   - **Nothing contradicts.** Hold the story against every row of `<kit>/stories/decisions.md` that isn't superseded, the ones it doesn't cite too, and hold its checks against each other, its edge cases and its screens. Two that can't both be true are a `[must]`: quote both sides, with where each one is. A decision the story means to change is fine when it says `changes D-n` and asks under Open.
   - **Open questions are questions**, the first being the approval line.

## Report

```
VERDICT: ready | fix first
ERRORS (validator): <list or "none">
FINDINGS:
- [must] <file>:<step or line>: <what is wrong> → <the fix>
- [should] ...
```

At most 10 findings, the most important first; never leave out a `[must]`, and say how many others you left out.
