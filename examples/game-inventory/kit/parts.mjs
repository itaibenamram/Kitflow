// The parts of a design kit: every captioned figure of the kit page, with its name, its address and its rule.
// Copied from the plugin, don't edit.
import { text } from "./validate.mjs";

const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
const plain = (html) => text(String(html).replace(/<span\b[^>]*\bclass="[^"]*\bnew\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ""));
const FIGURE = /<h2\b([^>]*)>([\s\S]*?)<\/h2>|<h3\b[^>]*>([\s\S]*?)<\/h3>|<figure\b([^>]*)>([\s\S]*?)<\/figure>/gi;
const attr = (attrs, name) => (attrs.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1] ?? "";

// A part's name: data-part on its figure, else the heading right above it, else its id, else the first words of its
// caption. id is the address: the figure's own id, or part-<name>.
export function kitParts(html) {
  const out = [];
  const taken = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  let section = "", heading = "";
  for (const m of html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, (x) => " ".repeat(x.length)).matchAll(FIGURE)) {
    if (m[2] !== undefined) { section = plain(m[2]); heading = ""; continue; }
    if (m[3] !== undefined) { heading = plain(m[3]); continue; }
    const own = attr(m[4], "id"), named = attr(m[4], "data-part");
    const rule = plain((m[5].match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i) || [])[1] ?? "");
    const first = rule.split(/(?<=[.:;])\s|,\s/)[0].replace(/[.:;]$/, "");
    const name = named || heading || own.replace(/^part-/, "").replaceAll("-", " ") || (first.length > 60 ? `${first.slice(0, first.lastIndexOf(" ", 60))}…` : first) || "Part";
    heading = "";
    let id = own;
    if (!id) for (let n = 1; !id || taken.has(id); n++) id = `part-${slug(name)}${n > 1 ? `-${n}` : ""}`;
    taken.add(id);
    out.push({ id, name, section, rule, at: m.index, own: Boolean(own) });
  }
  return out;
}

// Gives every part its address, so the storybook can open the kit at one.
export function withPartIds(html) {
  let page = html;
  for (const p of kitParts(html).filter((x) => !x.own).reverse()) page = `${page.slice(0, p.at)}<figure id="${p.id}"${page.slice(p.at + "<figure".length)}`;
  return page;
}
