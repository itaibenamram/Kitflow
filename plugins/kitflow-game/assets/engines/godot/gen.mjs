// Writes a game's Godot kit from kit/kit.brief.md.
// Run through node <plugin>/assets/kit-gen.mjs <kit dir> [--version 1.1], which picks this engine from the brief.
// It writes theme.tres and tokens.gd (always, from the brief), and the kit scene, its script and the part scripts
// when missing; --version sets the theme's kit:version (update mode).
// theme.tres and tokens.gd come from the same values (palette, sizes, tiers, brand.font) in one run, so they never
// drift. kit.tscn and kit.gd belong to the game after the first run; parts/*.gd and capture.gd are the plugin's and
// are refreshed every run, like kit/build.mjs.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const T = join(here, "templates");

export const DEFAULT_SIZES = { font: 8, title: 16, border: 1, pad: 4, gap: 4, icon: 16, slot: 24, touch: 58, pip: 2 };

const hex = (h) => { const v = String(h).replace(/^#/, ""); return [0, 2, 4, 6].map((i) => (i < v.length ? parseInt(v.slice(i, i + 2), 16) / 255 : 1)); };
export const color = (h) => `Color(${hex(h).map((x) => Number(x.toFixed(4))).join(", ")})`;
const cap = (s) => String(s).replace(/(^|_)(\w)/g, (_, __, c) => c.toUpperCase());

export async function readBrief(kitDir) {
  const { frontmatter } = await import(pathToFileURL(join(here, "../../validate.mjs")).href);
  return frontmatter(join(kitDir, "kit.brief.md")) ?? {};
}

export function engineDir(kitDir, brief) {
  return join(kitDir, String(brief.game_dir ?? ".."), String(brief.engine_kit_dir ?? "ui/kit"));
}

// The theme: one StyleBoxFlat per look, then the type variations that use them. Pixel UI: no antialiasing anywhere.
export function themeText(brief, version = "1.0") {
  const p = brief.palette ?? {};
  const s = { ...DEFAULT_SIZES, ...Object.fromEntries(Object.entries(brief.sizes ?? {}).map(([k, v]) => [k, Number(v)])) };
  const tiers = Array.isArray(brief.tiers) ? brief.tiers : [];
  const need = (k) => { if (!p[k]) throw new Error(`palette.${k} is missing in kit.brief.md`); return color(p[k]); };
  const boxes = [];
  const box = (id, { bg, edge, width = s.border, pad = s.pad }) => {
    boxes.push(`[sub_resource type="StyleBoxFlat" id="${id}"]
content_margin_left = ${pad}.0
content_margin_top = ${pad}.0
content_margin_right = ${pad}.0
content_margin_bottom = ${pad}.0
bg_color = ${bg}
border_width_left = ${width}
border_width_top = ${width}
border_width_right = ${width}
border_width_bottom = ${width}
border_color = ${edge}
anti_aliasing = false
`);
    return `SubResource("${id}")`;
  };
  // Panel frames come from the artist (brand.panel_art, a 9-slice PNG) unless the brief says panel: flat, which
  // allows flat placeholder boxes. Code never draws a frame the art should own.
  const panel = String(brief.brand?.panel ?? "flat");
  const art = brief.brand?.panel_art ? String(brief.brand.panel_art).replace(/^res:\/\//, "") : "";
  if (panel !== "flat" && !art) throw new Error(`brand.panel is "${panel}": give brand.panel_art (the artist's 9-slice PNG) or set panel: flat`);
  const slice = Number(brief.brand?.panel_slice ?? 4);
  const frame = (id, flat) => {
    if (panel === "flat") return box(id, flat);
    const pad = flat.pad ?? s.pad;
    boxes.push(`[sub_resource type="StyleBoxTexture" id="${id}"]
content_margin_left = ${pad}.0
content_margin_top = ${pad}.0
content_margin_right = ${pad}.0
content_margin_bottom = ${pad}.0
texture = ExtResource("2_panel")
texture_margin_left = ${slice}.0
texture_margin_top = ${slice}.0
texture_margin_right = ${slice}.0
texture_margin_bottom = ${slice}.0
`);
    return `SubResource("${id}")`;
  };
  const e = [];
  const set = (k, v) => e.push(`${k} = ${v}`);
  // Sheet, panels, tooltips, toasts.
  set("KitSheet/base_type", '&"PanelContainer"');
  set("KitSheet/styles/panel", box("sheet", { bg: need("sheet"), edge: need("sheet"), width: 0, pad: s.pad * 2 }));
  set("PanelContainer/styles/panel", frame("panel", { bg: need("panel"), edge: need("edge") }));
  set("TooltipPanel/base_type", '&"PanelContainer"');
  set("TooltipPanel/styles/panel", frame("tooltip", { bg: need("sheet"), edge: need("accent") }));
  set("Toast/base_type", '&"PanelContainer"');
  set("Toast/styles/panel", frame("toast", { bg: need("slot"), edge: need("accent") }));
  // Text.
  set("Label/colors/font_color", need("ink"));
  set("Label/font_sizes/font_size", s.font);
  set("LabelTitle/base_type", '&"Label"');
  set("LabelTitle/font_sizes/font_size", s.title);
  set("LabelMute/base_type", '&"Label"');
  set("LabelMute/colors/font_color", need("mute"));
  set("LabelGood/base_type", '&"Label"');
  set("LabelGood/colors/font_color", need("good"));
  set("LabelBad/base_type", '&"Label"');
  set("LabelBad/colors/font_color", need("bad"));
  for (const t of tiers) {
    set(`Tier${cap(t)}/base_type`, '&"Label"');
    set(`Tier${cap(t)}/colors/font_color`, need(t));
  }
  // Buttons: plain, primary (the accent: what you can act on now), danger.
  const buttons = [["Button", "slot", "edge", "ink"], ["ButtonPrimary", "accent", "accent", "sheet"], ["ButtonDanger", "slot", "bad", "bad"]];
  for (const [type, bg, edge, ink] of buttons) {
    if (type !== "Button") set(`${type}/base_type`, '&"Button"');
    set(`${type}/colors/font_color`, need(ink));
    set(`${type}/colors/font_hover_color`, need(ink));
    set(`${type}/colors/font_pressed_color`, need(ink));
    set(`${type}/colors/font_focus_color`, need(ink));
    set(`${type}/colors/font_disabled_color`, need("mute"));
    set(`${type}/font_sizes/font_size`, s.font);
    const n = box(`${type}_normal`, { bg: need(bg), edge: need(edge), pad: s.pad });
    set(`${type}/styles/normal`, n);
    set(`${type}/styles/hover`, box(`${type}_hover`, { bg: need(bg), edge: need("ink"), pad: s.pad }));
    set(`${type}/styles/pressed`, box(`${type}_pressed`, { bg: need("panel"), edge: need(edge), pad: s.pad }));
    set(`${type}/styles/focus`, box(`${type}_focus`, { bg: need(bg), edge: need("accent"), pad: s.pad }));
    set(`${type}/styles/disabled`, box(`${type}_disabled`, { bg: need("panel"), edge: need("edge"), pad: s.pad }));
  }
  // Slots: empty, one per tier (the tier's colour on the frame and the pips), selected, drop target.
  set("Slot/constants/size", s.slot);
  set("Slot/constants/touch", s.touch);
  set("Slot/constants/icon", s.icon);
  set("Slot/constants/pip", s.pip);
  set("Slot/colors/icon", color("ffffff"));
  set("Slot/colors/dragging", color("ffffff80"));
  set("Slot/colors/outline", need("sheet"));
  set("Slot/colors/pip", need("edge"));
  set("Slot/styles/panel", box("slot", { bg: need("slot"), edge: need("edge") }));
  for (const t of tiers) {
    set(`Slot${cap(t)}/base_type`, '&"Slot"');
    set(`Slot${cap(t)}/colors/pip`, need(t));
    set(`Slot${cap(t)}/styles/panel`, box(`slot_${t}`, { bg: need("slot"), edge: need(t) }));
  }
  set("SlotSelected/base_type", '&"Slot"');
  set("SlotSelected/colors/pip", need("accent"));
  set("SlotSelected/styles/panel", box("slot_selected", { bg: need("slot"), edge: need("accent"), width: s.border + 1 }));
  set("SlotDrop/base_type", '&"Slot"');
  set("SlotDrop/colors/pip", need("accent"));
  set("SlotDrop/styles/panel", box("slot_drop", { bg: need("panel"), edge: need("accent"), width: s.border + 1 }));
  // Spacing: containers use the brief's gap.
  for (const c of ["VBoxContainer", "HBoxContainer"]) set(`${c}/constants/separation`, s.gap);
  for (const c of ["GridContainer", "HFlowContainer"]) { set(`${c}/constants/h_separation`, s.gap * (c === "HFlowContainer" ? 2 : 0.5)); set(`${c}/constants/v_separation`, s.gap * (c === "HFlowContainer" ? 2 : 0.5)); }
  const font = String(brief.brand?.font ?? "");
  return readFileSync(join(T, "theme.tres.tmpl"), "utf8")
    .replace("{{FONT}}", `res://${font.replace(/^res:\/\//, "")}`)
    .replace("{{PANEL_ART}}", art ? `[ext_resource type="Texture2D" path="res://${art}" id="2_panel"]\n` : "")
    .replace("{{FONT_SIZE}}", String(s.font))
    .replace("{{STYLEBOXES}}", boxes.join("\n"))
    .replace("{{ENTRIES}}", e.join("\n"))
    .replace("{{KIT_VERSION}}", version);
}

export function tokensText(brief, version = "1.0") {
  const p = brief.palette ?? {};
  const s = { ...DEFAULT_SIZES, ...Object.fromEntries(Object.entries(brief.sizes ?? {}).map(([k, v]) => [k, Number(v)])) };
  const tiers = Array.isArray(brief.tiers) ? brief.tiers : [];
  return readFileSync(join(T, "tokens.gd.tmpl"), "utf8")
    .replace("{{KIT_VERSION}}", version)
    .replace("{{COLORS}}", Object.entries(p).map(([k, v]) => `const ${String(k).toUpperCase()} := ${color(v)}`).join("\n"))
    .replace("{{SIZES}}", Object.entries(s).map(([k, v]) => `const ${k.toUpperCase()}_PX := ${v}`).join("\n"))
    .replace("{{TIERS}}", tiers.map((t) => `&"${t}"`).join(", "));
}

// The version already in theme.tres, so a plain re-run keeps it.
function currentVersion(dir) {
  const f = join(dir, "theme.tres");
  return existsSync(f) ? (readFileSync(f, "utf8").match(/^metadata\/kit_version = "([^"]+)"/m) || [])[1] ?? "1.0" : "1.0";
}

// The kit scene without the families the brief switches off, so a new kit builds whichever the user picked. A
// family is the node of its name under Sheet/Families, and every node below it.
export function withFamilies(scene, brief) {
  const off = ["base", "items", "inventory"].filter((f) => String(brief.include?.[f]) !== "true").map(cap);
  const inOff = (block) => off.some((f) => new RegExp(`^\\[node name="${f}" [^\\n]*parent="Sheet/Families"|^\\[node [^\\n]*parent="Sheet/Families/${f}["/]`).test(block));
  return scene.split(/(?=^\[node )/m).filter((block) => !inOff(block)).join("");
}

export async function generate(kitDir, { version } = {}) {
  const brief = await readBrief(kitDir);
  const dir = engineDir(kitDir, brief);
  const v = version ?? currentVersion(dir);
  mkdirSync(join(dir, "parts"), { recursive: true });
  const wrote = [];
  const write = (name, text) => { writeFileSync(join(dir, name), text); wrote.push(name); };
  write("theme.tres", themeText(brief, v));
  write("tokens.gd", tokensText(brief, v));
  for (const f of readdirSync(join(T, "parts"))) { copyFileSync(join(T, "parts", f), join(dir, "parts", f)); wrote.push(`parts/${f}`); }
  for (const f of ["capture.gd", "test_runner.gd"]) if (existsSync(join(T, f))) { copyFileSync(join(T, f), join(dir, f)); wrote.push(f); }
  // A pixel UI (ui_scale: base) draws its font unsmoothed: no antialiasing, no hinting, whole-pixel positions.
  // Godot keeps these in the font's .import file, which exists once the editor or --import has seen the font.
  const fontImport = join(kitDir, String(brief.game_dir ?? ".."), `${String(brief.brand?.font ?? "").replace(/^res:\/\//, "")}.import`);
  if (String(brief.ui_scale) === "base" && existsSync(fontImport)) {
    const before = readFileSync(fontImport, "utf8");
    const after = before.replace(/^antialiasing=\d+$/m, "antialiasing=0").replace(/^hinting=\d+$/m, "hinting=0").replace(/^subpixel_positioning=\d+$/m, "subpixel_positioning=0");
    if (after !== before) { writeFileSync(fontImport, after); wrote.push(fontImport.split("/").pop()); }
  }
  if (!existsSync(join(dir, "kit.gd"))) { copyFileSync(join(T, "kit.gd"), join(dir, "kit.gd")); wrote.push("kit.gd"); }
  const ek = String(brief.engine_kit_dir ?? "ui/kit").replace(/^\/+|\/+$/g, "");
  if (!existsSync(join(dir, "kit.tscn"))) { writeFileSync(join(dir, "kit.tscn"), withFamilies(readFileSync(join(T, "kit.tscn.tmpl"), "utf8"), brief).replaceAll("res://ui/kit/", `res://${ek}/`)); wrote.push("kit.tscn"); }
  return { dir, version: v, wrote };
}
