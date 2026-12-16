extends CanvasLayer
## Demo 0 HUD: HP bar, the weapon in hand, two skill slots with cooldown sweep, floating damage numbers,
## controls hint and a debug line (fps, toggles).

@export var hero_path: NodePath
@export var camera_path: NodePath

const BAR_W := 204.0

var hero: Hero
var camera: Camera3D
var _hp_fill: ColorRect
var _hp_label: Label
var _weapon_label: Label
var _slots: Array = []          ## [{id, shade}]
var _debug: Label
var _numbers: Control


func _ready() -> void:
	hero = get_node(hero_path)
	camera = get_node(camera_path)
	_build()
	hero.health_changed.connect(_on_hp)
	Game.damage_number.connect(_on_damage)
	Game.toggles_changed.connect(_refresh_debug)
	_on_hp(hero.hp, hero.max_hp)
	hero.weapon_changed.connect(_on_weapon)
	_on_weapon(hero.weapon)


func _build() -> void:
	_numbers = Control.new()
	_numbers.set_anchors_preset(Control.PRESET_FULL_RECT)
	_numbers.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_numbers)

	# HP bar, bottom left.
	var bar := _panel(Vector2(12, 540 - 36), Vector2(212, 24))
	_rect(bar, Vector2(4, 4), Vector2(BAR_W, 16), Color("#3a1712"))
	_hp_fill = _rect(bar, Vector2(4, 4), Vector2(BAR_W, 16), Color("#c8402e"))
	_hp_fill.clip_contents = true
	_rect(_hp_fill, Vector2(0, 0), Vector2(BAR_W, 3), Color("#e8705a"))   # top highlight
	_hp_label = _label("", 16)
	_hp_label.position = Vector2(8, 1)
	bar.add_child(_hp_label)

	# The weapon in hand, above the HP bar.
	_weapon_label = _label("", 16)
	_weapon_label.position = Vector2(14, 540 - 58)
	add_child(_weapon_label)

	# Skill slots, bottom centre, with their key and name.
	var names := [["Q", "Smash", &"smash", Color("#9a6434")], ["E", "Quake", &"quake", Color("#5f8a34")]]
	for i in names.size():
		var slot := _panel(Vector2(480 - 52 + i * 60, 540 - 62), Vector2(48, 48))
		_rect(slot, Vector2(4, 4), Vector2(40, 40), names[i][3])
		var shade := _rect(slot, Vector2(4, 4), Vector2(40, 0), Color(0, 0, 0, 0.6))
		var key := _label(names[i][0], 16)
		key.position = Vector2(7, 2)
		slot.add_child(key)
		var nm := _label(names[i][1], 16)
		nm.position = Vector2(0, 46)
		slot.add_child(nm)
		_slots.append({"id": names[i][2], "shade": shade})

	var help := _label("WASD: move    Left click / Space: attack    Hold right click / K: heavy    Q: Smash    E: Quake    Tab: weapon    F5: restart", 16)
	help.position = Vector2(8, 2)
	help.modulate = Color(1, 1, 1, 0.8)
	add_child(help)

	_debug = _label("", 16)
	_debug.position = Vector2(8, 20)
	add_child(_debug)
	_refresh_debug()


## A City-style frame: dark wood with a light top-left bevel and a dark bottom-right one.
func _panel(pos: Vector2, size: Vector2) -> ColorRect:
	var p := _rect(self, pos, size, Color("#2a1a12"))
	_rect(p, Vector2(1, 1), size - Vector2(2, 2), Color("#6b4a2c"))
	_rect(p, Vector2(2, 2), size - Vector2(3, 3), Color("#1e120c"))
	_rect(p, Vector2(2, 2), size - Vector2(4, 4), Color("#3b2618"))
	return p


func _rect(parent: Node, pos: Vector2, size: Vector2, color: Color) -> ColorRect:
	var r := ColorRect.new()
	r.position = pos
	r.size = size
	r.color = color
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)
	return r


func _label(text: String, size: int) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", Color("#f4e8c8"))
	l.add_theme_color_override("font_outline_color", Color("#1a0f08"))
	l.add_theme_constant_override("outline_size", 6)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _on_weapon(weapon: Weapon) -> void:
	_weapon_label.text = weapon.title


func _on_hp(hp: int, max_hp: int) -> void:
	_hp_fill.size.x = BAR_W * clampf(float(hp) / max_hp, 0.0, 1.0)
	_hp_label.text = "HP %d / %d" % [hp, max_hp]


func _process(_delta: float) -> void:
	for s in _slots:
		var left: float = hero.cooldowns.get(s["id"], 0.0) / hero.skills[s["id"]]["cooldown"]
		s["shade"].size.y = round(40.0 * clampf(left, 0.0, 1.0))
	if Game.show_debug:
		_debug.text = "%d fps   enemies: %d" % [
			Engine.get_frames_per_second(),
			get_tree().get_nodes_in_group(&"enemies").size()]


func _refresh_debug() -> void:
	_debug.visible = Game.show_debug


func _on_damage(world_pos: Vector3, amount: int, kind: StringName) -> void:
	if camera.is_position_behind(world_pos):
		return
	var l := _label(str(amount), 16)
	var col := Color("#fff4d0")
	match kind:
		&"crit":
			col = Color("#ffcc33")
			l.add_theme_font_size_override("font_size", 32)
			l.text = str(amount) + "!"
		&"taken":
			col = Color("#ff5a4a")
		&"heavy":
			col = Color("#ffa040")
			l.add_theme_font_size_override("font_size", 24)
	l.add_theme_color_override("font_color", col)
	var p := camera.unproject_position(world_pos)
	l.position = (p + Vector2(randf_range(-10, 10), -10)).round()
	_numbers.add_child(l)
	# Pop up, hang, fall away. Runs on real time so hitstop does not freeze it.
	var tw := l.create_tween().set_ignore_time_scale(true)
	l.scale = Vector2(1.6, 1.6)
	tw.tween_property(l, "scale", Vector2.ONE, 0.12)
	tw.parallel().tween_property(l, "position:y", l.position.y - 22, 0.35).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	tw.tween_property(l, "position:y", l.position.y - 30, 0.35)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.35)
	tw.tween_callback(l.queue_free)
