extends PanelContainer
## A toast, or a confirm with two buttons: text and, for a confirm, the safe choice first.

func show_message(text: String, buttons: Array = [], touch := false) -> void:
	for c in get_children():
		c.queue_free()
	var box := VBoxContainer.new()
	add_child(box)
	var l := Label.new()
	l.text = text
	box.add_child(l)
	if buttons.is_empty():
		return
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_END
	box.add_child(row)
	for b in buttons:
		var button := Button.new()
		button.text = b[0]
		button.theme_type_variation = b[1]
		button.add_to_group("kit_tap")
		row.add_child(button)
