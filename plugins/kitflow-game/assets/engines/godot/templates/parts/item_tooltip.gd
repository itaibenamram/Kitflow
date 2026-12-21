extends PanelContainer
## An item's tooltip: name in its tier's colour, the tier in words, its stats, how it compares to what
## is worn, and the one way to act on it for this input. Reads an item; never decides.

var touch := false


func show_tip(item, worn = null) -> void:
	for c in get_children():
		c.queue_free()
	var box := VBoxContainer.new()
	add_child(box)
	_line(box, item.name, StringName("Tier" + String(item.tier).to_pascal_case()))
	_line(box, "%s · %d of %d" % [String(item.tier).capitalize(), KitTokens.TIERS.find(item.tier) + 1, KitTokens.TIERS.size()], &"LabelMute")
	for stat in item.stats:
		_line(box, "%s %d" % [String(stat).capitalize(), item.stats[stat]], &"Label")
	if worn != null:
		# Every stat either item has, so what the player would lose shows too (a missing stat counts as 0).
		var stats: Array = item.stats.keys()
		for stat in worn.stats:
			if not stats.has(stat):
				stats.append(stat)
		for stat in stats:
			var d: int = item.stats.get(stat, 0) - worn.stats.get(stat, 0)
			if d != 0:
				_line(box, "%+d %s vs worn" % [d, String(stat)], &"LabelGood" if d > 0 else &"LabelBad")
	_line(box, "Long-press: equip" if touch else "Right-click: equip", &"LabelMute")


func _line(box: Node, text: String, variation: StringName) -> void:
	var l := Label.new()
	l.text = text
	l.theme_type_variation = variation
	box.add_child(l)
