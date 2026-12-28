extends RefCounted
## Base for a test file: each func test_<name>() is one test. Its name in a story's Evidence is the
## function name without test_, with spaces for underscores: test_stacks_merge_up_to_20 is
## "tests/inventory_test.gd › stacks merge up to 20".

var failures: Array[String] = []
## How many things the test looked at: one that checks nothing is not a pass.
var checks := 0


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failures.append(what)


func equal(got, want, what: String) -> void:
	checks += 1
	if got != want:
		failures.append("%s: got %s, want %s" % [what, str(got), str(want)])
