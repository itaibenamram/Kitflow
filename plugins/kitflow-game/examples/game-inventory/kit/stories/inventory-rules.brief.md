---
flow: inventory-rules
title: The hero's bag holds, stacks and swaps items by fixed numbers
number: 1
preset: mechanic
rules_source: scripts/rules/inventory.gd
pairs_with: equip-sword
epic: bag
stores_data: no
status: approved
prs: none
version: 1
---

## The rule

The bag is a 6 × 4 grid; one item stacks to 20 per slot; equipping swaps with what's worn; nothing is ever lost when the bag is full.

## Steps

1. Pick up loot: stacks fill first (G1.1, G1.2)
2. The bag is full (G1.4)
3. Move and merge stacks (G1.3)
4. Equip from the bag (G1.5)
5. A two-handed weapon (G1.6, G1.7)
6. Take gear off (G1.8)
7. Drop during a fight (G1.9)
8. Sort (G1.10)

## Left out of v1

Item weight, bag upgrades, a shared stash.
