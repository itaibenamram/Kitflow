---
name: story-revise
description: Use when the user gives feedback on, answers open questions in, approves, or asks to change an existing Kitflow story (kit/src/flow-*.html), including "move this to its own step", "decided:", "approved", or a newer version of a flow.
---

# Story revise

## Overview

Feedback makes a **new version**, not an edited page. A reader of version 2 must see what changed and why, and the old version must still exist. Answered questions become numbered decisions.

## Steps

1. **Sort the feedback.** Read it together with `kit/stories/<slug>.brief.md` and the page. Each piece is one of:
   - **change** (add, move, drop or reword a screen or check);
   - **decision** (an answer to an open question);
   - **approval**;
   - **a new question**.
2. **Approval, with no changes to screens or checks:** keep the same version. Set `kit:status` to `approved` on the page and `status: approved` in the brief. If the approval also answers open questions (including "your call", which accepts your proposed answer), move them to `#decided` with `D-` numbers, as in step 5. Change the approval line in `#open` to "Approved." so the page doesn't ask again. Rebuild and stop.
3. **Keep the old version.** Copy the built `kit/flow-<slug>.html` to `kit/history/flow-<slug>.v<N>.html` before editing anything.
4. **Update the brief first.** Change its screens, checks and open questions. For a large change (a new screen or a dropped screen) that you had to interpret, show the updated screen list and ask "Approve, or tell me what to change." before drawing. If the user spelled out the exact change, draw it directly.
5. **Edit `kit/src/flow-<slug>.html`:**
   - `kit:version` goes to N+1, and `kit:status` back to `for approval`. The brief's `version` and `status` always match the page.
   - Add or extend `<section id="changed">`: a `.tbl` with one row per change, in the columns **Was** (vN), **Now** (vN+1) and **Why** (the user's words). Changes from earlier versions stay below. Leave out "first version" rows.
   - **Decisions:** feedback that settles an open question is a decision, even when it only implies the answer. Move each answered question from `#open` to `#decided` as `<li><b>D-n</b> …</li>`, using the next free number in `kit/stories/decisions.md` across every flow (other branches may have taken numbers; the build fails on a number used twice), and add the row there (`| D-n | decision | date | flow-<slug> |`).
   - **Checks:** add rows for new checks to `checks.md`, and draw each new check on the step where it shows. If a step reaches 3 checks, split the step. Merge two checks only when they test the same thing; a check with two parts is two checks. Delete a check's row only if no other flow cites it.
   - **Data model:** feedback on the data model changes the things and links in `<pre class="model">`. It stays a diagram, never text.
   - **Rules the earlier version predates:** a new version must pass every build rule, even ones the approved version only warned about (Code hygiene, a data model when the flow stores data, `data-from` on step 1, `stores_data` in the brief). Add what's missing and list it in `#changed`.
   - **Kit follow-ups:** if the change makes a kit figure out of date (the kit still shows the old way), say so in the hand-over as a one-line kit follow-up. Don't leave it unmentioned.
6. **Build, review, hand over.** Same as **kitflow:story-build** steps 4–6. Say what changed in one line per change.

## Quick reference

| Feedback | Result |
|---|---|
| "Make X its own step" | new step (whether X was inside another step or missing), steps renumbered, a row in `#changed` |
| "Decided: …" | `D-n` in `#decided` + `decisions.md`, the item removed from `#open` |
| "Approved" | status only, same version. Unanswered open questions stay under Open |
| "Rename check L1.3" | same ID, new text in `checks.md` and on the page, a row in `#changed` |
| "Drop the photo screen" | old step gone, a row in `#changed`, its checks dropped if unused elsewhere |

## Common mistakes

- **Overwriting version 1.** Copy it to `kit/history/` first.
- **A decision without a registry row**, or a number that is already used.
- **Leaving an answered question in `#open`.**
- **Calling it approved when the user asked for changes.** Changes mean `for approval` again.
