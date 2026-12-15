class_name Inventory
extends RefCounted
## The hero's bag and equipment, as pure logic: no nodes, no drawing. The UI reads it; tests drive it.
## Every number comes from InventoryRules.

signal changed

## One entry per bag slot: null, or { "item": Item, "count": int }.
var bag: Array = []
## Equipment slot name -> Item, or null.
var worn: Dictionary = {}
## While true the hero is fighting: dropping and destroying are refused.
var in_combat := false


func _init() -> void:
	bag.resize(InventoryRules.BAG_SIZE)
	for slot in InventoryRules.SLOTS:
		worn[slot] = null


## Adds count of item. Stackable items top up existing stacks first, then fill empty slots,
## STACK_MAX per slot. Returns how many did not fit (0 when everything went in).
func add(item: Item, count := 1) -> int:
	var left := count
	if item.stackable:
		for entry in bag:
			if left > 0 and entry != null and entry.item.id == item.id and entry.count < InventoryRules.STACK_MAX:
				var room: int = InventoryRules.STACK_MAX - entry.count
				var put: int = mini(room, left)
				entry.count += put
				left -= put
	for i in bag.size():
		if left <= 0:
			break
		if bag[i] == null:
			var put := mini(InventoryRules.STACK_MAX, left) if item.stackable else 1
			bag[i] = { "item": item, "count": put }
			left -= put
	changed.emit()
	return left


func free_slots() -> int:
	return bag.count(null)


func is_full() -> bool:
	return free_slots() == 0


func count_of(id: StringName) -> int:
	var n := 0
	for entry in bag:
		if entry != null and entry.item.id == id:
			n += entry.count
	return n


## Moves the stack in slot from onto slot to. Same stackable item: merges up to STACK_MAX and
## leaves the rest behind. Anything else: the two slots swap.
func move(from: int, to: int) -> void:
	if from == to or bag[from] == null:
		return
	var a: Dictionary = bag[from]
	var b = bag[to]
	if b != null and a.item.stackable and b.item.id == a.item.id:
		var put: int = mini(InventoryRules.STACK_MAX - b.count, a.count)
		b.count += put
		a.count -= put
		if a.count == 0:
			bag[from] = null
	else:
		bag[from] = b
		bag[to] = a
	changed.emit()


## Equips the item in bag slot index. Whatever its slot held goes back to the bag in its place.
## A two-handed weapon also takes off what's in TWO_HANDED_BLOCKS, which needs a bag slot: a free one, or the
## weapon's own slot when nothing comes back from the main hand. An off-hand item can't go on while a two-handed
## weapon is worn. Returns false when refused.
func equip(index: int) -> bool:
	var entry = bag[index]
	if entry == null or entry.item.slot == &"":
		return false
	var item: Item = entry.item
	var main = worn[&"main_hand"]
	if item.slot == InventoryRules.TWO_HANDED_BLOCKS and main != null and main.two_handed:
		return false
	var blocked = worn[InventoryRules.TWO_HANDED_BLOCKS] if item.two_handed else null
	var old = worn[item.slot]
	var frees_own_slot: bool = old == null and entry.count == 1
	if blocked != null and free_slots() == 0 and not frees_own_slot:
		return false
	worn[item.slot] = item
	bag[index] = { "item": old, "count": 1 } if old != null else null
	if blocked != null:
		worn[InventoryRules.TWO_HANDED_BLOCKS] = null
		bag[bag.find(null)] = { "item": blocked, "count": 1 }
	changed.emit()
	return true


## Takes off what's worn in slot and puts it in the first free bag slot. Refused when the bag is full.
func unequip(slot: StringName) -> bool:
	if worn[slot] == null or is_full():
		return false
	bag[bag.find(null)] = { "item": worn[slot], "count": 1 }
	worn[slot] = null
	changed.emit()
	return true


## Drops the stack in bag slot index on the ground. Refused during combat. Returns what was dropped.
func drop(index: int) -> Dictionary:
	if in_combat or bag[index] == null:
		return {}
	var entry: Dictionary = bag[index]
	bag[index] = null
	changed.emit()
	return entry


## Sorts the bag: equipment first by slot order, then by tier (highest first), then by name.
## Stacks of the same item are merged before sorting.
func sort() -> void:
	var stacks := bag.filter(func(e): return e != null)
	bag.fill(null)
	for e in stacks:
		var left := add(e.item, e.count)
		assert(left == 0)
	var kept := bag.filter(func(e): return e != null)
	kept.sort_custom(_before)
	bag.fill(null)
	for i in kept.size():
		bag[i] = kept[i]
	changed.emit()


static func _before(a: Dictionary, b: Dictionary) -> bool:
	var sa := InventoryRules.SLOTS.find(a.item.slot)
	var sb := InventoryRules.SLOTS.find(b.item.slot)
	sa = 99 if sa < 0 else sa
	sb = 99 if sb < 0 else sb
	if sa != sb:
		return sa < sb
	var ta := InventoryRules.TIERS.find(a.item.tier)
	var tb := InventoryRules.TIERS.find(b.item.tier)
	if ta != tb:
		return ta > tb
	return a.item.name < b.item.name
