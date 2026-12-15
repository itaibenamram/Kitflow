---
name: story
description: Write or revise a game story from the kit: a mechanic (rules as states and numbers) or a screen flow (what the player sees on PC and phone).
---

# /story <what the player does>

1. **No `kit/kit.brief.md`:** say a story needs a kit first, then use **kitflow-game:kit-interview**.
2. **The text names an existing `kit/src/flow-*.html`, is feedback on a story you just showed, or is a new issue, bug or redesign that changes a story already approved or shipped:** use **kitflow-game:story-revise** (a change to a settled story is a reopen, never a new story).
3. **Otherwise:** use **kitflow-game:story-interview**. It picks mechanic or screen flow and hands over to **kitflow-game:story-build** after the user approves.

The text after `/story` is the request. Don't ask the user to repeat it.
