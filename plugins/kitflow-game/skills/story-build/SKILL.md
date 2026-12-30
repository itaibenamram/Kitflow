---
name: story-build
description: Use in a Godot or three.js game (engine: godot or three in kit/kit.brief.md, project.godot, or a package.json that depends on three when the product is a game, not a website with a 3D scene) when a Kitflow story brief (kit/stories/<slug>.brief.md, preset mechanic or screen-flow) is approved and the flow page is not written yet, when kit/src/flow-*.html fails node kit/build.mjs, or when the user asks to build the code of an approved story. Use instead of kitflow:story-build in a Godot or three.js game.
---

# Game story build

## Overview

Draw the approved story brief as `kit/src/flow-<slug>.html`. The build checks the page and writes the markdown twin `kit/stories/<slug>.md`. The brief is the contract: same steps, same checks, same open questions. The page contract for each preset is in [story-anatomy.md](story-anatomy.md).

## Steps

**Only fixing a build error?** Make the smallest edit that fixes it, keep the status and version, build, report and stop: no reviewers, no new approval. If the fix would change what the user approved, use **kitflow-game:story-revise**.

1. **Read** the story brief, [story-anatomy.md](story-anatomy.md), the worked example (`../../examples/game-inventory/kit/src/flow-inventory-rules.html` for a mechanic, `../../examples/game-inventory/kit/src/flow-equip-sword.html` for a screen flow), the game's rules file, the kit's parts (`kit/shots/manifest.json`), and `kit/STYLE.md` (or the brief's `style:` path) in full: the owner's hard rules. Draw by them from the start; where a screen is better going against one, keep it and say `deviation: S<n>, because …`. **No `STYLE.md` yet** (the build notes it)? Start it now, from the house rules in `kit/kit.brief.md`, as **kitflow-game:kit-build** step 6 says, and mention it at the hand-over.
2. **Checks register themselves:** the build adds each check a step shows and the brief names to `kit/stories/checks.md`, as `not started`.
3. **Write the page.** First set the brief's `status` back to `for approval`: the user approved the list, and the drawn story is the next thing they approve.
   - **Mechanic:** the rule in `<p class="story">`, then the Values, States, steps, Edge cases, Checks (`table.needs`) and Code hygiene, in that order. Every Values row's Lives in is `path:CONSTANT` from the game folder; the build opens the file and looks for the constant. A step shows what the player sees with kit part names in a `.surface.pad`; it draws nothing new.
   - **Screen flow:** each step shows the PC frame and the phone frame side by side from kit screenshots, and names the input on each (see story-anatomy.md). Place every part that is on screen at that moment, not only the one the step is about: a tooltip comes with the open bag. A phone frame never shows a PC-only hint ("Esc closes"). When the kit has no picture of a state the step needs, say so in the caption and under Open.
   - No status words on the page: the build writes the status and version from the brief, and each check's state from `checks.md`. Step 1 gets `data-from`.
4. **Build.** When `node <plugin root>/assets/update.mjs kit` says the kit is on an older Kitflow, use **kitflow-game:kit-update** first, without its offers, in a commit of its own, and tell the user which version the kit moved to. Run `node kit/build.mjs` until it says `valid`, and settle each warning: fix it, or keep it and say why at the hand-over. **Can't reach `valid`?** When Node is missing, an error can't be fixed without changing what the user approved, or the same error is still there after three tries, stop: keep the files, tell the user the error and what it needs, and don't call the work finished. Never edit the twin.
5. **Review the first drawing,** with two fresh readers with one job each, one after the other. `../../references/` says how to start one, and what to do when you can't. (After feedback, only the steps that need it: **kitflow-game:story-revise** step 6.) **First the story reviewer,** with the prompt in `../../agents/story-reviewer.md`, the kit folder, the plugin root and the slug: is every screen whole, and is it the approved brief? Fix each `[must]` and rebuild; don't send it again.
   **Then the Designer** (unless `designer: off` in `kit/kit.brief.md`): start a fresh Designer with the prompt in `../../agents/designer.md`: "Review mode. Kit `kit/`, plugin root `<the plugin root, two folders above this skill>`, story `<slug>`, PR #<n> if there is one." It fixes looks and words on its own, records the review in the brief's `## Design review`, and returns what it could not decide. It runs once, on screens that are already whole. A Designer never runs in the same context as the writer: its value is fresh eyes and `STYLE.md` alone. A mechanic story with no frames gets the Designer only on its words.
6. **Check, then hand over.** Run `node kit/build.mjs` once more, after the reviewers' last fix: hand over only when it says `valid`. Say what each `[must]` became, or that it is still open, and say so when the screens were reviewed without screenshots. Then give the user the page, the twin, the storybook link (`kit/index.html#flow-<slug>`), the open questions, the `STYLE.md` rules the screens lean on with any `deviation: S<n>, because …` and the Designer's "for owner" questions, and **"Approve, or tell me what to change."** Feedback goes to **kitflow-game:story-revise**.

## One pull request per story

Everything about a story shares one branch and one pull request: the brief, the drawing, each round of feedback, the `STYLE.md` rules it taught, and the code. The owner approves the brief and the drawing **by saying so**, in chat or in a comment, and merges once, when the code is done. Open the pull request with the first thing the owner should look at, as a draft until the code is ready, and keep its description to what is next for them. Never ask for a merge to record an approval, and never open a second pull request for a rule or a status.

**No pull requests here?** (No remote, no permission to open one, or a project that doesn't use them.) Keep the work on one branch and write `prs: none` in the brief when the code starts. Tell the user where the work is.

Split only for a reason: the owner asks, the code is too big to review in one go, or another story needs this one's screens now. Then the first pull request carries the story and its first part.

## When the game is built from a story

**Start only when the user asks for the code.** Approving a story approves the story: if nobody asked for the code yet, say it is approved and stop.

- **Start from the story's page,** `kit/stories/<slug>.md`: it holds everything this story needs, in words. After a break, `node kit/ask.mjs next <slug>` says what is left.
- **One last fresh look, before any code.** Screens changed since the reviewers saw them (the writer checked those alone), so run `node <plugin root>/assets/shots.mjs kit <slug> --changed`. If it names steps, send the story reviewer and then the Designer, as in step 5, with "Steps <n> only". Fix what they find; a fix that changes what the owner approved goes back to them first. Nothing changed? Go on.
- **Starting the code:** add the pull request to the brief, `prs: [<n>]`, and each further one as it opens. The brief keeps saying `approved`: the build works out in development, built or shipped from the checks and the merged pull requests.
- **Mechanic checks are proven by the engine's tests:** headless GDScript tests in Godot, Node tests (`node --test`, or Vitest when the game uses it) in three.js. Name each test in the Evidence cell as `tests/inventory_test.gd › stacks merge up to 20` (Godot) or `tests/inventory.test.js › stacks merge up to 20` (three.js) and run `node kit/verify.mjs <slug>`, which runs it, records the result, marks the check done and says what to do next, in the same pull request as the code. Another command or runner: [engine-tests.md](../verify/engine-tests.md).
- **Screen-flow checks** are proven by a screenshot of the built game screen (not the kit) or a scripted UI test (`.gd` evidence). A check that is built with nothing to prove it (or `proof: off`): set its status to `done` in `checks.md` yourself.
- **Finish.** When every check is built, run the project's tests once (not in watch mode; stop them if they hang, and count that as a failure) and `node kit/build.mjs`, then `node kit/ask.mjs next <slug>`. Tests pass, the build says `valid` and nothing is left to fix, prove or build? Mark the pull request ready, and tell the user what was built and that it waits for their merge. Otherwise leave it a draft, and say what still fails, each check not proven and why, and what it needs. A test that already failed before your work: name it, don't fix it unasked.
- If the game has to differ from the story, reopen the story (**kitflow-game:story-revise**) before shipping something the story doesn't say.
