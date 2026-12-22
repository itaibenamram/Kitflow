// The inventory mechanic's checks (story inventory-rules, T1.*). Each test proves one check; the story's Evidence
// names the test as tests/inventory.test.js › <test name>. Run with node --test tests/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Inventory } from "../src/inventory/inventory.js";
import { BAG_COLUMNS, BAG_ROWS, BAG_SIZE, STACK_MAX } from "../src/rules/inventory.js";

const make = (id, name, tier = "common", slot = "", stackable = false, twoHanded = false, stats = {}) => ({ id, name, tier, slot, stackable, two_handed: twoHanded, stats });
const sword = make("iron_sword", "Iron sword", "common", "main_hand", false, false, { damage: 4 });
const greatsword = make("oak_greatsword", "Oak greatsword", "rare", "main_hand", false, true, { damage: 9 });
const buckler = make("buckler", "Buckler", "uncommon", "off_hand", false, false, { armour: 2 });
const cap = make("leather_cap", "Leather cap", "common", "head", false, false, { armour: 1 });
const potion = make("red_potion", "Red potion", "common", "", true);
const gem = make("lantern_gem", "Lantern gem", "epic", "", true);

function filled(n) {
  const inv = new Inventory();
  for (let i = 0; i < n; i++) inv.add(make(`rock_${i}`, `Rock ${i}`));
  return inv;
}

test("the bag holds 6 by 4 slots", () => {
  const inv = new Inventory();
  assert.equal(inv.bag.length, BAG_COLUMNS * BAG_ROWS, "bag size");
  assert.equal(BAG_SIZE, 24, "6 x 4");
});

test("stacks merge up to 20", () => {
  const inv = new Inventory();
  assert.equal(inv.add(potion, 15), 0, "15 fit");
  assert.equal(inv.add(potion, 10), 0, "10 more fit");
  assert.equal(inv.bag[0].count, STACK_MAX, "first stack is full at 20");
  assert.equal(inv.bag[1].count, 5, "the rest starts a second stack");
  assert.equal(inv.countOf("red_potion"), 25, "nothing lost");
});

test("moving a stack onto the same item merges and leaves the rest", () => {
  const inv = new Inventory();
  inv.add(potion, 20);
  inv.add(potion, 12);
  inv.bag[0].count = 14;
  inv.move(1, 0);
  assert.equal(inv.bag[0].count, 20, "target topped up to 20");
  assert.equal(inv.bag[1].count, 6, "6 stay behind");
  inv.add(sword);
  inv.move(2, 1);
  assert.equal(inv.bag[1].item.id, "iron_sword", "different items swap");
  assert.equal(inv.bag[2].item.id, "red_potion", "different items swap back");
});

test("a full bag refuses and says how many did not fit", () => {
  const inv = filled(BAG_SIZE - 1);
  inv.add(potion, 18);
  assert.ok(inv.isFull(), "bag is full");
  assert.equal(inv.add(potion, 5), 3, "2 top up the stack, 3 don't fit");
  assert.equal(inv.add(sword), 1, "a sword doesn't fit");
  assert.equal(inv.countOf("iron_sword"), 0, "nothing half-added");
});

test("equipping puts the worn item back in the same slot", () => {
  const inv = new Inventory();
  inv.add(sword);
  inv.add(greatsword);
  assert.ok(inv.equip(0), "sword equips");
  assert.equal(inv.bag[0], null, "its bag slot empties");
  assert.ok(inv.equip(1), "greatsword equips over the sword");
  assert.equal(inv.worn.main_hand.id, "oak_greatsword", "greatsword worn");
  assert.equal(inv.bag[1].item.id, "iron_sword", "sword takes the greatsword's old slot");
});

test("a two-handed weapon takes off the off hand", () => {
  const inv = new Inventory();
  inv.add(buckler);
  inv.add(greatsword);
  inv.equip(0);
  assert.ok(inv.equip(1), "greatsword equips");
  assert.equal(inv.worn.off_hand, null, "off hand emptied");
  assert.equal(inv.countOf("buckler"), 1, "buckler back in the bag");
  assert.ok(!inv.equip(inv.bag.findIndex((e) => e?.item.id === "buckler")), "buckler refused while two-handed");
});

test("a two-handed weapon is refused when the off hand has nowhere to go", () => {
  const inv = filled(BAG_SIZE - 2);
  inv.add(buckler);
  inv.add(greatsword);
  inv.equip(BAG_SIZE - 2);
  inv.worn.main_hand = sword;
  inv.add(cap);
  assert.ok(inv.isFull(), "now full");
  assert.ok(!inv.equip(BAG_SIZE - 1), "greatsword refused: the iron sword takes its slot and the buckler has none");
  assert.equal(inv.worn.off_hand.id, "buckler", "buckler stays on");
  assert.equal(inv.worn.main_hand.id, "iron_sword", "iron sword stays on");
});

test("a two-handed weapon frees its own slot for the off hand", () => {
  const inv = filled(BAG_SIZE - 2);
  inv.add(buckler);
  inv.add(greatsword);
  inv.equip(BAG_SIZE - 2);
  inv.add(cap);
  assert.ok(inv.isFull(), "full, with nothing in the main hand");
  assert.ok(inv.equip(BAG_SIZE - 1), "greatsword goes on");
  assert.equal(inv.bag[BAG_SIZE - 1].item.id, "buckler", "the buckler takes the slot the greatsword left");
  assert.equal(inv.worn.off_hand, null, "off hand is empty");
});

test("unequipping into a full bag is refused", () => {
  const inv = filled(BAG_SIZE);
  inv.worn.head = cap;
  assert.ok(!inv.unequip("head"), "refused");
  assert.equal(inv.worn.head, cap, "cap stays on");
});

test("dropping is refused during combat", () => {
  const inv = new Inventory();
  inv.add(gem, 3);
  inv.inCombat = true;
  assert.equal(inv.drop(0), null, "refused in combat");
  inv.inCombat = false;
  assert.equal(inv.drop(0).count, 3, "drops after the fight");
});

test("sort puts equipment first, then higher tiers, and merges stacks", () => {
  const inv = new Inventory();
  inv.add(potion, 7);
  inv.add(cap);
  inv.add(gem, 2);
  inv.add(sword);
  inv.move(0, 10);
  inv.add(potion, 5);
  inv.sort();
  assert.equal(inv.bag[0].item.id, "leather_cap", "head first");
  assert.equal(inv.bag[1].item.id, "iron_sword", "then main hand");
  assert.equal(inv.bag[2].item.id, "lantern_gem", "then epic");
  assert.equal(inv.bag[3].item.id, "red_potion", "then common");
  assert.equal(inv.bag[3].count, 12, "potions merged into one stack");
  assert.equal(inv.freeSlots(), BAG_SIZE - 4, "no gaps");
});
