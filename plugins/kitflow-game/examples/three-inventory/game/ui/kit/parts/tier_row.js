// Every tier, lowest first: a slot with the tier's colour and pips, and its name. Plugin file: kit-gen rewrites it.
import { TIERS } from "../tokens.js";
import { el, tierClass, words } from "./_dom.js";
import { itemSlot } from "./item_slot.js";

// itemOf(tier) gives an item of that tier to draw, so the row shows the game's own icons.
export function tierRow(itemOf) {
  return el("div", "kit-row", TIERS.map((t) => el("div", "kit-col", itemSlot({ ...itemOf(t), tier: t }), el("span", tierClass(t), words(t)))));
}
