// One slot: its frame, an icon, a stack count and rarity pips. It shows an item and decides nothing.
// Everything it draws comes from the theme (.kit-slot, data-tier, data-state). Plugin file: kit-gen rewrites it.
import { TIERS } from "../tokens.js";
import { el, iconUrl, isTouch } from "./_dom.js";

// state: normal, selected, drop (a drag is over it) or dragging (the item is being carried away).
// hint: shown when the slot is empty, e.g. an equipment slot's name.
export function itemSlot(item, { count = 1, state = "normal", hint = "" } = {}) {
  const slot = el("div", "kit-slot");
  slot.dataset.state = state;
  if (isTouch()) slot.dataset.kitTap = "";
  if (!item) {
    if (hint) slot.append(el("span", "kit-hint", hint));
    return slot;
  }
  slot.dataset.tier = item.tier;
  // An item with no icon yet still shows its frame, pips and count.
  if (item.icon) {
    const img = el("img", "kit-icon");
    img.src = iconUrl(item.icon);
    img.alt = item.name;
    slot.append(img);
  }
  const pips = el("div", "kit-pips");
  for (let i = 0; i <= TIERS.indexOf(item.tier); i++) pips.append(el("span", "kit-pip"));
  slot.append(pips);
  if (count > 1) slot.append(el("span", "kit-count", String(count)));
  return slot;
}
