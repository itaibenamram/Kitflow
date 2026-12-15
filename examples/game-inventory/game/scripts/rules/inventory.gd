class_name InventoryRules
extends RefCounted
## The inventory's numbers. Tune them here: the mechanic story (kit/src/flow-inventory-rules.html)
## points at these names instead of repeating the values.

## The bag is a grid of BAG_COLUMNS x BAG_ROWS slots.
const BAG_COLUMNS := 6
const BAG_ROWS := 4
const BAG_SIZE := BAG_COLUMNS * BAG_ROWS

## How many of one stackable item fit in a single bag slot.
const STACK_MAX := 20

## Equipment slots on the hero, in the order the hero card lists them.
const SLOTS: Array[StringName] = [&"head", &"body", &"boots", &"back", &"main_hand", &"off_hand"]

## A two-handed weapon in main_hand leaves this slot empty.
const TWO_HANDED_BLOCKS := &"off_hand"

## Rarity tiers, lowest first. The UI shows each with a colour and a pip count (index + 1).
const TIERS: Array[StringName] = [&"common", &"uncommon", &"rare", &"epic", &"legendary"]
