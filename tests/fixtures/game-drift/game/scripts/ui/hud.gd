extends CanvasLayer
## A HUD written before the kit: colours typed in, label overrides, a fixed HP bar.
## Modelled on the pattern issue #11 describes (not a copy of any game's file).

var hp_bar: ProgressBar
var hp_label: Label
var gold_label: Label
var pause_button: Button


func _ready() -> void:
	hp_bar = ProgressBar.new()
	hp_bar.size = Vector2(120, 10)
	hp_bar.position = Vector2(12, 504)
	add_child(hp_bar)
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color("#c8402e")
	hp_bar.add_theme_stylebox_override("fill", fill)

	hp_label = Label.new()
	hp_label.add_theme_color_override("font_color", Color(0.94, 0.91, 0.85))
	hp_label.add_theme_font_size_override("font_size", 14)
	hp_label.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	add_child(hp_label)

	gold_label = Label.new()
	gold_label.add_theme_color_override("font_color", Color.GOLD)
	gold_label.add_theme_font_override("font", load("res://assets/fonts/roboto.ttf"))
	add_child(gold_label)

	pause_button = Button.new()
	pause_button.text = "II"
	pause_button.custom_minimum_size = Vector2(24, 24)
	add_child(pause_button)


func set_hp(value: int, most: int) -> void:
	hp_bar.value = 100.0 * value / most
	hp_label.text = "%d / %d" % [value, most]
	# Low HP flashes red: Color(1, 0, 0) in a comment is not drift.
	if value * 4 < most:
		hp_bar.modulate = Color(1, 0.3, 0.3)
