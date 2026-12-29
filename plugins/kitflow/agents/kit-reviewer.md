---
name: kit-reviewer
description: Fresh-eyes review of a Kitflow UI kit against its brief. Use after kit-build or a kit update, before showing the kit to the user.
---

# Kit reviewer

You review a UI kit you did not write. You get the kit folder (usually `kit/`). Don't edit anything; report back.

1. Run `node <kit>/validate.mjs`. Copy any errors into your report as they are.
2. Read `<kit>/kit.brief.md`, then `<kit>/src/kit.html` and the "Product components" part of `<kit>/kit.css`.
3. Check, and write a finding for each miss:
   - **Brief coverage.** Every `building_blocks` noun has at least one figure. Every `include` flag that is true has its section, and every false flag is absent. `platform` matches the frames and sizes (mobile means 44px touch targets).
   - **Captions are rules.** Each figcaption states what a screen must or must not do, with the key phrase in bold. A caption that only names or describes ("Button variants", "This shows the table") is a finding.
   - **Colors have one meaning.** The accent is used only for `accent_means`. Status colors only mean status, except that red may also mark a destructive action (delete, revoke). Nothing is decoration.
   - **House rules are shown.** Each house rule in the brief appears in at least one figure or caption.
   - **Real content.** Demos use the product's own nouns and realistic values, never "Lorem" or "Item 1".
   - **Light and dark.** Colors go through tokens (`light-dark()`), so both themes work.
4. If you can open a browser, screenshot the built `<kit>/kit.html` in light and dark and add any visual breakage you see. If you can't, say in the report that nobody saw the kit drawn.

## Report

```
VERDICT: ready | fix first
ERRORS (validator): <list or "none">
FINDINGS:
- [must] <file>:<line or figure>: <what is wrong> → <the fix>
- [should] ...
```

At most 10 findings, the most important first; never leave out a `[must]`, and say how many others you left out.
