// Lantern Keep on three.js: a room drawn at the 960x540 base size and scaled by a whole number, with the UI as HTML
// over the canvas, built from the kit's parts. Serve the folder (npm start) and open index.html.
import * as THREE from "three";
import { PALETTE, TIERS } from "../ui/kit/tokens.js";
import { sampleBag } from "./items/catalog.js";
import { mountHud } from "./ui/hud.js";

const BASE_WIDTH = 960;
const BASE_HEIGHT = 540;
const canvas = document.querySelector("#world");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
renderer.setSize(BASE_WIDTH, BASE_HEIGHT, false);

// Whole-number scale from the screen's height; a wider phone shows more of the room at the sides.
function fit() {
  const k = Math.max(1, Math.floor((innerHeight * devicePixelRatio) / BASE_HEIGHT));
  const css = k / devicePixelRatio;
  canvas.style.width = `${BASE_WIDTH * css}px`;
  canvas.style.height = `${BASE_HEIGHT * css}px`;
  document.body.style.setProperty("--ui-zoom", String(css));
}
addEventListener("resize", fit);
fit();

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sheet);
const camera = new THREE.OrthographicCamera(-BASE_WIDTH / 2, BASE_WIDTH / 2, BASE_HEIGHT / 2, -BASE_HEIGHT / 2, 0.1, 1000);
camera.position.z = 100;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(BASE_WIDTH, 200), new THREE.MeshBasicMaterial({ color: PALETTE.panel }));
floor.position.y = -170;
scene.add(floor);
const loot = TIERS.map((t, i) => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(6, 8, 16), new THREE.MeshBasicMaterial({ color: PALETTE[t] }));
  ring.position.set(-200 + i * 100, -170, 1);
  scene.add(ring);
  return ring;
});

mountHud(document.querySelector("#hud"), sampleBag());
renderer.setAnimationLoop((t) => {
  for (const [i, ring] of loot.entries()) ring.scale.setScalar(1 + 0.1 * Math.sin(t / 300 + i));
  renderer.render(scene, camera);
});
