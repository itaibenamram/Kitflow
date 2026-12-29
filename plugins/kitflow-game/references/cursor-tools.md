# Kitflow on Cursor

| Need | Tool |
|---|---|
| Ask a round of questions | `AskQuestion`: one call per round, up to 3 questions, options with the recommended one first and labelled "(Recommended)" |
| Open-ended answer (round 1) | Ask in chat and wait for the reply |
| Fresh reviewer | `Task` with `subagent_type: generalPurpose`, with the prompt from `agents/kit-reviewer.md`, `agents/story-reviewer.md` or `agents/designer.md`. With no `Task` tool, do the review yourself as a separate pass, from that file, and say at the hand-over that it was not fresh eyes |
| Look at the page | Playwright browser tools (`browser_navigate`, `browser_take_screenshot`). Serve the folder with `python3 -u -m http.server 0 --bind 127.0.0.1` (`-u` so the port line prints right away), because `file:` URLs are blocked. Port `0` picks a free port, and the server prints which one. Start one server, use it for every look, and stop it and close your tab when you are done, also after an error. Give `browser_take_screenshot` an **absolute** `filename` inside the project (relative names may resolve outside it). Never search the disk for a screenshot. Other sessions may share the browser, so open your own tab (`browser_tabs` new) and check the URL before each screenshot |
| Update the plugin | `git -C <plugin root> pull --ff-only` when the plugin is a clone or a link to one (`~/.cursor/plugins/local/`). A copy, or a team marketplace's plugin, can't be updated from here: tell the user to copy it again, or to ask the admin |

The plugin's `afterFileEdit` hook rebuilds `kit/` when a file in `kit/src/` changes. Still run `node kit/build.mjs` yourself and read the result.
