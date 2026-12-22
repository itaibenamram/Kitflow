// The HUD, drawn as HTML over the canvas.
export function mountHud(root: HTMLElement) {
  const hp = document.createElement("div");
  hp.className = "hp";
  hp.style.background = "#d0563f";
  root.append(hp);
}
