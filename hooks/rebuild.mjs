#!/usr/bin/env node
// After an edit inside <kit>/src/, rebuild that kit. Works for Cursor (afterFileEdit)
// and Claude Code (PostToolUse). Exit 2 sends validation errors back to Claude.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const file = input.file_path || input.tool_input?.file_path || input.tool_input?.path || '';
if (!file.includes(`${sep}src${sep}`) || !/\.(html|css|svg|md)$/.test(file)) process.exit(0);

let dir = dirname(file);
while (dir !== dirname(dir)) {
  if (existsSync(join(dir, 'build.mjs')) && existsSync(join(dir, 'src'))) break;
  dir = dirname(dir);
}
if (!existsSync(join(dir, 'build.mjs'))) process.exit(0);

const run = spawnSync(process.execPath, [join(dir, 'build.mjs')], { encoding: 'utf8' });
if (run.status !== 0) {
  process.stderr.write(`kitflow: build failed in ${dir}\n${run.stdout}${run.stderr}`);
  process.exit(2);
}
process.exit(0);
