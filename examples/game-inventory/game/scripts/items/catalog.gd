class_name Catalog
extends RefCounted
## Every item in Lantern Keep. The kit scene and the tests build their sample bags from here.

const ICONS := "res://assets/items/%s.png"


static func item(id: StringName) -> Item:
	var it: Item
	match id:
		&"iron_sword": it = Item.make(id, "Iron sword", &"common", &"main_hand", false, false, { "damage": 4 })
		&"oak_greatsword": it = Item.make(id, "Oak greatsword", &"rare", &"main_hand", false, true, { "damage": 9 })
		&"buckler": it = Item.make(id, "Buckler", &"uncommon", &"off_hand", false, false, { "armour": 2 })
		&"leather_cap": it = Item.make(id, "Leather cap", &"common", &"head", false, false, { "armour": 1 })
		&"leather_vest": it = Item.make(id, "Leather vest", &"uncommon", &"body", false, false, { "armour": 3 })
		&"cloth_boots": it = Item.make(id, "Cloth boots", &"common", &"boots", false, false, { "speed": 1 })
		&"wool_cloak": it = Item.make(id, "Wool cloak", &"epic", &"back", false, false, { "armour": 2, "warmth": 5 })
		&"red_potion": it = Item.make(id, "Red potion", &"common", &"", true, false, { "heal": 20 })
		&"lantern_gem": it = Item.make(id, "Lantern gem", &"legendary", &"", true, false, {})
		_: return null
	it.icon = ICONS % id
	return it


## The bag the kit scene shows: a few stacks, some gear, a gap or two.
static func sample_bag() -> Inventory:
	var inv := Inventory.new()
	inv.add(item(&"red_potion"), 20)
	inv.add(item(&"red_potion"), 7)
	inv.add(item(&"oak_greatsword"))
	inv.add(item(&"buckler"))
	inv.add(item(&"lantern_gem"), 3)
	inv.add(item(&"wool_cloak"))
	inv.add(item(&"cloth_boots"))
	inv.worn[&"main_hand"] = item(&"iron_sword")
	inv.worn[&"head"] = item(&"leather_cap")
	inv.worn[&"body"] = item(&"leather_vest")
	return inv
