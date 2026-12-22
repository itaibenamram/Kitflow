import * as THREE from "three";
import { mountHud } from "./ui/hud";

const BASE_WIDTH = 640;
const BASE_HEIGHT = 360;
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector("#game")!, antialias: false });
renderer.setPixelRatio(1);
renderer.setSize(BASE_WIDTH, BASE_HEIGHT, false);
mountHud(document.querySelector("#hud")!);
