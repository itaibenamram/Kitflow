---
flow: clickable-mockups
title: Play a story, and keep the screen worth building
short: Play a story
number: 20
preset: blueprint
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-29), "clickable app mockups, which would make it more like a Figma alternative, is great. Obviously, agent native, token efficient"
  - Itai (2026-12-28), "we are once step from being able to have app mock ups just from stories"
  - Itai (2026-12-29), "Make it part of mockups", on moving shared example people and numbers into this story
  - Itai (2026-12-30), "sometimes the problem is styling and UX/UI [...] other times it's literally crap UX and composition, where the agent placed stuff"
  - Itai (2026-12-30), "I need to see it inside the storybook. I need to see it inside the story."
  - Itai (2026-12-30), "I agree. so scope 0.45, lets develop it and ship it today"
  - Itai (2026-12-30), "when I add a note, where does it go? How does the agent knows to read it?" and "we're like a step away from integrating the chat into this"
  - Itai (2026-12-30), "I saw the highlights of where I need to press and what the agent pressed and the agent walked through", on the first sketch
depends_on: [flow-reusable-screens (D-24), flow-named-parts (K18.3), flow-visual-story-page, flow-agent-commands]
stores_data: no
epic: 35
section: pages
icon: external
issues: [82]
status: approved
prs: [83]
screens_after: { storybook: 7, story: 6 }
version: 1
---

## Story

As a product owner, I play a story in its storybook before it is built. Its main screen says which question it answers and comes in two ways to answer it, with the weak ones already sent back, and I keep one or point at what feels wrong. As a coding agent, I build from the screen that was kept, its question, and the path through its screens.

## Screens

Starts from: Storybook › Home

1. **Press Play** on a story that waits for you, or on any story's page. (K20.1)
2. **Play the story, and choose the screen worth keeping.** (K20.2, K20.3, K20.9, K20.10)
   Answers: Which of these is worth keeping?
   First: the whole app screen · One tap away: what was sent back and why, about this screen · Not here: checks, decisions, status
3. **Point at what feels wrong,** or say the question is wrong. Your agent gets it, and answers there. (K20.4, K20.11, K20.12)
4. **Approve, with one answer for your agent.** (K20.5)
5. **A few words say how it plays:** what an agent writes, and what the build answers. (K20.6, K20.7, K20.13)
6. **Your agent builds what you kept:** the question and the path, in words. (K20.8)

Checks:

- K20.1 a story that waits for you plays from Needs you, and any story from its own page, on phone and desktop
- K20.2 pressing a linked control opens its screen, Back returns, and a press that leads nowhere says so by name
- K20.3 the main screen shows the question it answers and the ways it is drawn, and you switch between them while playing
- K20.4 you can keep one, press a part and say what feels wrong, or change the question, and copy it all as one answer
- K20.5 a story can’t be approved while a screen is still drawn in more than one way
- K20.6 a link is the words on a control, found on every device, and saying how a story plays leaves its design review as it was
- K20.7 a link to missing words or a missing step fails the build with the closest match, and so does a screen no press leads to
- K20.8 the story’s page and ask play give a coding agent the path, in the words a test of the real app starts from, and the question
- K20.9 the picture reviewer gets only pictures and the question, and what it sends back is folded away with its reason
- K20.10 a story plays itself: the control lights up before it is pressed, each press is listed, and it stops where you choose or take over
- K20.11 Send in Play gives your notes to an agent that waits, and only a page it served can send; with no agent there, the same text is copied
- K20.12 the agent’s answer shows in Play under your note, on the screen you were on, with the changed screens
- K20.13 a second way to draw a screen says only what differs, and one that was sent back leaves its drawing and stays as a small picture

## Follows

- D-24: how a story plays is no part of an approved screen's look
- D-25: an unreachable screen fails only stories not yet approved
- D-38: `ask play` is a verb of the one command, brought by its own module

## Connects to

- changes flow-visual-story-page: Play beside the name, the question above a screen
- changes flow-storybook-shell: a waiting story has Play under Needs you

## Left out

- The whole app in one player, and sending it as a file: after three to five real stories, if they ask for it.
- Stories stored as changes to one shared app; comparing example amounts between screens; an agent that knows only the goal.
- Live typing and a full chat window: one note and one answer at a time.
- Games: their screens are pictures from the engine.

## Assumed

- Kitflow 0.45.0, together with the proof changes.
- This story's own main screen is drawn once: its owner had already chosen how it is arranged, on a sketch played inside a storybook (2026-12-30).

## Decided

- D-56 Once a story has links, a screen nobody can reach fails the build; stories approved earlier are not affected
- D-58 A link says only where a control leads, not what it changes
- D-59 A story's main screen names the one question it answers and is drawn in two arrangements, unless the owner has already chosen one; one is left before approval
- D-65 A note goes to a command that waits and ends; nothing runs between two notes, so any agent can listen and waiting costs nothing
- D-66 Notes and answers stay on this machine, outside Git; what a note decided is written in the story

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-30 | 3bc5ea2 | 5c3b83b6 27c6:298b 8c31:bc15 1225:fd98 d9f1:50f6 1a71:36be dd53:5ed4 story@5=cf61 storybook@6=6aa1 | step 1: the screens bar sat under the first screen, now above it as on a real story page · steps 1 to 4: the example app's rows were indented from their heading and its menu had no spacing, now lined up · step 2 desktop: the “leads nowhere” message ran up against the side panel, now centered on the stage · steps 2 to 4 phone: the current screen's name was a heavy block, now a slim pill with the same tap height; the sheet's top line is quieter and closer to the question; what was sent back is big enough to tap · the real player on a phone cut 16px off the right of each screen, now it fits; its buttons have the weight they are drawn with | none | Step 1 shortens the second way's name to “Every category…”, while the real page writes it in full. Write it in full here too? · K20.6 says “found”. Drop one? |
| 1 | 2026-12-30 | 3bc5ea2 | partial 27c6:64ba 8c31:7ef8 1225:8dab d9f1:3895 dd53:5ed4 1a71:36be story@5=cf61 storybook@6=6aa1 | step 2, after keeping: the control was drawn already pressed with its card still open, which the player never shows; now it is outlined while the card is up, and the card sits where the player puts it · step 2: “Your answer” (after keeping) and “About this screen” (while choosing) were missing from the panel · step 1: the question and its ways now look as on a real story page, both names in full · phone: “The walk” sat far from its list · the real player kept the next control outlined while you point at what feels wrong; now only your part is marked · kit: What to press shows both moments, waiting and pressed; Player no longer overlaps itself on a phone or cuts off its last button | none | On a full-width list the card covers the names in the rows under the control until it is pressed. Fine, or should it sit at the bottom of the screen? |
| 1 | 2026-12-30 | 3bc5ea2 | 3bb89fa2 27c6:64ba 8c31:1b3f 1225:504d d9f1:a153 1a71:aae9 dd53:5ed4 story@5=cf61 storybook@6=6aa1 | step 3, the answer: the sent note now reads as the player sends it, and what was sent back, “About this screen” and the phone's walk were missing · step 4: it asked again for what the agent had just answered, now a new note, with the exchange above it as the player shows · step 4, before choosing: Send is the filled button, as in the player · the real player filled both Approve and Send, now only Approve · the real player said nothing when the answer came with a changed screen (hidden on a phone, where the panel is closed), now it says “Your agent answered” · Decided lists D-65 and D-66 · kit: new figure, You and your agent | none | The exchange stays first in the panel on every screen and grows with each note. Fold the older ones? |
