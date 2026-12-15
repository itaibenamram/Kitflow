extends "res://tests/test_case.gd"
## The inventory mechanic's checks (story inventory-rules, G1.*). Each test proves one check.

var sword := Item.make(&"iron_sword", "Iron sword", &"common", &"main_hand", false, false, { "damage": 4 })
var greatsword := Item.make(&"oak_greatsword", "Oak greatsword", &"rare", &"main_hand", false, true, { "damage": 9 })
var buckler := Item.make(&"buckler", "Buckler", &"uncommon", &"off_hand", false, false, { "armour": 2 })
var cap := Item.make(&"leather_cap", "Leather cap", &"common", &"head", false, false, { "armour": 1 })
var potion := Item.make(&"red_potion", "Red potion", &"common", &"", true)
var gem := Item.make(&"lantern_gem", "Lantern gem", &"epic", &"", true)


func filled(n: int) -> Inventory:
	var inv := Inventory.new()
	for i in n:
		inv.add(Item.make(StringName("rock_%d" % i), "Rock %d" % i))
	return inv


func test_the_bag_holds_6_by_4_slots() -> void:
	var inv := Inventory.new()
	equal(inv.bag.size(), InventoryRules.BAG_COLUMNS * InventoryRules.BAG_ROWS, "bag size")
	equal(InventoryRules.BAG_SIZE, 24, "6 x 4")


func test_stacks_merge_up_to_20() -> void:
	var inv := Inventory.new()
	equal(inv.add(potion, 15), 0, "15 fit")
	equal(inv.add(potion, 10), 0, "10 more fit")
	equal(inv.bag[0].count, InventoryRules.STACK_MAX, "first stack is full at 20")
	equal(inv.bag[1].count, 5, "the rest starts a second stack")
	equal(inv.count_of(&"red_potion"), 25, "nothing lost")


func test_moving_a_stack_onto_the_same_item_merges_and_leaves_the_rest() -> void:
	var inv := Inventory.new()
	inv.add(potion, 20)
	inv.add(potion, 12)
	inv.bag[0].count = 14
	inv.move(1, 0)
	equal(inv.bag[0].count, 20, "target topped up to 20")
	equal(inv.bag[1].count, 6, "6 stay behind")
	inv.add(sword)
	inv.move(2, 1)
	equal(inv.bag[1].item.id, &"iron_sword", "different items swap")
	equal(inv.bag[2].item.id, &"red_potion", "different items swap back")


func test_a_full_bag_refuses_and_says_how_many_did_not_fit() -> void:
	var inv := filled(InventoryRules.BAG_SIZE - 1)
	inv.add(potion, 18)
	check(inv.is_full(), "bag is full")
	equal(inv.add(potion, 5), 3, "2 top up the stack, 3 don't fit")
	equal(inv.add(sword), 1, "a sword doesn't fit")
	equal(inv.count_of(&"iron_sword"), 0, "nothing half-added")


func test_equipping_puts_the_worn_item_back_in_the_same_slot() -> void:
	var inv := Inventory.new()
	inv.add(sword)
	inv.add(greatsword)
	check(inv.equip(0), "sword equips")
	check(inv.bag[0] == null, "its bag slot empties")
	check(inv.equip(1), "greatsword equips over the sword")
	equal(inv.worn[&"main_hand"].id, &"oak_greatsword", "greatsword worn")
	equal(inv.bag[1].item.id, &"iron_sword", "sword takes the greatsword's old slot")


func test_a_two_handed_weapon_takes_off_the_off_hand() -> void:
	var inv := Inventory.new()
	inv.add(buckler)
	inv.add(greatsword)
	inv.equip(0)
	check(inv.equip(1), "greatsword equips")
	check(inv.worn[&"off_hand"] == null, "off hand emptied")
	equal(inv.count_of(&"buckler"), 1, "buckler back in the bag")
	check(not inv.equip(inv.bag.find(inv.bag.filter(func(e): return e != null and e.item.id == &"buckler")[0])), "buckler refused while two-handed")


func test_a_two_handed_weapon_is_refused_when_the_off_hand_has_nowhere_to_go() -> void:
	var inv := filled(InventoryRules.BAG_SIZE - 2)
	inv.add(buckler)
	inv.add(greatsword)
	inv.equip(InventoryRules.BAG_SIZE - 2)
	inv.worn[&"main_hand"] = sword
	inv.add(cap)
	check(inv.is_full(), "now full")
	check(not inv.equip(InventoryRules.BAG_SIZE - 1), "greatsword refused: the iron sword takes its slot and the buckler has none")
	equal(inv.worn[&"off_hand"].id, &"buckler", "buckler stays on")
	equal(inv.worn[&"main_hand"].id, &"iron_sword", "iron sword stays on")


func test_a_two_handed_weapon_frees_its_own_slot_for_the_off_hand() -> void:
	var inv := filled(InventoryRules.BAG_SIZE - 2)
	inv.add(buckler)
	inv.add(greatsword)
	inv.equip(InventoryRules.BAG_SIZE - 2)
	inv.add(cap)
	check(inv.is_full(), "full, with nothing in the main hand")
	check(inv.equip(InventoryRules.BAG_SIZE - 1), "greatsword goes on")
	equal(inv.bag[InventoryRules.BAG_SIZE - 1].item.id, &"buckler", "the buckler takes the slot the greatsword left")
	check(inv.worn[&"off_hand"] == null, "off hand is empty")


func test_unequipping_into_a_full_bag_is_refused() -> void:
	var inv := filled(InventoryRules.BAG_SIZE)
	inv.worn[&"head"] = cap
	check(not inv.unequip(&"head"), "refused")
	equal(inv.worn[&"head"], cap, "cap stays on")


func test_dropping_is_refused_during_combat() -> void:
	var inv := Inventory.new()
	inv.add(gem, 3)
	inv.in_combat = true
	check(inv.drop(0).is_empty(), "refused in combat")
	inv.in_combat = false
	equal(inv.drop(0).count, 3, "drops after the fight")


func test_sort_puts_equipment_first_then_higher_tiers_and_merges_stacks() -> void:
	var inv := Inventory.new()
	inv.add(potion, 7)
	inv.add(cap)
	inv.add(gem, 2)
	inv.add(sword)
	inv.move(0, 10)
	inv.add(potion, 5)
	inv.sort()
	equal(inv.bag[0].item.id, &"leather_cap", "head first")
	equal(inv.bag[1].item.id, &"iron_sword", "then main hand")
	equal(inv.bag[2].item.id, &"lantern_gem", "then epic")
	equal(inv.bag[3].item.id, &"red_potion", "then common")
	equal(inv.bag[3].count, 12, "potions merged into one stack")
	equal(inv.free_slots(), InventoryRules.BAG_SIZE - 4, "no gaps")
