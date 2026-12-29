// The Relay example copied into any folder, as a kit of its own: its values typed in kit.css, as a kit has them before
// it is linked to an app's style file. The example itself is linked (app/look.css), and tests/look.test.mjs covers that.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const relay = join(dirname(fileURLToPath(import.meta.url)), "../examples/relay");
export function relayCss() {
  const values = new Map([...readFileSync(join(relay, "app/look.css"), "utf8").matchAll(/^\s*(--[\w-]+): (.*);$/gm)].map((m) => [m[1], m[2]]));
  return readFileSync(join(relay, "kit.css"), "utf8").replace(/app\((--[\w-]+)\)/g, (_, n) => values.get(n));
}
export function copyRelay(dir) {
  cpSync(relay, dir, { recursive: true });
  rmSync(join(dir, "app"), { recursive: true });
  writeFileSync(join(dir, "kit.css"), relayCss());
  const brief = join(dir, "kit.brief.md");
  writeFileSync(brief, readFileSync(brief, "utf8").replace(/^look:.*\n/m, ""));
}
