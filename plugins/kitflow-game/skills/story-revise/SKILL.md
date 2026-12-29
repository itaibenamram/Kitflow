---
name: story-revise
description: Use when the user gives feedback on, answers open questions in, approves, or asks to change an existing Kitflow story (kit/src/flow-*.html), including "move this to its own step", "decided:", "approved", a newer version of a flow, a new issue that changes what an approved or shipped flow says, or one comment that applies to several flows. Not for a bug where the code doesn't do what the story says: that is a code fix. Both Kitflow plugins have this skill: for a kit whose kit.brief.md has engine: (a game) use the kitflow-game one, for any other the kitflow one.
---

# Story revise

## Overview

Until the user approves a story, feedback **edits it in place**: same version, no copy of the old page, and a short list of what changed. Once a version is approved it never changes again: new work makes a **new version**, and the approved one is kept. Answered questions become numbered decisions.

A story often goes round several times before it is approved, so keep each round small: change what was asked, check the screens you changed, show them. Everything lands in the story's one pull request.

## Steps

1. **Sort the feedback.** Read it together with `kit/stories/<slug>.brief.md` and the page. Each piece is one of:
   - **change** (add, move, drop or reword a screen or check);
   - **decision** (an answer to an open question);
   - **approval**;
   - **a new question**;
   - **a reopen**: a new issue or a redesign that changes what a flow says, when the story is already approved, being built or shipped (step 3a). A bug where the code doesn't do what the story says is not a reopen: the story is right, so fix the code and verify the check again;
   - **a rule**: a UI comment whose point holds for the next screen too, in any story ("why two lines? this can be one", "where should the eyes go first?"). Ask: would the owner say the same about a screen in another story? If it is only about this story's content, it is a change or a decision, not a rule. One comment is often both: a change here and a rule everywhere.

   **Teach each rule once.** (No `STYLE.md` yet? Start it first, as **kitflow-game:kit-build** says.) Start a fresh Designer with the prompt in `../../agents/designer.md`: "Learn mode. Kit `kit/`. <who>, <date>, on <where: story, step, PR or artifact>: <their words>." It turns the comment into a new or sharper rule in `STYLE.md` in the story's own pull request. Several rules in one round go to one Designer together. Then make this story's own change as usual, by the new rule. Skip this when `designer: off` is in `kit/kit.brief.md`: then add the rule to `STYLE.md` yourself, by the file's "Keeping this file short" rules.

   **One comment, many flows.** A comment like "how did you get here?" or "apply the flow 9 rules everywhere" usually touches more than one flow. List every flow it applies to (search the pages for the pattern), say the list to the user, then revise each one: its own `#changed` row (and, where it was approved, its own new version), with the same Why quoting the comment and naming where it came from ("(Itai, on flow 10)").
2. **Approval, with no changes to screens or checks:** keep the same version. Set `status: approved` in the brief; the build writes it on the page (delete a `kit:status` or `kit:version` an older page still has). If the approval also answers open questions (including "your call", which accepts your proposed answer), move them to `#decided` with `D-` numbers, as in step 5. Change the approval line in `#open` to "Approved." so the page doesn't ask again. On a version 1, delete `#changed` (unless the preset is `delta`): there is no earlier approved version to compare with. Rebuild until it says `valid`; if it doesn't after three tries, say the approval is recorded and which error is left. The approval is what the user says; it needs no merge. **Then stop:** say it is approved, and start the code only when the user asks for it, now or earlier. The code goes in the same pull request, starting with the last fresh look (**kitflow-game:story-build**, the part on building from a story).
3. **Was this version ever approved?** Look at `status` in the brief.
   - **No** (`draft`, `for approval`; or `changed`, `reopened`, whose approved version is already kept): edit in place. Keep the version number, copy nothing to history. Go to step 4.
   - **Yes** (`approved`, or an older `in development` or `shipped`): keep it. Copy the built `kit/flow-<slug>.html` to `kit/history/flow-<slug>.v<N>.html` before editing anything, and add its row to the brief's `## History` table: `| vN | date | the status the storybook shows | why it's changing, in the user's words | its issues |`. The build fails on a row without a copy, and warns on a copy without a row (`node kit/build.mjs --adopt-history` writes rows for copies made before this rule).
3a. **Reopen** (a settled flow meets new work):
   - Find the flow: by epic and issues when the tracker is on, else by the screens the request names.
   - Copy the page to history and add the row, as in step 3.
   - Set `status: reopened` in the brief (`changed` for a small change: wording, a caption, one check). Add the issue to `kit:issues` and `issues` when the tracker is on; the build fails a reopened flow with no issue that wasn't in its last settled version.
   - Add a `#changed` row whose Why quotes the request and names the issue.
   - If its code is started or shipped, empty `prs` (the next version names its own) and say in the Why what the code must now change, so the story never contradicts the code.
   - Then continue at step 4: the next version is drawn, and goes back to `for approval`. Until it is approved, more feedback edits that version in place.
4. **Update the brief first.** Change its screens, checks and open questions. Keep its `depends_on` and `## Connects to` links, and add any the change brings; when the user settles a conflict, cite the decision on the link (`conflicts flow-x (D-12)`). For a large change (a new screen or a dropped screen) that you had to interpret, show the updated screen list and ask "Approve, or tell me what to change." before drawing. If the user spelled out the exact change, draw it directly.
5. **Edit `kit/src/flow-<slug>.html`**, with `STYLE.md` read in full first (it may have new rules since the last version):
   - In the brief, `status` is `for approval`, and `version` goes to N+1 only when step 3 kept a copy. The build writes both on the page, and every check's state after it.
   - Write `<section id="changed">`: a `.tbl` with one short row per change, in the columns **Was**, **Now** and **Why** (the user's words). On a version 1 it lists this round only: replace the last round's rows, git has them. From version 2 it says what differs from the last approved version: when a round changes something again, update that row; changes from earlier versions stay below.
   - **Decisions:** feedback that settles an open question is a decision, even when it only implies the answer. Move each answered question from `#open` to `#decided` as `<li><b>D-n</b> …</li>`, using the next free number in `kit/stories/decisions.md` across every flow (other branches may have taken numbers; the build fails on a number used twice), and add the row there (`| D-n | decision | date | flow-<slug> |`, and what it is about when the list has an About column: tables or plain words, `limits, agents`).
   - **An answer that replaces an earlier decision:** write `(superseded by D-n)` in the old row; its words stay. `node kit/ask.mjs decisions D-<old>` names the stories that follow it: in the brief of the story it was made in, add `- D-n: <what it means there>` under `## Follows`, or say that story must be reopened when its screens no longer hold. The others show under Needs you until each is looked at. An answer that keeps the old decision: take `changes` off its line under `## Follows`.
   - **Checks:** name each new check in the brief and draw it on the step where it shows; the build adds its row to `checks.md`. If a step reaches 3 checks, split the step. Merge two checks only when they test the same thing; a check with two parts is two checks. Delete a check's row only if no other flow cites it. **A check whose words or meaning change is no longer proven:** empty its Verified cell and set its status back to `not started`, or `partly` when part of it is built.
   - **Screens** (web kits): keep the `<kit-screen>` versions the story has, or move the whole story to the newest one and say so in `#changed`. Feedback on a screen itself, beyond this story, is a new version in `kit/src/screens/` once an approved story uses that screen; until then, edit it in place.
   - **Data model:** feedback on the data changes the planned tables in `kit/src/model/<area>.md` and the `data-tables` and `data-col` on the steps; ask `node kit/ask.mjs table <name>` first what else depends on them. In a kit with no data model it changes the things and links in `<pre class="model">`, which stays a diagram, never text.
   - **Rules the earlier version predates:** a new version must pass every build rule, even ones the approved version only warned about (Code hygiene, a data model when the flow stores data, `data-from` on step 1, `stores_data` in the brief). Add what's missing and list it in `#changed`.
   - **Kit follow-ups:** if the change makes a kit figure out of date (the kit still shows the old way), say so in the hand-over as a one-line kit follow-up. Don't leave it unmentioned.
6. **Build** as in **kitflow-game:story-build** step 4, then **check the screens you changed** yourself:
   - Run `node <plugin root>/assets/shots.mjs kit <slug> --changed`. It takes pictures of only the steps that changed since the last design review, and says which they are.
   - Open them. Is each change there, on every device? Is the whole screen still there, with nothing cut off? Does it follow `STYLE.md`? Fix, rebuild and look again, at most twice; then hand over with what still isn't right. If the command says it skipped the pictures, read the changed frames' HTML and say at the hand-over that nobody saw them drawn.
   - **Start fresh reviewers only when the command or the build says a step is new,** or drawn on a base screen that is new or looks different. Then the story reviewer and after it the Designer look at those steps only (story-build step 5, "Steps <n> only"). Otherwise don't: they look once more before the code is written, at everything that changed.
7. **Hand over** only when `node kit/build.mjs` says `valid`. One line per change with the step's number, any new `STYLE.md` rule in full, what is still open, and "Approve, or tell me what to change."

## Quick reference

| Feedback | Result |
|---|---|
| "Make X its own step" | new step (whether X was inside another step or missing), steps renumbered, a row in `#changed`; a new step gets a fresh reviewer |
| "Decided: …" | `D-n` in `#decided` + `decisions.md`, the item removed from `#open` |
| "Approved" | status only, same version. Unanswered open questions stay under Open |
| "Rename check L1.3" | same ID, new text in `checks.md` and on the page, its Verified cell emptied, a row in `#changed` |
| "Drop the photo screen" | old step gone, a row in `#changed`, its checks dropped if unused elsewhere |
| New issue on a shipped flow | copy to history, `reopened` with the issue, a `#changed` row, then vN+1 for approval |
| "Fix this in every flow" | the list of flows first, then each one revised, all citing the same comment |
| A UI comment that holds beyond this story ("why two lines?") | a Designer in learn mode makes it a `STYLE.md` rule; this story's change follows as usual |

## Common mistakes

- **Overwriting an approved version.** Copy it to `kit/history/` first, and add its `## History` row.
- **A new version for every round.** Before the first approval there is one version, edited in place.
- **Reviewing everything again.** A reworded caption doesn't need two fresh agents; look at it yourself.
- **A pull request per step.** The brief, the drawing, the feedback, the rules and the code share one.
- **Editing an approved or shipped flow in place.** New work on a settled flow is a reopen, never a quiet edit.
- **A decision without a registry row**, or a number that is already used.
- **Leaving an answered question in `#open`.**
- **Fixing a UI comment only where it was made.** If it would hold on the next screen, it is a rule: teach it to `STYLE.md` so no story repeats the mistake.
- **Calling it approved when the user asked for changes.** Changes mean `for approval` again.
