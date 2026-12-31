# Kit anatomy

## Folder

```
kit/
  kit.brief.md        approved brief (from kit-interview)
  kit.css             base kit + "Product components" (you edit this)
  icons.svg           <symbol id="i-…"> sprite (you may add symbols)
  logo.svg            optional: the mark only (no wordmark), replaces <!--KIT_LOGO-->; wrap it as <span class="logo"><!--KIT_LOGO--></span>
  build.mjs           copied from the plugin, don't edit
  validate.mjs        copied from the plugin, don't edit
  adapters.mjs        copied from the plugin, don't edit
  storybook.mjs       copied from the plugin, don't edit
  erd.mjs             copied from the plugin, don't edit (draws data model diagrams)
  screens.mjs         copied from the plugin, don't edit (puts full screens together)
  map.mjs             copied from the plugin, don't edit (links between stories, map/map.md)
  story-page.mjs      copied from the plugin, don't edit (the order of a story page, its strip, its status words)
  pages.mjs           copied from the plugin, don't edit (reads the pages and briefs, for the build and ask.mjs)
  parts.mjs           copied from the plugin, don't edit (the kit's parts by name)
  search.mjs          copied from the plugin, don't edit (the storybook's search)
  model.mjs           copied from the plugin, don't edit (the data model: tables, links, which story made what)
  read-sql.mjs        copied from the plugin, don't edit (reads the schema from SQL files)
  read-drizzle.mjs    copied from the plugin, don't edit (reads it through the project's own Drizzle)
  model-page.mjs      copied from the plugin, don't edit (draws the data model)
  look.mjs            copied from the plugin, don't edit (takes colors, fonts and sizes from the app's style file)
  kit-tokens.mjs      copied from the plugin, don't edit (stand-ins for base names kit.css lacks)
  fonts/              the app's font files, copied by the build when a font is linked
  decisions.mjs       copied from the plugin, don't edit (decisions: who follows each, what replaced it, a number used for two)
  work.mjs            copied from the plugin, don't edit (what is left to do, for ask.mjs)
  project.mjs         only when the project needs its own markup filled in its own checks, or its own way to run tests, start the app and sign in (assets/adapters.mjs, header)
  schema.mjs          only when the schema: line in kit.brief.md can't read the project: its own script (references/schema-reader.md)
  src/model/<area>.md plain names of tables, one file an area, and the tables stories plan
  ask.mjs             copied from the plugin, don't edit (answers from a terminal: node kit/ask.mjs help)
  parts.md            the kit in short, for agents to read before drawing (generated)
  src/kit.html        the kit page source (you write this)
  src/flow-*.html     stories (story-build writes these)
  stories/            briefs, checks.md, decisions.md, markdown twins
  kit.html, flow-*.html   built output, never edit
  index.html          built storybook: every story, checks and decisions, never edit
```

## Page skeleton (`src/kit.html`)

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="kit:type" content="kit">
<meta name="kit:version" content="1.0">
<title>Relay design kit · v1.0</title>
<style>/*KIT_CSS*/</style>
</head>
<body>
<!--KIT_ICONS-->
<div class="kit-bar">
  <b>Relay design kit</b><span class="chip line">v1.0 · desktop app</span>
  <nav><a href="#foundations">Foundations</a> …one link per section…</nav>
  <span class="grow"></span>
  <span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span>
</div>
<div class="page">
  <h1>Relay design kit · v1.0</h1>
  <div class="brand-bar"></div>   <!-- only when the brief has a brand gradient -->
  <p class="lede"><!-- the Design idea from the brief --></p>
  <h2 id="foundations">Foundations</h2>
  <div class="spec">
    <figure class="surface pad">
      <!-- a live demo built from kit classes -->
      <figcaption>…a rule…</figcaption>
    </figure>
  </div>
  <h2 id="controls">Controls</h2>
  <div class="spec">
    <figure class="surface pad" data-part="switch">
      <h3>Switch</h3>
      <!-- a live demo that draws class="switch" -->
      <figcaption>…a rule…</figcaption>
    </figure>
  </div>
</div>
</body>
</html>
```

`build.mjs` adds the theme switch script. Never add `<script>`, `<link>` or web fonts yourself: a font linked to the app (`--font: app(--font-sans);`) brings its files, into `kit/fonts/`.

## Sections

Add sections in this order. Leave out a section when its condition is false.

| id | Section | When | Must show |
|---|---|---|---|
| `foundations` | Foundations | always | logo or wordmark, color swatches with each color's one job, type scale, icons, radius and spacing |
| `controls` | Controls | always | buttons (every variant, plus disabled), icon buttons, inputs with label, help and error, switch, tabs or segmented control |
| one per noun | each `building_blocks` noun | always | the noun in every state the product has, with real names and numbers. A noun that is itself a chart or a table goes in that section instead |
| `forms` | Forms | `include.forms` | one real form from the product, with validation |
| `tables` | Tables | `include.tables` | header, numeric column aligned right, selected row, totals or empty row |
| `charts` | Charts | `include.data_viz` | the main chart in inline SVG, with a legend that uses status colors only for status |
| `overlays` | Overlays and feedback | `include.overlays` | sheet or dialog, menu, toast |
| `states` | Empty, error, loading | `include.empty_error` or `include.skeletons` | one empty, one error, and skeletons (`.sk`) shaped like the real rows |
| `rtl` | Right to left | `include.rtl` | one real form and one list row inside `dir="rtl"`, with the rule for what mirrors (layout, arrows) and what doesn't (numbers, logos) |
| `motion` | Motion | `include.motion: brand` | each allowed animation, its length, and what triggers it. In the kit, loop it with a pause so a still page shows it; under `prefers-reduced-motion` show the end state |
| `frames` | Frames | always | the story frame for the platform (below) with one real screen, at page width. The kit draws it at page width and 640px tall (desktop) or 390×844 (phone); the caption lists the target sizes in `frames`, and stories show exact widths with the width toggle |
| `drift` | Drift | `include.drift_audit` | written by **kitflow:kit-drift-audit** |

Use `<figure class="full">` for anything wide (tables, a whole window).

## Name each part

Outside Foundations, every figure is a part with a name:

- `data-part="toast"` is the one class that is the part, on something the figure draws. Every step that draws that class uses the part, so pick the part's own class, never one it shares (`card`, `row`). One figure per class, and it never changes: stories and links count on it.
- `<h3>Toast</h3>`, first in the figure, is the name people read and search.
- `data-apart="menu: opens over the page, a menu under its button"`, only when the build finds the part looks like another and both should stay: the other part's class, then the reason.

The kit page then says under each part how many stories use it, and lists at the top what needs attention: a part no story uses, a class stories draw that the kit doesn't explain, two parts that look alike, a part with no name. None of these fails the build.

## Link a part to its component

`data-code="src/ui/toast.tsx#Toast"` on the figure names the component that draws the part in the app, so the next story reuses it:

- The path starts at the project's root, the folder the kit is in. `../../packages/ui/toast.tsx#Toast` reaches a shared folder in the same repository.
- After `#` comes a name that is in that file: a component, or a class in a style file (`styles/buttons.css#btn`). A file that is one component needs none (`src/ui/Toast.vue`).
- Several components: a comma between them. One from an installed package: `package:@acme/ui#Button`, which nothing checks.
- Link only what you opened and know draws the part. A foundation (a color, an icon) needs a link only when the app has a component for it.

Every build looks for the file and the name. A component that moved gives a warning, never an error: find it and correct the link. A link under a folder that isn't beside the kit isn't checked, so a kit copied without its app stays quiet.

## Mark a part, so stories can place it

A marked part is placed by name, and no story types its markup again. The first kit marks what every screen repeats (buttons, rows, toasts); mark any other part when a second screen or story needs it. In its figure, put `<kit-part>` around one plain example and a `<kit-slot>` where a story's words go:

```html
<figure data-part="toast"><h3>Toast</h3>
  <kit-part name="toast"><span class="toast"><svg class="i"><use href="#i-check"/></svg><kit-slot name="words">Link copied</kit-slot><span class="act"><kit-slot name="action" optional>Undo</kit-slot></span></span></kit-part>
  <figcaption>…</figcaption></figure>
```

- `name` is the figure's `data-part`, and the class of the one element inside.
- What a slot holds is the sample the kit page shows. The first slot takes what a story writes inside the tag, so make it the main words: a toast's sentence, a sheet's title.
- `optional` goes on a slot alone in its own element; a story that leaves it out loses that element.
- `looks="primary ghost"` names the classes that make its variants. Show each on the page by placing the part: `<kit-part use="btn" is="primary">Save</kit-part>`.
- Give every fact the part shows a place, so no story drops one. What a hidden or hover state adds is an optional place.
- A slot can hold markup. A list of rows is one slot, and each row can be a part of its own.
- **Then move the stories that wait for approval.** The build names each one that still draws the part by hand; place it there in the same change. That is part of marking, and marking alone changes no look, so the kit keeps its version. Approved stories stay as they are.

Changing a marked part's markup changes every story for approval, and no approved one. Colors and sizes in `kit.css` change everywhere.

## Frames by platform

| platform | Frame markup | Story steps |
|---|---|---|
| `desktop-app` | `.frame.window.desktop` > `.titlebar` (`.lights`) + `.app` | stacked |
| `saas-console` | `.frame.desktop` > `.app` (`.side` + `.main` > `.top` + `.body`) | stacked, width toggle |
| `mobile-first` | `.frame.phone` > `.phone-body` + `.tabbar` | `.steps.row` (side by side) |
| `responsive` | both `.frame.desktop` and `.frame.phone` | one of each per step |

## Captions are rules

A caption tells the next person what a screen **must or must not do**. Write one or two plain sentences, with the key phrase in `<b>`.

| ✅ Rule | ❌ Description |
|---|---|
| Only three word buttons exist. **One primary per screen**; the rest are plain or ghost. | Button variants: primary, secondary, ghost. |
| **Money is right-aligned in tabular numbers**, so columns add up by eye. | The invoices table. |
| A row turns amber **only when it is late**. Late is never red; red is for failures. | Row states. |

## Tokens

Every token lives in the `:root` block of `kit.css`. Brand tokens: `--acc`, `--acc-ink`, `--accb`, `--brand`, `--font`. Selection and focus: `--sel`, `--selb` (default: the accent). Size: `--fs`, `--r`, `--h-control`, `--h-phone` (controls inside a phone frame), `--h-icon`. The phone frame's inner screen is 390×844. Every color is `light-dark(<light>, <dark>)`, or `app(--name)` for the app's own value, in both themes (`look:` in `kit.brief.md` names its style file). Product components go below `/* ===== Product components ===== */` and use only tokens. A raw color in a page fails the build.
