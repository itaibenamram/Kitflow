---
flow: context-scout
title: Hear what a new story builds on before I approve it
short: Context scout
number: 7
preset: blueprint
roles: [product owner, coding agent]
modules: [key decisions, architecture, edge cases]
sources:
  - Itai (2026-12-20): "we send the agent to look if the new story is related to previous ones"
  - Plan PR 26, step 3
  - Designer PR 34: core/agents/designer.md, synced into both plugins
depends_on: [flow-connected-stories]
stores_data: no
epic: 28
section: map
issues: [30]
status: for approval
version: 1
---

## Story

As a product owner asking for a new story, I hear before I approve it which earlier stories it builds on, changes or contradicts, with a quoted line from each as the reason. As a coding agent writing the brief, I get those links handed to me by a fresh agent that didn't see my reasoning, and I write them only once the owner approves.

## Screens

Starts from: Chat › /story the blacksmith upgrades swords

1. **The scout runs.** Step 1 of every story interview (web and game) starts `context-scout` with the request and `kit/map/map.md`, nothing else. It opens only the briefs that look related. (K7.1)
2. **Connects to, in the playback.** The brief playback gets a "Connects to" list: each proposed link with its type and a quoted line from the other story, one per line so it reads on a phone. A conflict with a decision or a card becomes an Open question with a proposed answer. (K7.2, K7.3)
3. **Owner approves.** On approval the links are written into the brief (`depends_on`, or its `## Connects to` list); a link the owner strikes is not written. The scout never writes a file. (K7.4)
4. **Sweep on request.** `/map check` runs the scout over the whole map and lists stories with no links, likely missing links, and open conflicts, as a short report. (K7.5)

## Code hygiene

- Added: `core/agents/context-scout.md`, next to `core/agents/designer.md`; `scripts/sync-core.mjs` copies `core/agents/` since PR 34.
- Changed: story-interview skills (web and game: step 1 starts the scout; "Connects to" in the gate playback), `core/references/approval-gate.md` (the Connects to block), `README.md`.
- Tests: a fixture map plus a request with a known answer, run by hand at review; the build tests are story 5's.
- No search index, no embeddings, no network.

## Modules

- **Key decisions:** the scout proposes, the owner approves, the interview writes. It runs every time, because a missed connection is the pain this epic is for.
- **Architecture:** one markdown agent, started fresh per story, reading map.md first.
- **Edge cases:** an empty map (first story) skips the scout; a map over 300 lines makes the scout read only names and links first.

## Left out

- The scout judging screens against design rules. That is the Designer's job.

## Open

- Should the scout also run when a story gets a new version? Proposed: yes, only for the parts that changed.
