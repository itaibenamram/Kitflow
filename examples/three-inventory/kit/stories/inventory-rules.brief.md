---
flow: inventory-rules
title: The hero's bag holds, stacks and swaps items by fixed numbers
number: 1
preset: mechanic
rules_source: src/rules/inventory.js
epic: bag
stores_data: no
status: approved
prs: none
version: 1
---

## The rule

The bag is a 6 × 4 grid; one item stacks to 20 per slot; equipping swaps with what's worn; nothing is ever lost when the bag is full.

## Steps

1. Pick up loot: stacks fill first (T1.1, T1.2)
2. The bag is full (T1.4)
3. Move and merge stacks (T1.3)
4. Equip from the bag (T1.5)
5. A two-handed weapon (T1.6, T1.7)
6. Take gear off (T1.8)
7. Drop during a fight (T1.9)
8. Sort (T1.10)

## Left out of v1

Item weight, bag upgrades, a shared stash.
