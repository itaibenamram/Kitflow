#!/usr/bin/env node
// After an edit inside <kit>/src/, or to a style file the kit takes its look from, rebuild that kit. Works for Cursor (afterFileEdit)
// and Claude Code (PostToolUse). Exit 2 sends validation errors back to Claude.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const file = input.file_path || input.tool_input?.file_path || input.tool_input?.path || '';
if (!/\.(html|css|svg|md)$/.test(file)) process.exit(0);

// Only a Kitflow kit folder counts: build.mjs must sit beside src/, validate.mjs,
// storybook.mjs and kit.brief.md, so an unrelated build.mjs next to a src/ never runs.
const isKit = (d) => ['build.mjs', 'validate.mjs', 'storybook.mjs', 'kit.brief.md', 'src'].every((n) => existsSync(join(d, n)));
const above = [];
for (let d = dirname(file); !above.includes(d); d = dirname(d)) above.push(d);
const dir = (/[\\/]src[\\/]/.test(file) && above.find(isKit)) || (file.endsWith('.css') && await kitLookingAt(file));
if (!dir) process.exit(0);

const run = spawnSync(process.execPath, [join(dir, 'build.mjs')], { encoding: 'utf8', timeout: 120000 });
if (run.error?.code === 'ETIMEDOUT') {
  process.stderr.write(`kitflow: the build in ${dir} ran for two minutes and was stopped, so the pages may be out of date. Run node build.mjs there once to see where it stops; don't repeat the edit.\n`);
  process.exit(2);
}
if (run.status !== 0) {
  process.stderr.write(`kitflow: build failed in ${dir}\n${run.stdout}${run.stderr}`);
  process.exit(2);
}
process.exit(0);

// The kit that takes its look from this style file (look: in kit.brief.md): a folder of one the file is in.
async function kitLookingAt(css) {
  const real = (f) => { try { return realpathSync(f); } catch { return f; } };
  for (const d of above) {
    let names = [];
    try { names = readdirSync(d, { withFileTypes: true }).filter((n) => n.isDirectory()); } catch { continue; }
    for (const kit of names.map((n) => join(d, n.name)).filter((k) => isKit(k) && existsSync(join(k, 'look.mjs')))) {
      try { if ((await import(pathToFileURL(join(kit, 'look.mjs')))).lookFiles(kit).some((f) => real(f) === real(css))) return kit; } catch { /* the kit's own build says what is wrong */ }
    }
  }
}
