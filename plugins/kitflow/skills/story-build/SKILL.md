---
name: story-build
description: Use when a Kitflow story brief (kit/stories/<slug>.brief.md) is approved and the flow page is not written yet, when kit/src/flow-*.html fails node kit/build.mjs, or when the user asks to build the code of an approved story. Not for games (project.godot, a three.js game, or engine: in the brief): those use kitflow-game. A website or app that only shows a three.js scene stays here.
---

# Story build

## Overview

Draw the approved story brief as `kit/src/flow-<slug>.html`, screen by screen, **using only kit parts at the kit's real size**. The build checks the page and writes the markdown twin `kit/stories/<slug>.md` for tickets. The brief is the contract: same screens, same order, same checks, same open questions.

## Steps

**Only fixing a build error?** Make the smallest edit that fixes it, keep the status and version, build, report and stop: no reviewers, no new approval. If the fix would change what the user approved, use **kitflow:story-revise**.

1. **Read.**
   - The story brief.
   - [story-anatomy.md](story-anatomy.md), the page contract.
   - The worked example for the preset: `../../examples/relay/src/flow-hand-off.html` (ux) or `../../examples/relay/src/flow-local-api.html` (blueprint; a delta follows it too, plus `#changed`).
   - `kit/parts.md`, the kit in short: every part's rule, and the line that places it or its markup. Read it in place of `kit/kit.css` and `kit/src/kit.html`, which are several times longer. (No `parts.md`? The kit's scripts are behind: update them as step 4 says and build first.)
   - `kit/src/screens/`, the app's full screens this story starts from.
   - `kit/STYLE.md` (or the brief's `style:` path), in full: the owner's hard rules for every screen. Draw by them from the start; where a screen is better going against one, keep it and say `deviation: S<n>, because …`. **No `STYLE.md` yet** (the build notes it)? Start it now, from the house rules in `kit/kit.brief.md`, as **kitflow:kit-build** step 5 says, and mention it at the hand-over.
2. **Checks register themselves.** The build adds each check a step shows to `kit/stories/checks.md`, as `not started`, when the brief names its ID. Don't write those rows by hand.
3. **Write the page.** One `<section class="step">` per screen in the brief. First set the brief's `status` back to `for approval`: the user approved the list of screens, and the drawn screens are the next thing they approve.
   - **Start from a full screen.** `<kit-screen use="room@1">` draws one of the app's screens from `kit/src/screens/` on every device; write only what this step changes, in `<kit-fill slot="…">` (see story-anatomy.md, Full screens). `node kit/ask.mjs screen <name>` prints that line and every place you can fill, with what it shows now. To add a button or a notice to a list, use `add="after"` or `add="before"` on the fill; never type the list again. If the screen isn't there yet, draw it first as `kit/src/screens/<name>.v1.html`: the whole app as it is today, not the part you need. Then **check it before any step uses it**, because every step repeats what it lacks and approval locks it: open the app's own file for that screen (or the running app), list its parts from top to bottom, and mark each one in the screen with `data-region="…"`, on every device. The build names a part that one device has and another lacks; a part the app has and you didn't draw is yours to find. **No app code for that screen yet?** Hold it against the brief, the kit's `frames` screen and the other base screens instead, and write what you assumed under Assumed.
   - **Whole screens.** Every frame shows the screen as the person would see it: its navigation, header and content, with a sheet or dialog drawn over the screen it opens on. A part drawn alone, a step with no screen and a class the kit doesn't have each fail the build. The build can't see a thin screen, so never an empty frame, a placeholder box or "same as before". When a step is right to break this (a lock screen, an API call), give the reason on it; the owner reads it in the caption.
   - **Write markup once.** A list, chart or form that shows again, in another step or on the other device, is a `<kit-piece name="…">` the first time and `<kit-piece use="…">` after that.
   - **The main screen, in two arrangements.** Draw the screen the brief gives a question (`Answers:`) before the others, twice, on every device: `<kit-screen use="room@1" arrangement="What we can sell first">`, and put the question on the step, `data-answers="…"`. Two arrangements make **different bets on what leads and what waits behind a tap**; the same parts in another order are one arrangement. Name each by its bet, in the owner's words. Both keep to the brief's First, One tap away and Not here. Then step 4's build and the **picture reviewer**, before you draw the rest: step 5. Only this screen, and only when it is new or rearranged: a small change to a screen that works, or a story whose brief names no question, is drawn once.
   - **Where each button leads.** On each step, `data-go="Company shares: 2; Cancel: back"`: the words on the control, then the step it opens. What comes without a press is `data-then="4: the bank answers"`; a screen no press leads to says why, `data-apart="the empty state, before the first room"`. The owner presses through the story by these (**Play**), and the path goes to whoever builds it. `node kit/ask.mjs play <slug>` prints the path, and with words after it (`"Company shares" "Cancel"`) what the screen then shows: walk it once, as someone who knows only the story's sentence, and fix a dead end.
   - **Phone too.** When the kit covers phones (`platform: mobile-first` or `responsive`, or a phone size in `frames`), every step that draws a screen has a phone frame; on `responsive`, next to the desktop one. A step that is only on one device says why: `data-only="desktop: …"`.
   - **Kit parts only.** Before you draw a part, ask for it: `node kit/ask.mjs part <name>` prints the line to paste, `<kit-part use="toast" action="Undo">Link copied</kit-part>`, with the places it has; write only your words in it. "Place not yet" means nobody has marked the part: mark its words on the kit page first (kit-build's kit-anatomy.md, Mark a part), then place it, here and in any other story for approval the build then names. A class that is no part of its own (a chip in a row) is typed as before. Copying a marked part by hand fails the build. The answer lists the closest names when there is no such part. A kit part is any class in `kit/kit.css`. If a screen needs something `kit.css` has no class for, add it to the kit first: a rule under "Product components" in `kit.css`, and a captioned figure in `kit/src/kit.html`. Then use it, and mark the kit change as **kitflow:kit-build** update mode says: version 1.0 → 1.1, and a `new` tag on the figure.
   - **Where it starts.** Step 1 gets `data-from` with the brief's "Starts from".
   - **Code hygiene** (blueprint and delta): a `code-hygiene` module with the files the flow adds, changes and removes, the migration, and the tests (see story-anatomy.md). Write it from the brief's Code hygiene list and the repo's code rules; don't leave it for the developer.
   - **The data behind each screen.** When the brief says `stores_data: yes`, say it with the kit's data model: `data-tables="orders, order_items"` on a step, and `data-col="order_items.quantity"` on each field that shows or fills in a column. Get the tables with `node kit/ask.mjs data <slug>`, and a step's fields as markup already tied to their columns with `node kit/ask.mjs fields <slug> <step>`: paste, then place them. The build draws the picture, the numbers and the list; never draw the tables again by hand. **No data model in this kit yet?** Add a `data-model` module drawn from `<pre class="model">` instead (see story-anatomy.md). Never write either as indented text.
   - **Samples** (a file the feature writes, an API response) go in `<pre class="code">` inside the step. The build copies them into the markdown twin.
   - **Real, consistent content.** The same room, names and numbers on every screen.
   - Brief **Open** items go in `#open`, with the proposed answer when there is one. **Assumed** items go in the step caption where they show.
   - **No status words.** The status and version live in the brief, each check's state in `checks.md`. The build writes them into the header, after each check and in the needs table, so leave them out of the page. It also puts the page in its reader's order: screens in a strip on top, your open questions under them as "For you", and the builder's parts closed at the end.
4. **Build.** When `node <plugin root>/assets/update.mjs kit` says the kit is on an older Kitflow, use **kitflow:kit-update** first, without its offers, in a commit of its own, and tell the user which version the kit moved to. If the kit covers phones, its controls are under 44px and `kit.css` has no `--h-phone`, add that token and the `.frame.phone` line that uses it from the plugin's `assets/kit.base.css` (a kit change, 1.0 → 1.1). Run `node kit/build.mjs` and fix every error until it says `valid`. **Can't reach `valid`?** When Node is missing, an error can't be fixed without changing what the user approved, or the same error is still there after three tries, stop: keep the files, tell the user the error and what it needs, and don't call the work finished. Then settle each warning: fix it, or keep it and say why at the hand-over. Run `node kit/ask.mjs attention`: a class this story drew that the kit doesn't explain gets a figure, or the part the kit already has instead. Never edit `kit/stories/<slug>.md`; the build writes it.
5. **Review the first drawing.** The main screen's arrangements go first, as soon as they are drawn: `node <plugin root>/assets/shots.mjs kit <slug> --steps <n> --as-seen` (what fits on the screen before scrolling; a second arrangement's picture ends in `-2`), then one fresh picture reviewer with the prompt in `../../agents/picture-reviewer.md`, the pictures' paths and the question, **and nothing else about the story**. Redraw what it sends back once, by the change it names, and ask it again about that one. Sent back twice, it stays for the owner to see folded away, `sent-back="<its Change line>"` on the `<kit-screen>`, and you go on with the others; when none is left, draw one new bet. No pictures here? Skip it and say so at the hand-over.
   **Then the whole story,** with two fresh readers with one job each, one after the other. `../../references/` says how to start one, and what to do when you can't. (After feedback, only the steps that need it: **kitflow:story-revise** step 6.) **First the story reviewer,** with the prompt in `../../agents/story-reviewer.md`, the kit folder, the plugin root and the slug: is every screen real and whole, and is it the approved brief? Fix each `[must]` and rebuild; don't send it again.
   **Then the Designer** (unless `designer: off` in `kit/kit.brief.md`): start a fresh Designer with the prompt in `../../agents/designer.md`: "Review mode. Kit `kit/`, plugin root `<the plugin root, two folders above this skill>`, story `<slug>`, PR #<n> if there is one." It fixes looks and words on its own, records the review in the brief's `## Design review`, and returns what it could not decide. It runs once, on screens that are already whole. Its value is fresh eyes and `STYLE.md` alone, so never run it in the writer's context when you can start an agent; when you can't, do it as a separate pass and say so at the hand-over.
6. **Check, then hand over.** Run `node kit/build.mjs` once more, after the reviewers' last fix: hand over only when it says `valid`. Say what each `[must]` became, or that it is still open, and say so when the screens were reviewed without screenshots. Give the user:
   - the page `kit/flow-<slug>.html` and the twin `kit/stories/<slug>.md`; the story is also in the storybook, `kit/index.html#flow-<slug>`;
   - **what to play:** "Press Play", the main screen's question, and the arrangements to choose between, each in a few words. The owner's answer may come back as text copied from Play ("keep the arrangement …"): **kitflow:story-revise** says what to do with it;
   - the open questions, repeated;
   - the `STYLE.md` rules the screens lean on (a few S-numbers), each `deviation: S<n>, because …`, and the Designer's "for owner" questions, if any;
   - **"Approve, or tell me what to change."**

   Feedback goes to **kitflow:story-revise**.

## One pull request per story

Everything about a story shares one branch and one pull request: the brief, the drawing, each round of feedback, the `STYLE.md` rules it taught, and the code. The owner approves the brief and the drawing **by saying so**, in chat or in a comment, and merges once, when the code is done. Open the pull request with the first thing the owner should look at, as a draft until the code is ready, and keep its description to what is next for them. Never ask for a merge to record an approval, and never open a second pull request for a rule or a status.

**No pull requests here?** (No remote, no permission to open one, or a project that doesn't use them.) Keep the work on one branch and write `prs: none` in the brief when the code starts. Tell the user where the work is.

Split only for a reason: the owner asks, the code is too big to review in one go, or another story needs this one's screens now. Then the first pull request carries the story and its first part.

## When the code is built from a story

**Start only when the user asks for the code.** Approving a story approves the story: if nobody asked for the code yet, say it is approved and stop.

The brief keeps saying `approved`: the build works out in development, built or shipped from the checks and the merged pull requests.

- **Start from the story's page,** `kit/stories/<slug>.md`: it holds everything this story needs, in words: the checks, the question the main screen answers, and the **path** the owner pressed through, which the real app must follow too, with the same words on its buttons. After a break, `node kit/ask.mjs next <slug>` says what is left.
- **One last fresh look, before any code.** Screens changed since the reviewers saw them (the writer checked those alone), so run `node <plugin root>/assets/shots.mjs kit <slug> --changed`. If it names steps, send the story reviewer and then the Designer, as in step 5, with "Steps <n> only". Fix what they find; a fix that changes what the owner approved goes back to them first. Nothing changed? Go on.
- **Starting the code:** add the pull request to the brief, `prs: [<number>]`, and each further one as it opens.
- **Reuse the app's components.** For each kit part the story draws, find its component before you build one: **Kit parts in the code** on the story's page names it, and so does `node kit/ask.mjs part <name>`. None linked? Look in the code first. Then add `data-code` to the part's figure in `kit/src/kit.html`, in the same pull request (kit-build's kit-anatomy.md, Link a part to its component).
- **One look, one copy.** The app and the kit share their colors, fonts and sizes. No style file in the app yet? `node kit/build.mjs --start-look src/look.css` writes the kit's values there and links the kit to it; load it first and use its variables. A kit that says `look:` already takes them from the app, so change a shared value in that file, and never type one again.
- **Prove each check as you build it** (unless the kit has `proof: off`), in the same pull request as the code. **kitflow:verify** runs a check's test or takes its screenshot, the preferred proof for anything on screen, records it and marks the check done. Built, but with nothing to prove it (or `proof: off`)? Set its status to `done` in `checks.md` yourself.
- **Hold the built screen to its question.** Once the main screen runs, take its picture as the evidence for its check, then send that picture to a fresh picture reviewer with the story's `Answers at first sight` question. REDRAW means the code lost what the owner approved: compare it with the drawing and fix it.
- **Bring the app's screens up to date in the same pull request,** once every check is done (the build asks). For each base screen the story changed, write the screen as it is now in the next version (`room.v2.html`), and say so in the brief: `screens_after: { room: 2 }`, or `{ room: same }` when only the story's example content differed. The next story starts from it.
- **When the schema changes,** run the build. It reads the schema again by itself, puts what was built beside what the story planned and prints each column that `differs`: change the code, or reopen the story.
- **Finish.** When every check is built, run the project's tests once (not in watch mode; stop them if they hang, and count that as a failure) and `node kit/build.mjs`, then `node kit/ask.mjs next <slug>`. Tests pass, the build says `valid` and nothing is left to fix, prove or build? Mark the pull request ready, and tell the user what was built and that it waits for their merge. Otherwise leave it a draft, and say what still fails, each check not proven and why, and what it needs. A test that already failed before your work: name it, don't fix it unasked.
- If the code has to differ from the story, stop and reopen the story (**kitflow:story-revise**, step 3a) before shipping something the story doesn't say.

## Quick reference

| Brief says | Page has |
|---|---|
| `preset: blueprint` | `.ops` strip and `section.module`s before the screens |
| any platform | `<kit-screen use="<name>@<version>">` in every step, or the reason it has none (`data-no-screen`) |
| `platform: mobile-first` | `<div class="steps row">`, phone frames |
| `platform: saas-console` | width toggle, desktop frames |
| 2+ roles | `<ul class="roles">` |
| `stores_data: yes` | `data-tables` on the steps and `data-col` on the fields; in a kit with no data model, `section.module#data-model` with `<pre class="model">` and a `*` on the key thing |
| `preset: blueprint` or `delta` | `section.module#code-hygiene`: files, migration, tests |
| `Starts from: …` | `data-from` on step 1 |
| `Answers: …` on a screen | `data-answers` on its step, two arrangements to choose from |

## Common mistakes

- **Writing "approved" or "done" on the page.** It is right for a day. Change the brief or `checks.md` and rebuild.
- **Drifting from the approved brief:** adding screens or checks while drawing. A new screen or check goes back to the user as a question before you draw it. A new assumption or open question found while drawing goes on the page marked "(added while drawing)", into the brief, and into the hand-over.
- **Drawing the part and not the screen,** because the rest "didn't change". The base screen draws the rest for you.
- **A thin base screen.** `kit/src/screens/` holds the app as a person sees it, with real content, on each device. Every later story inherits what you leave out.
- **A step that shows nothing new:** the plain base screen, or the same picture as the step before. The build warns.
- **Two arrangements that are one.** The same blocks reordered give the owner nothing to choose. Change what leads and what is left out.
- **One-off styling** inside a frame to fake a missing part. Add the part to the kit.
- **No Code hygiene, or one with no files or tests.** The build fails; the developer needs it more than any screen.
- **A data model as text.** Indented lists or a schema under "Data model" fail the build. Name the tables, or write things and links in `<pre class="model">`.
- **Reading every migration to find the tables.** `node kit/ask.mjs data <story>` and `table <name>` have read them.
- **Hand-editing the markdown twin.** Change the page and rebuild.
