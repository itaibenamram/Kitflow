# Story anatomy

A story page is `kit/src/flow-<slug>.html`. `node kit/build.mjs` checks it, builds `kit/flow-<slug>.html`, and writes the markdown twin `kit/stories/<slug>.md`. Never edit the twin by hand.

Worked examples: `../../examples/relay/src/flow-hand-off.html` (ux) and `flow-local-api.html` (blueprint).

## Head

```html
<meta name="kit:type" content="flow">
<meta name="kit:preset" content="ux">          <!-- ux | blueprint | delta -->
<meta name="kit:status" content="for approval"> <!-- draft | for approval | approved | decided -->
<meta name="kit:version" content="1">           <!-- whole number; story-revise bumps it -->
<title>Flow · Export a room to markdown</title>
<style>/*KIT_CSS*/</style>
```

The body starts with `<!--KIT_ICONS-->`, then a `.kit-bar` holding a link back to `kit.html` and the theme `.seg`, then `<div class="page">`.

## Body, in order

| # | Part | Markup | Rule |
|---|---|---|---|
| 1 | Header | `.flow-head` > `h1` + `.chip` "kit v1.0 · flow N" + status `.chip` (warn = for approval, ok = approved) | Title is what the person does, not the feature name |
| 2 | Story | `<p class="story"><b>As a developer,</b> I …</p>` | Starts "As a" or "As an". 2–4 sentences: who, what they do, what they get, the one thing that must not go wrong |
| 3 | Roles | `<ul class="roles"><li><b>Role</b> what they do here</li></ul>` | Only when there are 2+ roles |
| 4 | Modules | see below | blueprint and delta only, placed before the screens |
| 5 | Screens | `<h2 class="sec-hd">Screens</h2><div class="steps">` with 3–9 `<section class="step">` | One moment per step |
| 6 | Needs | `<table class="needs">`, columns Check, What the screen shows, Today | At least 2 rows. Today is a status chip: plain `.chip` = not started, `.chip.warn` = partly, `.chip.ok` = done. Red is never used for status here |
| 7 | Changed | `<section id="changed">` with a `.tbl` (columns: Was, Now, Why) | Required from version 2, and for delta |
| 8 | Decided | `<section id="decided"><ol class="decided"><li><b>D-3</b> …</li></ol></section>` | Answered questions, each with its `D-` number |
| 9 | Open | `<section id="open"><ol class="open-q"><li>…</li></ol></section>` | First item: "Approve this flow, or mark changes on it." (becomes "Approved." once approved) |

## One step

```html
<section class="step">
  <div class="frame window desktop" style="height:520px"> …a screen drawn only with kit classes… </div>
  <div class="cap"><span class="num">2</span><div>
    <h3>Choose what goes in the file</h3>
    <p>The export sheet opens over the room. Side messages between agents are off by default; the file name is filled in as room-name-date.md.</p>
    <div class="checks">
      <span class="check" data-check="L9.2">L9.2 side messages are left out unless you include them · not started</span>
    </div>
  </div></div>
</section>
```

- **Frame per platform:** `desktop-app` uses `.frame.window.desktop`; `saas-console` uses `.frame.desktop`; `mobile-first` uses `.frame.phone`, with the steps in `<div class="steps row">`.
- **Frame size comes from the kit.** Use the frame class unchanged and never set its width. You may set `style="height:…"` on a step's frame to crop a tall screen, as the examples do.
- **Width toggle** (desktop and console frames): in the `.kit-bar`, next to the theme switch, put one button per width in the brief's `frames`, plus Full: `<span class="seg"><button data-width-set="1280">1280</button><button data-width-set="1920">1920</button><button data-width-set="full" aria-pressed="true">Full</button></span>`. Don't set `data-width` in the HTML: the page opens at Full, and the build's script draws the frames at exactly the chosen width; wider than the page scrolls sideways.
- **Every step has at least one `data-check`.** Check IDs are `<prefix><flow number>.<n>`, with the prefix from the brief's `stories.check_prefix`: flow 9 in a kit with prefix `L` uses `L9.1`, `L9.2`, …. Each check is one line a tester can answer yes or no.
- **Steps without a frame:** when a step shows something that isn't a screen (an API call and its response, a proof table), use `<div class="surface pad">` in place of the frame, with the sample in `<pre class="code">`. The proof step, if any, comes last.

## Modules (blueprint and delta)

```html
<div class="ops" id="decisions"><div class="ops-tile"><div class="k">Key format</div><div class="v mono">…</div></div></div>
<section class="module" id="architecture"><h2 class="sec-hd">How it fits</h2><div class="diagram"><svg>…</svg></div></section>
<section class="module" id="data-model"><h2 class="sec-hd">Data model</h2><pre class="model">…</pre><table class="tbl">…</table></section>
<section class="module" id="contract"><h2 class="sec-hd">Data and contract</h2><div class="grid2"><pre class="code">…</pre><pre class="code">…</pre></div></section>
<section class="module" id="edges"><h2 class="sec-hd">Edge cases</h2><table class="tbl">…</table></section>
```

Pick modules from the brief: `data-model` (every flow that stores or reads data has one), `decisions` (key-decision strip), `architecture`, `contract`, `review` (independent review), `edges`, `files` (file layout), `left-out` (the brief's "Left out" list; every preset gets it when that list isn't empty). Each one needs an `h2.sec-hd` and real content. Tables, lists, paragraphs and `pre.code` all reach the markdown twin.

## Registries

- `kit/stories/checks.md`: `| ID | Check | Status | Flow |`. Add one row per new check, status `not started`. A check cited by a page but missing here fails the build.
- `kit/stories/decisions.md`: `| ID | Decision | Date | From |`. Add a row when a question is decided.

Create both files with a `# Checks` or `# Decisions` heading and that table header if they don't exist.

## Data model

The data model is always a diagram, never indented text or a schema in `pre.code`. Write it as things and links in `<pre class="model">`, and the build draws it as an SVG (`.erd`) and puts a Mermaid diagram in the markdown twin. A Data model section with text in it fails the build.

```html
<section class="module" id="data-model">
  <h2 class="sec-hd">Data model</h2>
  <pre class="model">
Household | people and agents | 0,0
*Goal | start → end · one active | 1,0
Goal version | who · why | 2,0
Household -> Goal : has
Goal -> Goal version : versions
  </pre>
  <table class="tbl">…one row per thing: Thing, What it holds, Rule…</table>
</section>
```

- A thing is `Name | one short line | column,row`. Mark the one or two things the screens are built on with `*`. Column and row are optional; without them a thing sits one column right of what links to it.
- A link is `From -> To : how they relate`, in plain words a person would say ("has", "belongs to one").
- Name things in the words the screens use. Put code names (table and column names) in one line under the table, not in the boxes.
- Schemas and migrations belong in the contract section, after the diagram.
