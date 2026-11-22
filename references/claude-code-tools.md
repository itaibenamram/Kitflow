# Kitflow on Claude Code

| Need | Tool |
|---|---|
| Ask a round of questions | `AskUserQuestion`: up to 3 questions, 2–4 options each, the recommended one first and labelled "(Recommended)" |
| Open-ended answer (round 1) | Ask in chat and wait for the reply |
| Fresh reviewer | `Task` with the plugin agent `kit-reviewer` or `story-reviewer` |
| Look at the page | A browser MCP if one is installed. Otherwise rely on `node kit/build.mjs` and the reviewer |

The plugin's `PostToolUse` hook rebuilds `kit/` after edits in `kit/src/`. Still run `node kit/build.mjs` yourself and read the result.
