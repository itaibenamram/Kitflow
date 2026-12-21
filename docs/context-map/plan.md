# Context map plan

For approval by Itai. No code until approved. Once approved, each part becomes a story in Kitflow's own kit (`kit/`, checks K5 onward) and goes through its own brief and gate, the way the storybook shell and verified checks did.

## Goal

Today the storybook is a list: every story, its checks, its decisions. Itai wants it to be the brain of the product: a place to throw ideas, keep character sheets, and see how everything connects, so that neither he nor an agent starts a new story blind to the ones before it.

- **Stories that build on each other are connected**, and the storybook shows the connection both ways.
- **An agent looks for related work** every time a new story starts, and says what the new story builds on, changes or contradicts, before the brief is approved.
- **The world of the product lives next to its stories.** For a game: characters, places, factions, items, story arcs, and how characters grow from chapter to chapter. For a web app: the people who use it and the things it stores.
- **Works for web, Godot and three.js alike.** Everything here lives in `core/` and never names an engine.
- **Out of scope:** the "every UI comment becomes a hard design rule" work (`STYLE.md` and the agent that enforces it) is planned in its own thread. This plan leaves room for those rules to appear on the map later (see "Later").

## What exists today

- Every story brief already has `depends_on`, and the storybook reads it into "Depends on …" on the story page. **It never shows:** briefs write `flow-storybook-shell`, the storybook looks it up as `storybook-shell`, finds nothing and drops it. So the one connection Kitflow records is invisible today. Fixing that is step 1.
- **Sunup already writes the map; nobody can see it.** 34 of Sunup's 35 story briefs name the stories they depend on, and 12 of them name the exact checks or decisions they lean on: `flow-household-members (H8.6, H8.7, H8.9)`, `flow-investments-on-plan (D-53)`, `flow-backup-export (Reader role)`. The parser splits those on every comma, so the cited checks are lost too. Step 1 reads this exact format, so Sunup's map appears with no edits to its briefs.
- `erd.mjs` already draws boxes and links as an SVG with no libraries. The map reuses its layout ideas, not its file.
- Mechanic stories already hold numbers as `Values` rows that point at the game file that holds them. Character stats work the same way, so a sheet never copies a number the code owns.

## How it fits together

```mermaid
flowchart LR
  idea["Idea<br/>one line in ideas.md"] -->|placed as| story["Story brief<br/>links: builds_on, features…"]
  idea -->|placed as| card["Card<br/>character, place, persona, thing…"]
  story --> build["node kit/build.mjs"]
  card --> build
  build -->|checks every link resolves| map_md["kit/map/map.md<br/>one line per node and link"]
  build --> sb["Storybook<br/>Map page, story connections, card pages"]
  map_md --> scout["context-scout agent"]
  newstory["New /story request"] --> scout
  scout -->|proposed links and conflicts, with quotes| gate["Approval gate"]
  gate -->|Itai approves| story
```

The build is the only thing that writes the map. The scout only proposes; links are written into a brief or card at the gate, after Itai says yes.

## Data model

```mermaid
erDiagram
  STORY ||--o{ LINK : "from"
  CARD ||--o{ LINK : "from"
  LINK }o--|| NODE : "to"
  STORY }o--o| EPIC : "chapter"
  CARD ||--o{ STAT : "values (Lives in a code file)"
  CARD ||--o{ GROWTH : "changes per story"
  GROWTH }o--|| STORY : "in"
  IDEA }o--o| NODE : "placed as"
  STORY ||--o{ CHECK : "has"
  STORY ||--o{ DECISION : "answered in"
```

- A **node** is anything on the map: a story, a card, an epic, a decision, an idea. Each has a stable id: `flow-<slug>`, `card:<slug>`, `epic:<id>`, `D-<n>`.
- A **link** is written once, in the frontmatter of the node it starts from, as one line: type, target, and a short why. It may cite what it leans on in brackets, the way Sunup already does: `flow-household-members (H8.6, D-53)`. A cited check or decision must exist, and the storybook links to it. The map shows it both ways ("Builds on" on one page, "Built on by" on the other), so nobody keeps two copies in sync.
- A **card** is one markdown file. Its kind (character, place…) picks a template. Kinds come from the kit brief, so a game and a finance app each get words that fit.
- A **stat** is a row `Name | Value | Lives in`, like a mechanic's Values: the build warns when the file it names is missing.
- A **growth** row says how a card changes in a story ("Mira, level 3 → 5, learns to parry, in *The bridge fight*"). Each row is a link to that story, which is what makes a character's arc readable along the game's chapters.
- An **idea** is one line in an inbox. It stays an idea until it is placed as a story or a card, and then it points at what it became.

### Link types

A closed list, so the map stays readable and the build can check it.

| Type | From → to | Means |
| --- | --- | --- |
| `builds_on` | story → story | reuses what that story made (screens, data, rules) |
| `depends_on` | story → story | can't be built before it (today's key, kept as is) |
| `changes` | story → story | a delta: it alters that story's behaviour |
| `features` | story → card | the card appears in or is touched by the story |
| `relates` | any → any | worth knowing about, no order between them |
| `conflicts` | any → any | they disagree; stays under Needs you until a decision settles it |
| `bond` | card → card | a relationship with a free label: "rival, ally after act 2", "owns", "lives in" |

### Where it is written

```
kit/
  kit.brief.md              map: { kinds: [character, place, faction, item, arc] }   (opt-in, see below)
  stories/<slug>.brief.md   links:
                              - builds_on flow-inventory-rules: the bag the screen shows
                              - features card:mira
  map/
    cards/<slug>.md         a card: frontmatter (card, kind, name, one_liner, links) + its template's sections
    ideas.md                the inbox: "- 2026-12-20 · a blacksmith who remembers every sword he made"
    map.md                  written by the build: every node in one line, every link in one line
```

A character card, for a game:

```markdown
---
card: mira
kind: character
name: Mira
one_liner: The hero; a courier who never wanted to fight
links:
  - bond card:kael: rival, ally after the bridge fight
  - bond card:vale-city: grew up there
---
## Who
## Wants
## Look            (art references by path)
## Stats           Name | Value | Lives in    (scripts/rules/hero.gd, src/rules/hero.ts…)
## Growth          Story | What changes
| The bridge fight | level 3 → 5, learns to parry |
## Open
```

For XPedition Quest the first cards come straight from `docs/concept.md`: the **Builder** and the **Archer** (starter heroes), the **Gigglecap** (the pilot foe), the **City** (the follower town where every X follower is a house), and the **hammer, sword and bow**. The Builder's Growth table is where "your hero grows with your real X account" becomes rows a story can point at.

For a web app the same file with `kind: persona` holds who they are, what they're trying to do and which stories serve them; `kind: thing` holds a stored thing (a Goal, an Account) with the stories that create, change or show it, so data models across stories finally meet on one page.

## The context scout

A new agent, `context-scout`, shipped with Kitflow in `core/agents/` and copied into each plugin by `sync-core.mjs`, next to the existing fresh-eyes reviewers (and to the design-rule agent the other thread is planning).

- **When:** automatically at step 1 of every story interview (web and game); when an idea is placed; and on request (`/map check`) to sweep the whole map.
- **What it reads:** `kit/map/map.md` first (small, one line per node), then only the briefs and cards that look related. It is handed the new request and nothing of the interviewer's reasoning, so it isn't anchored on the interviewer's guess.
- **What it returns:** proposed links, each with its type and a quoted line from the other story or card as evidence; conflicts with decisions or with what a card says ("this story has Mira use a bow; her card says she never learned"); and the cards the story should create.
- **What it never does:** write a link by itself. Its proposals appear in the brief playback under "Connects to", and are written when Itai approves the brief.
- **No search index, no embeddings, no network.** It reads files; the build stays offline.

```mermaid
sequenceDiagram
  participant I as Itai
  participant S as story-interview
  participant C as context-scout
  participant B as build
  I->>S: /story the blacksmith upgrades swords
  S->>C: request + kit/map/map.md
  C-->>S: builds_on flow-inventory-rules (quote), features card:blacksmith (new), conflicts D-12 (quote)
  S->>I: brief playback with "Connects to" and the conflict as an open question
  I->>S: approve
  S->>B: brief with links written
  B-->>I: map and storybook updated
```

## In the storybook

- **Story pages:** one "Connections" line under the facts: builds on, built on by, changes, features (the cards, by name), conflicts in the warning tone. Fixes today's hidden "Depends on".
- **Map page** in the sidebar: the whole map as an SVG canvas, drawn by the build with no libraries and opening offline. Two layouts: **Graph** (default for web) and **Timeline** (default for games: epics are chapters left to right, stories in order inside them, cards in lanes below with their growth rows on the story they happen in). Click a node to focus it and its neighbours; filters by kind and status; search (`/`) finds cards too. On a phone the map becomes a list of nodes with their links.
- **Card pages:** each card opens inside the shell like a story, with its sections, its stats and growth, and every story that features it.
- **Ideas:** an inbox page, and one line under Needs you ("4 ideas not placed"). Open `conflicts` links are Needs you items too.
- **Kinds get their own chapter** in the sidebar under a name from the brief ("Cast", "World", "People", "Things").

## Opt-in, like the tracker

Story-to-story links are for everyone: they are a few lines in briefs and fix a bug that exists today. Cards, ideas and the Map page switch on with `map:` in `kit/kit.brief.md`, asked once in the kit interview with a recommended answer:

| Project | Recommended | Kinds offered |
| --- | --- | --- |
| Game (Godot or three.js) | on | character, place, faction, item, arc |
| Web app | off, on for power users | persona, thing |

`map: off` (the default for existing kits) leaves every storybook byte-for-byte as it is today, apart from the depends fix.

## Code hygiene

- **One new module, `core/assets/map.mjs`:** parse links and cards, build the graph, check it, write `map.md`, lay out the SVG. `storybook.mjs` is already 934 lines; it gets the map's data and one page, not the logic. `validate.mjs` calls `map.mjs` for the checks.
- **No engine names in `map.mjs`.** Cards point at code by path (`scripts/rules/hero.gd` or `src/rules/hero.ts`), which is all the map needs; the three.js plan's engine-names test covers this file too.
- **No dependencies.** The canvas is hand-drawn SVG like `erd.mjs`; no d3, no graph library, nothing fetched.
- **One copy of every link.** Links live only in the node they start from; reverse links are computed. `map.md` is generated and never edited (the build says so at its top, like the markdown twins).
- **Build errors:** a link to a node that doesn't exist, an unknown link type, a card without a kind from the brief, a growth row naming a story that doesn't exist. **Warnings:** a story with no links and no epic, a stat whose "Lives in" file is missing. An approved story written before these rules only warns, as with every rule so far.
- **The agent is one markdown file** (`core/agents/context-scout.md`), synced like skills. Story-interview (web and game) gets one step that calls it; nothing else changes in the interviews.
- **Tests:** `tests/map.test.mjs` (links resolve, reverse links, types, cards, growth, map.md, timeline order), the existing web-output fixture must not change with `map:` off, and a fixture kit with cards for the SVG. The scout gets a fixture map and a request with a known answer, run by hand at review.
- **Docs:** README section "Context map", the kit and story interview skills, story-revise (keeps links when a story gets a new version).
- **Migration:** none needed. Existing `depends_on` lines keep working and start showing up.

## Build order

Each step is a story in Kitflow's own kit under a new epic, "Context map", with its brief approved before code, and its own PR.

1. **Connected stories** (K5, blueprint): fix `depends_on`, add `links:` to story briefs, the build checks, the Connections line on story pages, `map.md`.
2. **Context scout** (K6, blueprint): the agent, the interview step, "Connects to" in the playback, `/map check`.
3. **Cards and ideas** (K7, blueprint): `map:` in the brief, card kinds and templates, character sheets with stats and growth, the ideas inbox, card pages, Needs you lines.
4. **The map page** (K8, ux): graph and timeline layouts, focus, filters, the phone list.
5. **Games:** the game interview asks for `map:`, `examples/game-inventory` gets a hero card and an item card for the tests, and the three.js example inherits it.
6. **Sunup:** one update PR at the end, as always.

## Real content

Itai said yes to using XPedition Quest (2026-12-21). The game frames of K7 and K8 are drawn with its heroes, foe, City and weapons; the web frames use Sunup's 35 stories and their real dependencies. A story campaign is out of scope in XPedition's concept today, so its timeline starts with growth (hero level, gear, City size) and leaves room for arcs.

## Open questions

Each has a proposed answer; approving the plan approves these.

- **Game plot: arcs as cards, or a separate story document?** Proposed: an `arc` card kind whose growth rows are its beats, each pointing at the story that builds it. One model, and the timeline draws it.
- **Should the scout run on every `/story`, or only when asked?** Proposed: every time. It reads one small file first, and a missed connection is the pain this plan is for.
- **Web default:** cards off for web apps unless asked? Proposed: yes, like the tracker.
- **Pull requests:** one per step? Proposed: yes, as for three.js.
- **The design-rules plan (PR 27):** it puts the Designer agent in `core/agents/` too. Proposed: the scout lands next to it with the same sync step, whichever PR comes first adds the folder.

## Later

- **Design rules on the map:** once the other thread lands `STYLE.md` rules, a rule can be a node linked to the story whose comment created it, so the map shows where each rule came from.
- **Stale links:** noticing when a story's new version breaks what another story builds on.
- **Pictures on cards** (portraits, concept art) drawn as thumbnails on the map.
