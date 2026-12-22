// The bag: a header with how full it is, and the grid of slots. Reads an inventory-like object
// ({ bag: Array of null or { item, count } }); it never changes it. Plugin file: kit-gen rewrites it.
import { el } from "./_dom.js";
import { itemSlot } from "./item_slot.js";

export function bagGrid(inv, columns = 6) {
  const used = inv.bag.filter((e) => e !== null).length;
  const grid = el("div", "kit-grid", inv.bag.map((e) => itemSlot(e?.item ?? null, { count: e?.count ?? 1 })));
  grid.style.setProperty("--kit-columns", String(columns));
  return el("div", "kit-panel kit-col", el("div", "kit-row", el("span", "", "Bag"), el("span", "kit-grow"), el("span", "kit-mute", `${used}/${inv.bag.length}`)), grid);
}
