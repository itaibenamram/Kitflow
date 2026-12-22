// The inventory's numbers. Tune them here: the mechanic story (kit/src/flow-inventory-rules.html) points at these
// names instead of repeating the values.

// The bag is a grid of BAG_COLUMNS x BAG_ROWS slots.
export const BAG_COLUMNS = 6;
export const BAG_ROWS = 4;
export const BAG_SIZE = BAG_COLUMNS * BAG_ROWS;

// How many of one stackable item fit in a single bag slot.
export const STACK_MAX = 20;

// Equipment slots on the hero, in the order the hero card lists them.
export const SLOTS = ["head", "body", "boots", "back", "main_hand", "off_hand"];

// A two-handed weapon in main_hand leaves this slot empty.
export const TWO_HANDED_BLOCKS = "off_hand";

// Rarity tiers, lowest first. The UI shows each with a colour and a pip count (index + 1).
export const TIERS = ["common", "uncommon", "rare", "epic", "legendary"];
