// Loot on the ground: its slot and its name in the tier's colour. Plugin file: kit-gen rewrites it.
import { el, tierClass } from "./_dom.js";
import { itemSlot } from "./item_slot.js";

export function lootLabel(item) {
  return el("div", "kit-row", itemSlot(item), el("span", tierClass(item.tier), item.name));
}
