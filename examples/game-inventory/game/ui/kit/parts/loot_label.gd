extends HBoxContainer
## Loot on the ground: the item's slot (icon and pips) and its name in its tier's colour.

func show_loot(item, count := 1) -> void:
	for c in get_children():
		c.queue_free()
	var slot := KitItemSlot.new()
	add_child(slot)
	slot.show_item(item, count)
	var name_label := Label.new()
	name_label.text = item.name if count < 2 else "%s ×%d" % [item.name, count]
	name_label.theme_type_variation = StringName("Tier" + String(item.tier).to_pascal_case())
	name_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	add_child(name_label)
