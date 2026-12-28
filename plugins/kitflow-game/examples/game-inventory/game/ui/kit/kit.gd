extends Control
## The kit scene: every UI part of the game, grouped by family, filled with real items and numbers.
## Each part node carries kit_part, kit_family and kit_rule metadata; capture.gd photographs each one.
## Parts only show data: the sample below is the one place this scene touches the game's logic.

## pc or phone. capture.gd sets it before the scene enters the tree; phone draws tapped parts at touch size.
@export var platform := "pc"
## On phone, the base pixels kept clear at each side for the notch and rounded corners (capture.gd sets it).
@export var safe_inset := 0


func _ready() -> void:
	var touch := platform == "phone"
	if safe_inset > 0:
		$Sheet.offset_left = safe_inset
		$Sheet.offset_right = -safe_inset
	var bag = sample_bag()
	for n in find_children("*", "", true, false):
		if "touch" in n:
			n.touch = touch
	_part("tier-row").show_tiers(func(t): return _item_of_tier(t))
	# A family the brief switches off has no node in the scene, so its parts are not filled.
	if has_node("Sheet/Families/Items"):
		_part("loot-on-ground").show_loot(Catalog.item(&"oak_greatsword"))
		_part("stack-count").show_item(Catalog.item(&"red_potion"), 20)
		_part("item-icon").show_item(Catalog.item(&"buckler"))
		_part("item-tooltip").show_tip(Catalog.item(&"oak_greatsword"), bag.worn[&"main_hand"])
	if has_node("Sheet/Families/Inventory"):
		_part("bag-grid").show_bag(bag, InventoryRules.BAG_COLUMNS)
		_part("equipment-slots").show_worn(bag.worn, InventoryRules.SLOTS)
		_part("bag-full").show_message("Bag full: 3 red potions left behind")
		_part("drop-confirm").show_message("Drop the lantern gem?", [["Keep", &"Button"], ["Drop", &"ButtonDanger"]])
		var drag := _part("drag-and-drop")
		drag.get_node("From").state = "dragging"
		drag.get_node("From").show_item(Catalog.item(&"lantern_gem"), 3)
		drag.get_node("To").state = "drop"
		drag.get_node("To").show_item(Catalog.item(&"lantern_gem"), 2)
	if touch:
		var t := get_theme_constant("touch", "Slot")
		for n in get_tree().get_nodes_in_group("kit_tap"):
			if n is Button:
				n.custom_minimum_size = Vector2(t, t)


## The sample bag the kit shows. A game's own data goes here.
func sample_bag():
	return Catalog.sample_bag()


func _item_of_tier(tier: StringName):
	for id in [&"iron_sword", &"buckler", &"oak_greatsword", &"wool_cloak", &"lantern_gem"]:
		var it = Catalog.item(id)
		if it.tier == tier:
			return it
	return Catalog.item(&"iron_sword")


func _part(id: String) -> Node:
	for n in find_children("*", "", true, false):
		if n.get_meta("kit_part", "") == id:
			return n
	push_error("kit.tscn has no part %s" % id)
	return null
