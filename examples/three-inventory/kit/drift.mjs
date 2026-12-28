#!/usr/bin/env node
// Where a game's UI ignores its kit.
//   node kit/drift.mjs           every finding, file:line, then the counts per rule
//   node kit/drift.mjs --json    the same as JSON
// Copied into the kit folder like build.mjs. kit-render.mjs adds its findings to the kit page when the brief has
// include.drift_audit: true. The engine adapter (engines/<engine>/drift.mjs) reads the game's UI files and reports
// each finding; this file names the rules, ranks the findings and prints them.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEngine } from "./engine.mjs";
import { frontmatter, gameDir, refuseUnknownOptions } from "./validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export const RULES = ["raw-colour", "theme-override", "fixed-position", "font", "touch-size"];
const IMPACT = { "raw-colour": "high", "touch-size": "high", "fixed-position": "high", "theme-override": "medium", font: "medium" };

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// The palette entry nearest a colour, so the fix names a theme value rather than "a colour".
export function nearest(hex, palette) {
  if (!hex) return null;
  let best = null;
  for (const [name, v] of Object.entries(palette ?? {})) {
    const p = `#${String(v).replace(/^#/, "").slice(0, 6).toLowerCase()}`;
    const d = rgb(hex).reduce((a, c, i) => a + (c - rgb(p)[i]) ** 2, 0);
    if (!best || d < best.d) best = { name, hex: p, d };
  }
  return best;
}

// The folders the brief names (drift: { ui: [...] }) that aren't there: a typo would otherwise read as "no drift".
export const missingFolders = (dirs) => `the drift audit can't find ${dirs.join(", ")}; correct drift.ui in kit.brief.md`;

export async function audit(kitDir) {
  const brief = frontmatter(join(kitDir, "kit.brief.md")) ?? {};
  const engine = await loadEngine(kitDir, brief);
  const palette = brief.palette ?? {};
  const findings = [];
  const add = (rule, file, line, today, message, fix) => findings.push({ rule, file, line, today: today.trim().slice(0, 80), message: `${file}:${line} ${message}`, fix, impact: IMPACT[rule] });
  const colourFix = (hex) => {
    const n = nearest(hex, palette);
    return n ? `use the theme (palette ${n.name}${n.d === 0 ? "" : `, nearest #${n.hex.slice(1)}`})` : "use the theme";
  };
  const files = engine.drift(kitDir, brief, { add, colourFix, nearest });
  const order = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.impact] - order[b.impact] || a.file.localeCompare(b.file) || a.line - b.line);
  const counts = Object.fromEntries(RULES.map((r) => [r, findings.filter((x) => x.rule === r).length]));
  const named = brief.drift?.ui === undefined || brief.drift.ui === "" ? [] : [brief.drift.ui].flat().map(String);
  const missing = named.filter((d) => !existsSync(join(gameDir(kitDir, brief), d)));
  return { files, findings, counts, missing };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  refuseUnknownOptions(process.argv.slice(2), ["--json"]);
  const r = await audit(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? here);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.missing.length) console.log(`ERROR ${missingFolders(r.missing)}`);
    if (!r.files.length) console.log("ERROR nothing was checked: no UI files found. Name the game's UI folders in kit.brief.md, drift: { ui: [<folders>] }");
    for (const f of r.findings) console.log(`${f.impact.padEnd(6)} ${f.rule.padEnd(14)} ${f.message}`);
    if (r.files.length) console.log(`${r.files.length} UI file(s), ${r.findings.length} finding(s): ${RULES.map((x) => `${x} ${r.counts[x]}`).join(", ")}`);
  }
  // Findings are a report, not a failure; an audit that skipped a named folder or read nothing is.
  if (!r.files.length || r.missing.length) process.exit(1);
}
