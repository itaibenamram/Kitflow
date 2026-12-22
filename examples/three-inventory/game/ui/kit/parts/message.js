// A toast (no buttons) or a question with buttons; the first button is the safe choice.
// buttons: [{ label, kind: "plain" | "primary" | "danger", disabled }]. Plugin file: kit-gen rewrites it.
import { el, isTouch } from "./_dom.js";

export function message(text, buttons = []) {
  if (!buttons.length) return el("div", "kit-toast", text);
  const row = el("div", "kit-row", buttons.map((b) => {
    const btn = el("button", `kit-btn${b.kind && b.kind !== "plain" ? ` kit-btn-${b.kind}` : ""}`, b.label);
    btn.type = "button";
    btn.disabled = Boolean(b.disabled);
    if (isTouch()) btn.dataset.kitTap = "";
    return btn;
  }));
  return el("div", "kit-panel kit-col", el("span", "", text), row);
}
