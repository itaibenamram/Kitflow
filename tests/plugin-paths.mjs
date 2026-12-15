// Where the tests find each plugin's files. One place, so a move of the plugin layout edits one file.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// The web plugin's assets, as kit-build copies them into a project's kit/ folder.
export const webAssets = join(root, "plugins/kitflow/assets");
export const WEB_KIT_FILES = ["build.mjs", "validate.mjs", "storybook.mjs", "erd.mjs"];
