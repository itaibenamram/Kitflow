# Story anatomy

A story page is `kit/src/flow-<slug>.html`. `node kit/build.mjs` checks it, builds `kit/flow-<slug>.html`, and writes the markdown twin `kit/stories/<slug>.md`. Never edit the twin by hand.

Worked examples: `../../examples/relay/src/flow-hand-off.html` (ux) and `../../examples/relay/src/flow-local-api.html` (blueprint).

## Standalone screens

Put a single-screen mockup in `kit/src/screen-<slug>.html` with `<meta name="kit:type" content="screen">`, a title, the kit CSS and icons markers, and one frame. The build writes `kit/screen-<slug>.html` and lists it under **Screens** in the storybook. A screen follows the page rules for self-contained assets, token colors, and captions on any `<figure>`. The story brief, steps, checks, and markdown twin apply to flows.

## Head

```html
<meta name="kit:type" content="flow">
<meta name="kit:preset" content="ux">          <!-- ux | blueprint | delta -->
<meta name="kit:epic" content="32">             <!-- tracker on: the epic's issue number -->
<meta name="kit:issues" content="35, 36">       <!-- tracker on: the issues this flow covers -->
<title>Flow · Export a room to markdown</title>
<style>/*KIT_CSS*/</style>
```

The status and version are the brief's (`status:` and `version:`); the build writes them into the page. An older page that still names them must match its brief.

With the tracker on (`tracker:` in `kit.brief.md`), `kit:epic` and `kit:issues` are required and must match the brief's `epic` and `issues`. Write numbers only, never links: the build links them in the page's header, through the tracker, and the markdown twin gets an "Epic · Issues" line. With the tracker off, both are optional and show as plain numbers.

The body starts with `<!--KIT_ICONS-->`, then a `.kit-bar` holding a link back to `kit.html` and the theme `.seg`, then `<div class="page">`.

## Body

Write the parts below in this order. The build then arranges every page the same way for its reader:

1. the name, one line of facts (status, proof, epic, issues, PRs, past versions) and the story's connections;
2. the story sentence;
3. a strip with every step's screen, small, with its title and checks;
4. **For you**: the approval, while the story waits for one, and the open questions. Not drawn when nothing waits;
5. every step in full, under a bar with the step numbers;
6. what changed, what was decided, what is left out;
7. **For builders**: roles, key decisions, modules and needs, each a closed row. In a kit whose parts are linked to code, the build adds the first row, **Kit parts in the code**; don't write it. A part it doesn't know goes here too, under its own `h2`, so give each part one.

So a step's `h3` is also its name in the strip: keep it short, and say what the person does.

| # | Part | Markup | Rule |
|---|---|---|---|
| 1 | Header | `.flow-head` > `h1` + `.chip` "kit v1.0 · flow N". No status | Title is what the person does, not the feature name |
| 2 | Story | `<p class="story"><b>As a developer,</b> I …</p>` | Starts "As a" or "As an". 2–4 sentences: who, what they do, what they get, the one thing that must not go wrong |
| 3 | Roles | `<ul class="roles"><li><b>Role</b> what they do here</li></ul>` | Only when there are 2+ roles |
| 4 | Modules | see below | blueprint and delta only, placed before the screens |
| 5 | Screens | `<h2 class="sec-hd">Screens</h2><div class="steps">` with 3–9 `<section class="step">` | One moment per step |
| 6 | Needs | `<table class="needs">`, columns Check, What the screen shows, Today | At least 2 rows. Put the check IDs in the first cell and `<span class="chip">not started</span>` under Today: the build keeps it true from `checks.md` |
| 7 | Changed | `<section id="changed">` with a `.tbl` (columns: Was, Now, Why) | Required from version 2, and for delta |
| 8 | Decided | `<section id="decided"><ol class="decided"><li><b>D-3</b> …</li></ol></section>` | Answered questions, each with its `D-` number |
| 9 | Open | `<section id="open"><ol class="open-q"><li>…</li></ol></section>` | First item: "Approve this flow, or mark changes on it." (becomes "Approved." once approved) |

## One step

```html
<section class="step" data-from="Room › Export">   <!-- step 1 only: where the person starts -->
  <kit-screen use="room@1">
    <kit-fill slot="over"> …only what this step changes, drawn with kit classes… </kit-fill>
  </kit-screen>
  <div class="cap"><span class="num">2</span><div>
    <h3>Choose what goes in the file</h3>
    <p>The export sheet opens over the room. Side messages between agents are off by default; the file name is filled in as room-name-date.md.</p>
    <div class="checks">
      <span class="check" data-check="L9.2">L9.2 side messages are left out unless you include them</span>
    </div>
  </div></div>
</section>
```

- **Where it starts.** Step 1 carries `data-from="<screen> › <control>"`: the screen the person is on and what they press to get here. The build fails without it, and the markdown twin opens the screens with "Starts from: …". Every screen below a tab also shows where Back goes ("‹ Settings") in the frame itself.
- **Frame per platform:** `desktop-app` uses `.frame.window.desktop`; `saas-console` uses `.frame.desktop`; `mobile-first` uses `.frame.phone`, with the steps in `<div class="steps row">`; `responsive` uses `.frame.desktop` and `.frame.phone` in every step that shows a screen, unless `data-only` gives the reason for one (see Reasons).
- **Frame size comes from the kit.** Use the frame class unchanged and never set its width. A frame shows the screen's full height: `height-desktop="900"` or `height-phone="1100"` on `<kit-screen>` makes room for a long dialog or list (`shots.mjs` names each frame that cuts its content off), and a number smaller than the base is refused as a crop.
- **Width toggle** (desktop and console frames): in the `.kit-bar`, next to the theme switch, put one button per width in the brief's `frames`, plus Full: `<span class="seg"><button data-width-set="1280">1280</button><button data-width-set="1920">1920</button><button data-width-set="full" aria-pressed="true">Full</button></span>`. Don't set `data-width` in the HTML: the page opens at Full, and the build's script draws the frames at exactly the chosen width; wider than the page scrolls sideways.
- **Every step has at least one `data-check`.** Check IDs are `<prefix><flow number>.<n>`, with the prefix from the brief's `stories.check_prefix`: flow 9 in a kit with prefix `L` uses `L9.1`, `L9.2`, …. Each check is one line a tester can answer yes or no, with no status after it: the build adds that.
- **Steps without a frame:** when a step shows something that isn't a screen (an API call and its response, a proof table), say so on the step, `data-no-screen="the API call an agent makes"`, and use `<div class="surface pad">` in place of the frame, with the sample in `<pre class="code">`. The proof step, if any, comes last.

## Playing the story

**Play** lets the owner press through the drawn screens. Four attributes on a step say how:

| Attribute | Means |
|---|---|
| `data-go="Company shares: 2; Cancel: back"` | the control with these words opens that step; `back` returns. The words are the control's text, or an icon's `title`. Once per step, for every device and arrangement |
| `data-then="4: the planner answers"` | what happens without a press, and the step it brings |
| `data-answers="How much can we sell today?"` | the question the main screen answers at first sight |
| `data-apart="the empty state, before the first room"` | no press leads here, and why |

The build fails on words the screen doesn't have, and on a screen nothing leads to. The path is written to `kit/stories/<slug>.md` as `press "…" > see "…"`.

**Notes from Play.** Where the owner opens the storybook decides how their notes reach you:

- **On the machine you work on:** `node kit/talk.mjs <slug>` waits, prints what they send, and ends. Change the story, build, then `--say "…"`: Play shows your answer, draws the new screens, and the wait starts again.
- **As a claude.ai artifact you made:** declare `{comments: {}, db: {}}` on it once. Send then reaches you as a comment that says where to answer.
- **Anywhere else** (a file, a preview site): Play copies one text for them to paste to you.

## Full screens

Every step shows the whole screen a person would see, unless it gives one of the reasons at the end of this section. The app's screens live once each in `kit/src/screens/<name>.v<N>.html`, and a step says what is different. The build puts them together, so the built page is plain HTML and opens offline.

A base screen (worked example: `../../examples/relay/src/screens/room.v1.html`):

```html
<title>Room</title>
<template data-frame="desktop">
  <div class="frame window desktop" style="height:520px">
    …the whole app, with real content…
    <div data-region="messages"><kit-slot name="messages"> …what shows when a step changes nothing here… </kit-slot></div>
    <kit-slot name="over"></kit-slot>   <!-- dialogs, drawers, toasts -->
  </div>
</template>
<template data-frame="phone"> <div class="frame phone"> … </div> </template>
```

| In a step | Does |
|---|---|
| `<kit-screen use="room@1"></kit-screen>` | the screen as it is, on every device it has |
| `<kit-fill slot="over">…</kit-fill>` | replaces that slot, on every device that has it |
| `<kit-fill slot="list" add="after">…</kit-fill>` | keeps what the slot shows and adds this after it (`add="before"`: ahead of it) |
| `<kit-fill slot="over" frame="phone">…</kit-fill>` | on the phone only |
| `<kit-screen use="room@1" frame="phone">` | the phone frame only (a wrapper of your own around each frame, for example) |
| `<kit-screen use="room@1" arrangement="What waits for me first">` | one of the ways this step's screen is drawn; the owner keeps one before approving |
| `<kit-screen like="What waits for me first" arrangement="By date">` | that arrangement again; only the fills written here differ |
| `<kit-screen … arrangement="By date" sent-back="…" picture="….jpg">` | an arrangement the picture reviewer turned down, as `shots.mjs --sent-back` leaves it: folded away in Play. Delete it, and its picture in `kit/src/sent-back/`, with the others |
| `<kit-piece name="card">…</kit-piece>` | draws it here, and names it |
| `<kit-piece use="card"></kit-piece>` | draws it again, in any step or device of this story. A piece may hold `<kit-slot>`s, filled the same way |

- **A slot is a place, not a wrapper.** It leaves no element behind, so it can hold table rows or sit between flex items. Put one wherever stories differ: the open dialog, the list, the selected nav item.
- **Name the parts.** `data-region="…"` goes on each part the app's screen has (header, list, "done today", footer), the same names on every device. The build compares the devices and warns about a part one of them lacks; when the app really leaves it out there, say so on the template: `<template data-frame="phone" data-without="members: the phone opens them from the header">`. The names never reach the built page.
- **Pieces work here too.** Write a list once with `<kit-piece name="…">` in the desktop frame and place it in the phone frame with `<kit-piece use="…">`; a slot inside it is filled by the step on both.
- **The version is part of the name.** Never change how a version looks once an approved story uses it: write the next one. One edit is fine in place: a new `<kit-slot>`, empty or around what is already there, since the screen still looks the same. Don't copy a screen to a new version only to get a slot. The build keeps `src/screens/approved.json` to hold you to it (commit it, don't edit it), and tells a story still for approval when a newer version exists.
- **The whole app, not a part.** A base screen's frame holds the kit's app layout: `.side` on desktop, `.tabbar` on a phone, or what `app_layout: { desktop: …, phone: … }` in `kit.brief.md` names. A screen outside the app (sign-in) says so: `<template data-frame="phone" data-bare="sign-in, before the app">`.

**Reasons.** Three attributes let a step break the rule, and each one is printed in the caption for the owner to judge. Write why, not "n/a":

| Attribute | On | When |
|---|---|---|
| `data-no-screen="…"` | the step | nothing on screen: an API call, a proof table |
| `data-bare="…"` | a hand-drawn `.frame` | not one of the app's screens: the phone's lock screen, an email |
| `data-only="phone: …"` | the step | the kit has phone and desktop frames and this step shows one |

A story approved before this rule is counted in one line and its next version must pass.

## Kit parts by name

A part the kit has marked is placed by one line, and the build draws the kit's own markup with your words. `node kit/ask.mjs part <name>` prints that line.

| In a step, a base screen, a piece or another part | Does |
|---|---|
| `<kit-part use="toast">Link copied</kit-part>` | the toast; what is inside the tag goes in its first place |
| `<kit-part use="toast" action="Undo">…</kit-part>` | fills the place `action` with short words |
| `<kit-part use="row">Eli<kit-fill slot="end">…</kit-fill></kit-part>` | fills a place with markup, or with another part |
| `<kit-part use="btn" is="primary">Save</kit-part>` | one of the part's looks |

- **Every needed place gets your words.** An empty one fails the build, so the kit's samples never show up in a story. An optional one you leave out isn't drawn.
- **Position belongs to what is around it.** A part takes no `style` or `class`: put it in a `.row` or `.col`, or a box of your own.
- **By hand only with a reason.** A marked part copied by hand in a story for approval fails the build. When the copy is right (the old one next to the new one), say why on the step: `data-by-hand="toast: the old one, to compare"`. The caption prints it. The same attribute (on a base screen's `<template>` too) answers the build when it finds markup typed again (`copy: …`) or a fill that drops what its slot showed (`<slot>: …`): the owner reads the reason, so give one only when the copy or the loss is meant.
- An approved story keeps each part as it was approved, in `kit/src/approved-parts.json`, until its next version. Commit that file, don't edit it.

## Modules (blueprint and delta)

```html
<div class="ops" id="decisions"><div class="ops-tile"><div class="k">Key format</div><div class="v mono">…</div></div></div>
<section class="module" id="architecture"><h2 class="sec-hd">How it fits</h2><div class="diagram"><svg>…</svg></div></section>
<section class="module" id="data-model"><h2 class="sec-hd">Data model</h2><pre class="model">…</pre><table class="tbl">…</table></section>
<section class="module" id="contract"><h2 class="sec-hd">Data and contract</h2><div class="grid2"><pre class="code">…</pre><pre class="code">…</pre></div></section>
<section class="module" id="edges"><h2 class="sec-hd">Edge cases</h2><table class="tbl">…</table></section>
<section class="module" id="code-hygiene"><h2 class="sec-hd">Code hygiene</h2><p>…the rules it follows…</p><pre class="code">…files: NEW, changed, REMOVED…</pre><p>Tests: …</p></section>
```

Two modules are required, and the build checks them:

- **`data-model`** when the brief says `stores_data: yes` and no step names its tables: a diagram (see Data model below).
- **`code-hygiene`** on every blueprint and delta: where the code lives and the rules it follows (the repo's `AGENTS.md` or `CLAUDE.md`), every file it adds, changes or removes (`NEW`, `REMOVED`, one line on each), the migration when it stores data (or "no schema change"), and the tests that prove the checks. The build fails when it names no files or says nothing about tests. Older titles ("Files touched", "File layout", "Implementation areas") still count; use `id="code-hygiene"` for new pages.

An approved flow written before these rules gets a warning, and its next version must pass.

Pick the other modules from the brief: `decisions` (key-decision strip), `architecture`, `contract`, `review` (independent review), `edges`, `left-out` (the brief's "Left out" list; every preset gets it when that list isn't empty). Each one needs an `h2.sec-hd` and real content. Tables, lists, paragraphs and `pre.code` all reach the markdown twin.

## Registries

- `kit/stories/checks.md`: `| ID | Check | Status | Flow |`. The build adds a row, `not started`, for each check a step shows and the brief names. A check on a page that the brief doesn't name, and has no row, fails the build: a mistyped ID or a check nobody approved.
- `kit/stories/decisions.md`: `| ID | Decision | Date | From | About |`. Add a row when a question is decided. About is optional: the tables or plain words it is about (`limits, agents`), so a later story finds it. A decision that no longer holds gets `(superseded by D-n)` in its row. A list without the About column stays as it is.
- A brief cites earlier decisions under `## Follows`: `- D-12`, or `- changes D-9: <what>` with a question under Open. On the page and in the brief's Decided list, `<li><b>D-12</b></li>` alone gets the list's words. Any other words must mean the same decision: a number used for something else fails the build.
- `kit/stories/epics.md`: `| Epic | Title | What it's for |`, one row per epic. The first cell is the epic's issue number, or a short name when the tracker is off, and all three cells are needed.
- `kit/stories/sections.md` (optional): `| Section | Title | What it's for | Icon |`, one row per part of the product, in the order the storybook shows them. The first cell is a short id a brief names in `section:`; the icon is a symbol's name in `kit/icons.svg` without `i-`. No file: stories are grouped by epic.

Create a missing file with its heading (`# Checks`, `# Decisions` or `# Epics`) and that table header.

## Data model

**In a kit with a data model** (`kit/map/schema.json`, or planned tables in `kit/src/model/`), a story names what is behind its screens and the build draws the rest: the picture under the strip, a numbered list beside each screen, and a panel for each table.

- `data-tables="returns, return_items"` on a step: the tables behind it. `!orders` takes one away that the build found by mistake.
- `data-col="return_items.quantity"` on the element that shows or fills in a column. Each gets its number by itself.
- `<section class="module" id="data-model" data-tables="…">` names tables no step shows. Its hand-drawn diagram goes once the build finds every table in it.
- A name that is neither planned nor built fails an open story, with the closest name; in an approved one it only warns.
- Tables the story adds are written in `kit/src/model/<area>.md` (`../../references/schema-reader.md`, Plain names and areas), never on the page.

**In a kit without one,** the data model is a diagram, never indented text or a schema in `pre.code`. Write it as things and links in `<pre class="model">`, and the build draws it as an SVG (`.erd`) and puts a Mermaid diagram in the markdown twin. A Data model section with text in it fails the build.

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

- A thing is `Name | one short line | column,row`. Mark the one or two things the screens are built on with `*`. The build fails when no thing is marked, or when a marked thing's name never appears on a screen (plurals count: "API key" is found in "API keys"). Column and row are optional; without them a thing sits one column right of what links to it.
- A link is `From -> To : how they relate`, in plain words a person would say ("has", "belongs to one").
- Name things in the words the screens use. Put code names (table and column names) in one line under the table, not in the boxes.
- Schemas and migrations belong in the contract section, after the diagram.
