# Kitflow Designer and STYLE.md plan

Approved by Itai on 2026-12-21, with the recommended answer to every open question (see "Decided" at the end).

## Goal

Every UI comment the owner makes on a story is taught once and never has to be made again. Kitflow ships the loop that Sunup built by hand:

1. **A rulebook**, `STYLE.md`: short numbered hard rules (S1, S2, …), each quoting the comment it came from.
2. **A Designer agent** that ships with the plugin. It reviews every drawn story against the rulebook before the owner sees it, fixes looks and words itself, and turns each new UI comment into a rule.
3. **The writing agent checks itself.** story-build and story-revise read `STYLE.md` before drawing and list the rules a page touches, so the Designer finds less.

Out of scope here: the storybook as a context map (another thread owns it; the rulebook is one more thing it can link to).

## What Sunup taught us

Sunup ran this loop for three weeks: `STYLE.md` at the repo root (29 active rules, 147 lines), `.claude/agents/designer.md`, and a hook in `kit/CLAUDE.md`. The Designer reviewed 23 story PRs and wrote 8 rule PRs ("STYLE: …", e.g. #235, #200, #178).

| Worked, keep | Hurt, fix in Kitflow |
|---|---|
| One fresh Designer per story or comment, memory only in `STYLE.md`: cheap, no drift | The hook lived in `kit/CLAUDE.md`, so a thread that skipped it skipped the review. Kitflow puts it in the skill steps |
| Two modes: **review** (story) and **learn** (one comment) | Screenshots came from Sunup's own `npm run shots:kit`. Kitflow needs its own |
| `deviation: S<n>, because …`, never silent; an accepted deviation changes the rule | The review lived only in a PR comment; with no tracker it is lost. Kitflow records it in the brief |
| Rules cite who said it, when, where, in their words | Kit house rules (in `kit.brief.md`) and STYLE.md overlap with no link |
| "Keeping this file short": sharpen before adding, merge, retire, never reuse a number, under 150 lines | Nothing checked the format; numbers and citations were kept by hand |
| A rule is for every screen; a comment about one story's content stays a `D-` decision | |

## How it works

```mermaid
flowchart LR
  owner(["Owner comments on a story<br/>(PR, artifact, chat)"]) --> revise["story-revise<br/>sorts each piece"]
  revise -->|change / decision| story["new story version<br/>#changed, D-n"]
  revise -->|"rule: applies beyond<br/>this screen"| learn["Designer · learn<br/>fresh agent"]
  learn --> style[("STYLE.md<br/>S1…Sn")]
  style --> write["story-build / story-revise<br/>reads STYLE.md, self-check"]
  write --> reviewer["story-reviewer<br/>(structure: brief, checks, model)"]
  reviewer --> review["Designer · review<br/>fresh agent, screenshots"]
  style --> review
  review -->|fixes looks and words| write
  review -->|"For owner + deviations"| owner
```

### Comment sorting (story-revise step 1)

story-revise already sorts feedback into change, decision, approval, question and reopen. It gains one more: **rule**, a UI comment whose point holds for the next screen too ("why two lines? this can be one", "where should the eyes go first?"). One comment can be both: the story changes as usual, and the Designer learns the rule. The test the writing agent applies: would the owner say the same about a screen in another story? If only this story's content, it is a decision.

### Designer, learn mode

Gets one comment, who wrote it, when and where. Reads `STYLE.md` in full, finds the general rule, and edits by the file's own keeping-short rules (sharpen an existing rule before adding, merge duplicates, retire what is overturned, under 150 lines). Commits on a `style/<few-words>` branch as `STYLE: <rule in a few words>` and opens a small PR quoting the comment, with the rule before and after. With no tracker, it commits on the current branch instead. Returns the rule number.

### Designer, review mode

Gets a story slug (and PR, when there is one). Cheap by design: reads only `STYLE.md`, the story's steps and captions, the `#changed`, `#decided`, `#open` parts and the brief's words table; stops at ten findings.

1. `node kit/shots.mjs <slug>` screenshots each step's phone and desktop frame at 1x (Godot and three.js kits: the game plugin's `capture.mjs`).
2. Checks that every step is a real, whole screen (nothing empty, faked, floating alone or missing its phone frame). If one isn't, it stops and returns `redraw:` with the steps; the writer redraws and a fresh Designer looks again.
3. Judges each frame: `STYLE.md` first, then design lenses if installed (`frontend-design`, `make-interfaces-feel-better`), then "pixel perfect on the phone, intuitive without explanation".
4. Fixes looks and words in `kit/src/`, rebuilds, re-shoots. Never adds, drops or reorders steps, checks or decisions; those go to the owner as questions.
5. Records the review in the brief's `## Design review` section and, with the tracker on, as one PR comment edited in place (`<!-- kitflow-designer -->`).

### The writing agent's self-check

story-build step 3 and story-revise step 5 start with "read `STYLE.md`". Before the hand-over, the writer lists in its reply the rules the page leans on and any `deviation: S<n>, because …`. This costs a few lines and is what "the agent that is writing ensures no hard rules were broken" means in practice; the Designer is the second pair of eyes.

### Where it sits in the gate

story-build becomes: draw → build → story-reviewer (structure) → **Designer review** → hand over. The owner sees the Designer's "For owner" lines and deviations in the hand-over. A kit can turn the Designer off (`designer: off` in `kit.brief.md`); the self-check and `STYLE.md` stay.

## Data model

The key thing is the **Rule**. Everything else is how a rule is born, changed, applied and overturned.

```mermaid
erDiagram
  COMMENT ||--o{ STORY_CHANGE : "becomes (this story)"
  COMMENT ||--o| DECISION : "settles (this story)"
  COMMENT ||--o| RULE_SOURCE : "teaches (every story)"
  RULE ||--|{ RULE_SOURCE : "cites"
  RULE |o--o| RULE : "retired, replaced by"
  STYLE_VERSION ||--|{ RULE : "holds (git sha of STYLE.md)"
  REVIEW }o--|| STYLE_VERSION : "judged against"
  REVIEW }o--|| STORY_VERSION : "reviews"
  REVIEW ||--o{ FINDING : "lists"
  FINDING }o--o| RULE : "breaks or bends"
  FINDING ||--o| DEVIATION : "kept on purpose"
  DEVIATION |o--o| COMMENT : "owner accepts, rule changes"

  RULE {
    string id "S7, never reused"
    string group "Words, Layout, Look, Phone and feedback"
    string text "one bold line, then the rule"
    string status "active or retired"
  }
  RULE_SOURCE {
    string who "Itai"
    date when
    string where "story slug, step, PR, D-id"
    string quote "their words, short"
  }
  REVIEW {
    string story_slug
    int story_version
    string style_sha
    string mode "review"
  }
  FINDING {
    string step_frame "step 2, phone"
    string kind "fixed, deviation, for owner"
  }
```

How it lands in files, with no new database:

| Thing | File | Shape |
|---|---|---|
| Rule, rule source | `kit/STYLE.md` (or `style:`) | `- **S7. Title.** Rule text. *(Itai, Dec 2, flow 13 #116: "not intuitive")*` under `## Words` / `## Layout` / `## Look` / `## Phone and feedback`; retired rules under `## Retired` |
| Style version | git | the last commit of `STYLE.md` |
| Review, finding, deviation | the story brief | `## Design review`: `| v | date | STYLE sha | screens | fixed | deviations | for owner |` (`screens`: a fingerprint of the steps it looked at, so a redrawn screen asks for a new review) |
| Decision | `kit/stories/decisions.md` | unchanged: `D-n` is one story, `S-n` is every story |

## Pieces

| Piece | Where | What |
|---|---|---|
| `STYLE.md` | `kit/STYLE.md`, or the path in `style:` in `kit.brief.md`, relative to the kit folder (Sunup: `style: ../STYLE.md`, so nothing moves) | The rulebook, with its "Keeping this file short" section |
| Seeding | kit-build | A new kit starts `STYLE.md` from `references/style-template.md` and the brief's house rules (S1…Sn, source "kit interview"). The brief keeps its house rules as the interview's record (the kit reviewer still checks them); new rules go only to `STYLE.md`. Existing kits get it on the next kit update, and until then the build prints one note |
| Designer agent | `core/agents/designer.md`, copied into both plugins | Review and learn modes, as above |
| Screenshots | `core/assets/shots.mjs` (web); game kits use `capture.mjs` | One PNG per step and frame, 1x, into `kit/.shots/<slug>/` (git-ignored). Playwright optional: says how to install it and exits 0 |
| Build checks | `core/assets/validate.mjs` | `STYLE.md` format: numbers unique and never reused, each active rule has a source in italics, retired rules keep their number, 150-line warning. A brief's `## Design review` names a STYLE sha that exists. Warnings, not errors, in this version |
| Storybook | `core/assets/storybook.mjs` | A **Style** page next to Decisions: rules by group, each with its source and the stories that deviated from it. Drawn first as a Kitflow story in this repo's `kit/` (dogfood) |
| Skills | story-build, story-revise (core), kit-build | Read STYLE.md first; the self-check; the Designer step; the **rule** sort |

## Code hygiene

- **Files added:** `core/agents/designer.md`, `core/assets/shots.mjs`, `tests/style.test.mjs`, `tests/designer.test.mjs`, `core/references/style-template.md`, `examples/relay/STYLE.md` (a worked example with a retired rule), `examples/game-inventory/kit/STYLE.md`, `kit/STYLE.md` (Kitflow's own, seeded from its kit's house rules and the look decisions D-1…D-23 that are really rules), `kit/stories/style-page.brief.md`.
- **Files changed:** `scripts/sync-core.mjs` (copy `core/agents/` into each plugin; plugin-only agents such as the reviewers are left alone), `core/assets/validate.mjs` (STYLE.md parser and checks), `core/assets/storybook.mjs` (Style page), `core/skills/story-revise/SKILL.md`, both plugins' `story-build` and `kit-build` SKILL.md, `README.md` (the loop in one paragraph).
- **Files removed:** none in Kitflow. In Sunup's one sync PR at the end: `.claude/agents/designer.md` and the Designer section of `kit/CLAUDE.md` (the plugin's `kitflow:designer` replaces them); `kit.brief.md` gets `style: STYLE.md`. Sunup keeps its money-story advisor step and `npm run shots:kit` is no longer needed.
- **One parser.** `STYLE.md` is read by one function in `validate.mjs` (`parseStyle`, with `readStyle` and `styleProblems`) that build, validate and storybook import; no second regex anywhere.
- **No engine names in the Designer.** It runs `node kit/shots.mjs`; the game plugin's copy of that name wraps `capture.mjs`, so one agent file serves both plugins.
- **No schema change**; everything is markdown in `kit/` and git history.
- **Tests:** parser (groups, numbers, sources, retired), each build warning with a fixture, sync-core `--check` covers `agents/`, storybook Style page renders the example's rules (smoke test, Playwright-skipped as today), shots.mjs exits 0 without Playwright.
- **One version bump per PR**, `scripts/release.mjs`.

## Build order

Versions are the next free one on main when each PR merges. Status: step 1 merged in PR 27 (0.21.0); step 2 is 0.22.0.

1. **Rulebook** (0.21.0): `STYLE.md` format, `parseStyle`, build warnings, `style:` key, kit-build seeding, Kitflow's own `kit/STYLE.md`, the relay example.
2. **Designer** (0.22.0): `core/agents/designer.md`, `shots.mjs` (run from the plugin, `node <plugin>/assets/shots.mjs kit <slug>`, not copied into `kit/`), `designer: on|off`, the build warning for a story sent for approval unreviewed, the self-check and Designer step in story-build and story-revise, the **rule** sort, `## Design review` in the brief.
3. **Style page** (0.23.0): story brief first (dogfood), then the storybook page.
4. **Sunup sync**: one Personal-finance PR at the end, as agreed.

## Decided (Itai, 2026-12-21: "Approved")

The recommended answer to each question:

1. `STYLE.md` lives in `kit/STYLE.md` by default; `style:` points elsewhere.
2. The Designer is on by default; `designer: off` skips it.
3. Each new rule gets its own small PR.
4. A broken rule is a Designer finding for now; machine checks that fail the build (`avoid:` words) come later.
5. Sunup's one gate (the owner approves only the drawn story) stays a Sunup rule.
