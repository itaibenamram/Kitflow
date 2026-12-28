---
name: story
description: Write or revise a user story from the project's UI kit, as an HTML page of screens plus a markdown twin.
---

# /story <what the user does>

1. **No `kit/kit.brief.md`:** say a story needs a kit first, then use **kitflow:kit-interview**.
2. **A kit brief, but no kit yet** (no `kit/src/kit.html`): say a story is drawn with the kit's parts, so the kit comes first, and do what **/kit** does with a brief. Then come back to the story.
3. **The text names an existing `kit/src/flow-*.html`, is feedback on a story you just showed, or is a new issue, bug or redesign that changes a story already approved or shipped:** use **kitflow:story-revise** (a change to a settled story is a reopen, never a new story).
4. **The text is about a story that has a brief (`kit/stories/<slug>.brief.md`) and no page yet:** pick it up where it stopped. `status: approved`: use **kitflow:story-build**. Any other status: use **kitflow:story-interview** from its step 5, which plays the brief back and asks. Never interview again for it.
5. **Otherwise:** use **kitflow:story-interview**. It hands over to **kitflow:story-build** after the user approves.

The text after `/story` is the request. Don't ask the user to repeat it.
