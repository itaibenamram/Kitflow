extends PanelContainer
## The hero's equipment: one slot per equipment slot name, with its name beside it. Reads .worn.

var touch := false


func show_worn(worn: Dictionary, order: Array, names := {}) -> void:
	for c in get_children():
		c.queue_free()
	var grid := GridContainer.new()
	grid.columns = 2
	add_child(grid)
	for slot_name in order:
		var row := HBoxContainer.new()
		grid.add_child(row)
		var slot := KitItemSlot.new()
		slot.touch = touch
		slot.hint = "-"
		row.add_child(slot)
		if worn.get(slot_name) != null:
			slot.show_item(worn[slot_name])
		var label := Label.new()
		label.text = names.get(slot_name, String(slot_name).replace("_", " "))
		label.theme_type_variation = &"LabelMute"
		label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		row.add_child(label)
