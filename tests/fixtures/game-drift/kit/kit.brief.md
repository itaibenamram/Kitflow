---
product: Drift fixture
engine: godot
platform: pc+phone
base: 640x360
scale: integer
ui_scale: base
frames: [1920x1080, 2400x1080]
orientation: landscape
phone: { dpr: 2.625, safe_inset: 48, min_tap_pt: 44 }
brand: { font: assets/fonts/pixel.ttf, panel: flat }
palette: { sheet: 101018, panel: 1c1c28, ink: f0e8d8, mute: 9890a0, accent: e8b04a, good: 6cc070, bad: c8402e }
include: { base: true, items: false, inventory: false, hud: true, touch: false, menus: false, drift_audit: true }
game_dir: ../game
engine_kit_dir: ui/kit
---

A small brief for the drift audit's tests: a HUD written before the kit, the way many games start.
