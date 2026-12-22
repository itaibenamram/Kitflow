// Equipment on the hero: one slot per name, in the order the game lists them, each with its name.
// Plugin file: kit-gen rewrites it.
import { el, words } from "./_dom.js";
import { itemSlot } from "./item_slot.js";

export function equipmentSlots(worn, slots) {
  return el("div", "kit-panel kit-col", slots.map((s) => el("div", "kit-row", itemSlot(worn[s] ?? null, { hint: worn[s] ? "" : "-" }), el("span", worn[s] ? "" : "kit-mute", words(s)))));
}
