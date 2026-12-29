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
  - A working sketch made from the screens of five Sunup stories, on phone and desktop
depends_on: [flow-reusable-screens (D-24), flow-named-parts (K18.3), flow-visual-story-page]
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

As a product owner, I press through a story the way a person would, on my phone or on a desktop, and then through the whole app, before any of it is built. As a coding agent, I say where a button leads in a few words, and the build tells me about a wrong path or a screen nobody can reach. The mockup is always the stories' own screens, so there is no second copy to keep up to date.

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

Checks:

- K20.1 a story's Play opens its first screen at real size, on phone and desktop, using the frames already on the page
- K20.2 a story with no links plays its steps in order with Next and Back, and its page needs no change
- K20.3 pressing a linked control opens its step; Close and Back return to the screen before, scrolled where it was
- K20.4 pressing a control with no link names it, shows the links that work, and adds it to a list that can be copied
- K20.5 a step that follows without a press shows what happens on a button that leads to it
- K20.6 the app mockup opens on the app's first screen, uses the newest version of each app screen, and includes approved and shipped stories only
- K20.7 a story starts from the control named in its "Starts from"; when that control isn't found, the build says so and the story opens from a list
- K20.8 the app mockup is one file that works offline, fills a phone's screen, and holds no check, decision or note
- K20.9 one line on a step links controls by their words on every device; one line on an app screen links it for every story
- K20.10 a link to missing words or a missing step fails the build with the closest match, and so does an unreachable step in a story for approval that has links
- K20.11 `ask play <story>` prints the paths, and `ask play` alone prints the controls and screens the app still lacks

## Modules

- **A link** is the words on the control and where it goes, on the step: `data-go="Groceries: 3; Compare: 4; Cancel: back"`. The words are matched on what is on top, so a button under an open sheet doesn't count. An icon is found by its title. `Where it went › Groceries` picks one when the same words lead to two places.
- **On an app screen** the line sits once in its file, and names screens: `Home: home; Spending: spending`. A link changes nothing you see, so it can be added to an approved screen without a new version.
- **What happens by itself:** `data-then="4: Grok marks it Time to buy"`.
- **What can be pressed** is the whole kit part around the words, so a row works anywhere on it.
- **No second copy.** Play shows the frames on the story's own page. The app mockup, `kit/app.html`, is written by the build from the same pages, like the storybook.
- **Cost.** The sketch's 26 screens needed 67 links besides the tabs, bell and account button, between two and three a screen. A link is a few words, and no screen was drawn again.

## Code hygiene

- `core/assets/play.mjs` (NEW) reads the links, finds their controls, holds the player and answers `ask play`
- `core/assets/screens.mjs` (changed) carries an app screen's links into the steps drawn on it, and leaves them out of the approved look
- `core/assets/story-page.mjs` (changed) the Play button
- `core/assets/storybook.mjs` (changed) Try the app in the sidebar
- `core/assets/build.mjs` (changed) writes `kit/app.html`
- `core/assets/validate.mjs` (changed) the link errors
- `core/assets/ask.mjs` (changed) sends `play` there
- `examples/relay` (changed) both stories linked
- `story-build, story-revise, story-anatomy.md` (changed) add links while drawing, and to an older story when it next changes
- `tests/play.test.mjs` (NEW) one test per check; `tests/smoke.test.mjs` (changed) pressing through on phone and desktop
- Migration: none. A page without links builds the same screens as today.

## Connects to

- changes flow-visual-story-page: Play joins the strip of screens
- changes flow-storybook-shell: the sidebar gets Try the app

## Left out

- Typing in a field, filters that really filter, and saved changes. Each screen shows what its story drew.
- Drawing or moving things by hand in the mockup. Changes go through the story, so the mockup can't drift from it.
- Pinned comments on a screen. A likely next step.
- Games. Their screens are pictures from the engine.

## Assumed

- Kitflow 0.41.0, after the padding fix and the update command in 0.40.0.
- Screens from different stories can show different example numbers. The mockup shows them as drawn and doesn't correct them.

## Open

- Should a new story fail the build when one of its screens can't be reached? Proposed: yes, once the story has links. Older stories are not affected.
- Should the app mockup include stories still waiting for your approval? Proposed: no. You play those from their own page, and they join the app when you approve them.
