---
name: story
description: Write or revise a user story from the project's UI kit, as an HTML page of screens plus a markdown twin.
---

# /story <what the user does>

1. **No `kit/kit.brief.md`:** say a story needs a kit first, then use **kitflow:kit-interview**.
2. **The text names an existing `kit/src/flow-*.html`, is feedback on a story you just showed, or is a new issue, bug or redesign that changes a story already approved or shipped:** use **kitflow:story-revise** (a change to a settled story is a reopen, never a new story).
3. **Otherwise:** use **kitflow:story-interview**. It hands over to **kitflow:story-build** after the user approves.

The text after `/story` is the request. Don't ask the user to repeat it.
