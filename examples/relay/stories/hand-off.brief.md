---
flow: hand-off
title: Hand off from planning to a worker room
number: 4
preset: ux
roles: [developer]
sources: [planning room thread 14:51, docs/billing/export.md]
depends_on: [flow-open-room (L1.13)]
stores_data: no
epic: 2
issues: [14]
status: for approval
version: 1
---

## Story

As a developer, I plan a piece of work in a planning room, then send it to the room that builds it. I see exactly what will be sent and can change it first. The builders get the goal and its sources, not our whole planning chat. When they deliver, the planning room hears about it in one quiet line.

## Screens

1. The handoff card waits for you in planning (L4.1, L4.3)
2. Edit before anything moves; other-repo rooms greyed out (L4.2, L4.4)
3. It lands in billing as your marked post; brief has no planning chat (L4.5, L4.6)
4. Planning hears once, quietly; card turns "delivered" (L4.7, L4.8)
5. How it's proved: test run and real run (L4.9, L4.10)

## Open

- Hand off directly from any message, or only through a planner's card?
- Where does billing ask questions about a handed-off goal?

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | 64cdc5db | S1 steps 1–4: work item, model, money and MR ids are mono · S5 step 2: "+ Add a check" was accent text, now a ghost button; each check has a remove icon · Step 2: room picker no longer stretches across the sheet; plainer reason on the other-repo room · S3 step 4: the card keeps its place under your message and its handoff icon · Step 4: no unread count on the open room, "wakes nobody" is off the screen, the MR is a link instead of a mention, spend stays $0.40 because planning spent no turn · Steps 1, 2, 4: plainer line about what a planner can do | S5 step 2: two primaries show, because the card stays as it was behind the sheet and only the sheet can be used · S6 step 2: three fields at once, because you opened Edit yourself and no agent is asking | Step 2: Cancel and Not now both close the sheet, but only Not now drops the handoff. Keep both, or leave Not now on the card only? |
