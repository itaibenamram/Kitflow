// Kitflow-game's three.js adapter. Step 2 of Kitflow three.js v1 (#20) gives it the brief and the repo scan; the kit
// (tokens.css, tokens.ts, kit.html over a three.js canvas), its Playwright capture (#21) and the Node test runner
// and drift audit (#23) follow. Until then each call says what is missing instead of failing later.
export const label = "three.js";

const NOT_YET = "the three.js kit is not built yet: it comes with Kitflow three.js v1 step 3 (issue #21)";

export function kitParts(kitDir, brief) {
  const source = `${String(brief.engine_kit_dir ?? "ui/kit")}/kit.html`;
  return { source, parts: [], errors: [`${source}: ${NOT_YET}`], missing: true };
}

export const kitVersion = () => "1.0";

export function kitSource(brief, frames, esc) {
  return `Screenshots of <span class="mono">${esc(String(brief.engine_kit_dir ?? "ui/kit"))}/kit.html</span>, drawn by three.js in Chromium: base ${esc(brief.base ?? "")}, ${esc(frames)}.`;
}

export function captureFrame() {
  return { ok: false, why: "not built yet", detail: NOT_YET };
}

export function drift() {
  throw new Error("the three.js drift audit comes with Kitflow three.js v1 step 5 (issue #23)");
}

export const runner = {
  label: "three.js",
  // Node tests (node --test, Vitest) come with step 5 (#23); until then no evidence is taken as this engine's.
  matches: () => false,
  command: () => ({ bin: "node", args: [], ambiguous: [] }),
  available: () => false,
};
