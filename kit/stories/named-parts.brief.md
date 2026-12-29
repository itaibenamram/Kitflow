---
flow: named-parts
title: Draw screens from the kit's own parts, by name
short: Named parts
number: 18
preset: blueprint
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-28), "Screen building? Agentic. If we build it correctly, we are once step from being able to have app mock ups just from stories"
  - Itai (2026-12-29), the approved plan for the next version, part 2, "Screens built from named parts", https://claude.ai/artifact/Wck3FUEvR9Btd4hkia6t9c
  - Relay's room and Kitflow's own storybook, each compared with its kit page
depends_on: [flow-reusable-screens (D-24, D-25), flow-kit-in-storybook (K15.7, K15.11)]
stores_data: no
epic: 35
section: pages
issues: [75]
status: approved
screens_after: { storybook: same }
prs: [76]
version: 1
---

## Story

As a product owner, I see the kit's real parts on every new screen, and before I change a part I know which stories it changes. As a coding agent, I place a part by its name and write only the words inside it, and a wrong name or a missing word stops the build. A part that changes later never changes a story that was already approved.

## Screens

Starts from: Storybook › Design kit › Toast

1. **See what a change to a part reaches.** Before you change a part, its panel shows which stories the change reaches. A story still for approval takes the change. An approved story keeps the part you approved. An older story was drawn by hand, so no change reaches it. The first two counts are exact, because those stories place the part by name. The last is an estimate. (K18.1)
2. **Ask for a part, ready to place.** The agent asks for the toast by name. It gets one line to paste, the words the part needs, the looks it has if there are several, and the stories a change reaches. Today the agent gets the part's structure and types it again. (K18.2)
3. **Place it and write only the words.** The agent writes one line, and the build draws the kit's own toast with this step's words, on desktop and phone. The page you open is still plain HTML, and it still opens with no connection. (K18.3)
4. **What the build refuses.** The build stops at a part, place or look that doesn't exist, and suggests the closest name or lists the ones there are. It stops at an empty place, so the kit's sample words never end up in your story. It also stops at a part drawn by hand, but only if the kit has marked that part and the story waits for approval. A step can give a reason for drawing by hand, and you read it in the caption. Markup that comes with an app screen doesn't count. (K18.4, K18.5)
5. **Ask for a screen, ready to fill.** Stories already start from whole app screens, but today an agent opens the screen's file to find what it may change. Now it asks, and gets the places it can fill, what each one shows, and the line to paste. (K18.6)
6. **Change a part once.** The kit's toast gets a close button. The next build shows it in Spending categories, which still waits for your approval. Buy plans keeps the toast you approved until it gets a new version. Colors, sizes and spacing still change everywhere, as they do today. (K18.7)
7. **Move over one part at a time.** Nothing has to change on the day of the update. When a new story uses a part that isn't marked yet, the agent first marks on the kit page where its words go. If another story waiting for approval drew that part by hand, the agent moves it in the same change. Approved stories stay as they are until they get a new version. Games keep placing pictures from the engine. (K18.8, K18.9)

## Modules

- **Marking a part.** On the kit page, the part's own markup is the original: `<kit-part name="toast">` goes around it and `<kit-slot name="words">` where words go. There is no second file to keep. A place marked `optional` sits alone in its own element, and a story that leaves it out loses that element; anything else fails the build. A part with several looks names them once, `looks="primary ghost dis"`, and each adds that class.
- **Placing a part.** `<kit-part use="toast" action="Undo">Moved to Groceries</kit-part>`. Short words are attributes; markup, or another part, goes in a `<kit-fill slot="…">`, as in screens. Text directly inside goes in the first place. `is="primary"` picks one of its looks.
- **Keeping what was approved.** The first build after an approval saves the markup of each part the story placed, in `kit/src/approved-parts.json`. That story is drawn from it from then on. A version of an app screen that an approved story uses is already locked, so its parts stay as they were for every story drawn on it, until the screen gets its next version. The panel counts those stories as keeping the part.
- **What still changes everywhere:** colors, sizes and spacing, which live in `kit.css`, as today.
- **Copied by hand** means markup the story writes itself. What comes with an app screen doesn't count, since the story can't change it.

## What we measured

- Relay's kit shows a status on every row of its members list. The room screen, copied by hand, draws Eli's row without one, and nothing noticed.
- Kitflow's own sidebar row is drawn in 16 ways the kit page doesn't show. Some are right and were never added to the kit.
- This is for accuracy, not tokens. Screen code was about 6% of a story's token cost in the December 22 measurements, so there is little to save there.

## Code hygiene

- `core/assets/screens.mjs` (changed) draws `<kit-part>` with the code that already draws pieces and slots, lists its errors, and answers the question `screen`
- `core/assets/parts.mjs` (changed) reads the marked parts from the kit page; counts placed parts exactly and hand-drawn ones by class; `ask part` prints the line to paste
- `core/assets/ask.mjs` (changed) sends `screen` there
- `core/assets/build.mjs` (changed) saves the parts of approved stories, and leaves a mark on each placed part so it can be counted
- `core/assets/validate.mjs` (changed) reads that mark, and holds stories to the hand-drawn rule
- `core/assets/storybook.mjs` (changed) the three groups in the part panel
- `examples/relay` (changed) its parts are marked, and Eli's row gets its status in a new version of the room
- `kit-build, story-build, story-anatomy.md` (changed) mark a part, place a part. The advice to look up a part's exact markup in kit.html and kit.css goes
- `tests/named-parts.test.mjs` (NEW) one test per check; `tests/smoke.test.mjs` (changed) the panel on desktop and phone
- Migration: none. A page without `<kit-part>` builds the same HTML as today.

## Connects to

- changes flow-kit-in-storybook: the part panel groups its stories, its count is exact for placed parts, and `ask part` gives a line to paste in place of the markup for a marked part (K15.7, K15.11)

## Left out

- Clickable mockups. They are the next step, and need these parts first.
- Games. Their parts are pictures from the engine, already placed by name and counted exactly.
- Moving Sunup's stories over. Each moves when it next changes.
- Links from a kit part to the component in the app's code.

## Assumed

- Tried on 2026-12-29: Sonnet and Haiku each drew the same new story with and without named parts. By name, every row, button and toast was the kit's own. By hand, one of the two left a fact out of all 15 rows. No screen got worse, and named parts took about 5% more tokens.
- On an approved story, the older part is marked only in the part's panel, not on the story's page.

## Decided

- D-50 A part the kit has marked fails the build when a story waiting for approval copies it by hand, unless the step gives a reason.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | a9b8d220 cc4b:88c8 8e87:2e3c e05a:26e6 1dc7:96e3 0637:ff9f bd1d:d15e 4a6c:4692 storybook@6=6aa1 | Steps 1 to 7: captions rewritten as short, complete sentences, the same in the page and the brief · step 4: the brief now says, as the page did, that only parts the kit has marked are refused · top tiles: fragments are now sentences · S6 step 1: the status strips had no word on hover, now they do · step 1: the amount in Transaction details had no ₪ · step 3: the toast's sample words now match the kit page in step 1 · step 6: the label said approved over a screen that says in development, now it says both · open question 2: shorter, same proposal | none | none beyond the two under Open |
