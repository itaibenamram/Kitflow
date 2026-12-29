# Kitflow for games

Kitflow for Godot and three.js games: a UI kit that lives in the engine, and stories of mechanics and screen flows, with checks proven by the engine's own tests. For websites and apps, use the `kitflow` plugin in the [same repository](https://github.com/itaibenamram/kitflow).

## What you need

- **Node 18 or later.**
- **Godot 4** on the PATH for a Godot game, or **Playwright** for a three.js one, to photograph the kit. Without a display, Godot also needs `xvfb-run`.
- **git, recommended.** Dates and merged pull requests are read from it.

## Use it

In Codex, ask in words: "make a UI kit for this project", "write the user story for …".

| Type | What happens | You get |
|---|---|---|
| `/kit` | A short interview, a brief you approve, then the kit, photographed in the engine | the kit in the game (`ui/kit/`) and `kit/index.html` |
| `/kit` again | Add parts, or list where the game's UI differs from the kit | the same pages, updated |
| `/kit update` | The newest Kitflow in this project, then its new features, offered one at a time | what changed, by story, and how to undo it |
| `/story <a mechanic or a screen>` | A list of rules or screens you approve, then the page | `kit/flow-<name>.html` and `kit/stories/<name>.md` |

`node kit/build.mjs` prints `valid`, or each error with its file, and exits 1. When an error is still there after three tries, the agent stops and tells you what it needs.

In Claude Code and Cursor, a hook runs the project's own `kit/build.mjs` after an edit in the kit's `src/` folder, for two minutes at most.

All of it in detail: [the project's README](https://github.com/itaibenamram/kitflow#readme).
