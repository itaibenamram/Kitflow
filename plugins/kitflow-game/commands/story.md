---
name: story
description: Write or revise a game story from the kit: a mechanic (rules as states and numbers) or a screen flow (what the player sees on PC and phone).
---

# /story <what the player does>

**Not a game?** (No `engine:` in the kit brief, no `project.godot`, no three.js game, and the user isn't starting a new game.) This command is for games: use the **kitflow** plugin's `/story` instead. If that plugin isn't installed, say how to add it (`/plugin install kitflow@kitflow`) and stop.

1. **No `kit/kit.brief.md`** (and no `kit.brief.md` elsewhere in the repo)**:** say a story needs a kit first, then use **kitflow-game:kit-interview**.
2. **A kit brief, but no kit yet** (no `kit.tscn` (`engine: godot`) or no `kit.html` (`engine: three`) in the brief's `engine_kit_dir`): say a story is drawn with the kit's parts, so the kit comes first, and do what **/kit** does with a brief. Then come back to the story.
3. **The user asks to build the code of an approved story:** use **kitflow-game:story-build**, its part "When the game is built from a story".
4. **The story's page exists but its drawing was cut short** (steps from its brief are missing on it, or nobody reviewed it and the user only says to go on)**:** continue with **kitflow-game:story-build** from its step 3.
5. **The text names an existing `kit/src/flow-*.html`, is feedback on a story you just showed, or is a new issue or redesign that changes what an approved or shipped story says:** use **kitflow-game:story-revise** (a change to a settled story is a reopen, never a new story).
6. **The text is about a story that has a brief (`kit/stories/<slug>.brief.md`) and no page yet:** pick it up where it stopped. `status: approved`: use **kitflow-game:story-build**. Any other status: use **kitflow-game:story-interview** from its step 5, which plays the brief back and asks. Never interview again for it.
7. **Otherwise:** use **kitflow-game:story-interview**. It picks mechanic or screen flow and hands over to **kitflow-game:story-build** after the user approves.

The text after `/story` is the request. Don't ask the user to repeat it. No text at all: name the stories `node kit/ask.mjs next` marks `owner`, and ask which one, or what the new story's person does.
