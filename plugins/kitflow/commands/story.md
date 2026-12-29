---
name: story
description: Write or revise a user story for a web or app project, not a game, from its UI kit, as an HTML page of screens plus a markdown twin.
---

# /story <what the user does>

**Is this a game?** (`engine:` in the kit brief, a `project.godot`, or a three.js game rather than a site with a 3D scene.) This command is for web and app projects: use the **kitflow-game** plugin's `/story` instead. If that plugin isn't installed, say how to add it (`/plugin marketplace add itaibenamram/kitflow`, then `/plugin install kitflow-game@kitflow`) and stop.

1. **No `kit/kit.brief.md`** (and no `kit.brief.md` elsewhere in the repo)**:** say a story needs a kit first, then use **kitflow:kit-interview**.
2. **A kit brief, but no kit yet** (no `kit/src/kit.html`): say a story is drawn with the kit's parts, so the kit comes first, and do what **/kit** does with a brief. Then come back to the story.
3. **The user asks to build the code of an approved story:** use **kitflow:story-build**, its part "When the code is built from a story".
4. **The story's page exists but its drawing was cut short** (steps from its brief are missing on it, or nobody reviewed it and the user only says to go on)**:** continue with **kitflow:story-build** from its step 3.
5. **The text names an existing `kit/src/flow-*.html`, is feedback on a story you just showed, or is a new issue or redesign that changes what an approved or shipped story says:** use **kitflow:story-revise** (a change to a settled story is a reopen, never a new story).
6. **The text is about a story that has a brief (`kit/stories/<slug>.brief.md`) and no page yet:** pick it up where it stopped. `status: approved`: use **kitflow:story-build**. Any other status: use **kitflow:story-interview** from its step 5, which plays the brief back and asks. Never interview again for it.
7. **Otherwise:** use **kitflow:story-interview**. It hands over to **kitflow:story-build** after the user approves.

The text after `/story` is the request. Don't ask the user to repeat it. No text at all: name the stories `node kit/ask.mjs next` marks `owner`, and ask which one, or what the new story's person does.
