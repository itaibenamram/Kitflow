// Where the tests find each plugin's files. One place, so a move of the plugin layout edits one file.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// The web plugin's assets, as kit-build copies them into a project's kit/ folder.
export const webAssets = join(root, "plugins/kitflow/assets");
export const WEB_KIT_FILES = ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs", "screens.mjs", "map.mjs", "story-page.mjs", "pages.mjs", "parts.mjs", "search.mjs", "copies.mjs", "model.mjs", "model-page.mjs", "look.mjs", "kit-tokens.mjs", "read-sql.mjs", "read-drizzle.mjs", "work.mjs", "ask.mjs"];
// The game plugin's assets, and the example game (its kit and its Godot project).
export const gameAssets = join(root, "plugins/kitflow-game/assets");
export const gameExample = join(root, "examples/game-inventory");
// The Godot engine adapter inside the game plugin (engine.mjs, gen.mjs, scan.mjs, drift.mjs, templates/).
export const godotEngine = join(gameAssets, "engines/godot");
// The three.js adapter, and the example three.js game (its kit and its game folder).
export const threeEngine = join(gameAssets, "engines/three");
export const threeExample = join(root, "examples/three-inventory");
