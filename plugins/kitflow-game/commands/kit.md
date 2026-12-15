---
name: kit
description: Make or update a Godot game's UI kit (a Theme and a kit scene, shown in the storybook as PC and phone screenshots).
---

# /kit

Find the kit: `kit/kit.brief.md`, or a `kit_dir` named in it.

1. **No brief:** use the **kitflow-game:kit-interview** skill.
2. **Brief, but no kit scene yet** (`ui/kit/kit.tscn`, or the brief's `engine_kit_dir`): use **kitflow-game:kit-build**.
3. **Both exist:** ask one question with these options, recommended first:
   - Add or change parts of the kit (**kitflow-game:kit-build**, update mode)
   - Show where the game's UI code drifts from the kit (**kitflow-game:kit-drift-audit**)
   - Write a story (**/story**)

Text after `/kit` is the user's first answer. Pass it on; don't ask for it again.
