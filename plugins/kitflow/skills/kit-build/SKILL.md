---
name: kit-build
description: Use when kit/kit.brief.md is approved but kit/src/kit.html does not exist yet, when the user asks to add or change parts of an existing Kitflow kit, or when node kit/build.mjs reports errors in kit.html. Not for games (project.godot, a three.js game, or engine: in the brief): those use kitflow-game. A website or app that only shows a three.js scene stays here.
---

# Kit build

## Overview

The kit is **the parts and their rules**, not a set of screens. Stories draw screens later, from these same parts. So the parts live in one shared stylesheet that the build inlines into every page, and each part is shown once, live, with a caption that states its rule.

## Steps

**Only fixing a build error?** Make the smallest edit that fixes it, keep the version, build, report and stop.

**First, the approval.** A `kit/kit.brief.md` that says `status: for approval` hasn't been approved: go back to **kitflow:kit-interview** step 3 and build nothing. One with no `status` counts as approved only when the kit is already built (it is from before this rule); otherwise go back and ask too.

1. **Copy the plugin assets** into `kit_dir` (default `kit/`). The plugin root is two folders above this skill.
   ```bash
   P=<plugin root>; mkdir -p kit/src kit/stories
   cp "$P/assets/kit.base.css" kit/kit.css && cp "$P/assets/icons.base.svg" kit/icons.svg
   cp "$P/assets/build.mjs" "$P/assets/validate.mjs" "$P/assets/storybook.mjs" "$P/assets/erd.mjs" "$P/assets/screens.mjs" "$P/assets/map.mjs" "$P/assets/story-page.mjs" "$P/assets/pages.mjs" "$P/assets/parts.mjs" "$P/assets/search.mjs" "$P/assets/model.mjs" "$P/assets/model-page.mjs" "$P/assets/look.mjs" "$P/assets/kit-tokens.mjs" "$P/assets/read-sql.mjs" "$P/assets/read-drizzle.mjs" "$P/assets/work.mjs" "$P/assets/ask.mjs" kit/
   ```
   In update mode, keep `kit.css` and `icons.svg`, and copy only the `.mjs` files again: nobody edits them, and `build.mjs` needs all of them. The storybook's shell brings its own styles, so an older `kit.css` needs no change.
2. **Set the tokens** in the `:root` block of `kit/kit.css` from the brief. Always set the brand tokens (`--acc`, `--acc-ink`, `--accb`, `--brand`, `--font`); with no gradient in the brief, `--brand: var(--acc)`; change neutrals, status colors, type sizes, radii and heights when the design idea calls for it. Every token change stays inside `:root`.
   - `--sel` colors selection and focus (switches, selected tabs, the tab bar, focus rings). It defaults to the accent. When `accent_means` is narrower than "your selection", set `--sel: var(--ink)` and `--selb: var(--sunk)`, keep `.btn.primary` for the action the accent means, and use `.btn.strong` (ink) for other main buttons.
   - One main button per screen. An action repeated on every row of a list (water, retry, open) is an `.ib` or a plain `.btn`, never `.btn.primary` or `.btn.strong`.
   - Keep the base names (`--panel`, `--line`, `--mute` …): Kitflow's own blocks are drawn with them. A product with its own names sets both, `--panel: var(--surface);`. The build lists any that are missing.
   - Every color is `light-dark(<light>, <dark>)`, so one set of tokens covers both themes.
   - **An app that has a look already:** don't copy its values, link them. Write its style file in `kit.brief.md`, `look: src/styles/tokens.css` (a list when several set them, in the order the app loads them). `node kit/ask.mjs look` then prints a line to paste for each value both have, and the app's values it can't place. Link by meaning, whatever the app calls it: `--acc: app(--primary);`, or `hsl(app(--primary))` when the app keeps bare numbers. What the app has no value for stays the kit's own. Where both have one and they differ, the owner says which is right; before the kit is approved, the app is. Only what the app's own CSS sets can be linked: copy the values of a theme set in Sass, in JavaScript or by a component library.
   - `responsive`: the desktop sizes go in `--h-control`; inside a phone frame every control takes `--h-phone` (44px). Don't lower it.
   - `mobile-first`: `--fs` at least 16px, `--h-control`, `--h-phone` and `--tap` at least 44px, `--switch-h` 28px. The base controls read these tokens, so don't resize base classes. If a base class still doesn't fit, override it under Product components with a one-line reason.
   - A contrast fix after the brief is approved (a slightly darker or lighter shade of the same color) needs no new approval. Record it as a `D-n` in `stories/decisions.md` and name it in the hand-over. Any other change to an approved value goes back to the user.
3. **Add the product's parts** under `/* ===== Product components ===== */`: one block per `building_blocks` noun, using tokens only. Add any icons you need as `<symbol id="i-…">` in `kit/icons.svg`.
4. **Write `kit/src/kit.html`** using [kit-anatomy.md](kit-anatomy.md): the page skeleton, sections in its order, and only the sections the brief's `include` turns on.
   - Each part is a `<figure>`: a live demo built from kit classes with real product content, then a `<figcaption>` that states the **rule**. Name it with `data-part` and an `<h3>` (kit-anatomy.md, Name each part). Mark the ones every screen repeats, such as buttons, rows and toasts, so stories place them by name (Mark a part).
   - The `frames` section shows the frame once, with one real screen inside, so stories can copy it. That is the only full screen in the kit page.
   - Then draw that same screen as the first base screen, `kit/src/screens/<name>.v1.html` (story-build's story-anatomy.md, Full screens). With an existing app, add one for each main screen as it is today: every story starts from them. If the kit's app layout isn't `.side` and `.tabbar`, name its classes in the brief: `app_layout: { desktop: rail, phone: bottom-nav }`.
5. **Start the rulebook** if the kit has none (the build notes `no STYLE.md yet`). Copy `../../references/style-template.md` to `kit/STYLE.md` and turn each house rule from the brief into one numbered rule under the group it fits (Words, Layout, Look, Phone and feedback), citing `*(kit interview, <date>)*`. Empty groups stay as headings. The brief keeps its house rules as the interview's record; from now on the owner's UI comments become rules in `STYLE.md`, not in the brief. `style: <path>` in the brief points elsewhere, relative to the kit folder (`style: ../STYLE.md` for a file at the repo root).
   **The data model,** when the project already stores data (migrations, a schema file, typed documents, a save file): say where the schema is. SQL files or Drizzle take one line in `kit.brief.md`, `schema: { sql: <folder> }` or `schema: { drizzle: <config> }`; anything else takes a small script, `kit/schema.mjs`. Both are in `../../references/schema-reader.md`. Build, and propose plain names and areas in `kit/src/model/<area>.md`. The owner checks those names once, with the kit. Nothing stored yet? Leave it out; the first story that plans a table starts it.
6. **Build:** run `node kit/build.mjs`. Fix every error, and rerun until it prints `valid`. **Can't reach `valid`?** When Node is missing, an error can't be fixed without changing what the user approved, or the same error is still there after three tries, stop: keep the files, tell the user the error and what it needs, and don't call the work finished.
7. **If `include.drift_audit` is true**, use **kitflow:kit-drift-audit** now, so the review sees the finished kit.
8. **Review:** send a fresh reviewer the prompt in `../../agents/kit-reviewer.md` with the kit folder, once (how to start one, and what to do when you can't: `../../references/`). Fix each `[must]`, then rebuild.
9. **Hand over** only when `node kit/build.mjs` prints `valid` after the last fix; name any `[must]` that is still open, and say so when nobody saw the kit drawn. Give the user the kit inside the storybook, `kit/index.html#kit` (every page in one place, opens offline), never `kit/kit.html`, list the sections in one line, add the drift counts and top three fixes if the audit ran, and say what comes next: `/story <what a user does>`.

**Update mode** (the kit already exists): change `kit.css` and `src/kit.html` in place. A value that says `app(…)` is changed in the app's style file, never in `kit.css`. Raise `kit:version` (1.0 → 1.1 for added parts; 2.0 when an existing rule changes) and start each new figure's caption with `<span class="new">new</span>`. Before you change a part, `node kit/ask.mjs part <name>` says which stories take the change and which keep the part they have; after, `node kit/ask.mjs attention` says what is unused, unexplained, alike or unnamed. Then do steps 1 (scripts only), 5 (only if there is no `STYLE.md` yet), 6, 8 and 9.

## Quick reference

| Brief | Kit |
|---|---|
| `platform: mobile-first` | `.frame.phone`, 44px targets, steps side by side in stories |
| `include.skeletons: false` | no `.sk` anywhere |
| `include.motion: state` | hover, focus and in-place updates only, described in the controls' captions; no `motion` section (that is for `brand`) |
| `theme: system` | one token set with `light-dark()`; the build adds the theme switch |
| `theme: light` or `dark` | the same value on both sides of every `light-dark()`, and no theme `.seg` on the kit page: the look stays the same whatever the reader's system or the storybook's switch says |

## Common mistakes

- **One big hand-written file with its own CSS.** Stories can't share it, and copies drift. Use `kit.css` + `src/` + `build.mjs`.
- **Captions that describe** ("Home screen. Shows who's home…"). State what a screen must or must not do, with the key phrase bold.
- **A separate "rules" section** away from the parts. Each rule lives in the caption of the part it governs. Rules about whole screens (words, layout, what goes where) live in `STYLE.md`.
- **Full example screens in the kit page.** The app's screens go in `src/screens/`, where stories start from them. The kit page shows parts, plus one frame.
- **Dark mode as duplicate screens**, or a `prefers-color-scheme` override block. Use `light-dark()` tokens.
- **Adding `<script>`, web fonts or "copy HTML" toggles.** The build adds the only script the kit needs, and the font files of a font linked to the app.
