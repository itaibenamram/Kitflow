---
flow: equip-sword
title: Equip a better sword from the bag
number: 2
preset: screen-flow
pairs_with: inventory-rules
epic: bag
stores_data: no
status: for approval
version: 1
---

## Story

As a player, I open the bag, see that the oak greatsword hits harder than the sword I wear, and equip it in one move, so the old sword is still there if I change my mind.

## Steps

Starts from: World › open the bag

1. Open the bag: PC press I / Phone tap the bag button (G2.1)
2. Look at the sword: PC hover / Phone tap (G2.2)
3. Compare to what is worn: the tooltip's compare line (G2.3)
4. Equip: PC right-click / Phone long-press, or drag onto the slot (G2.4; rules in G1.5, G1.6)
5. The old sword waits in the bag; close the way it opened (G2.5)

## Code hygiene

A bag screen scene that draws kit parts and calls the Inventory from flow 1; input actions in the input map; a scripted UI test per check.

## Left out

- Gamepad (Kitflow-game v1 is PC and phone only).
- Comparing against an item in another slot.

## Decided

- D-3 Inspect is hover on PC and tap on phone; equip is right-click on PC and long-press on phone.

## Open

1. The bag button on phone is a HUD part, and the HUD family is not in the kit yet. Proposed: add it with the HUD family.

## Design review

| v | date | STYLE | fixed | deviations | for owner |
|---|---|---|---|---|---|
| 1 | 2026-12-21 | fbdb371 | none | none | none |
