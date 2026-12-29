#!/usr/bin/env node
// After an edit inside <kit>/src/, rebuild that kit. Works for Cursor (afterFileEdit)
// and Claude Code (PostToolUse). Exit 2 sends validation errors back to Claude.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const file = input.file_path || input.tool_input?.file_path || input.tool_input?.path || '';
if (!/[\\/]src[\\/]/.test(file) || !/\.(html|css|svg|md)$/.test(file)) process.exit(0);

// Only a Kitflow kit folder counts: build.mjs must sit beside src/, validate.mjs,
// storybook.mjs and kit.brief.md, so an unrelated build.mjs next to a src/ never runs.
const isKit = (d) => ['build.mjs', 'validate.mjs', 'storybook.mjs', 'kit.brief.md', 'src'].every((n) => existsSync(join(d, n)));
let dir = dirname(file);
while (dir !== dirname(dir) && !isKit(dir)) dir = dirname(dir);
if (!isKit(dir)) process.exit(0);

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
