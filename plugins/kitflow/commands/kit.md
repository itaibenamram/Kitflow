---
name: kit
description: Make or update the project's UI kit (one self-contained HTML page of every part, with rules).
---

# /kit

Find the kit: `kit/kit.brief.md`, or a `kit_dir` named in it.

1. **No brief:** use the **kitflow:kit-interview** skill.
2. **Brief, but no `kit/src/kit.html`:** use **kitflow:kit-build**.
3. **Both exist:** ask one question with these options, recommended first:
   - Add or change parts of the kit (**kitflow:kit-build**, update mode)
   - Show where the code drifts from the kit (**kitflow:kit-drift-audit**)
   - Write a user story (**/story**)

Text after `/kit` is the user's first answer. Pass it on; don't ask for it again.
