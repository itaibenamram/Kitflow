// The kit page's script: fills every part with real items and numbers, and draws a small three.js world behind them.
// Written once by kit-gen; the game owns it after that. Parts only show data: sample() below is the one place this
// page touches the game, so replace it with the game's own catalog and rules (import them).
// node kit/capture.mjs opens this page as kit.html?platform=pc|phone&inset=<base px> and waits for data-kit-ready.
import * as THREE from "three";
import { PALETTE, TIERS } from "./tokens.js";
import { bagGrid } from "./parts/bag_grid.js";
import { equipmentSlots } from "./parts/equipment_slots.js";
import { itemSlot } from "./parts/item_slot.js";
import { itemTooltip } from "./parts/item_tooltip.js";
import { lootLabel } from "./parts/loot_label.js";
import { message } from "./parts/message.js";
import { tierRow } from "./parts/tier_row.js";
import { el } from "./parts/_dom.js";

// The game's data. Replace with imports of the game's own catalog and rules.
function sample() {
  const item = (id, name, tier, slot, stats = {}) => ({ id, name, tier, slot, stats, icon: "" });
  const items = {
    iron_sword: item("iron_sword", "Iron sword", TIERS[0], "main_hand", { damage: 4 }),
    greatsword: item("greatsword", "Greatsword", TIERS[Math.min(2, TIERS.length - 1)], "main_hand", { damage: 9 }),
    potion: item("potion", "Potion", TIERS[0], "", { heal: 20 }),
    gem: item("gem", "Gem", TIERS[TIERS.length - 1], ""),
  };
  const columns = 6;
  const bag = Array(columns * 4).fill(null);
  bag[0] = { item: items.potion, count: 20 };
  bag[1] = { item: items.greatsword, count: 1 };
  bag[2] = { item: items.gem, count: 3 };
  return { items, columns, slots: ["head", "body", "boots", "main_hand"], inv: { bag, worn: { main_hand: items.iron_sword } } };
}

const params = new URLSearchParams(location.search);
const platform = params.get("platform") === "phone" ? "phone" : "pc";
document.body.dataset.platform = platform;
if (params.get("inset")) document.body.style.setProperty("--kit-safe", `${Number(params.get("inset"))}px`);

const part = (id) => {
  const n = document.querySelector(`[data-kit-part="${id}"]`);
  if (!n) throw new Error(`kit.html has no part ${id}`);
  return n;
};
const fill = (id, ...children) => part(id)?.replaceChildren(...children);

// A family the brief switches off has no section in kit.html, so its parts are not filled.
const has = (family) => Boolean(document.querySelector(`[data-family="${family}"]`));

const { items, columns, slots, inv } = sample();
const ofTier = (t) => Object.values(items).find((i) => i.tier === t) ?? items.iron_sword;
fill("panel-frame", el("div", "kit-panel", "A panel"));
fill("button", message("Equip the greatsword?", [{ label: "Equip", kind: "primary" }, { label: "Cancel" }]));
fill("type-scale", el("div", "kit-col", el("span", "kit-title", "Title 16"), el("span", "", "Body 8"), el("span", "kit-mute", "Muted 8")));
fill("icon-slot", itemSlot(null, { hint: "-" }));
fill("tier-row", tierRow(ofTier));
fill("tooltip", el("div", "kit-tooltip", "Esc closes"));
if (has("items")) {
  fill("item-icon", itemSlot(items.iron_sword));
  fill("stack-count", itemSlot(items.potion, { count: 20 }));
  fill("item-tooltip", itemTooltip(items.greatsword, inv.worn.main_hand));
  fill("loot-on-ground", lootLabel(items.greatsword));
}
if (has("inventory")) {
  fill("bag-grid", bagGrid(inv, columns));
  fill("equipment-slots", equipmentSlots(inv.worn, slots));
  fill("drag-and-drop", el("div", "kit-row", itemSlot(items.gem, { count: 3, state: "dragging" }), el("span", "", "->"), itemSlot(items.gem, { count: 2, state: "drop" })));
  fill("sort-button", message("", [{ label: "Sort" }]).querySelector("button"));
  fill("bag-full", message("Bag full: 3 potions left behind"));
  fill("drop-confirm", message("Drop the gem?", [{ label: "Keep" }, { label: "Drop", kind: "danger" }]));
}

// The world: drawn once (no render loop), at the base size and scaled up pixelated, so every shot is the same.
const canvas = document.querySelector("#kit-world");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sheet);
const camera = new THREE.OrthographicCamera(-innerWidth / 2, innerWidth / 2, innerHeight / 2, -innerHeight / 2, 0.1, 1000);
camera.position.set(0, 0, 100);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(innerWidth, innerHeight * 0.4), new THREE.MeshBasicMaterial({ color: PALETTE.panel }));
floor.position.y = -innerHeight * 0.3;
scene.add(floor);
for (const [i, t] of TIERS.entries()) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(6, 8, 16), new THREE.MeshBasicMaterial({ color: PALETTE[t] ?? PALETTE.accent }));
  ring.position.set(-innerWidth / 2 + 40 + i * 40, -innerHeight * 0.3, 1);
  scene.add(ring);
}
renderer.render(scene, camera);
await document.fonts.ready;
document.body.dataset.kitReady = "1";
