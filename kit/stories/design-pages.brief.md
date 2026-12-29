---
flow: design-pages
title: Design a whole character on one page, with its stories underneath
short: Design pages
number: 12
preset: blueprint
roles: [game designer, product owner, coding agent]
modules: [key decisions, data and contract, edge cases]
sources:
  - Itai (2026-12-23): "Kitflow is designed for user stories ... but this is a whole system. I want to be able to design a whole character in Kitflow, right? So it might be built of different stories."
  - Itai (2026-12-23): "class advancements and how a class has different directions and different vibes"
  - XPedition Quest class thread (2026-12-23): Kitflow has no step for comparing ideas, so that page was made by hand
  - The Fighter's path made by hand in the class thread (2026-12-23): a level rail, branches on the same rows, branches that join, first build or later
  - Sketch shown to Itai: the Fighter's page and How heroes grow, with the game's own numbers
depends_on: [flow-connected-stories]
stores_data: yes
epic: 28
section: map
issues: [52]
status: for approval
version: 1
---

## Story

As a game designer, I design a whole character on one page before any story is written: who it is, its path from the first level to the last, its skills, and what is still open. Rules that every class shares live on a system page, where ideas are compared side by side until one is picked. Each buildable piece then becomes a normal story, and the page shows which pieces are ideas, decided, being built or in the game.

## Screens

Starts from: Storybook (XPedition Quest) › sidebar › Characters

1. **Starting one.** `/design the Fighter` asks one round of at most three questions, reads the game's files for everything already there, and writes the page. What nobody answered is an open question on the page, never a guess. (K12.1)
2. **The character page.** Who it is, what a player brags about, what it is bad at, then "Waiting on you". (K12.2)
3. **The path.** One stop per level or range, each with what the player brags about there and whether it is in the first build or later. A stop can branch into directions that answer the same questions side by side (its rule, weak spot, what must be made), two branches can join again at a later stop, and an undecided stop stays visible as open. (K12.3)
4. **The skills.** Each skill with its numbers read from the game at build time, and the jobs no skill does yet. When the page and the game disagree, it says so under Waiting on you: "The game says 30, you said 60 or 80". (K12.4, K12.5)
5. **The system page.** How heroes grow: the shared rules, and ideas side by side, each answering the same questions. A picked idea becomes a D-numbered decision; the others stay with the reason they were turned down. Every character that follows the system shows its rules. (K12.6, K12.7)
6. **The stories underneath.** Each piece links to the story that builds it, and its state comes from that story. A decided piece with no story is listed as one to write, and `/story` starts from it. (K12.8)
7. **On the phone.** The path is a vertical line, and the comparison is one question at a time. (K12.9)

## Data model

- A **Design** is one file, `kit/designs/<slug>.md`, with a kind: `character` or `system`.
- A **Piece** is a row in it (a path stop, a direction, a skill, a rule) with a state: open, proposed, decided, or the state of the story that builds it.
- An **Idea** belongs to a system's question and answers the same questions as its neighbours; at most one is picked, by a decision.
- A character **follows** a system, so a shared rule is written once.
- A number names the file and key that owns it (`scripts/rules/warrior_stats.tres › max_level`). The page never owns a number the game owns.

## Code hygiene

- Added: `core/assets/designs.mjs` (read, check and draw design pages), `core/skills/design/SKILL.md`, `tests/designs.test.mjs` (K12.1-K12.9), a hero and a system page in `examples/game-inventory/kit/designs/`.
- Changed: `core/assets/storybook.mjs` (two sidebar groups, search, Needs you lines), `core/assets/validate.mjs` (calls the checks), the story interviews (a story can name the piece it builds), each engine adapter (reads a named value), `README.md`.
- Engine-free: `designs.mjs` asks the engine adapter for a value and never parses a `.tres` itself.
- Migration: none. A kit with no `kit/designs/` folder is unchanged.

## Modules

- **Key decisions:** the design page sits above stories and never replaces a story's approval. Two kinds only, until a third is needed.
- **Contract:** frontmatter `design, kind, name, one_liner, follows`; a story's brief names its piece with `builds: fighter › level 10`.
- **Edge cases:** a story names a piece that doesn't exist (error); a value whose file or key is gone (warning, the page says "not found in the game"); two ideas picked for one question (error); a system no character follows (shown, no warning).

## Connects to

- changes flow-cards-and-ideas: the character card becomes this page; that story keeps places, factions, items and the ideas inbox

## Left out

- Editing on the page itself. You say what to change in chat, as with stories.
- Simulating fights or balancing numbers.
- Design pages for web apps. The kinds are for games first.

## Assumed

- A stop can link to a playable sketch of its fight. Kitflow does not draw the fight itself.
- It does not wait for the map page. Once both exist, characters get their lanes on the map.

## Open

- Does this replace the character card in "Cards and ideas"? Proposed: yes, one home for a character.
- Is the Mage's page part of this story? Proposed: no, the Fighter proves the shape first.
