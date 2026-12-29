---
name: kit
description: Make or update a web or app project's UI kit, not a game's (one self-contained HTML page of every part, with rules).
---

# /kit

**Is this a game?** (`engine:` in the kit brief, a `project.godot`, or a three.js game rather than a site with a 3D scene.) This command is for web and app projects: use the **kitflow-game** plugin's `/kit` instead. If that plugin isn't installed, say how to add it (`/plugin marketplace add itaibenamram/kitflow`, then `/plugin install kitflow-game@kitflow`) and stop.

Find the kit: `kit/kit.brief.md`. Not there? Search the repo for a `kit.brief.md`: its folder is the kit folder, wherever these skills write `kit/`.

**`/kit update`** (or the user asks for the newest Kitflow, or what's new in it): use the **kitflow:kit-update** skill, and skip the list below.

1. **No brief:** use the **kitflow:kit-interview** skill.
2. **Brief that says `status: for approval`:** the user hasn't approved it. Use **kitflow:kit-interview** from its step 3: play the brief back and ask. (A brief with no `status` counts as approved only when the kit is already built: it is from before this rule.)
3. **Approved brief, but no `kit/src/kit.html`:** use **kitflow:kit-build**.
4. **Both exist:** ask one question with these options, recommended first:
   - Update Kitflow here (**kitflow:kit-update**), only when `node <plugin root>/assets/update.mjs kit` names a newer version
   - Add or change parts of the kit (**kitflow:kit-build**, update mode)
   - Show where the code drifts from the kit (**kitflow:kit-drift-audit**)
   - Write a user story (**/story**)

Text after `/kit` is the user's first answer. Pass it on; don't ask for it again.
