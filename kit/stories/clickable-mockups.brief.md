---
flow: clickable-mockups
title: Press through the app before it is built
short: Clickable mockups
number: 20
preset: blueprint
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-29), "clickable app mockups, which would make it more like a Figma alternative, is great. Obviously, agent native, token efficient"
  - Itai (2026-12-28), "we are once step from being able to have app mock ups just from stories"
  - Itai (2026-12-29), "Make it part of mockups", on moving shared example people and numbers into this story
  - A working sketch made from the screens of five Sunup stories, on phone and desktop
depends_on: [flow-reusable-screens (D-24), flow-named-parts (K18.3), flow-visual-story-page, flow-agent-commands]
stores_data: no
epic: 35
section: pages
icon: external
issues: [82]
status: for approval
prs: []
version: 1
---

## Story

As a product owner, I press through a story the way a person would, on my phone or on a desktop, and then through the whole app, before any of it is built. As a coding agent, I say where a button leads in a few words, and the build tells me about a wrong path, a screen nobody can reach, or an example number that changes from one screen to the next. The mockup is always the stories' own screens, so there is no second copy to keep up to date.

## Screens

Starts from: Storybook › a story › Play

1. **Press Play on a story.** Play sits beside the story's screens. It opens the first screen at its real size, ready to press, on the device you choose. A story drawn before this update plays too, with Next and Back, until its links are added. (K20.1, K20.2)
2. **Press what a person would press.** A button, row or tab opens the screen it leads to. Long screens scroll, a sheet slides up over the screen it opens on, and Close or Back returns you to where you were. Show links outlines everything you can press. (K20.3)
3. **Find what is missing.** Pressing something that leads nowhere says so by name and briefly shows what does work. Those presses gather in a list you can copy to an agent as the start of the next story. (K20.4)
4. **Follow what happens by itself.** Some screens come without a press: a notification arrives, or an agent finishes. The mockup names what happens on a button, and pressing it moves on. (K20.5)
5. **Play the whole app.** Try the app, in the storybook's sidebar, opens on the app's first screen. Its tabs lead to the app's other screens, and each approved story starts from the control it says it starts from. When several stories start at one control, you choose. A line says which story drew the screen you are on, and opens it. (K20.6, K20.7)
6. **Send it to someone.** The app mockup is one file that opens with no connection. On a phone it fills the screen. It holds only the screens, without your checks, decisions or notes. (K20.8)
7. **Say where a button leads.** The agent writes one line on a step, with the words on the button and the step it opens. The line covers phone and desktop. The app's tabs are linked once, on the app screen, for every story. (K20.9)
8. **Let the build check the paths.** The build stops at a link whose words are not on the screen, a link to a step that doesn't exist, and, in a new story, a screen nobody can reach. An agent can ask for the paths as a few lines of text, without opening a page. (K20.10, K20.11)
9. **Keep the example the same from screen to screen.** Home says groceries cost one amount, and the screen it opens says another. The build compares the two screens of every link and names both amounts, so the agent corrects the story it is drawing before you see it. It also notices when you press one fund and another one opens. There is no list of examples to keep: the screens already drawn are the example. (K20.12, K20.13)

Checks:

- K20.1 a story's Play opens its first screen at real size, on phone and desktop, using the frames already on the page
- K20.2 a story with no links plays its steps in order with Next and Back, and its page needs no change
- K20.3 pressing a linked control opens its step; Close and Back return to the screen before, scrolled where it was
- K20.4 pressing a control with no link names it, shows the links that work, and adds it to a list that can be copied
- K20.5 a step that follows without a press shows what happens on a button that leads to it
- K20.6 the app mockup opens on the app's first screen, shows each story as it was last approved, and leaves out a story never approved
- K20.7 a story starts from the control named in its "Starts from"; when that control isn't found, the build says so and the story opens from a list
- K20.8 the app mockup is one file that works offline, fills a phone's screen, and holds no check, decision or note
- K20.9 one line on a step links controls by their words on every device; one line on an app screen links it for every story
- K20.10 a link to missing words or a missing step fails the build with the closest match, and so does an unreachable step in a story for approval that has links
- K20.11 ask play with a story's name prints its paths, and ask play alone prints the controls and screens the app still lacks
- K20.12 for two linked screens that show the same words with different amounts, or a pressed row that opens another row's screen, the build warns and names both stories, steps and values
- K20.13 the warning never fails the build; it names the story still open to change, and two approved stories that differ get one summary line

## Modules

- **A link** is the words on the control and where it goes, on the step: `data-go="Groceries: 3; Compare: 4; Cancel: back"`. The words are matched on what is on top, so a button under an open sheet doesn't count. An icon is found by its title. `Where it went › Groceries` picks one when the same words lead to two places.
- **On an app screen** the line sits once in its file, and names screens: `Home: home; Spending: spending`. A link changes nothing you see, so it can be added to an approved screen without a new version.
- **What happens by itself:** `data-then="4: Grok marks it Time to buy"`.
- **What can be pressed** is the whole kit part around the words, so a row works anywhere on it.
- **What is compared.** Only screens joined by a link or by where a story starts, on the same device, and only words that stand beside one amount on both. Amounts that differ for a reason, such as two months, usually stand beside different words.
- **No second copy.** Play shows the frames on the story's own page. The app mockup, `kit/app.html`, is written by the build from the same pages, like the storybook.
- **Cost.** The sketch's 26 screens needed 67 links besides the tabs, bell and account button, between two and three a screen. A link is a few words, and no screen was drawn again.

## What we measured

- Tried on the sketch's 26 screens. Six differences came up between linked screens: five were real (money in, housing, groceries, the amount over a usual month, and a fund that opened another fund) and one was not (what dining cost against how much it was over). That is why a difference warns and never stops the build.
- Of ten contradictions another project's agent reported between its stories, shared examples would have caught none. This makes the mockup believable; it does not replace following earlier decisions.

## Code hygiene

- `core/assets/play.mjs` (NEW) reads the links, finds their controls, holds the player and compares the examples on linked screens, and answers `ask play`
- `core/assets/screens.mjs` (changed) carries an app screen's links into the steps drawn on it, and leaves them out of the approved look
- `core/assets/story-page.mjs` (changed) the Play button
- `core/assets/storybook.mjs` (changed) Try the app in the sidebar
- `core/assets/build.mjs` (changed) writes `kit/app.html`
- `core/assets/validate.mjs` (changed) the link errors
- `core/assets/ask.mjs` (changed) sends `play` there
- `core/assets/whats-new.mjs` (changed) one row for the release
- `kit/src/kit.html`, `kit/kit.css`, `kit/src/screens/player.v1.html` kit 1.13: the player and its parts
- `examples/relay` (changed) both stories linked
- `story-build, story-revise, story-anatomy.md` (changed) add links while drawing, and to an older story when it next changes
- `tests/play.test.mjs` (NEW) one test per check; `tests/smoke.test.mjs` (changed) pressing through on phone and desktop
- Migration: none. A page without links builds the same screens as today.

## Follows

- D-24: links are not part of an approved screen's look, so adding one needs no new version
- D-25: an unreachable screen follows the same rule, failing only stories not yet approved
- D-38: `ask play` is a verb of the one command, brought by its own module

## Connects to

- changes flow-visual-story-page: Play joins the strip of screens
- changes flow-storybook-shell: the sidebar gets Try the app

## Left out

- A list of shared example people and amounts. It would be a second record to keep up to date.
- Typing in a field, filters that really filter, and saved changes. Each screen shows what its story drew.
- Drawing or moving things by hand in the mockup. Changes go through the story, so the mockup can't drift from it.
- Pinned comments on a screen. A likely next step.
- Games. Their screens are pictures from the engine.

## Assumed

- Kitflow 0.45.0, after the project adapters in 0.44.0.
- The mockup shows every screen as drawn. A different number is corrected in its story, never in the mockup.
- An approved story keeps its numbers until its next version.

## Decided

- D-56 Once a story has links, a screen nobody can reach fails the build; stories approved earlier are not affected
- D-57 The whole-app mockup holds approved and shipped stories only; a story still for approval plays from its own page
- D-58 A link says only where a control leads, not what it changes

## Open

- Approve the drawn screens, or mark changes on them.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | cb17d805 a7a2:1de9 60e3:4a27 0842:d3d7 fd88:ad8c 9e31:560b 7a1d:3d2d e47c:b077 356e:9159 83d5:c1c3 player@1=b304 story@5=cf61 storybook@6=6aa1 | step 1 phone: Play is tall enough to tap · step 3 phone: the list named a control the phone doesn't have · steps 3 and 5 phone: Close in the player's sheets is 44 points · step 5 phone: the sidebar had four of the eight sections · step 5, 6 phone: the menu's title had no room · step 6: the Send note says what stays behind · step 8: the sample errors contradicted each other and the drawn Home · rules: a field can be pressed, an unreachable screen stops only a story for approval, the storybook also adds which versions wait | none | none |
