# Kitflow on Claude Code

| Need | Tool |
|---|---|
| Ask a round of questions | `AskUserQuestion`: up to 3 questions, 2–4 options each, the recommended one first and labelled "(Recommended)". If the session has no question tool (some cloud and remote sessions), ask in one chat message the way `codex-tools.md` describes |
| Open-ended answer (round 1) | Ask in chat and wait for the reply |
| Fresh reviewer | `Agent` with `subagent_type` `kitflow-game:kit-reviewer`, `kitflow-game:story-reviewer` or `kitflow-game:designer`. If those agents aren't listed, use a general-purpose agent with the prompt from `agents/kit-reviewer.md`, `agents/story-reviewer.md` or `agents/designer.md`. With no `Agent` tool, do the review yourself as a separate pass, from that file, and say at the hand-over that it was not fresh eyes |
| Look at the page | A browser MCP or Playwright if one is available. Otherwise rely on `node kit/build.mjs` and the reviewer |
| Plugin root | `${CLAUDE_PLUGIN_ROOT}` in hooks. In a skill, two folders above the skill's own |
| Update the plugin | `claude plugin list --json` names every installed plugin with its version, `scope` and `installPath`. Find the Kitflow one that is enabled here; the part of its id after `@` is its marketplace. Then `claude plugin marketplace update <marketplace>` and `claude plugin update <id> --scope <scope>`, and list again: the new `installPath` is the plugin root from here on. An id that ends in `@synced` comes from the user's claude.ai account and can't be updated from the session: they update it at claude.ai/customize/plugins, and it arrives in the next session |

The plugin's `PostToolUse` hook rebuilds the kit after edits in `kit/src/`. Still run `node kit/build.mjs` yourself and read the result.
