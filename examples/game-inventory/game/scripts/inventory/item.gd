class_name Item
extends RefCounted
## What an item is: plain data, no nodes. The bag holds stacks of these.

var id: StringName
var name: String
var tier: StringName = &"common"
## The equipment slot it goes in, or &"" for items that don't equip (potions, gold).
var slot: StringName = &""
var stackable := false
var two_handed := false
var stats: Dictionary = {}
## The 16x16 icon, res:// path.
var icon := ""


static func make(p_id: StringName, p_name: String, p_tier: StringName = &"common", p_slot: StringName = &"", p_stackable := false, p_two_handed := false, p_stats: Dictionary = {}) -> Item:
	var item := Item.new()
	item.id = p_id
	item.name = p_name
	item.tier = p_tier
	item.slot = p_slot
	item.stackable = p_stackable
	item.two_handed = p_two_handed
	item.stats = p_stats
	return item
