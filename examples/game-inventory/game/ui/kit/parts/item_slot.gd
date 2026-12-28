class_name KitItemSlot
extends Control
## One slot: its frame, an icon, a stack count and rarity pips. It shows an item and decides nothing.
## Everything it draws comes from the theme: the Slot type variations, their "pip" colour and "size" constants.

## normal, selected, drop (a drag is over it) or dragging (the item is being carried away).
@export var state := "normal"
## Shown when the slot is empty: an equipment slot's name, for example.
@export var hint := ""

var item = null
var count := 1
var touch := false
# Held here: a texture loaded inside _draw() would be freed before the frame is drawn.
var _icon: Texture2D


func show_item(p_item, p_count := 1) -> void:
	item = p_item
	count = p_count
	_icon = load(item.icon) if item != null and String(item.icon) != "" and ResourceLoader.exists(item.icon) else null
	if item != null and String(item.icon) != "" and _icon == null:
		push_error("Kitflow: no icon at %s" % item.icon)
	_resize()
	queue_redraw()


func _ready() -> void:
	_resize()


func _resize() -> void:
	var s := get_theme_constant("touch" if touch else "size", "Slot")
	custom_minimum_size = Vector2(s, s)
	if touch:
		add_to_group("kit_tap")


func _variation() -> StringName:
	if state == "selected":
		return &"SlotSelected"
	if state == "drop":
		return &"SlotDrop"
	if item == null:
		return &"Slot"
	return StringName("Slot" + String(item.tier).to_pascal_case())


func _draw() -> void:
	var v := _variation()
	draw_style_box(get_theme_stylebox("panel", v), Rect2(Vector2.ZERO, size))
	var font := get_theme_font("font", "Label")
	var fs := get_theme_font_size("font_size", "Label")
	if item == null:
		if hint != "":
			var w := font.get_string_size(hint, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
			draw_string(font, Vector2(floorf((size.x - w) / 2.0), floorf(size.y / 2.0 + fs / 2.0) - 1), hint, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, get_theme_color("font_color", "LabelMute"))
		return
	# An item with no icon yet still shows its frame, pips and count.
	if _icon != null:
		var scale := 2 if touch else 1
		var isz := Vector2(_icon.get_size()) * scale
		var at := ((size - isz) / 2.0).floor()
		var tint := get_theme_color("dragging", "Slot") if state == "dragging" else get_theme_color("icon", "Slot")
		draw_texture_rect(_icon, Rect2(at, isz), false, tint)
	var pip := get_theme_constant("pip", "Slot")
	var pips := KitTokens.TIERS.find(item.tier) + 1
	for i in pips:
		draw_rect(Rect2(Vector2(2 + i * (pip + 1), 2), Vector2(pip, pip)), get_theme_color("pip", v))
	if count > 1:
		var t := str(count)
		var w := font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		draw_string_outline(font, Vector2(size.x - w - 2, size.y - 2), t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 2, get_theme_color("outline", "Slot"))
		draw_string(font, Vector2(size.x - w - 2, size.y - 2), t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, get_theme_color("font_color", "Label"))
