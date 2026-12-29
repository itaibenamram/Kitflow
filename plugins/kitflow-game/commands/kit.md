---
name: kit
description: Make or update a Godot or three.js game's UI kit (a Theme and a kit scene, or a theme.css and a kit page, shown in the storybook as PC and phone screenshots).
---

# /kit

**Not a game?** (No `engine:` in the kit brief, no `project.godot`, no three.js game, and the user isn't starting a new game.) This command is for games: use the **kitflow** plugin's `/kit` instead. If that plugin isn't installed, say how to add it (`/plugin install kitflow@kitflow`) and stop.

Find the kit: `kit/kit.brief.md`. Not there? Search the repo for a `kit.brief.md`: its folder is the kit folder, wherever these skills write `kit/`.

**`/kit update`** (or the user asks for the newest Kitflow, or what's new in it): use the **kitflow-game:kit-update** skill, and skip the list below.

1. **No brief:** use the **kitflow-game:kit-interview** skill.
2. **Brief that says `status: for approval`:** the user hasn't approved it. Use **kitflow-game:kit-interview** from its step 3: play the brief back and ask. (A brief with no `status` counts as approved only when the kit is already built: it is from before this rule.)
3. **Approved brief, but no kit yet**: no `kit.tscn` (`engine: godot`) or no `kit.html` (`engine: three`) in the brief's `engine_kit_dir` (default `ui/kit/`) under `game_dir`: use **kitflow-game:kit-build**.
4. **Both exist:** ask one question with these options, recommended first:
   - Update Kitflow here (**kitflow-game:kit-update**), only when `node <plugin root>/assets/update.mjs kit` names a newer version
   - Add or change parts of the kit (**kitflow-game:kit-build**, update mode)
   - Show where the game's UI code drifts from the kit (**kitflow-game:kit-drift-audit**)
   - Write a story (**/story**)

Text after `/kit` is the user's first answer. Pass it on; don't ask for it again.
