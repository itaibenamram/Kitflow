extends SceneTree
## Photographs the kit scene for one frame. Run by kit/capture.mjs, with a real renderer (a desktop, or
## xvfb-run in CI): --headless draws nothing. One run per frame:
##   godot --path . --rendering-driver opengl3 -s res://ui/kit/capture.gd -- --frame=2400x1080 --scale=2
##       --platform=phone --out=/abs/kit/shots/2400x1080 --inset=48 --dpr=2.625 --min-pt=44
## The scene is drawn at the base size (frame / scale) in a SubViewport, like the project's integer stretch,
## then every crop is scaled up by the whole number with nearest filtering, so no pixel is ever blended.
## Writes <out>/<part>.png, <out>/_frame.png and <out>/parts.json (sizes, rules, touch and safe-area problems).

const MARGIN := 2

var args := {}


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "true"
	_run.call_deferred()


func _run() -> void:
	var frame := Vector2i(int(args.frame.split("x")[0]), int(args.frame.split("x")[1]))
	var k := int(args.get("scale", "1"))
	var platform: String = args.get("platform", "pc")
	var inset := int(args.get("inset", "48"))
	var dpr := float(args.get("dpr", "2.625"))
	var min_pt := int(args.get("min-pt", "44"))
	var out: String = args.out
	DirAccess.make_dir_recursive_absolute(out)
	var view := Vector2i(frame.x / k, frame.y / k)
	var sv := SubViewport.new()
	sv.size = view
	sv.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sv.transparent_bg = false
	sv.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	root.add_child(sv)
	var kit: Control = load(args.get("scene", "res://ui/kit/kit.tscn")).instantiate()
	kit.set("platform", platform)
	if platform == "phone":
		kit.set("safe_inset", ceili(float(inset) / k))
	sv.add_child(kit)
	for i in 3:
		await process_frame
	var sheet: Control = kit.get_node("Sheet")
	var tall := maxi(view.y, int(sheet.get_combined_minimum_size().y))
	if tall > view.y:
		sv.size = Vector2i(view.x, tall)
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	var img := sv.get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	var parts := []
	var problems := []
	for n in kit.find_children("*", "", true, false):
		if not n.has_meta("kit_part") or not n.is_visible_in_tree():
			continue
		var r: Rect2i = Rect2i(Rect2(n.get_global_rect()).grow(MARGIN))
		r = r.intersection(Rect2i(Vector2i.ZERO, img.get_size()))
		var crop := img.get_region(r)
		crop.resize(r.size.x * k, r.size.y * k, Image.INTERPOLATE_NEAREST)
		var id: String = n.get_meta("kit_part")
		crop.save_png("%s/%s.png" % [out, id])
		parts.append({ "part": id, "family": n.get_meta("kit_family", ""), "rule": n.get_meta("kit_rule", ""), "new": n.get_meta("kit_new", false), "w": crop.get_width(), "h": crop.get_height(), "base_w": r.size.x, "base_h": r.size.y, "x": r.position.x * k, "y": r.position.y * k })
		if platform == "phone":
			var gr := Rect2(n.get_global_rect())
			if gr.position.x * k < inset or gr.end.x * k > frame.x - inset:
				problems.append({ "part": id, "kind": "safe-area", "message": "%s: %s is under the phone's safe-area inset (%d px each side)" % [args.frame, id, inset] })
	if platform == "phone":
		var worst := {}
		for n in get_nodes_in_group("kit_tap"):
			if not n.is_visible_in_tree() or not kit.is_ancestor_of(n):
				continue
			var p := _part_of(n)
			var pt := floori(minf(n.size.x, n.size.y) * k / dpr)
			if pt < min_pt and (not worst.has(p) or pt < worst[p]):
				worst[p] = pt
		for p in worst:
			problems.append({ "part": p, "kind": "touch-size", "message": "%s: %s is %dpt, needs %dpt" % [args.frame, p, worst[p], min_pt] })
	var full := img.get_region(Rect2i(Vector2i.ZERO, view))
	full.resize(frame.x, frame.y, Image.INTERPOLATE_NEAREST)
	if platform == "phone":
		var band := Color(1, 0.2, 0.6, 0.35)
		full.fill_rect(Rect2i(0, 0, inset, frame.y), band)
		full.fill_rect(Rect2i(frame.x - inset, 0, inset, frame.y), band)
	full.save_png(out + "/_frame.png")
	var f := FileAccess.open(out + "/parts.json", FileAccess.WRITE)
	f.store_string(JSON.stringify({ "frame": args.frame, "scale": k, "platform": platform, "sheet_h": tall * k, "parts": parts, "problems": problems }, "  "))
	f.close()
	print("%s: %d parts, %d problems" % [args.frame, parts.size(), problems.size()])
	quit(0)


func _part_of(n: Node) -> String:
	var at := n
	var names := []
	while at != null and not at.has_meta("kit_part"):
		names.push_front(at.name)
		at = at.get_parent()
	if at == null:
		return n.name
	return at.get_meta("kit_part") if at == n else "%s %s" % [at.get_meta("kit_part"), n.name]
