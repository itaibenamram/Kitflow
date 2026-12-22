// The HUD: the bag and the hero's equipment, drawn with the kit's parts. It reads the inventory and decides nothing.
import { bagGrid } from "../../ui/kit/parts/bag_grid.js";
import { equipmentSlots } from "../../ui/kit/parts/equipment_slots.js";
import { BAG_COLUMNS, SLOTS } from "../rules/inventory.js";

export function mountHud(root, inv) {
  const bag = document.createElement("div");
  bag.className = "hud-bag kit-row";
  bag.append(bagGrid(inv, BAG_COLUMNS), equipmentSlots(inv.worn, SLOTS));
  root.replaceChildren(bag);
}
