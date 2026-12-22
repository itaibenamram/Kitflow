# Style

How the Kitflow storybook looks and reads. Every rule here holds for every story, and each one cites the comment
it came from. Agents read this file in full before drawing a story, and a page that goes against a rule says so:
`deviation: S<n>, because …`. A deviation Itai accepts changes the rule. Tokens and parts: `kit.css` and
`kit.html`; one story's own choices: `stories/decisions.md`.

## Words

- **S1. Names, not numbers.** A story is always called by its name, or its `short:` name where space is tight; a
  number is never the only label, only a small mono tag beside the name. *(kit interview, Dec 1. D-3)*
- **S2. Say "unproven", never "claimed".** A check marked done without evidence that exists (a test, a
  screenshot, a commit) reads as grey "unproven", never as a warning. *(kit interview, Dec 1. D-13, D-15)*

## Layout

- **S3. The storybook owns the chrome.** Theme, width and navigation belong to the storybook; a page shown inside
  it never shows its own bar. *(kit interview, Dec 1)*
- **S4. Fixed columns never wrap.** IDs, dates, status and story columns keep one line; the text column takes the
  rest. *(kit interview, Dec 1)*
- **S5. Every list that can grow** has a filter, a sort and groups that fold. *(kit interview, Dec 1)*

## Look

- **S6. Status is a strip or a dot.** A thin color strip on the leading edge, or a dot, with the word on hover;
  never a badge in a list. *(kit interview, Dec 1)*
- **S7. Kitflow stays out of the way.** The Kitflow mark is the tab icon and leads the version tag, and that is
  all; the title and the look are the product's own kit. *(D-21, flow kitflow-logo)*

## Phone and feedback

- **S8. Keyboard first.** / or ⌘K searches, [ folds the sidebar, ← → page through stories. *(kit interview, Dec 1)*

## Retired

A retired rule keeps its number here with what replaced it, so old reviews still make sense.

## Keeping this file short

Each UI comment from Itai that holds beyond one story teaches this file once. Each time:

- **Update before adding.** A comment that sharpens a rule changes that rule; a new rule is only for a new idea.
- **Merge and tighten.** Two rules saying one thing become one. Wording gets shorter, never longer. A choice about
  one story's content is a `D-` decision in `stories/decisions.md`, not a rule here.
- **Cite the source** at the end of the rule: *(who, when, where: "their words, short")*.
- **Retire what Itai overturns** to Retired, with what replaced it. S-numbers are never reused.
- **Stay under 150 lines.** Past that, merge or retire before adding.
