---
flow: data-model-page
title: Explore everything the product stores, and see which stories and which code use it
short: Data model
number: 13
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, contract, edge cases]
sources:
  - Itai (2026-12-28), "I should also have the system's/game's data model/schema as an explorable component. this makes the kit show the complete flow"
  - Itai (2026-12-28), "Currently, the agent needs to do a lot of verifications to ensure that the implementation is as the kit approved... but why?"
  - Itai's screenshot of a data model block an agent built by hand inside one story (a workflow picker, a table list, one table's keys, links and fields)
  - An independent review by Fable (2026-12-28), which also put the shared model first
  - Sunup's 27 stories with a data model, read by a throwaway script; 94 things drawn 152 times. 25 things are drawn in more than one story, and 23 of those are described differently from story to story
  - The same stories against Sunup's code; of 61 code names the stories give, 13 are nowhere in the code, 5 of them in stories marked shipped
depends_on: [flow-map-page, flow-connected-stories, flow-visual-story-page, flow-verified-checks]
stores_data: yes
epic: 62
issues: [63]
status: for approval
version: 1
---

## Story

As a product owner, I open one page and see every thing my product stores, in the words my screens use. I pick one and see what it holds, what it connects to, every story that uses it and the place in the code where it lives. As a coding agent, I describe a thing once; a new story names it and writes only what it adds or changes, and the build tells me when a name I rely on is no longer in the code.

## Screens

Starts from: Storybook › sidebar › Data model

1. **The page, with nothing to set up.** "Data model" sits under Map in the sidebar with its count. The first build gathers it from the diagrams the stories already have, so every existing kit gets the page. Things used by several stories come first, each with how many. (K13.1)
2. **One thing.** Picking "Goal" shows what it is, what it holds, and what it connects to on both sides. Pressing a connected thing goes to it. A line on top says what a change would reach, "8 stories, 60 checks, 2 places in the code". (K13.2, K13.3)
3. **In a story.** The story's Data model section shows only its own part, "5 new here, 3 shared", each thing marked new, changed or shared and opening its page. A changed thing says what changes, "adds Exchange rate". (K13.4)
4. **Before there is code.** A new thing reads "planned in Buy plans". What is planned and not found in the code is the list of data still to build, and an agent reads the same list from a file. (K13.5)
5. **Once there is code.** A thing names the files where it lives and the name of each field there. The build looks for those names in those files: found, or "not found in the code", which shows on the thing and in the build's output. (K13.6, K13.7)
6. **Two stories, two descriptions.** When stories describe one thing differently and nobody has written it once yet, the page shows each wording beside its story. An agent can write the shared description from them, and the owner approves it like any change. (K13.8)
7. **Phone.** The list, then the thing, in one column. Fields and links are rows that are easy to tap. (K13.9)

## Data model

- A **Thing** has one name, one line about it, and a group. It holds **Fields** and connects to other things.
- A **Field** has a name in the screens' words, a kind (text, money, a day, another thing), and its name in the code once there is one.
- A **Place** is a file in the repo where the thing lives. A thing can have several, such as the migration that made it and the one that changed it.
- A **Story** uses things, and says for each whether it is new, changed or shared.

## Code hygiene

- Added: `core/assets/model.mjs` (reads the shared model, gathers things from stories, checks places, renders the page and a story's part), `tests/model.test.mjs` (K13.1 to K13.8), a model for the Relay example in `examples/relay/src/model/`.
- Changed: `core/assets/erd.mjs` (a name known to the model takes its line from there), `core/assets/build.mjs`, `core/assets/storybook.mjs` (the page and the sidebar row), `core/assets/story-page.mjs` (the story's part), `core/assets/validate.mjs`, `scripts/sync-core.mjs` (the new kit script), `story-anatomy.md`, story-interview, story-build and story-revise (name a thing before drawing it), kit-build (copies the script), `agents/story-reviewer.md`, `README.md`.
- Tests: `tests/smoke.test.mjs` opens the page at 1280 and 390 wide (K13.9).
- Migration: none. A kit with no shared model keeps its stories as they are. No new package, no server; the page opens offline.

## Modules

- **Key decisions:** the kit owns the names and the meaning, the code owns the schema. The build never reads a database or parses a framework's schema; it only looks for names in the files a thing points at, so SQL, TypeScript, Prisma and GDScript all work the same way.
- **Contract:** `kit/src/model/<group>.md` holds the shared model, in the same lines stories use today plus indented field lines and `lives in:`. A story keeps `<pre class="model">`; `+` marks a new thing and `~` a changed one. The build writes `kit/map/model.md`, a short copy for agents.
- **What it leads to:** the same naming for the parts of a screen, so a screen opens the code behind it, and comments that stick to a thing instead of a spot on the page. Each is its own story.
- **Edge cases:** one name used for two different things (the page shows both wordings, the agent renames one); two names for one thing (`also called:`); a thing renamed in an approved story (the old version keeps its words); a thing no story uses (shown, marked so); a file that moved (reads "not found", never an error that stops the build unless `proof: require` and the story is shipped).

## Left out

- Editing the model in the browser.
- Writing migrations, types or app code from the model. The agent still writes them, from an approved change that names the exact places.
- Live rows from a database.

## Assumed

- Fields show the screens' words first and the code name quietly beside them.
- The page is on whenever a story has a data model; there is no new setting.

## Open

- Should a shipped story fail the build when a code name it relies on is gone? Proposed: only under `proof: require`; otherwise it shows as "not found in the code".
- Should the first shared model be written by an agent for the whole product at once, or thing by thing as stories touch them? Proposed: thing by thing, starting with the ones several stories share.
