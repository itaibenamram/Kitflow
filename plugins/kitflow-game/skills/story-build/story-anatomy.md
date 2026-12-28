# Game story anatomy

A game story page is `kit/src/flow-<slug>.html`, built by `node kit/build.mjs` into `kit/flow-<slug>.html` and the markdown twin `kit/stories/<slug>.md`. It is one HTML file with no `<script>`, `<link>` or outside address.

## Head

```html
<meta name="kit:type" content="flow">
<meta name="kit:preset" content="mechanic">     <!-- mechanic | screen-flow (the only presets in a game kit) -->
<!-- tracker on, both required and equal to the brief's epic and issues: -->
<meta name="kit:epic" content="32"><meta name="kit:issues" content="31, 34">
<title>Flow · The hero's bag holds, stacks and swaps items by fixed numbers</title>
<style>/*KIT_CSS*/</style>
```

The status and version are the brief's, and each check's state is in `checks.md`; the build writes them on the page. A **screen flow** is arranged for its reader like a web story: the platform screens in a strip on top, the open questions under it, the builder's parts closed at the end. A **mechanic** keeps the order below, because its rule and numbers are what the owner reads.

Epics are rows in `kit/stories/epics.md`: `| Epic | Title | What it's for |`, one row per epic. The first cell is the epic's issue number, or a short name when the tracker is off, and all three cells are needed. Create the file with an `# Epics` heading and that table header if it doesn't exist.

## Body: the parts every story has

```html
<body>
<!--KIT_ICONS-->
<div class="kit-bar"><a href="index.html"><b>PRODUCT</b></a><a href="kit.html">Kit</a><span class="grow"></span>
  <span class="seg"><button data-scheme="light dark">System</button><button data-scheme="light">Light</button><button data-scheme="dark">Dark</button></span></div>
<div class="page">
  <div class="flow-head"><h1>What the player does, or the rule</h1><span class="chip line">kit v1.0 · story 1</span></div>
  <p class="story">…</p>
  <!-- the sections below, in order -->
  <section id="decided"><h2 class="sec-hd">Decided</h2><ol class="decided"><li><b>D-1</b> The bag never grows.</li></ol></section>
  <section id="open"><h2 class="sec-hd">Open</h2><ol class="open-q"><li>Approve this story, or mark changes on it.</li><li>A question. Proposed: an answer.</li></ol></section>
</div>
</body>
```

Leave out `#decided` when nothing is decided. A check is `<span class="check" data-check="G1.1">G1.1 what must be true</span>` inside a step's `.checks`.

## Mechanic: sections in order

| # | Part | Markup | The build checks |
|---|---|---|---|
| 1 | The rule in one sentence | `<p class="story">` | present (no "As a" needed) |
| 2 | Values | `<section class="module" id="values">` with a `.tbl` Name, Value, Unit, Lives in | at least one row; every Lives in path exists in the game folder (`game_dir`), and a named constant appears in it |
| 3 | States | `<section class="module" id="states">` with a `.tbl` State, What moves it on, To | at least two rows |
| 4 | What the player sees and feels | `<div class="steps">` with 3–9 `section.step`, each a `.surface.pad` naming kit parts in bold, and a `.cap` with checks | step 1 has `data-from`; every step has a check |
| 5 | Edge cases | `<section class="module" id="edges">` with a `.tbl` Edge case, What happens, Check | the section exists; every row names a check that is on the page or in `checks.md` |
| 6 | Checks | `<table class="needs">` Check, What it proves, Today | at least two rows |
| 7 | Code hygiene | `<section class="module" id="code-hygiene">` | names files (`.gd`, `.tscn`, …) and says how tests prove the checks |
| 8 | Decided, Open | `#decided`, `#open` | as in Body above |

A Values row:

```html
<tr><td>stack_max</td><td class="num">20</td><td>items per slot</td><td class="mono">scripts/rules/inventory.gd:STACK_MAX</td></tr>
```

If the file is missing the build says `inventory-rules: Values row stack_max points at scripts/rules/inventory.gd, which does not exist`; if the constant is missing, `… names STACK_MAX, which scripts/rules/inventory.gd doesn't define`.

Checks are numbered `<prefix><flow>.<n>` (`G1.4`) and each reads as a sentence a headless test can prove. Name the test after the check: `func test_a_full_bag_refuses_and_says_how_many_did_not_fit()` is `tests/inventory_test.gd › a full bag refuses and says how many did not fit`.

## Screen flow: sections in order

The worked example is `../../examples/game-inventory/kit/src/flow-equip-sword.html`.

| # | Part | Markup | The build checks |
|---|---|---|---|
| 1 | Story | `<p class="story">As a player, I …</p>` | starts with "As a" |
| 2 | Steps | `<div class="steps">` with 3–9 `section.step`, each a `.plat` of one `.shot-frame` per platform, then a `.cap` with checks | step 1 has `data-from`; every step has a check; see below |
| 3 | Checks | `<table class="needs">` Check, What it proves, Today | at least two rows |
| 4 | Code hygiene | `<section class="module" id="code-hygiene">` | names files (`.tscn`, `.gd`, `project.godot`) and says which tests prove the checks |
| 5 | Decided, Open | `#decided`, `#open` | as in Body above |

A step:

```html
<section class="step" data-from="World › open the bag">
  <div class="plat">
    <div class="shot-frame" data-platform="pc" data-input="press I"><span class="pk">PC · <b>press I</b></span>
      <div class="screen"><img data-part="bag-grid"><img data-part="equipment-slots"></div></div>
    <div class="shot-frame" data-platform="phone" data-input="tap the bag button"><span class="pk">Phone · <b>tap the bag button</b></span>
      <div class="screen"><img data-part="bag-grid"><img data-part="equipment-slots"></div></div>
  </div>
  <div class="cap"><span class="num">1</span><div>
    <h3>Open the bag</h3>
    <p>What the player sees and why. Point at the mechanic's rules with "see G1.5".</p>
    <div class="checks"><span class="check" data-check="G2.1">G2.1 the bag opens with the equipment beside it</span></div>
  </div></div>
</section>
```

- **Pictures are kit screenshots only.** Write `<img data-part="<kit_part>">` with no `src`: the build fills it with that part's shot for the frame's platform, embedded, at about the size the player sees it (a whole-number zoom of base pixels: ×2 on a 1080p PC, ×1 on the phone). A part that isn't in `kit/shots/manifest.json` fails: `equip-sword step 2: part item-compare is not in the kit`. Add the part to the kit first.
- **Every step names the input on every platform** the kit brief draws (`pc+phone`: both), in `data-input`. Missing one fails: `equip-sword step 3: no phone input named`. When nothing needs pressing, say so ("keep hovering").
- **"see G1.5"** in a caption must name a check in `stories/checks.md`.
- The twin lists each step's inputs as `PC: press I / Phone: tap the bag button`, so a step pastes cleanly into an issue.
- **Checks** are proven by a screenshot of the built game screen (not the kit) or a scripted UI test (`.gd` evidence, run by kitflow-game:verify).
