---
name: kit
description: Make or update the project's UI kit (one self-contained HTML page of every part, with rules).
---

# /kit

Find the kit: `kit/kit.brief.md`, or a `kit_dir` named in it.

1. **No brief:** use the **kitflow:kit-interview** skill.
2. **Brief that says `status: for approval`:** the user hasn't approved it. Use **kitflow:kit-interview** from its step 3: play the brief back and ask. (A brief with no `status` is from before this rule and counts as approved.)
3. **Approved brief, but no `kit/src/kit.html`:** use **kitflow:kit-build**.
4. **Both exist:** ask one question with these options, recommended first:
   - Add or change parts of the kit (**kitflow:kit-build**, update mode)
   - Show where the code drifts from the kit (**kitflow:kit-drift-audit**)
   - Write a user story (**/story**)

Text after `/kit` is the user's first answer. Pass it on; don't ask for it again.
