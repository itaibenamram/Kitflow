// A made-up product for the storybook's bigger cases: the Relay example plus N stories that are only briefs, in
// SECTIONS sections, with a word only one story says. Nothing here comes from a real product.
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KIT_SCRIPTS } from "../scripts/sync-core.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const AREAS = ["Checkout", "Catalog", "Delivery", "Returns", "Payments", "Accounts", "Suppliers", "Stock", "Reports", "Marketing", "Support", "Stores", "Staff", "Settings"];
const THINGS = ["overview", "list", "detail", "import", "export", "approval", "history", "alerts", "filters", "sharing", "limits", "archive", "notes"];
const STATUS = ["shipped", "shipped", "approved", "in development", "draft"];
export const idOf = (area) => area.toLowerCase();

export function relayKit(prepare) {
  const dir = mkdtempSync(join(tmpdir(), "kitflow-made-up-"));
  cpSync(join(root, "examples/relay"), dir, { recursive: true });
  for (const f of KIT_SCRIPTS) cpSync(join(root, "core/assets", f), join(dir, f));
  prepare?.(dir);
  return dir;
}

// Relay as an older kit: no part marked, and the same screens typed out.
export function takeMarksOff(dir) {
  for (const f of ["src", "src/screens"].flatMap((d) => readdirSync(join(dir, d)).filter((n) => n.endsWith(".html")).map((n) => join(dir, d, n)))) {
    writeFileSync(f, readFileSync(f, "utf8")
      .replace(/<kit-part use="roster-row"[\s\S]*?<\/kit-fill><\/kit-part>/g, '<div class="roster-row">Eli</div>')
      .replace(/<kit-part use="btn"(?: is="(\w+)")?>([\s\S]*?)<\/kit-part>/g, (_, is, words) => `<span class="btn${is ? ` ${is}` : ""}">${words}</span>`)
      .replace(/<\/?kit-part\b[^>]*>/g, "")
      .replace(/<\/?kit-slot\b[^>]*>/g, (tag) => (f.endsWith("kit.html") ? "" : tag)));
  }
}

export function build(dir) {
  const r = spawnSync(process.execPath, [join(dir, "build.mjs")], { encoding: "utf8" });
  return { ...r, out: `${r.stdout}${r.stderr}` };
}
export const ask = (dir, ...args) => spawnSync(process.execPath, [join(dir, "ask.mjs"), ...args], { encoding: "utf8" });

// stories: how many briefs to add. sections: 14, or fewer. Relay's own two stories go in the first section, unless place is false.
export function madeUpKit({ stories = 180, sections = 14, place = true } = {}) {
  return relayKit((dir) => {
    const areas = AREAS.slice(0, sections);
    writeFileSync(join(dir, "stories/sections.md"), `# Sections\n\n| Section | Title | What it's for | Icon |\n|---|---|---|---|\n${areas.map((a, i) => `| ${idOf(a)} | ${a} | Everything about ${a.toLowerCase()} | ${["home", "list", "chart", "users"][i % 4]} |`).join("\n")}\n`);
    for (let i = 0; i < stories; i++) {
      const area = areas[i % areas.length], thing = THINGS[Math.floor(i / areas.length) % THINGS.length], n = i + 10;
      const status = i === 1 ? "for approval" : STATUS[i % STATUS.length];
      writeFileSync(join(dir, `stories/${idOf(area)}-${thing}-${n}.brief.md`), `---
flow: ${idOf(area)}-${thing}-${n}
title: Work with the ${area.toLowerCase()} ${thing}
short: ${area} ${thing}
number: ${n}
preset: ux
section: ${idOf(area)}
${i % 3 ? "" : "icon: clock\n"}status: ${status}
version: 1
---
## Story
As a shop manager, I open the ${thing} for ${area.toLowerCase()} and see what changed since yesterday.

## Screens
Starts from: Home › ${area}
1. **Open it.** The ${thing} opens with the newest first. (L${n}.1)
2. **${i === 42 ? "Weigh the parcel." : "Change one."}** ${i === 42 ? "The scale fills in the weight, and a heavy parcel needs two couriers." : "One tap changes it and says who did."} (L${n}.2)
3. **Done.** Back to the list, at the same place. (L${n}.3)

## Open
- Approve this flow, or mark changes on it.
`);
    }
    if (place) for (const f of ["hand-off", "local-api"]) {
      const file = join(dir, `stories/${f}.brief.md`);
      writeFileSync(file, readFileSync(file, "utf8").replace(/^number:/m, `section: ${idOf(areas[0])}\nnumber:`));
    }
  });
}
