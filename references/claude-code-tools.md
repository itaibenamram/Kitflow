# Kitflow on Claude Code

| Need | Tool |
|---|---|
| Ask a round of questions | `AskUserQuestion`: up to 3 questions, 2–4 options each, the recommended one first and labelled "(Recommended)". If the session has no question tool (some cloud and remote sessions), ask in one chat message the way `codex-tools.md` describes |
| Open-ended answer (round 1) | Ask in chat and wait for the reply |
| Fresh reviewer | `Agent` with `subagent_type` `kitflow:kit-reviewer` or `kitflow:story-reviewer`. If those agents aren't listed, use a general-purpose agent with the prompt from `agents/kit-reviewer.md` or `agents/story-reviewer.md` |
| Look at the page | A browser MCP or Playwright if one is available. Otherwise rely on `node kit/build.mjs` and the reviewer |
| Plugin root | `${CLAUDE_PLUGIN_ROOT}` in hooks. In this repo the plugin lives at `.cursor/plugins/kitflow` |

The plugin's `PostToolUse` hook rebuilds the kit after edits in `kit/src/`. Still run `node kit/build.mjs` yourself and read the result.
