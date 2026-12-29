---
name: kit-interview
description: Use when the user wants a UI kit, design kit, design system page, style guide or mockup kit and the project has no kit/kit.brief.md yet, or when they type /kit in a project without a kit. Also use when an existing kit brief is missing answers (platform, accent meaning, skeletons, motion). Not for games (project.godot, a three.js game, or engine: in the brief): those use kitflow-game. A website or app that only shows a three.js scene stays here.
---

# Kit interview

## Overview

The interview produces one file: `kit/kit.brief.md`. Every later step (kit build, drift audit, every user story) reads that file, so an answer that lives only in chat is lost. **Nothing is built until the user approves the brief.**

The user is a product person, not a designer. Find out everything you can from the repo first, then ask the rest in short rounds where you already recommend an answer.

## Steps

**A brief that is only missing answers:** keep everything it says and ask only for what is missing, in the rounds of step 2. Add the answers, set `status: for approval`, and go on from the playback in step 3. When the kit is already built, **kitflow:kit-build** then runs in update mode.

1. **Look first.** A `project.godot`, or a three.js game rather than a site with a 3D scene: this is a game, so stop and use **kitflow-game:kit-interview** (not installed? Say how to add it, `/plugin marketplace add itaibenamram/kitflow`, then `/plugin install kitflow-game@kitflow`, and stop). Otherwise run `node --version` too: Kitflow's scripts need Node 18 or later. Missing or older? Say so now, before the questions. Then read the README, `package.json` / `pubspec.yaml` / `Podfile`, the theme or tokens (`tailwind.config.*`, `theme.*`, `*.css` variables), and 3–5 of the main components. Note the product, the platform, the colors, the radius, the fonts and any **drift** (code that ignores its own tokens). No code at all means `starting_point: fresh`.
2. **Ask in rounds.** Use [question-bank.md](question-bank.md). Each round is **one message with at most 3 questions on one topic**. Every question has 2–4 options (a multi-select may have up to 6), **the recommended option first and marked "(Recommended)"** (in a multi-select, mark each recommended one), and the answer you found in the repo when there is one. Skip any question the repo or the user already answered. Instead, start the next round with one line: "From the repo: indigo `#5a57d6`, 6px controls."
   - Use the harness's question tool: see `../../references/` (`cursor-tools.md`, `claude-code-tools.md`, `codex-tools.md`).
   - Round 1, about the product, is the only open-ended round.
3. **Write the brief.** Create `kit/kit.brief.md` in the exact shape below. Then show the user a short playback: platform and frames, the design idea in two sentences, the accent and what it means, what is in and what is out. End with **"Approve, or tell me what to change."**
4. **Gate.** Change the file and replay it until the user approves. Then set `status: approved` in the brief, so a later session knows, and use **kitflow:kit-build**. Don't build anything in this skill. The gate is shared with every Kitflow interview: `../../references/approval-gate.md`.

## Brief shape

```markdown
---
product: <name>
status: for approval          # approved once the user says so; kit-build reads it
one_liner: <what it is, for whom>
starting_point: fresh | existing
platform: desktop-app | saas-console | mobile-first | responsive
frames: [1280x800]            # phone: [390x844]; responsive: both
theme: light | dark | system
density: quiet | comfortable | roomy
accent_means: <one meaning, in the user's words>
brand: { logo: <file or "none yet">, accent: <color>, ... }
building_blocks: [<the nouns the product is made of>]
include: { skeletons: <bool>, motion: none | state | brand, data_viz: <bool>, forms: <bool>, tables: <bool>, overlays: <bool>, empty_error: <bool>, rtl: <bool>, drift_audit: <bool> }
                              # motion brand = one signature animation; overlays = sheets, dialogs, menus, toasts
stories: { check_prefix: <letter>, decision_prefix: D-, status: [not started, partly, done], approver: <role> }
kit_dir: kit
tracker: off                 # or { kind: github | gitlab, repo: owner/name, host: <gitlab host> }
# look: src/styles/tokens.css        # uncomment when the app sets its look in CSS variables, with its own path; a list for several files
# schema: { sql: db/migrations }   # uncomment when the project has a schema, with its own path: SQL files, or { drizzle: drizzle.config.ts }
proof: show                  # off | show (default) | require: how hard the build holds checks to their evidence
---
## Product        (3–4 sentences: who, what, what makes it different)
## Design idea    (the look in 3–5 sentences, with numbers: type size, radius, touch size)
## House rules    (5–8 bullets, each a rule a screen can break)
## Story conventions
```

A full example is `../../examples/relay/kit.brief.md`.

## Quick reference

| Situation | Do |
|---|---|
| Repo has tokens | Recommend keeping them, and say where you found them. CSS variables: write the file in `look:`, so the kit reads them and holds no copy |
| Code ignores its tokens | List the drift in the playback, recommend `drift_audit: true` |
| User says "your call" | Pick, and write the choice into the brief so it's visible |
| User approves and adds a change in the same message | Apply the change and save the brief before building |

## Common mistakes

- **One big message of open questions.** Six or seven questions with sub-questions get half-answered. Use rounds of at most 3, each with options and a recommendation.
- **Asking what the repo says.** State it and move on.
- **Asking for house rules.** Propose them from the answers. The user edits them at the gate.
- **Brief only in chat.** The file is the deliverable. Stories read it later.
- **Building before approval**, or asking new questions in the approval message. Put every question in a round before the brief.
