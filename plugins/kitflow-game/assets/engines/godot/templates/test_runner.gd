extends SceneTree
## Kitflow-game's test runner, for games without GUT (kit-gen copies it next to the kit scene; don't edit).
##   godot --headless --path . -s res://ui/kit/test_runner.gd                       every tests/*_test.gd
##   godot --headless --path . -s res://ui/kit/test_runner.gd -- --file=tests/inventory_test.gd --name="stacks merge up to 20"
## A test file has func test_<name>() methods and a `failures` array (extend a test case like the example's
## tests/test_case.gd). Prints one line per test and exits 0 only when every test that ran passed and at least
## one ran, so a name that matches nothing is never a pass. A test case that counts what it checks in `checks` fails
## when a test checks nothing.

func _init() -> void:
	_run.call_deferred()


func _run() -> void:
	var file := ""
	var name := ""
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--file="):
			file = arg.trim_prefix("--file=")
		elif arg.begins_with("--name="):
			name = arg.trim_prefix("--name=")
	var files: Array[String] = []
	if file != "":
		files.append(file if file.begins_with("res://") else "res://" + file)
	else:
		for f in DirAccess.get_files_at("res://tests"):
			if f.ends_with("_test.gd"):
				files.append("res://tests/" + f)
	var ran := 0
	var failed := 0
	var want := "test_" + name.strip_edges().replace(" ", "_")
	for path in files:
		var script: GDScript = load(path)
		if script == null:
			printerr("FAIL %s: does not load" % path)
			failed += 1
			continue
		for m in script.get_script_method_list():
			var fn: String = m.name
			if not fn.begins_with("test_") or (name != "" and fn != want):
				continue
			var t = script.new()
			# Awaited, so a test that waits for a frame is judged when it ends, not at its first await.
			await t.call(fn)
			ran += 1
			var label := "%s › %s" % [path.trim_prefix("res://"), fn.trim_prefix("test_").replace("_", " ")]
			# A test without a failures array checks nothing, so it can't pass.
			var failures = t.get("failures") if "failures" in t else ["%s has no failures array; extend a test case" % path]
			if "checks" in t and t.checks == 0 and failures.is_empty():
				failures = ["checked nothing"]
			if failures.is_empty():
				print("ok   ", label)
			else:
				failed += 1
				print("FAIL ", label, "\n     ", "\n     ".join(failures))
	if ran == 0:
		printerr("no test matched %s %s" % [file, name])
	print("%d passed, %d failed" % [ran - failed, failed])
	quit(0 if ran > 0 and failed == 0 else 1)
