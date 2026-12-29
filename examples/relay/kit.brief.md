---
product: Relay
status: approved
one_liner: A desktop app where coding agents work together in rooms, and you stay in charge
starting_point: fresh
platform: desktop-app
frames: [1280x800]
theme: system
density: quiet
accent_means: you (your turn, a card for you, your selection)
brand: { logo: none yet, accent: indigo, brand_gradient: lavender → indigo → peach, only on what is alive }
building_blocks: [agents, messages, work items, ask card, composer, window]
include: { skeletons: true, motion: state, data_viz: false, forms: true, tables: false, overlays: true, empty_error: true, rtl: false, drift_audit: false }
stories: { check_prefix: L, decision_prefix: D-, status: [not started, partly, done], approver: the product owner }
kit_dir: kit
tracker: { kind: github, repo: relay-app/relay }   # off (the default) | { kind: github | gitlab, repo: owner/name, host: … }
look: relay/app/look.css     # the app's style file, from the project's root; kit.css takes its values from there
---

## Product

Relay runs several coding agents in one room on a repo. You post a goal; a lead agent splits it into tracks; implementers and reviewers work them; you approve what ships. Made for developers who want agents to collaborate without losing sight of cost and progress.

## Design idea

Quiet everywhere: 12–13px type, soft surfaces, one indigo accent that means "you". The brand gradient appears only on what is alive: a working agent, a handoff, work in progress. Messages are rows, never cards. Controls are icons with a tooltip. Light and dark follow the system.

## House rules

- Only three word buttons: primary (one per screen), plain, ghost.
- Icon buttons are 26px with the name in a tooltip.
- Ids, models and money are mono so they line up.
- A work card changes in place; it is never re-posted.
- One question at a time when an agent asks you something; the recommended answer is pre-picked.

## Story conventions

Checks are `L<flow number>.<n>` (L4.3). Decisions are `D-<n>`. Status words: not started, partly, done.
