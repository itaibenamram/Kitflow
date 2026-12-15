extends PanelContainer
## The bag: a header with how full it is, and the grid of slots. Reads an inventory-like object
## (.bag: Array of null or { item, count }); it never changes it.

var columns := 6
var touch := false


func show_bag(inv, p_columns := 6) -> void:
	columns = p_columns
	for c in get_children():
		c.queue_free()
	var box := VBoxContainer.new()
	add_child(box)
	var head := HBoxContainer.new()
	box.add_child(head)
	var title := Label.new()
	title.text = "Bag"
	head.add_child(title)
	var room := Control.new()
	room.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(room)
	var used := Label.new()
	used.theme_type_variation = &"LabelMute"
	used.text = "%d/%d" % [inv.bag.size() - inv.bag.count(null), inv.bag.size()]
	head.add_child(used)
	var grid := GridContainer.new()
	grid.columns = columns
	box.add_child(grid)
	for entry in inv.bag:
		var slot := KitItemSlot.new()
		slot.touch = touch
		grid.add_child(slot)
		if entry != null:
			slot.show_item(entry.item, entry.count)
