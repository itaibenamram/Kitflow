---
name: story-interview
description: Use when the user asks for a user story, flow, mockup of a feature, or acceptance criteria and the project has a Kitflow kit (kit/kit.brief.md), or types /story <something>. Use before writing any kit/src/flow-*.html page. Not for games (project.godot, a three.js game, or engine: in the brief): those use kitflow-game. A website or app that only shows a three.js scene stays here.
---

# Story interview

## Overview

The interview produces `kit/stories/<slug>.brief.md`: the screens, the checks and the open questions, agreed **before** any screen is drawn. Redrawing eight screens costs far more than editing a list. **No flow page until the user approves the story brief.**

## Steps

**Before step 1:** when `kit/ask.mjs` is missing, update the kit's scripts as **kitflow:story-build** step 4 says. Then: the kit must be approved and built (`kit/src/kit.html` exists), and this story must be new. No kit, or a brief or page for it already? Follow the **/story** command's list (`../../commands/story.md`), which says which skill takes it.

1. **Read first.**
   - `kit/kit.brief.md`: platform, `check_prefix`, approver, house rules, and `tracker`.
   - **Tracker on:** get the issue before anything else. No issue, no story: if the user has none, ask for the number, or offer to wait until they file one. Find the epic it belongs to (the issue's parent, or ask) and its row in `kit/stories/epics.md`; add the row if the epic is new (format in **kitflow:story-build**'s story-anatomy.md, Registries). Read the issue with `gh` or `glab`, as a source; when they are missing or can't read it, ask the user for its text and its epic; the build itself never calls the tracker.
   - The kit's parts in `kit/parts.md` (the class names in `kit/kit.css` when that file is missing), `kit/STYLE.md` if there is one (screens you propose follow it), and the app's screens in `kit/src/screens/`, which steps start from.
   - The names of the existing `kit/src/flow-*.html` files: the new flow number is the highest one there, or in the `number:` of a brief in `kit/stories/`, plus one. Open only the ones the searches below point at.
   - `kit/stories/checks.md` and `decisions.md`. Use the next free `D-` number. Never reuse one.
   - Anything the user pointed at.
   - Stories that already say the same: `node kit/ask.mjs find <two or three words of the request>`, and again with another word for it. A hit is a story to build on, link to or revise.
   - What the product already knows, when the kit has a data model (`kit/map/schema.json` or `kit/src/model/`): `node kit/ask.mjs find <a thing the request names>` finds its table, and `node kit/ask.mjs table <name>` lists everything that depends on it. Read those, not the migrations. A change that reaches other stories is said in the playback.
   - The decisions already made: hold the request against every row of `kit/stories/decisions.md` that isn't superseded; one seldom uses the request's own words. List what the story follows under `## Follows`, by number. When it needs one to be different, write `- changes D-n: <what>` there and ask it under **Open**, naming the number; never work around it quietly. Two that seem to disagree with each other are a question too.
   - The sections, when the kit has `kit/stories/sections.md`: put the story in the one it belongs to (`section:`) and say which in the playback. None fits? Propose a new row under Open. No file and a dozen stories or fewer: say nothing about sections. Past a dozen, offer once to group them: propose the list (id, title, one line, icon) and each story's place, write it when the user agrees, and never color a section.
   - `kit/map/map.md`: every story in two lines and every link. Name in `depends_on` the stories this one builds on, with any check or decision it leans on in brackets. A story it changes, relates to or conflicts with goes under `## Connects to`; a conflict stays under Needs you until a decision is cited on it, `conflicts flow-x (D-12)`.
2. **Pick the preset and say so.** Don't ask.
   - **ux:** a person moves through screens.
   - **blueprint:** the hard part is under the screens (an API, data, permissions, keys, jobs). Add modules.
   - **delta:** it changes something the app already does that no Kitflow story covers yet. When a story in `kit/src/flow-*.html` covers it, stop and use **kitflow:story-revise**: that is a new version of that story, never a new one.
3. **Ask one round** of at most 3 questions, each with options and a recommendation (see `../../references/` for the tool).
   - **Required slot:** "What must be true?" Offer your proposed must-haves as the recommended option, plus "Something's missing (say what)". Always ask it, even when the request seems complete. This is where the user's unstated must-haves come out.
   - Settle without asking, and say in the brief: where the person starts (`Starts from`), and whether the flow stores or reads data (`stores_data`). Read the repo's `AGENTS.md` or `CLAUDE.md` for the code rules the Code hygiene section follows.
   - Use the other two slots for whatever the request leaves most open (who, what's left out, a choice between two designs).
4. **Write the story brief** in the shape below.
   - Every guess you make goes in **Open** as a question with your proposed answer, or in **Assumed**. Nothing is decided silently.
   - **3 to 9 screens;** the build warns about fewer or more. Split a longer story in two. For a shorter one, add the moments around it (where the person starts, what they see after) before the gate, not after.
   - Keep it to **1–2 checks per screen**. A check is a yes/no a tester can verify. Where a person does something, it says what happens then ("Save adds the note to the list"), not that a button is there.
   - **Say what the main screen is for.** Write the question its user brings to it, in their words: "How much can I still spend this month?", never "Budget overview". Rank what the screen holds: seen **first**, **one tap away**, **not here**. Ask about the question in the playback: a wrong one gives a wrong screen.
5. **Gate.** Show the brief as a short playback: story, numbered screens with checks, open questions. The brief is in the storybook as soon as it is written (`node kit/build.mjs`): under Needs you, marked "brief, no screens yet", opening to the brief. End with **"Approve, or tell me what to change."** On approval, set `status: approved` and use **kitflow:story-build**, which sets it back to `for approval` when it draws the page: this approval is for the list, the next one for the screens. The gate is shared with every Kitflow interview: `../../references/approval-gate.md`. The approval is what the user says: the brief shares one pull request with the drawing and the code, so it never needs a merge of its own.

## Story brief shape

```markdown
---
flow: export-room            # slug: page is kit/src/flow-export-room.html
title: Export a room to markdown
short: Room export           # optional: a short name for tight columns in the storybook; the title is the fallback
number: 9                    # highest existing number + 1
preset: ux                   # ux | blueprint | delta
roles: [developer]
sources: [what the user said, files read]
depends_on: [flow-open-room (L1.13)]   # the stories this one builds on; a check or decision it leans on goes in brackets
stores_data: yes             # yes | no: does the flow store or read data? yes means its steps name their tables, or a Data model diagram
epic: 32                     # tracker on: the epic's issue number (required); off: optional, a short name from stories/epics.md
section: rooms                # when the kit has stories/sections.md: the part of the product it belongs to
icon: download               # optional: a symbol in kit/icons.svg, beside its name in the sidebar
issues: [35, 36]             # tracker on: the issues this flow covers (required); off: leave out
status: for approval         # approved at the gate, for approval again once drawn; only here, the build writes it on the page
prs: []                      # once the code starts: the pull requests that build it, or none
version: 1                   # only here; the build writes it on the page
created: 2026-11-28          # optional: YYYY-MM-DD; the storybook takes it from git, set it only when git can't tell (a shallow clone)
---
## Story
As a <role>, I … (2–4 sentences, plain words; the build requires the first words "As a" or "As an")
## Screens
Starts from: <screen> › <control>             # where the person is before step 1
1. <what the person sees or does> (L9.1)     # <check_prefix><number>.<n>
2. … (L9.2, L9.3)
   Answers: <the question the main screen's user brings to it>
   First: <seen at once> · One tap away: <…> · Not here: <…>
   Shows: rooms.title "Room" Refunds bug          # with a data model: table.column "label" example value
   Fills in: exports.format "Format" Markdown      # `ask.mjs fields` turns both lines into markup
## Data model         (when stores_data: yes) the things and how they link, in the screens' words; new tables and columns go in kit/src/model/<area>.md with `New in:` or `Changed in: <slug> (<check>)`
## Code hygiene       (blueprint/delta) files added, changed, removed; migration; tests
## Follows            (optional) earlier decisions, by number: - D-12, or - changes D-9: <what>, with a question under Open
## Walks              (when the code is built) one line per check, pressed in the real app: - L9.1: press "Export" > see "room.md" (kitflow:verify has the words)
## Connects to        (optional) other links: - <changes | relates | conflicts> flow-<slug> [(D-n)]: why
## Modules            (blueprint/delta only: decisions, architecture, contract, review, edges)
## Left out
## Assumed            (your calls on "your call" answers; each one line)
## Decided          (filled by story-revise: D-n and the answer)
## Open
- <question>? Proposed: <answer>.
## History          (story-revise adds a row each time a version is kept in kit/history/)
| Version | Date | Status | Why it changed | Issues |
|---|---|---|---|---|
```

Example: `../../examples/relay/stories/hand-off.brief.md`.

## Words that mean what they say

| Word | Means | Goes in |
|---|---|---|
| Check | something the product must do, provable by a test | `checks.md`, `data-check` |
| Decision `D-n` | the answer to an open question the user gave | `decisions.md`, `#decided` |
| Must-have from the request | a check, **not** a decision | the screens list |

## Common mistakes

- **Building straight from the request.** Write the brief and stop at the gate, even when the request seems complete.
- **Inventing decisions.** Requirements are checks. A `D-` number exists only for an answered question.
- **Check inflation.** Sixteen checks for eight screens means some are tasks or duplicates. Merge them.
- **A main screen that answers everything.** One question; the rest goes behind a tap or stays out.
- **Hidden assumptions.** Each guess is listed under Open or Assumed, where the user sees it at the gate.
