// What each answer in the two question banks writes into the brief. The interview is instructions for an agent, so
// nothing else would notice an answer that leads to a crash or a failed build.
// interview-answers.test.mjs fails when a question or an option is added, renamed or removed without this list, and
// builds a kit from every answer in it. Keys are the start of an option's text; values are brief keys, dotted.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./plugin-paths.mjs";

const PC = { platform: "pc", frames: ["1920x1080"], "input.phone": undefined };
const PHONE = { platform: "phone", frames: ["2400x1080"], "input.pc": undefined };
const LATER = { platform: "console-later", frames: ["1920x1080"], "input.phone": undefined };
const NO_FAMILY = { "include.items": "false", "include.inventory": "false" }; // a family the user doesn't pick is off
const NOTE = {}; // the answer goes into a house rule, in words

export const GAME_ANSWERS = {
  "Where does it run?": { "PC and phone": { platform: "pc+phone", frames: ["1920x1080", "2400x1080"] }, "PC only": PC, "Phone only": PHONE, "PC now, console later": LATER },
  "What base size and scale?": {
    "960×540": { base: "960x540", scale: "integer" },
    "640×360": { base: "640x360", scale: "integer" },
    "Keep the repo's size": { base: "800x450", scale: "fractional" },
  },
  "Draw the UI at base size or at screen size?": { "Base size": { ui_scale: "base" }, "Screen size": { ui_scale: "native" } },
  "What base size, and how is the world drawn?": {
    "Pixel: 960×540": { base: "960x540", scale: "integer", render: "pixel", ui_scale: "base" },
    "Pixel: 640×360": { base: "640x360", scale: "integer", render: "pixel", ui_scale: "base" },
    "Smooth": { render: "smooth", ui_scale: "native" },
  },
  "Where is the UI drawn?": { "HTML and CSS over the canvas": { ui_layer: "dom" }, "Inside the 3D scene": { ui_layer: "canvas" }, "Both": { ui_layer: "both" } },
  "How does the hero move on phone?": { "Floating thumb stick": { "input.phone": "floating thumb stick" }, "Fixed thumb stick": { "input.phone": "fixed thumb stick" }, "Tap to move": { "input.phone": "tap to move" } },
  "How are items inspected on phone?": { "Long-press": NOTE, "Tap shows": NOTE },
  "What are panels made of?": {
    "Flat dark panels": { "brand.panel": "flat" },
    "Wood": { "brand.panel": "wood", "brand.panel_art": "assets/ui/panel.png" },
    "Stone": { "brand.panel": "stone", "brand.panel_art": "assets/ui/panel.png" },
    "Another frame": { "brand.panel": "custom", "brand.panel_art": "assets/ui/panel.png" },
  },
  "What does the highlight colour mean?": { "What you can act on now": { accent_means: "what you can act on now" }, "Danger": { accent_means: "danger and low HP" }, "Loot": { accent_means: "loot and rewards" } },
  "Rarity tiers?": { "Five": { tiers: ["common", "uncommon", "rare", "epic", "legendary"] }, "Three": { tiers: ["common", "rare", "epic"] }, "Two": { tiers: ["common", "rare"] } },
  "Motion in the UI?": { "State changes only": { motion: "state" }, "Juicy": { motion: "juicy" }, "None": { motion: "none" } },
  "How much does the HUD hide during a fight?": { "Only HP stays": { hud_density: "only HP stays" }, "Everything stays": { hud_density: "everything stays" }, "Everything hides": { hud_density: "everything hides until a key is held" } },
  "Show where UI code drifts from the kit?": { "Yes": { starting_point: "existing", "include.drift_audit": "true" }, "No": { starting_point: "existing", "include.drift_audit": "false" } },
  // hud, touch and menus have no ready parts: the build must ask for one, and pass once kit-build has made it.
  "Which part families does v1 need?": {
    "Items": { ...NO_FAMILY, "include.items": "true" },
    "Inventory": { ...NO_FAMILY, "include.items": "true", "include.inventory": "true" }, // the bag shows items
    "HUD": { ...NO_FAMILY, "include.hud": "true" },
    "Touch controls": { ...NO_FAMILY, "include.touch": "true" },
    "Menus": { ...NO_FAMILY, "include.menus": "true" },
  },
  "Link stories to issues?": { "Off": { tracker: "off" }, "On, GitHub": { tracker: { kind: "github", repo: "owner/name" } }, "On, GitLab": { tracker: { kind: "gitlab", repo: "group/project", host: "gitlab.example.com" } } },
  "Hold checks to proof?": { "Show": { proof: "show" }, "Require": { proof: "require" }, "Off": { proof: "off" } },
};
// The questions only one engine is asked.
export const ONLY = { "What base size and scale?": "godot", "Draw the UI at base size or at screen size?": "godot", "What base size, and how is the world drawn?": "three", "Where is the UI drawn?": "three" };

export const WEB_ANSWERS = {
  "Where does it run?": { "SaaS web console": { platform: "saas-console", frames: ["1280x800"] }, "Mobile first": { platform: "mobile-first", frames: ["390x844"] }, "Desktop app": { platform: "desktop-app", frames: ["1280x800"] }, "Both web and phone": { platform: "responsive", frames: ["1280x800", "390x844"] } },
  "How should it feel?": { "Quiet and dense": { density: "quiet" }, "Comfortable": { density: "comfortable" }, "Roomy": { density: "roomy" } },
  "What does the accent color mean?": { "\"The action you take": { accent_means: "the action you take" }, "\"Something to do now": { accent_means: "something to do now" }, "\"You\"": { accent_means: "you" } },
  "Loading skeletons in v1?": { "Yes": { "include.skeletons": "true" }, "No": { "include.skeletons": "false" } },
  "Motion in v1?": { "State changes only": { "include.motion": "state" }, "One signature animation": { "include.motion": "brand" }, "None": { "include.motion": "none" } },
  "Link stories to issues?": { "Off": { tracker: "off" }, "On, GitHub": { tracker: { kind: "github", repo: "owner/name" } }, "On, GitLab": { tracker: { kind: "gitlab", repo: "group/project", host: "gitlab.example.com" } } },
  "Hold checks to proof?": { "Show": { proof: "show" }, "Require": { proof: "require" }, "Off": { proof: "off" } },
  "Which kinds of parts?": { "Tables": { "include.tables": "true" }, "Forms": { "include.forms": "true" }, "Charts": { "include.data_viz": "true" }, "Sheets": { "include.overlays": "true" }, "Empty": { "include.empty_error": "true" }, "Right-to-left": { "include.rtl": "true" } },
  "Which wins when the code and its tokens disagree?": { "The tokens": NOTE, "The current UI": NOTE, "Decide per part": NOTE },
  "Show where the code drifts from the kit?": { "Yes": { starting_point: "existing", "include.drift_audit": "true" }, "No": { starting_point: "existing", "include.drift_audit": "false" } },
  "Logo?": { "Use `<found file>`": { "brand.logo": "logo.svg" }, "Propose a simple mark": { "brand.logo": "logo.svg" }, "None yet": { "brand.logo": "none yet" } },
  "Accent color?": { "Existing repo": { "brand.accent": "indigo" }, "Propose one": { "brand.accent": "coral" }, "Your own": { "brand.accent": "teal" } },
};

// The questions of a bank: [{ question, options, keys }] from its tables, one per row.
export function questions(plugin) {
  const bank = readFileSync(join(root, "plugins", plugin, "skills/kit-interview/question-bank.md"), "utf8");
  return bank.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Question")).map((l) => {
    const [question, options, keys] = l.split("|").slice(1, 4).map((c) => c.trim());
    return { question: question.replace(/ \((?:multi-select|only when)[^)]*\)+$/, ""), options: options.split(" · "), keys };
  });
}

// The brief the interview's own template gives, with its blanks filled: what an agent writes from it, not a brief
// we keep in good shape by hand. A blank or a choice this can't fill is an error, so a new key gets a value here.
export function templateBrief(plugin, fill) {
  const skill = readFileSync(join(root, "plugins", plugin, "skills/kit-interview/SKILL.md"), "utf8");
  const lines = skill.match(/```markdown\n---\n([\s\S]*?)\n---\n/)[1].split("\n").filter((l) => /^\w/.test(l));
  const choices = {};
  const out = lines.map((l) => {
    const [, key, raw] = l.match(/^(\w+):\s*(.*)$/);
    const value = raw.replace(/\s+#.*$/, "");
    if (/^[\w+-]+( \| [\w+-]+)+$/.test(value)) choices[key] = value.split(" | ");
    for (const [, k, list] of value.matchAll(/(\w+): ([\w-]+(?: \| [\w-]+)+)/g)) choices[`${key}.${k}`] = list.split(" | ");
    if (fill[key] !== undefined) return `${key}: ${fill[key]}`;
    if (/[<|]|\.\.\./.test(value)) throw new Error(`${plugin} kit-interview's brief shape has ${key}: ${value}; give tests/interview-answers.mjs a sample value for it`);
    return `${key}: ${value}`;
  });
  return { text: out.join("\n"), keys: lines.map((l) => l.match(/^\w+/)[0]), choices, shape: lines };
}

const own = { product: "Sample", one_liner: "A sample for the tests", accent_means: "what you can act on now", building_blocks: "[items, slots]", starting_point: "fresh" };
export const GAME_FILL = (engine) => ({
  ...own, engine, engine_version: engine === "godot" ? '"4.8"' : '"0.187"', ui_layer: "dom", render: "pixel", platform: "pc+phone", ui_scale: "base", orientation: "landscape", motion: "state",
  brand: "{ font: assets/fonts/Silkscreen-Regular.ttf, panel: flat, accent: gold }", hud_density: "only HP stays",
  include: "{ base: true, items: true, inventory: true, hud: false, touch: false, menus: false, drift_audit: false }",
  stories: "{ check_prefix: S, decision_prefix: D-, approver: the game owner }", game_dir: "../game",
});
export const WEB_FILL = {
  ...own, platform: "saas-console", theme: "system", density: "comfortable", brand: "{ logo: none yet, accent: indigo }",
  include: "{ skeletons: true, motion: state, data_viz: true, forms: true, tables: true, overlays: true, empty_error: true, rtl: false, drift_audit: false }",
  stories: "{ check_prefix: S, decision_prefix: D-, status: [not started, partly, done], approver: the product owner }",
};

const write = (v) => (Array.isArray(v) ? `[${v.join(", ")}]` : typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${write(x)}`).join(", ")} }` : String(v));
// A brief's text with an answer in it.
export function answered(text, patch) {
  const lines = Object.fromEntries(text.split("\n").map((l) => [l.match(/^\w+/)[0], l.replace(/^\w+:\s*/, "")]));
  for (const [path, value] of Object.entries(patch)) {
    const [key, sub] = path.split(".");
    if (!sub) { lines[key] = write(value); continue; }
    const has = new RegExp(`([{,] ?)${sub}: [^,}]*?(?=\\s*[,}])`);
    if (value === undefined) lines[key] = lines[key].replace(new RegExp(`${sub}: [^,}]*, |, ${sub}: [^,}]*(?=\\s*[,}])`), "");
    else lines[key] = has.test(lines[key]) ? lines[key].replace(has, `$1${sub}: ${write(value)}`) : lines[key].replace(/\s*\}$/, `, ${sub}: ${write(value)} }`);
  }
  return Object.entries(lines).map(([k, v]) => `${k}: ${v}`).join("\n");
}
