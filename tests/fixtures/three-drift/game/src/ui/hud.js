// A HUD that ignores its kit, one finding per line the tests name.
import { Color } from "three";

export function mountHud(root) {
  const hp = document.createElement("div");
  hp.style.background = "#d0563f";
  hp.style.left = "12px";
  const glow = new Color(0xe8b04a);
  hp.style.fontFamily = "Arial";
  root.append(hp);
  return glow;
}
