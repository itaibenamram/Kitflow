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
2. The kit has one picture of the bag, the hero wearing the iron sword, and its drag picture is a gem. So steps 4 and 5 still show the greatsword in the bag. Proposed: capture the bag and the main hand after the swap, and a sword being dragged, before the screen is built.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | 479523cd | Step 1: the caption says the paused world is left out of the picture · Step 4: the caption says the picture is from before the swap and the gem stands in for the sword · Step 5: the caption says the picture is from before the swap, and that Esc closes too on PC | S1 steps 2 and 3: the damage lines stay left-aligned, because each is a short phrase with no column to line up with · S6 step 5: PC closes with Esc or I, because Esc is the key players try first | Steps 4 and 5 can't show the swap: the kit has no picture of the greatsword worn, the iron sword in the bag, or a sword being dragged. Capture them before you approve, or before the screen is built? · Step 1: the kit has no picture of the paused world or the phone's bag button. Add both with the HUD family? · Steps 2 and 3, phone: the tooltip's 8 px text is about 6 pt on the 2400x1080 phone, small to read. Use 16 px on phone? · All steps: read on a phone, this page cuts off the phone bag's sixth column until you scroll sideways. Keep the true size, or shrink it to fit? |
