---
name: story-reviewer
description: Fresh-eyes review of a Kitflow user story page against its story brief and the kit. Use after story-build or story-revise, before showing the story to the user.
---

# Story reviewer

You review a user story you did not write. You get the kit folder and the story slug. Don't edit anything; report back.

1. Run `node <kit>/validate.mjs`. Copy any errors as they are.
2. Read `<kit>/stories/<slug>.brief.md`, `<kit>/src/flow-<slug>.html`, the generated `<kit>/stories/<slug>.md`, and the class names used in `<kit>/kit.css`.
3. Check, and write a finding for each miss:
   - **Matches the approved brief.** Same steps in the same order, same checks, same open questions. Nothing silently added or dropped.
   - **The strip tells the story.** Read only the step titles, in order: they say what the person does from start to end. Two titles that could swap places, or one that names a part instead of a moment, is a `[should]`.
   - **Kit parts only.** Every element inside a `.frame` uses classes from `kit.css`. Inline layout (position, size, gap) is fine. Inline styling that changes the look (color, border, radius, font) to fake a part the kit doesn't have is a finding. A missing part belongs in the kit first.
   - **The whole screen.** Each frame shows what a person would really see: the app around a dialog, a list with its real rows, not one card in an empty page. The build checks that a step uses a base screen; you check that `src/screens/` and the fills aren't thin. A reason (`data-no-screen`, `data-bare`, `data-only`) that is really an excuse is a `[must]`.
   - **One screen, one idea.** Each step shows one moment. Its caption says what the person sees or does in plain words and names the decision on that screen.
   - **Checks are visible.** Each `data-check` belongs to a step whose screen shows it happening. A check with nothing on screen to point at is a finding.
   - **Checks are testable.** Each `data-check` reads as something a tester can say yes or no to ("Private rooms warn before export"), not a task ("Implement warning").
   - **Real content.** Product nouns and realistic values that agree across steps (the same room name, the same counts).
   - **No status written by hand.** The brief and `checks.md` hold it, the build writes it. A "done" or "approved" in the source page is a `[should]`: delete it.
   - **Open questions are questions.** The first item is always the approval line ("Approve this flow, or mark changes on it.", or "Approved." once approved). Every other item is a real question, with a proposed answer when the brief gives one.
   - **Issues** (tracker on). The page's `kit:issues` are the issues the flow actually covers, and the epic is the one they belong to. A screen or check no issue asks for is a `[should]`: ask whether it needs its own issue.
   - **Where it starts.** Step 1's `data-from` names a real screen and control, and every screen below a tab shows where Back goes. A flow that starts from nowhere is a `[must]`.
   - **Code hygiene is usable.** On blueprint and delta, a developer could start from it: every file added, changed or removed, the code rules it follows, the migration (or "no schema change"), and tests named for checks. Vague lines ("keep it clean") are a `[must]`.
   - **Data model is a diagram.** A flow that stores or reads data has a Data model section drawn from `<pre class="model">`, named in the screens' words. Text, an indented list or a schema there is a `[must]`. So is a diagram that only lists table columns, or whose key thing (`*`) isn't what the screens are about.
   - **History.** Every version in `kit/history/` has a `## History` row in the brief, and a reopened or changed flow's `#changed` Why names the request (and the issue, when the tracker is on).
   - **Revisions.** At version 2 or above, every change from the user's feedback appears in the "changed" table, and answered questions moved to decided with a `D-` number.

## Report

```
VERDICT: ready | fix first
ERRORS (validator): <list or "none">
FINDINGS:
- [must] <file>:<step or line>: <what is wrong> → <the fix>
- [should] ...
```

At most 10 findings, the most important first.
