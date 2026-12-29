# Kitflow

Turn a product into a **UI kit**, then turn the kit into **user stories**. Both are HTML pages that open offline. Every story also gets a markdown twin for your tickets.

For web and mobile apps. Works in Claude Code, Cursor and Codex. Games have their own plugin, `kitflow-game`, in the [same repository](https://github.com/itaibenamram/kitflow).

## What you need

- **Node 18 or later.** The kit is built and checked by plain Node scripts. Nothing else is installed.
- **Playwright, optional,** for pictures of the screens. Without it, reviewers read the markup, and Kitflow says that nobody saw the screens drawn.
- **git, recommended.** Dates and merged pull requests are read from it.

## Use it

In Codex, ask in words: "make a UI kit for this project", "write the user story for …".

| Type | What happens | You get |
|---|---|---|
| `/kit` | A short interview, a one-page brief you approve, then the kit | `kit/kit.brief.md`, then `kit/index.html` |
| `/kit` again | Add parts, or list where the code differs from the kit | the same pages, updated |
| `/kit update` | The newest Kitflow in this project, then its new features, offered one at a time | what changed, by story, and how to undo it |
| `/story <what the user does>` | A list of screens and checks you approve, then the drawn screens | `kit/flow-<name>.html` and `kit/stories/<name>.md` |
| feedback on a story | The story changes in place until you approve it; after that, a new version | the same pages, with what changed |

Ask for the code of an approved story when you want it built, and for `kitflow:verify <story>` to prove its checks.

## How it knows it is done

`node kit/build.mjs` prints `valid`, or each error with its file, and exits 1. `valid` is about the pages; checks that aren't proven are listed, and fail the build only with `proof: require` in `kit/kit.brief.md`. Nothing is handed over as finished before that. You approve twice: the list of screens, then the screens.

## When something is missing or fails

- **No Node:** the interview says so before its first question.
- **An error that won't go away:** after three tries the agent stops, keeps the files, and tells you the error and what it needs.
- **A test that can't run:** nothing is recorded; the check stays unproven.
- **No agent for a fresh review:** the same agent does it as a separate pass, and says so.

## What it runs

- In Claude Code and Cursor, a hook runs the project's own `kit/build.mjs` after an edit in the kit's `src/` folder, for two minutes at most. Codex installs no hook.
- A drawing gets two reviewers, once. Later rounds look only at the steps that changed.
- The build makes no network calls. It reads your schema only when `kit.brief.md` says where it is: files up to 20 MB each, and a reader script for a minute at most.

All of it in detail: [the project's README](https://github.com/itaibenamram/kitflow#readme).
