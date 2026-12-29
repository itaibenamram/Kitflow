---
flow: cards-and-ideas
title: Keep characters, places and ideas next to the stories that use them
short: Cards and ideas
number: 8
preset: blueprint
roles: [product owner, game designer, coding agent]
modules: [key decisions, data and contract, edge cases]
sources:
  - Itai (2026-12-20): "I didn't have a canvas to plan my story, a place to hold my character sheets, how they interact how they grow"
  - Itai (2026-12-21): yes to XPedition Quest content
  - XPedition Quest docs/concept.md: Builder and Archer, the Gigglecap, the City, hammer, sword and bow; "your hero grows with your real X account"
  - Plan PR 26, step 4
depends_on: [flow-connected-stories, flow-map-page]
stores_data: yes
epic: 28
section: map
issues: [31]
status: for approval
version: 1
---

## Story

As a game designer, I keep each character, place, faction and item on a card next to the stories: who they are, what they want, their stats (pointing at the code that holds each number), and how they grow from story to story. I throw half-formed ideas into an inbox and place them later. In a web app the same cards hold the people who use it and the things it stores.

## Screens

Starts from: Storybook (XPedition Quest) › sidebar › Cast

1. **Turning it on.** The kit interview asks `map:` with a recommended answer (on for games, off for web); kinds come from the brief: character, place, faction, item, arc for a game; persona, thing for web. (K8.1)
2. **Cast chapter.** The sidebar gets one chapter per kind group ("Cast", "World"), each card one line by name with its one-liner. (K8.2)
3. **A character sheet.** The Builder's card: Who, Wants, Look, Stats as `Name | Value | Lives in` rows pointing at `scripts/rules/`, Growth as `Story | What changes`, and Bonds ("rival of the Archer"). Every story that features the Builder is listed. (K8.3, K8.4)
4. **Growth along the stories.** A Growth row names a story; the story page lists the cards that change in it. (K8.5)
5. **Ideas inbox.** `kit/map/ideas.md`, one dated line each; the storybook shows the inbox and one Needs you line, "4 ideas not placed". A placed idea points at what it became. (K8.6)
6. **On the map.** With `map:` on, each card kind is a lane under the epics; picking a card draws its line to every story it grows in, with a dot where it changes. On the phone, each kind is one more chip, and a card opens in place with its growth, story by story. (K8.7)
7. **The build checks cards.** A card with a kind the brief doesn't list, a growth row naming no story, or a bond to a missing card is an error; a stat whose file is missing is a warning. (K8.8)

## Data model

- A **Card** is one file `kit/map/cards/<slug>.md` with a kind, a name, a one-liner and links.
- A **Stat** points at the file that owns its number; the card never owns a number the code owns.
- A **Growth** row ties a change to the story where it happens, which is what lays a character's arc along the game.

## Code hygiene

- Added: card parsing and checks in `core/assets/map.mjs`, card templates per kind in `core/references/cards/`, `tests/map.test.mjs` (K8.1-K8.8), example cards in `examples/game-inventory/kit/map/cards/`.
- Changed: kit-interview skills (the `map:` question), story-interview skills (`features` links to cards), `core/assets/storybook.mjs` (card chapters and pages, the inbox, Needs you line), `README.md`.
- Engine-free: a stat's "Lives in" is a path, `.gd` or `.ts` alike.
- Migration: none. `map:` missing means off; every storybook stays as it is.

## Modules

- **Key decisions:** cards opt-in per kit like the tracker; one file per card; numbers stay in code.
- **Contract:** card frontmatter `card, kind, name, one_liner`; links as a `## Connects to` list, the same as in a brief; the other sections by the kind's template.
- **Edge cases:** two cards with one name (slugs differ, the build warns), a card no story features (shown, marked "not in a story yet").

## Left out

- The character page itself, if Design pages (story 12) is approved: it takes over the character card (steps 2 to 4), and this story keeps places, factions, items and the ideas inbox. To be redrawn before approval.
- Portraits and concept art on cards.

## Open

- Plot arcs: an `arc` card whose growth rows are its beats? Proposed: yes; XPedition has no campaign yet, so its first arc waits.
