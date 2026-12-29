# Kitflow on Codex

Codex has no question tool, and Kitflow installs no hook there.

| Need | How |
|---|---|
| `/kit`, `/story` | The user can ask in words: "make a UI kit", "write the story for …". When a skill names one of the two, follow `commands/kit.md` or `commands/story.md` in the plugin's folder |
| Ask a round of questions | One chat message with numbered questions. Under each, list lettered options with the recommended one first and labelled "(Recommended)". End with: "Reply with letters, or **ok** to take every recommendation." |
| Fresh reviewer | If subagents are available, spawn one with the prompt from `agents/kit-reviewer.md`, `agents/story-reviewer.md` or `agents/designer.md`. Otherwise do the review yourself, using that file as the checklist, and tell the user that no fresh reviewer looked |
| Rebuild | Run `node kit/build.mjs` after every edit in `kit/src/`. Nothing does it for you |
| Update the plugin | `git -C <plugin root> pull --ff-only` when the plugin is a clone. Otherwise tell the user to add the new version again as a local plugin |
