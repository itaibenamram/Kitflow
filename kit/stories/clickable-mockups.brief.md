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

As a product owner, I play a story in its storybook before it is built. Its main screen says which question it answers and comes in two ways to answer it, with the weak ones already sent back, and I keep one or point at what feels wrong. As a coding agent, I build from the screen that was kept, its question, and the path that was pressed.

## Screens

Starts from: Storybook › Home

1. **Press Play** on a story that waits for you, or on any story's page. (K20.1)
2. **Play the story, and choose the screen worth keeping.** (K20.2, K20.3, K20.9)
   Answers: Which of these is worth keeping?
   First: the screen itself, at its real size · One tap away: what was sent back and why, about this screen · Not here: checks, decisions, status
3. **Point at what feels wrong,** or say the question is wrong. (K20.4)
4. **Approve, with one answer for your agent.** (K20.5)
5. **A few words say how it plays:** what an agent writes, and what the build answers. (K20.6, K20.7)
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
- Games: their screens are pictures from the engine.

## Assumed

- Kitflow 0.45.0, together with the proof changes.
- This story's own main screen is drawn once: its composition was chosen on a sketch played inside a storybook (2026-12-30).

## Decided

- D-56 Once a story has links, a screen nobody can reach fails the build; stories approved earlier are not affected
- D-58 A link says only where a control leads, not what it changes
- D-59 A story's main screen names the one question it answers and is drawn in two arrangements; the owner keeps one before approving

## Open

- Approve the drawn screens, or mark changes on them.
