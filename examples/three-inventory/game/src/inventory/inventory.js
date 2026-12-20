// The hero's bag and equipment, as pure logic: no DOM, no three.js. The UI reads it; tests drive it.
// Every number comes from src/rules/inventory.js.
import { BAG_SIZE, SLOTS, STACK_MAX, TIERS, TWO_HANDED_BLOCKS } from "../rules/inventory.js";

export class Inventory {
  // One entry per bag slot: null, or { item, count }.
  bag = Array(BAG_SIZE).fill(null);
  // Equipment slot name -> item, or null.
  worn = Object.fromEntries(SLOTS.map((s) => [s, null]));
  // While true the hero is fighting: dropping and destroying are refused.
  inCombat = false;

  // Adds count of item. Stackable items top up existing stacks first, then fill empty slots, STACK_MAX per slot.
  // Returns how many did not fit (0 when everything went in).
  add(item, count = 1) {
    let left = count;
    if (item.stackable) {
      for (const entry of this.bag) {
        if (left > 0 && entry && entry.item.id === item.id && entry.count < STACK_MAX) {
          const put = Math.min(STACK_MAX - entry.count, left);
          entry.count += put;
          left -= put;
        }
      }
    }
    for (let i = 0; i < this.bag.length && left > 0; i++) {
      if (this.bag[i] === null) {
        const put = item.stackable ? Math.min(STACK_MAX, left) : 1;
        this.bag[i] = { item, count: put };
        left -= put;
      }
    }
    return left;
  }

  freeSlots() {
    return this.bag.filter((e) => e === null).length;
  }

  isFull() {
    return this.freeSlots() === 0;
  }

  countOf(id) {
    return this.bag.reduce((n, e) => n + (e && e.item.id === id ? e.count : 0), 0);
  }

  // Moves the stack in slot from onto slot to. Same stackable item: merges up to STACK_MAX and leaves the rest
  // behind. Anything else: the two slots swap.
  move(from, to) {
    if (from === to || this.bag[from] === null) return;
    const a = this.bag[from];
    const b = this.bag[to];
    if (b && a.item.stackable && b.item.id === a.item.id) {
      const put = Math.min(STACK_MAX - b.count, a.count);
      b.count += put;
      a.count -= put;
      if (a.count === 0) this.bag[from] = null;
    } else {
      this.bag[from] = b;
      this.bag[to] = a;
    }
  }

  // Equips the item in bag slot index. Whatever its slot held goes back to the bag in its place. A two-handed
  // weapon also takes off what's in TWO_HANDED_BLOCKS, which needs a bag slot: a free one, or the weapon's own slot
  // when nothing comes back from the main hand. An off-hand item can't go on while a two-handed weapon is worn.
  // Returns false when refused.
  equip(index) {
    const entry = this.bag[index];
    if (!entry || !entry.item.slot) return false;
    const { item } = entry;
    const main = this.worn.main_hand;
    if (item.slot === TWO_HANDED_BLOCKS && main && main.two_handed) return false;
    const blocked = item.two_handed ? this.worn[TWO_HANDED_BLOCKS] : null;
    const old = this.worn[item.slot];
    const freesOwnSlot = old === null && entry.count === 1;
    if (blocked && this.freeSlots() === 0 && !freesOwnSlot) return false;
    this.worn[item.slot] = item;
    this.bag[index] = old ? { item: old, count: 1 } : null;
    if (blocked) {
      this.worn[TWO_HANDED_BLOCKS] = null;
      this.bag[this.bag.indexOf(null)] = { item: blocked, count: 1 };
    }
    return true;
  }

  // Takes off what's worn in slot and puts it in the first free bag slot. Refused when the bag is full.
  unequip(slot) {
    if (!this.worn[slot] || this.isFull()) return false;
    this.bag[this.bag.indexOf(null)] = { item: this.worn[slot], count: 1 };
    this.worn[slot] = null;
    return true;
  }

  // Drops the stack in bag slot index on the ground. Refused during combat. Returns what was dropped, or null.
  drop(index) {
    if (this.inCombat || this.bag[index] === null) return null;
    const entry = this.bag[index];
    this.bag[index] = null;
    return entry;
  }

  // Sorts the bag: equipment first by slot order, then by tier (highest first), then by name. Stacks of the same
  // item are merged before sorting.
  sort() {
    const stacks = this.bag.filter((e) => e !== null);
    this.bag.fill(null);
    for (const e of stacks) this.add(e.item, e.count);
    const kept = this.bag.filter((e) => e !== null).sort(before);
    this.bag.fill(null);
    kept.forEach((e, i) => { this.bag[i] = e; });
  }
}

function before(a, b) {
  const rank = (e) => { const i = SLOTS.indexOf(e.item.slot); return i < 0 ? 99 : i; };
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  const ta = TIERS.indexOf(a.item.tier), tb = TIERS.indexOf(b.item.tier);
  if (ta !== tb) return tb - ta;
  return a.item.name < b.item.name ? -1 : a.item.name > b.item.name ? 1 : 0;
}
