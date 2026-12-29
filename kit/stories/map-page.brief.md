---
flow: map-page
title: See the whole product as one map of stories
short: Map page
number: 6
preset: ux
roles: [product owner]
sources:
  - Itai (2026-12-20): "A place to throw ideas, to see how everything connects. A context map."
  - Itai (2026-12-22): the story structure can be more visual; everything mobile friendly
  - Plan PR 26, step 2
  - A sketch drawn from a real kit (35 stories, 78 links): all links at once is a tangle, one story's links are readable
depends_on: [flow-connected-stories]
stores_data: no
epic: 28
section: map
issues: [32]
status: in development
prs: [51]
screens_after: { storybook: 2 }
version: 1
---

## Story

As a product owner, I open one page and see every story of the product, grouped by epic and in the order they were made, so I know where a new idea lands before I ask for it. I pick a story and see what it builds on and what was built on top of it. On my phone the same map is a timeline I scroll and tap.

## Screens

Starts from: Storybook › sidebar › Map

1. **The whole product.** One lane per epic, its stories as small cards in number order, each with its status on the left edge and "built on by 10" when others lean on it. No lines yet: with every link drawn, a real product is a tangle. (K6.1)
2. **Pick a story.** Its links are drawn, what it builds on in ink and what was built on it in the accent; every unrelated story fades. A small panel gives its name, status, the two counts and "Open story". Esc or a click on empty space goes back. (K6.2, K6.3)
3. **Find and filter.** Status and epic filters fade what doesn't match; `/` finds a story by name and picks it. (K6.4)
4. **On the phone.** A vertical timeline: epics as chips on top, that epic's stories down one line in order, each with "builds on 2 · built on by 10". Tap one and it opens in place with its links as rows; tap a row to jump to that story, in another epic too. Nothing scrolls sideways. (K6.5, K6.6)

Steps 1 to 3 have a desktop and a phone frame; step 4 is phone only.

## Left out

- Characters, places and growth on the map: they arrive with the cards (story 8), as lanes under the epics.
- Dragging cards and saving positions.
- Editing a story or a link from the map.
- Changes, relates and conflicts links: the map draws builds-on only; the story page lists the rest.

## Decided

- D-31: the map is one click away in the sidebar, under Home; home stays the storybook's first page. (Itai, Dec 23: "Approved.")
- D-32: a name too long for a card's two lines is cut in the middle at word breaks, so its start and end both show; the full name shows on hover and in the panel. (Itai, Dec 24: "it cuts in the middle and not in the end, so the user kind of gets the idea, and on hover we can see the full name.")

## Changed while drawing

- Step 4 is phone only: on desktop, step 2's lines and panel show the same links.
- On a phone the epic chips are the epic filter, and search sits behind the search icon in the bar.
- Left out: changes, relates and conflicts links; the map draws builds-on only, the story page lists the rest.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-23 | fbdb371 | 7cba406d 3dc4:8271 41c8:dbba cf8e:433d 011e:5911 storybook@1=1c1a | S6 step 2: the panel said "In development" while the filter, key and sidebar say "building"; it now reads "Building" after the status strip (also in the kit figure) · steps 1–3 desktop: the key spelled out the status colours in a sentence the sidebar legend already shows; it now keys only the two lines · step 2 desktop: the picked card turned bold and cut its own name ("…matches the…"); the ring alone marks it now, so the name wraps as in step 1 · steps 1–4 phone: epic chips were 34px tall to tap and would push sideways with a fourth epic; a hit area takes them to 44px and they wrap (kit.css `.tl-epics`) | none | Most desktop cards end in "…" after two lines because Sunup's stories have no `short:` name (S1 says use it where space is tight). Add short names to Sunup's briefs, or accept the cut (full name on hover and in the panel)? |
| 1 | 2026-12-24 | fbdb371 | 5ff8d8fa 3dc4:7d8d 41c8:f5c5 cf8e:ae29 011e:5911 storybook@1=cce4 | Itai's answer to the cut names (D-32): long names now cut in the middle at word breaks, full name on hover; the sidebar's group head became a slot so its count matches the rows drawn (storybook@1 stays as approved). Check K6.7 added. Looked at by the builder: names fit two lines at 1280, short names stay whole, nothing scrolls sideways | none | none |
