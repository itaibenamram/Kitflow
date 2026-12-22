// Small DOM helpers the parts share. Plugin file: kit-gen rewrites it on every run.

// An element with a class and children (strings become text).
export function el(tag, className = "", ...children) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}

// "main_hand" → "Main hand"
export const words = (id) => String(id).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
// A tier's class: its colour comes from the theme.
export const tierClass = (tier) => `kit-tier-${String(tier).replace(/_/g, "-")}`;
// Whether this page shows the phone: the kit's root carries data-platform="phone".
export const isTouch = () => document.querySelector(".kit-ui")?.dataset.platform === "phone";
// An item's icon from the game's root, so a part draws the same from any page.
export const iconUrl = (icon) => (/^(https?:|\/|data:)/.test(icon) ? icon : `/${icon}`);
