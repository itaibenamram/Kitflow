---
flow: agent-commands
title: Ask what is left, and get it in one answer
short: Agent commands
number: 17
preset: blueprint
roles: [coding agent, product owner]
sources:
  - Itai (2026-12-28), "as always --> agentic ... we want agents to want to use it more than users. So outputs by scripts, tools, reusable stuff"
  - Itai (2026-12-29), "you're effectively asking to build a smart search engine to reduce token consumption? ... no easy feat", and the plan approved after it; story and next come first, as a trial
  - Itai (2026-12-29), "approved it just need to be repo agnostic"
  - A rough version run on Kitflow's own stories and on a copy of Sunup, to measure how long the answers get
depends_on: [flow-verified-checks (K2.14), flow-sections-and-search]
stores_data: no
epic: 62
section: proof
issues: [71]
status: approved
prs: [72]
version: 2
---

## Story

As a product owner, I ask any agent "what's left?" and hear the same answer the storybook shows, without it reading every file first. As a coding agent, I ask one question when I pick up a story or prove it, and hear which checks are left, on which screen, and why.

## Screens

Starts from: a terminal, in a project with a Kitflow kit

1. **Ask what is left in the whole product.** One line for each story with something left, by what has to happen: fix, prove, build, or wait for the owner. Nearly finished work comes first, then work already started. A story with several kinds of work is listed once: under fix if a check failed, else under build if one isn't built yet. The list doesn't guess what matters most to you, but it names an unfinished story another one builds on. When a story's pull requests all merged and some checks were never marked, the line says to look in the code first, so nobody builds it twice. The storybook's home reads the same status and counts. (K17.5, K17.6, K17.7)
2. **Ask what is left in one story.** Each check left, with the screen it is on, its words, and why it isn't proven. This is all an agent needs to prove a story, so it no longer opens the brief, the page and the list of checks to find out. To build, the last line points to the story's own page. (K17.8)
3. **Ask from anywhere.** A wrong name gets the closest ones, a script gets the same answer as data, and a game's kit answers the same question. Nothing is assumed about the project: not its folders, its names, its tracker, or where its code is hosted. The command only reads: starting, building and recording proof stay as they are. (K17.9, K17.11)
4. **Have agents ask by themselves.** A command nobody runs saves nothing, so the instructions ask at the moments it helps: after a break, before proving, and when you type /story with nothing after it. Before the code they name the story's own page, which the build already writes and which did as well in the trial. The text these replace is gone. (K17.10)

## What the trial showed

- Version 1 had a second question, story <name>. Sonnet and Haiku each built a new story in a web app and finished a half-built one in a game, with today's instructions, with the story's own page, and with the two questions: 12 runs, one of each kind.
- All 12 proved every check. Tokens used in all: 495,000 today, 481,000 with the story's own page, 459,000 with the two questions.
- The story question used more in one of its four runs, and another run with it left out the request limit and the rule for a taken port, which no check covers. So it is dropped, as D-48 says.

## Code hygiene

- `core/assets/work.mjs` (NEW) the verb next: what is left, in words
- `core/assets/ask.mjs` (changed) sends next there, and names the kit's real folder in its answers
- `core/assets/storybook.mjs` (changed) hands over which checks are left to fix, prove and build
- `core/assets/validate.mjs` (changed) knows merges by GitLab, Bitbucket and Azure DevOps too, and !31 in prs
- `scripts/sync-core.mjs` (changed) work.mjs joins the kit's scripts, in both plugins and the examples
- `kit-build, story-build, kit-anatomy.md, README.md` (changed) work.mjs in their lists of scripts to copy, and in the tests that copy them
- `README.md` (changed) what next answers, beside the other questions
- `core/skills/verify` (changed) step 1 asks next <story> in place of reading three files
- `story-build, both plugins` (changed) the code starts from the story's own page
- `/story, both plugins` (changed) with no text, it asks next for the stories that wait
- `tests/work.test.mjs` (NEW) K17.5 to K17.9 and K17.11, on Relay, on a story halfway and on the game examples
- `tests/instructions.test.mjs` (changed) K17.10
- What is left of a story comes from `storyState()` and the checks' proof. Nothing is stored and no story has to change.

## Connects to

- relates flow-storybook-shell: its home shows the owner the same list

## Left out

- A search through the app's code. It reads only Kitflow's own files and which pull requests git shows as merged.
- A priority, an estimate or an assignee. That is a task manager, and Kitflow isn't one.
- A question that prints one whole story. The trial dropped it: the story's own page does the job.
- Anything new in the storybook. Its home already shows this to you.

## Assumed

- Nearly finished work is listed first, then work already started. The list never says what matters most.

## Decided

- D-48 The story question stays only if agents read less with it than with the story's own page and nothing gets worse; else only next stays.
- D-49 The trial dropped the story question, so code starts from the story's own page, kit/stories/<story>.md. Replaces D-47.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | 2afb7417 f68d:8c06 687c:c819 0c26:35c4 c5e2:c450 0315:7e40 e023:ffb6 a2d5:4c10 | Steps 1 to 7 phone: terminal text was cut off at the side, now it wraps · steps 1 to 7: a box inside a box, now the kit's terminal part, with commands bold, fix red and proven green · strip: six cards said the same words, now each says what it shows · Open: "story" and "next" read as plain words, now "the story question" · step 4: the rule for a story with several kinds of work is plainer · S4 needs table: check numbers and status wrapped on the phone · trial: numbers line up on the right, tables have room around them | none | none |
| 2 | 2026-12-29 | 3bc5ea2 | 18db5449 c5e2:b222 0315:94ea e023:6f70 a2d5:29e4 | Steps 1 to 4 phone: wrapped terminal rows fell back to the left edge, now they stay under their column · step 4: hard line breaks inside sentences are gone · S4 checks table: "not started" still wrapped on the phone, now one line · step 2: proven checks are written as the command prints them, L3.1 to L3.3 · trial: shorter column names, so the table reads on a phone, and a note that totals are added before rounding | none | none |

## History

| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
| v1 | 2026-12-29 | approved | The trial it asked for: "The story question stays only if agents read less with it than with the story's own page and nothing gets worse" (D-48), and it didn't | 71 |
