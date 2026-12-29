---
name: story-interview
description: Use in a Godot or three.js game (engine: godot or three in kit/kit.brief.md, project.godot, or a package.json that depends on three when the product is a game, not a website with a 3D scene) when the project has a Kitflow kit and the user asks for a Kitflow story, that is, a spec of a mechanic's rules or of a screen flow (inventory, equipping, loot), or types /story. Not for the game's plot, lore, quests or dialogue, and not for coding a mechanic when no spec was asked for. Use before writing any kit/src/flow-*.html page. Use instead of kitflow:story-interview in a Godot or three.js game.
---

# Game story interview

## Overview

The interview produces `kit/stories/<slug>.brief.md`: the rule or the steps, the checks and the open questions, agreed **before** any page is drawn. **No flow page until the user approves the story brief.** The gate's rules are in `../../references/approval-gate.md`.

Most game features need two stories: a **mechanic** says what the rules are (states and numbers), a **screen flow** says what the player sees and does on PC and phone. Write the mechanic first; the screen flow points at its checks.

## Steps

**Before step 1:** when `kit/ask.mjs` is missing, update the kit's scripts as **kitflow-game:story-build** step 4 says. Then: the kit must be approved and built (`kit.tscn` or `kit.html` exists in `engine_kit_dir`), and this story must be new. No kit, or a brief or page for it already? Follow the **/story** command's list (`../../commands/story.md`), which says which skill takes it.

1. **Read first.**
   - `kit/kit.brief.md`: platforms, frames, input, `check_prefix`, approver, house rules, `game_dir`, `tracker`.
   - **Tracker on:** get the issue before anything else. No issue, no story: if the user has none, or `gh` or `glab` can't read it, ask for its number and text, or offer to wait until they file one. Find its epic (the issue's parent, or ask) and the epic's row in `kit/stories/epics.md`; add the row if it is new (format in **kitflow-game:story-build**'s story-anatomy.md, Head).
   - The game's rules files (`scripts/rules/` or wherever the brief or repo keeps tuning values) and the logic they feed. Every number in a mechanic comes from a file there, or the story proposes the file and constant.
   - The kit's parts: `kit/shots/manifest.json` once captured, else `ui/kit/kit.tscn` (each part's `kit_part` and `kit_rule`).
   - The names of the existing `kit/src/flow-*.html` files (the new flow number is the highest one there, or in the `number:` of a brief in `kit/stories/`, plus one; open only the ones this story touches), `kit/stories/checks.md` and `decisions.md` (next free `D-` number).
   - The decisions already made: `node kit/ask.mjs decisions <the request's own words>` before you write the brief, and `node kit/ask.mjs decisions <slug>` once it is there, which also names decisions that may touch it. List what the story follows under `## Follows`, by number. When it needs one to be different, write `- changes D-n: <what>` there and ask it under **Open**, naming the number; never work around it quietly. Two that seem to disagree with each other are a question too.
   - `kit/map/map.md`, every story and link: name in `depends_on` what this story builds on, and under `## Connects to` what it changes, relates to or conflicts with.
2. **Pick the preset and say so.** Don't ask.
   - **mechanic:** the feature is rules first: sizes, limits, what happens when something can't fit. Numbers, states, edge cases.
   - **screen-flow:** what the player sees and presses, step by step, on each platform. Pair it with the mechanic it shows (`pairs_with`).
3. **Ask one round** of at most 3 questions, each with options and a recommendation.
   - **Required slot:** "What must be true?" Offer your proposed rules as the recommended option, plus "Something's missing (say what)". Always ask it.
   - **Mechanic:** use one slot for the edge case the request leaves most open (full bag, two-handed vs off hand, combat), with a proposed answer.
   - **Screen flow:** use one slot for the input on phone that has no obvious answer (long-press or tap to inspect, drag or tap-tap to move), recommended from the brief's house rules.
   - Settle without asking, and say in the brief: where the player starts (`Starts from`), `rules_source`, `stores_data: no` unless the feature saves (a save file is data).
4. **Write the story brief** in the shape below. Every guess goes in **Open** with a proposed answer, or in **Assumed**. A story has 3 to 9 steps, and the build refuses fewer or more: split a longer one, and add the moments around a shorter one before the gate. Keep checks to 1–2 per step; each is a sentence a headless test (mechanic) or a screenshot or UI test (screen flow) can prove.
5. **Gate.** Play the brief back: the rule in one sentence, the values and where they live, numbered steps with checks, edge cases, open questions. End with **"Approve, or tell me what to change."** On approval set `status: approved` and use **kitflow-game:story-build**, which sets it back to `for approval` when it draws the page: this approval is for the list, the next one for the drawn story. The approval is what the user says: the brief shares one pull request with the drawing and the code, so it never needs a merge of its own.

## Story brief shape

```markdown
---
flow: inventory-rules        # slug: page is kit/src/flow-inventory-rules.html
title: The hero's bag holds, stacks and swaps items by fixed numbers
number: 1
preset: mechanic             # mechanic | screen-flow
rules_source: scripts/rules/inventory.gd   # mechanic: where the numbers live, from the game folder
pairs_with: equip-sword      # optional: the other half (screen flow ↔ mechanic)
depends_on: [flow-inventory-rules (G1.3)]   # the stories this one builds on; a check or decision it leans on in brackets
epic: bag                    # tracker on: the epic's issue number; off: a short name from stories/epics.md
issues: [31, 34]             # tracker on: the issues this story covers (required)
prs: []                      # once the code starts: the pull requests that build it, or none
stores_data: no
status: for approval         # only here; the build writes it on the page
version: 1
---
## The rule              (mechanic: one sentence)        ## Story (screen flow: "As a player, I …")
## Values                (mechanic: Name | Value | Unit | Lives in, one row per number)
## Steps
Starts from: <screen> › <what the player does>
1. <what the player sees or does> (G1.1)
## Edge cases            (mechanic: each with the check that proves it)
## Code hygiene          (mechanic: files, where the logic lives, tests)
## Follows               (optional) earlier decisions, by number: - D-12, or - changes D-9: <what>, with a question under Open
## Connects to           (optional) - <changes | relates | conflicts> flow-<slug> [(D-n)]: why
## Left out
## Assumed
## Decided
## Open
## History
```

Example: `../../examples/game-inventory/kit/stories/inventory-rules.brief.md`.

## Common mistakes

- **A number in prose with no Values row.** Every number the rule uses is a row that points at the game file that holds it.
- **Rules inside UI code.** The mechanic's logic lives in plain scripts the UI reads; say so in Code hygiene.
- **A screen flow that only says one platform's input.** With `pc+phone`, every step names the input on both.
- **Building straight from the request.** Write the brief and stop at the gate.
