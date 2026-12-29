---
flow: agent-commands
title: Ask what a story needs, or what is left, and get it in one answer
short: Agent commands
number: 17
preset: blueprint
roles: [coding agent, product owner]
sources:
  - Itai (2026-12-28), "as always --> agentic ... we want agents to want to use it more than users. So outputs by scripts, tools, reusable stuff"
  - Itai (2026-12-29), "you're effectively asking to build a smart search engine to reduce token consumption? ... no easy feat", and the plan approved after it; story and next come first, as a trial
  - A rough version run on Kitflow's own stories and on a copy of Sunup, to measure how long the answers get
depends_on: [flow-verified-checks (K2.14), flow-sections-and-search]
stores_data: no
epic: 62
section: proof
issues: [71]
status: for approval
prs: []
version: 1
---

## Story

As a product owner, I ask any agent "what's left?" and hear the same answer the storybook shows, without it reading every file first. As a coding agent, I ask one question before I build and get all of that story and nothing else: its screens and checks, what it leans on, the files and the tests. When I come back halfway, what is proven folds away and what is left stands out.

## Screens

Starts from: a terminal, in a project with a Kitflow kit

1. **Ask for everything one story needs.** The first line says where the story stands and how much is left. Under it is all a builder needs and nothing about other stories: each screen in words with its checks, the decisions and checks it leans on in their own words, then the builder's parts and the tests. This one runs past the 60 lines where other answers stop, and it is still never cut: a check that got cut is a check nobody builds. (K17.1, K17.2)
2. **Come back halfway.** The same question, two checks later. Proven screens fold to one line, so what is left stands out, and a check that isn't proven says why. The rules, files and tests stay, because they hold until the last check. (K17.3)
3. **Hear when not to build.** A story that waits for its owner says so on the first line and shows only the open questions, so no agent starts on something nobody approved. A finished one says nothing is left. (K17.4)
4. **Ask what is left in the whole product.** One line for each story with something left, by what has to happen: fix, prove, build, or wait for the owner. Nearly finished work comes first, then work already started. A story with several kinds of work is listed once: under fix if a check failed, else under build if one isn't built yet. The list doesn't guess what matters most to you, but it names an unfinished story another one builds on. When a story's pull requests all merged and some checks were never marked, the line says to look in the code first, so nobody builds it twice. The storybook's home reads the same status and counts. (K17.5, K17.6, K17.7)
5. **Ask what is left in one story.** Each check left, with the screen it is on, its words, and why it isn't proven. This is all an agent needs to prove a story, so it no longer opens the brief, the page and the list of checks to find out. (K17.8)
6. **Ask from anywhere.** A wrong name gets the closest ones, a script gets the same answer as data, and a game's kit answers the same questions. The commands only read: starting, building and recording proof stay as they are. (K17.9)
7. **Have agents ask by themselves.** A command nobody runs saves nothing, so the instructions ask at the three moments it helps: before the code, before proving, and when you type /story with nothing after it. The text these questions replace goes in the same pull request. This is the version the trial tests, and it changes with what we learn. (K17.10)

## The trial that decides

- Three ways, not two: today's instructions; the story's own page, `kit/stories/<story>.md`, in one changed line; and the new questions. Sonnet and Haiku each build one new story and finish one half-built story, in each way.
- We compare the words read, the checks proven, and anything built wrong or missed. A question stays only if agents read less with it than with the story's own page and nothing gets worse. The results go in the pull request before the merge.

## Code hygiene

- `core/assets/work.mjs` (NEW) the verbs story and next: what is left of a story, and its answer in words
- `core/assets/ask.mjs` (changed) sends story and next there; a verb can say its answer is never cut
- `scripts/sync-core.mjs` (changed) work.mjs joins the kit's scripts, in both plugins and the examples
- `kit-build, story-build, kit-anatomy.md, README.md` (changed) work.mjs in their lists of scripts to copy, and in the tests that copy them
- `core/skills/verify` (changed) step 1 asks next <story> in place of reading three files
- `story-build, both plugins` (changed) the code starts from story <name>
- `/story, both plugins` (changed) with no text, it asks next for the stories that wait
- `README.md` (changed) the two questions, beside the others
- `tests/work.test.mjs` (NEW) K17.1 to K17.9, on Relay, on a story halfway and on the game example
- `tests/skills.test.mjs` (changed) K17.10
- What is left of a story comes from `storyState()` and the checks' proof. Nothing is stored and no story has to change.

## Connects to

- changes flow-data-model-page (K13.16): story is the one answer that isn't cut at about 60 lines
- relates flow-storybook-shell: its home shows the owner the same list

## Left out

- A search through the app's code. Both questions read only Kitflow's own files and which pull requests git shows as merged.
- A priority, an estimate or an assignee. That is a task manager, and Kitflow isn't one.
- The screens as pictures or markup. The answer says where the page is. The question screen comes with named kit parts.
- Anything new in the storybook. Its home already shows this to you.

## Assumed

- Nearly finished work is listed first, then work already started. The list never says what matters most.

## Open

- Should the story question be the only one whose answer is never cut at about 60 lines? It changes a rule of the data model story (K13.16). Proposed: Yes. A cut answer hides checks, and the agent asks again anyway.
- If agents do as well by reading the story's own page, should the story question go, and only next (what is left) stay? Proposed: Yes. The page is one file and costs nothing to keep.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | 2afb7417 f68d:8c06 687c:c819 0c26:35c4 c5e2:c450 0315:7e40 e023:ffb6 a2d5:4c10 | Steps 1 to 7 phone: terminal text was cut off at the side, now it wraps · steps 1 to 7: a box inside a box, now the kit's terminal part, with commands bold, fix red and proven green · strip: six cards said the same words, now each says what it shows · Open: "story" and "next" read as plain words, now "the story question" · step 4: the rule for a story with several kinds of work is plainer · S4 needs table: check numbers and status wrapped on the phone · trial: numbers line up on the right, tables have room around them | none | none |
