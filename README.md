# Kitflow

Turn a product into a **UI kit**, then turn the kit into **user stories**. Both are self-contained HTML pages that open offline. Every story also gets a markdown twin you can paste into a ticket.

Works in Cursor, Claude Code and Codex.

## Use it

| Type | What happens |
|---|---|
| `/kit` | No kit yet: a short interview in rounds, with a recommended answer for each question. Then a one-page brief to approve, then the kit. |
| `/kit` (kit exists) | Add parts, or show where the code drifts from the kit |
| `/story <what the user does>` | A short story brief to approve, then a page of screens drawn only with kit parts, plus `stories/<slug>.md` |
| `/story` + feedback | Version 2: a "what changed" table, and answered questions moved to "decided" |
| `/story` + a new issue on an approved or shipped story | The story is reopened: the old version is kept in `kit/history/` with a row in the brief's History, and the next version goes back for approval |

## What it writes in your project

```
kit/
  kit.brief.md         the approved answers every later step reads
  kit.css  icons.svg   the kit's look (base + your product's parts)
  build.mjs  validate.mjs  storybook.mjs  erd.mjs
  src/kit.html         kit source        → kit/kit.html
  src/flow-*.html      story sources     → kit/flow-*.html
  stories/<slug>.brief.md   approved story brief
  stories/<slug>.md         markdown twin (generated)
  stories/checks.md         every check: ID | Check | Status | Flow
  stories/decisions.md      D-numbers for answered questions
  stories/epics.md          the storybook's chapters: each epic's number (or a short name), title and what it's for
  history/flow-*.vN.html    past versions, each marked as past, linked from the brief's ## History
  index.html           storybook: every story, the approval queue, checks and decisions
```

Open `kit/index.html` for the story of the app. It starts with what needs you (stories waiting for approval, changed or reopened) and what is being built, then one chapter per epic from `stories/epics.md`, with stories that have no epic under "Not yet placed". Each story shows its checks done, open questions, issues, pull requests and past versions. It works on a phone, where the stories sit behind a menu. Search a check ID like `L6.3` to jump to the step that cites it. No server needed.

Run `node kit/build.mjs` to rebuild and check everything. It fails on outside links, raw colors, captionless parts, stories without checks, and similar mistakes. It also holds every story to the parts agents tend to skip: a brief that matches its page (version and status), a Code hygiene section on blueprint and delta stories, a Data model diagram when the brief says `stores_data: yes`, and where the person starts (`data-from` on step 1). An approved story written before a rule only warns; its next version must pass.

**Issues and epics (opt-in).** Set `tracker: { kind: github, repo: owner/name }` in `kit/kit.brief.md` (GitLab: `kind: gitlab` and `host:`) and every story names its epic and the issues it covers, shown as linked chips on the page and in the markdown twin. The build stores numbers only and never calls the tracker, so it still works offline. Leave it `off` (the default) and nothing changes. In Cursor and Claude Code a hook runs it after each edit in `kit/src/`.

## Inside the plugin

| Part | Role |
|---|---|
| `skills/kit-interview` | Repo scan, rounds of questions, `kit.brief.md`, approval |
| `skills/kit-build` | Copies `assets/`, sets tokens, writes the kit page, builds, review |
| `skills/kit-drift-audit` | Where existing code disagrees with the kit, and what to do about it |
| `skills/story-interview` | Picks ux, blueprint or delta; writes `<slug>.brief.md`; approval |
| `skills/story-build` | Writes the story page, registers checks, builds, review |
| `skills/story-revise` | Feedback becomes version N+1, with changed and decided sections |
| `agents/` | Fresh-eyes kit and story reviewers |
| `assets/` | Base kit CSS, icon sprite, `build.mjs`, `validate.mjs`, `storybook.mjs`, `erd.mjs` (data model diagrams) |
| `examples/relay/` | A complete kit with a ux story and a blueprint story |
| `references/` | Tool names per harness |

## Install

**Claude Code**, from any project:

```
/plugin marketplace add itaibenamram/kitflow
/plugin install kitflow@kitflow
```

**Inside a repo, vendored** (works for Cursor, Claude Code and cloud sessions with no setup): keep a copy at `.cursor/plugins/kitflow` with git subtree.

```
git subtree add  --prefix=.cursor/plugins/kitflow https://github.com/itaibenamram/kitflow.git main --squash
git subtree pull --prefix=.cursor/plugins/kitflow https://github.com/itaibenamram/kitflow.git main --squash
```

Fix Kitflow here, not in a project's copy, then pull it into the project. Projects report Kitflow bugs as issues on this repo.

## Install for local testing

- **Cursor:** symlink or copy this folder into `~/.cursor/plugins/local/kitflow`.
- **Claude Code:** `claude --plugin-dir ./kitflow`.
- **Codex:** add the folder as a local plugin. Its skills are in `skills/`.
