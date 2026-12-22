// An item's tooltip: name in its tier's colour, the tier in words, its stats, how it compares to what is worn, and
// the one way to act on it for this input. Reads an item; never decides. Plugin file: kit-gen rewrites it.
import { TIERS } from "../tokens.js";
import { el, isTouch, tierClass, words } from "./_dom.js";

export function itemTooltip(item, worn = null) {
  const lines = [
    el("span", tierClass(item.tier), item.name),
    el("span", "kit-mute", `${words(item.tier)} · ${TIERS.indexOf(item.tier) + 1} of ${TIERS.length}`),
    ...Object.entries(item.stats ?? {}).map(([k, v]) => el("span", "", `${words(k)} ${v}`)),
  ];
  if (worn) {
    // Every stat either item has, so what the player would lose shows too (a missing stat counts as 0).
    const stats = [...new Set([...Object.keys(item.stats ?? {}), ...Object.keys(worn.stats ?? {})])];
    for (const s of stats) {
      const d = (item.stats?.[s] ?? 0) - (worn.stats?.[s] ?? 0);
      if (d) lines.push(el("span", d > 0 ? "kit-good" : "kit-bad", `${d > 0 ? "+" : ""}${d} ${s} vs worn`));
    }
  }
  lines.push(el("span", "kit-mute", isTouch() ? "Long-press: equip" : "Right-click: equip"));
  return el("div", "kit-tooltip kit-col", lines);
}
