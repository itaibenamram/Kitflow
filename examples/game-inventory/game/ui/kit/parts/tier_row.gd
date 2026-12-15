extends HBoxContainer
## Every rarity tier side by side: its slot frame and pips, and its name. Colour is never the only signal.

func show_tiers(make_item: Callable) -> void:
	for c in get_children():
		c.queue_free()
	for tier in KitTokens.TIERS:
		var col := VBoxContainer.new()
		add_child(col)
		var slot := KitItemSlot.new()
		slot.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		col.add_child(slot)
		slot.show_item(make_item.call(tier))
		var l := Label.new()
		l.text = String(tier).capitalize()
		l.theme_type_variation = StringName("Tier" + String(tier).to_pascal_case())
		col.add_child(l)
