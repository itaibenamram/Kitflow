---
flow: map-page
title: See the whole product as one map of stories and cards
short: Map page
number: 8
preset: ux
roles: [product owner]
sources:
  - Itai (2026-12-20): "A place to throw ideas, to see how everything connects. A context map."
  - Plan PR 26, step 4
  - core/assets/erd.mjs: SVG boxes and links with no libraries
depends_on: [flow-connected-stories, flow-cards-and-ideas]
stores_data: no
epic: 28
issues: [32]
status: for approval
version: 1
---

## Story

As a product owner, I open one page and see every story and card and how they connect, so I know where a new idea lands before I ask for it. In a game I read it as a timeline: chapters left to right, stories in order, and each character's growth on the story where it happens.

## Screens

Starts from: Storybook › sidebar › Map

1. **Graph.** Every story and card as a node, shaped by kind and edged by status; links drawn by type, conflicts in the warning tone. Default for web. (K8.1)
2. **Timeline.** Epics as columns in order, stories inside them by number, cards in lanes below with a dot on each story where they grow. Default for games. (K8.2)
3. **Focus.** Clicking a node dims everything but it and its neighbours and shows its name, one-liner and an Open button. (K8.3)
4. **Filters and search.** Kind, status and epic filters; `/` finds cards and stories and focuses the one you pick. (K8.4)
5. **Phone.** The map becomes a list of nodes, each with its links as a line under it. (K8.5)

## Left out

- Dragging nodes and saving positions.
- Editing a card or a link from the map.

## Open

- Draw only stories when `map:` is off? Proposed: yes, the graph of stories alone is still worth a page.
