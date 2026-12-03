<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/lockup-horizontal-dark.svg">
    <img src="brand/lockup-horizontal.svg" alt="Kitflow" width="300">
  </picture>
</h1>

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
  src/screen-*.html    standalone screens → kit/screen-*.html
  stories/<slug>.brief.md   story brief (in the storybook from the start)
  stories/<slug>.md         markdown twin (generated)
  stories/checks.md         every check: ID | Check | Status | Flow
  stories/decisions.md      D-numbers for answered questions
  stories/epics.md          the storybook's chapters: each epic's number (or a short name), title and what it's for
  history/flow-*.vN.html    past versions, each marked as past, linked from the brief's ## History
  index.html           storybook: every story, the approval queue, checks and decisions
```

Open `kit/index.html` for the story of the app: one calm shell with one bar and one theme switch. Home opens with four numbers (stories, checks done, open questions, what waits on you), then what needs you and what is being built, then filters (status, epic, preset) and one folding chapter per epic from `stories/epics.md`, with stories that have no epic under "Not yet placed". Each story is one line with its status as a colored strip, its facts, and its created and changed dates from git. A story that is only a brief so far (`stories/<slug>.brief.md`, no screens drawn yet) is there from the start: in its epic's chapter, under what needs you while it waits for approval, marked "brief, no screens yet", and it opens to the brief itself. Once its flow page is drawn, it opens to that. The sidebar folds to a rail with `[`; `/` or ⌘K searches story names, check IDs and decisions from anywhere, and Enter on a check opens its story at the step that cites it. The kit and every story open inside the shell at full height, without their own bar, and follow the storybook's theme; opened alone they keep it. Checks and decisions are grouped by the story they belong to, and a decision marked "superseded by D-n" is struck through. Stories are called by name everywhere, and a link a page writes as "Flow 7" is drawn with that story's name. On a phone the sidebar is a drawer and tables become stacked rows. The top bar ends with the Kitflow mark and the version the storybook was built with ("Kitflow 0.11.0", at the foot of the drawer on a phone), and the mark is the browser tab's icon; the title stays your product's, so a repo that hasn't taken newer assets is easy to spot; it is plain text and never checks for updates. No server needed.

Two optional brief fields feed it: `short:` (a short name for tight columns) and `created:` (YYYY-MM-DD, when git can't tell, as in a shallow clone). In `checks.md` and `decisions.md`, write a bar inside a cell as `\|`; a row with too many cells is a build warning that names its ID.

Run `node kit/build.mjs` to rebuild and check everything. It fails on outside links, raw colors, captionless parts, stories without checks, and similar mistakes. URLs in prose and code samples are allowed. Standalone mockups with `<meta name="kit:type" content="screen">` appear under **Screens** in the storybook. The build also holds every story to the parts agents tend to skip: a brief that matches its page (version and status), a Code hygiene section on blueprint and delta stories, a Data model diagram when the brief says `stores_data: yes`, and where the person starts (`data-from` on step 1). An approved story written before a rule only warns; its next version must pass.

**Proof that checks were verified.** Each check in `kit/stories/checks.md` can name its Evidence (a test as `tests/x.test.mjs › its name`, a screenshot path, or `PR #84`) and carry a Verified cell (`pass 2026-12-01 @a1b2c3d by agent`) that **kitflow:verify** writes after running the evidence, on request only. A check is proven when its evidence exists, it passed, and its commit resolves; a check marked done without that reads as grey *unproven*, and a failed one is the only red. The storybook gives each check a proof chip that opens to its evidence, each story one sentence ("4 of 6 proven · 1 unproven · 1 failed"), and Needs you one line for every story that is built but not proven. Set `proof:` in `kit/kit.brief.md`: `show` (the default) shows all this and prints one summary line; `require` also fails the build when a story's PR has merged or its checks are all done while any check isn't proven (stories built before you turned it on only warn); `off` is the storybook without proof. Old four-column `checks.md` files still build.

Proof reads git, so it needs the history. A CI job that builds the kit under `proof:` must check out with `fetch-depth: 0` (`actions/checkout` fetches only the last commit by default). In a shallow clone the build says so in one line and doesn't judge proof by git, instead of calling checks unproven. After a squash merge, record proof against the merged commit on main with `node kit/validate.mjs --record <ID> pass "<evidence>" --sha <commit>`.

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
| `skills/verify` | On request: runs each check's test or screenshot and records the proof in `checks.md` |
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
