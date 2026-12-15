# Game story anatomy

A game story page is `kit/src/flow-<slug>.html`, built by `node kit/build.mjs` into `kit/flow-<slug>.html` and the markdown twin `kit/stories/<slug>.md`. The head, the bar, steps, checks, `#decided` and `#open` work as in Kitflow's web stories; this file covers what is different for games.

## Head

```html
<meta name="kit:type" content="flow">
<meta name="kit:preset" content="mechanic">     <!-- mechanic | screen-flow (the only presets in a game kit) -->
<meta name="kit:status" content="for approval">
<meta name="kit:version" content="1">
<title>Flow · The hero's bag holds, stacks and swaps items by fixed numbers</title>
<style>/*KIT_CSS*/</style>
```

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
| 8 | Decided, Open | `#decided`, `#open` | as for every story |

A Values row:

```html
<tr><td>stack_max</td><td class="num">20</td><td>items per slot</td><td class="mono">scripts/rules/inventory.gd:STACK_MAX</td></tr>
```

If the file is missing the build says `inventory-rules: Values row stack_max points at scripts/rules/inventory.gd, which does not exist`; if the constant is missing, `… names STACK_MAX, which scripts/rules/inventory.gd doesn't define`.

Checks are numbered `<prefix><flow>.<n>` (`G1.4`) and each reads as a sentence a headless test can prove. Name the test after the check: `func test_a_full_bag_refuses_and_says_how_many_did_not_fit()` is `tests/inventory_test.gd › a full bag refuses and says how many did not fit`.

## Screen flow

See the section added with the screen-flow preset below.
