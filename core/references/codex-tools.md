# Kitflow on Codex

Codex has no question tool, and Kitflow installs no hook there.

| Need | How |
|---|---|
| Ask a round of questions | One chat message with numbered questions. Under each, list lettered options with the recommended one first and labelled "(Recommended)". End with: "Reply with letters, or **ok** to take every recommendation." |
| Fresh reviewer | If subagents are available, spawn one with the prompt from `agents/kit-reviewer.md`, `agents/story-reviewer.md` or `agents/designer.md`. Otherwise do the review yourself, using that file as the checklist, and tell the user that no fresh reviewer looked |
| Rebuild | Run `node kit/build.mjs` after every edit in `kit/src/`. Nothing does it for you |
