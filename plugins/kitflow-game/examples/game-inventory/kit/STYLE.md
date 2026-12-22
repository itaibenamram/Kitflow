# Style

How the inventory game looks and reads. Every rule here holds for every story, and each one cites the comment it came
from. Agents read this file in full before drawing a story, and a page that goes against a rule says so:
`deviation: S<n>, because …`. A deviation the owner accepts changes the rule. Tokens and parts: `kit.css` and
`kit.html`; one story's own choices: `stories/decisions.md`.

## Words

- **S1. Numbers right-aligned, never wrapped:** stack counts and stats line up and keep one line. *(kit interview, Dec 15)*

## Layout

- **S2. Whole base pixels.** Every size is in base pixels and a whole number; nothing sits at a fractional
  pixel. *(kit interview, Dec 15)*
- **S3. The HUD hugs the edges** and stays inside the phone's safe area. *(kit interview, Dec 15)*

## Look

- **S4. A tier is never colour alone:** the slot also shows its pip count. *(kit interview, Dec 15)*
- **S5. Colours and sizes come from the theme,** never from `Color(...)` literals in UI scripts. *(kit interview, Dec 15)*

## Phone and feedback

- **S6. One way per input.** PC uses left-click, right-click and drag; phone uses tap, long-press and drag.
  *(kit interview, Dec 15)*
- **S7. 44 points to tap,** counting the gap around it. *(kit interview, Dec 15)*

## Retired


A retired rule keeps its number here with what replaced it, so old reviews still make sense.

## Keeping this file short

Each UI comment from the owner that holds beyond one story teaches this file once. Each time:

- **Update before adding.** A comment that sharpens a rule changes that rule; a new rule is only for a new idea.
- **Merge and tighten.** Two rules saying one thing become one. Wording gets shorter, never longer. A choice about
  one story's content is a `D-` decision in `stories/decisions.md`, not a rule here.
- **Cite the source** at the end of the rule: *(who, when, where: "their words, short")*.
- **Retire what the owner overturns** to Retired, with what replaced it. S-numbers are never reused.
- **Stay under 150 lines.** Past that, merge or retire before adding.
