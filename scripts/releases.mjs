// Every content a kit script ever had in a release, by git's own short id: what update.mjs compares a project's
// scripts with, so it can tell an older copy from one somebody changed there. Read from main's history and the files
// as they are now; core/assets/releases.json holds the answer, written by release.mjs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { contentId } from "../core/assets/update.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => { const r = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout; };
// Where the scripts were: assets/ at first, then core/assets/ and the game plugin's own.
const SCRIPT = /^(?:core\/|plugins\/kitflow-game\/)?assets\/(?:engines\/\w+\/)?[\w-]+\.mjs$/;
const CSS = ["core/assets/kit.base.css", "plugins/kitflow-game/assets/game.css"];

// The commits on main that changed Kitflow's version, newest first, with the script ids each one shipped.
export function releases() {
  const commits = git("log", "--first-parent", "--format=%H", "HEAD").trim().split("\n");
  return commits.map((c) => {
    const tree = new Map(git("ls-tree", "-r", c).trim().split("\n").map((l) => { const [info, path] = l.split("\t"); return [path, info.split(" ")[2]]; }));
    const ids = [...tree].filter(([path]) => SCRIPT.test(path)).map(([, id]) => id.slice(0, 10));
    if (CSS.every((f) => tree.has(f))) ids.push(contentId(CSS.map((f) => git("cat-file", "-p", tree.get(f))).join("")));
    return { commit: c, ids, manifest: tree.get("plugins/kitflow/.claude-plugin/plugin.json") ?? tree.get(".claude-plugin/plugin.json") };
  });
}
export function releasedContent() {
  const file = join(root, "core/assets/releases.json");
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const now = [...walk("core/assets"), ...walk("plugins/kitflow-game/assets")].filter((f) => SCRIPT.test(f)).map((f) => contentId(readFileSync(join(root, f), "utf8")));
  const css = contentId(CSS.map((f) => readFileSync(join(root, f), "utf8")).join(""));
  return [...new Set([...(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []), ...releases().flatMap((r) => r.ids), ...now, css])].sort();
}
