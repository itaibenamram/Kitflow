# Style

How Relay looks and reads. Every rule here holds for every story, and each one cites the comment it came from.
Agents read this file in full before drawing a story, and a page that goes against a rule says so:
`deviation: S<n>, because …`. A deviation the owner accepts changes the rule. Tokens and parts: `kit.css` and
`kit.html`; one story's own choices: `stories/decisions.md`.

## Words

- **S1. Ids, models and money are mono** so they line up down a column. *(kit interview, Nov 28)*
- **S6. An agent asks one question at a time,** with the recommended answer already picked; never a form of
  questions. *(kit interview, Nov 28. Owner, Nov 30, on hand-off step 2: "one thing at a time, please")*

## Layout

- **S3. A work card changes in place;** it is never posted again further down the room. *(kit interview, Nov 28)*
- **S5. Three word buttons only:** primary (one per screen), plain, ghost. A small action on an item is an icon
  button with its name in a tooltip, 26px on desktop. *(kit interview, Nov 28. Owner, Nov 30, on hand-off step 3:
  "these are just buttons with less words")*

## Look

- **S4. The brand gradient is only on what is alive:** a running agent, a live room. Nothing idle carries it.
  *(kit interview, Nov 28)*

## Phone and feedback

## Retired

A retired rule keeps its number here with what replaced it, so old reviews still make sense.

- **S2, icon buttons (to Nov 30):** "icon buttons are 26px with the name in a tooltip". Merged into S5, which now
  says when an action is an icon (owner, Nov 30, hand-off step 3).

## Keeping this file short

Each UI comment from the owner that holds beyond one story teaches this file once. Each time:

- **Update before adding.** A comment that sharpens a rule changes that rule; a new rule is only for a new idea.
- **Merge and tighten.** Two rules saying one thing become one. Wording gets shorter, never longer. A choice about
  one story's content is a `D-` decision in `stories/decisions.md`, not a rule here.
- **Cite the source** at the end of the rule: *(who, when, where: "their words, short")*.
- **Retire what the owner overturns** to Retired, with what replaced it. S-numbers are never reused.
- **Stay under 150 lines.** Past that, merge or retire before adding.
