// Every item in Lantern Keep. The kit page and the tests build their sample bags from here.
import { Inventory } from "../inventory/inventory.js";

const make = (id, name, tier, slot, stackable, twoHanded, stats) => ({ id, name, tier, slot, stackable, two_handed: twoHanded, stats, icon: `assets/items/${id}.png` });

const ITEMS = {
  iron_sword: ["Iron sword", "common", "main_hand", false, false, { damage: 4 }],
  oak_greatsword: ["Oak greatsword", "rare", "main_hand", false, true, { damage: 9 }],
  buckler: ["Buckler", "uncommon", "off_hand", false, false, { armour: 2 }],
  leather_cap: ["Leather cap", "common", "head", false, false, { armour: 1 }],
  leather_vest: ["Leather vest", "uncommon", "body", false, false, { armour: 3 }],
  cloth_boots: ["Cloth boots", "common", "boots", false, false, { speed: 1 }],
  wool_cloak: ["Wool cloak", "epic", "back", false, false, { armour: 2, warmth: 5 }],
  red_potion: ["Red potion", "common", "", true, false, { heal: 20 }],
  lantern_gem: ["Lantern gem", "legendary", "", true, false, {}],
};

// A fresh copy of one item, or null for an id the game doesn't have.
export function item(id) {
  return ITEMS[id] ? make(id, ...ITEMS[id]) : null;
}

// The bag the kit page shows: a few stacks, some gear, a gap or two.
export function sampleBag() {
  const inv = new Inventory();
  inv.add(item("red_potion"), 20);
  inv.add(item("red_potion"), 7);
  inv.add(item("oak_greatsword"));
  inv.add(item("buckler"));
  inv.add(item("lantern_gem"), 3);
  inv.add(item("wool_cloak"));
  inv.add(item("cloth_boots"));
  inv.worn.main_hand = item("iron_sword");
  inv.worn.head = item("leather_cap");
  inv.worn.body = item("leather_vest");
  return inv;
}
