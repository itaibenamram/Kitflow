# Story map. Written by node kit/build.mjs: don't edit, change the briefs.
# Stories: number · name (slug) · status · epic, then the story's first sentence

1   Find any story by name in one calm storybook that scales (storybook-shell) · shipped · Storybook v2
    As a product owner, I open my app's storybook and it reads like one calm product: one bar, one theme switch, a sidebar I can collapse and search with a key, and every story called by its name.
2   Trust that every check was really verified (verified-checks) · shipped · Storybook v2
    As a product owner, I see which checks are proven, with the test or screenshot that proves them, and whether a story is really finished, without anyone keeping its status up to date.
3   See which Kitflow version a storybook was built with (kitflow-version) · shipped · Storybook v2
    As a product owner with Kitflow in several repos, I open a storybook and see at the end of its top bar which Kitflow it was built with, "Kitflow 0.10.0", so I can tell at a glance that a repo is running an old version.
4   Recognise Kitflow by its logo in the storybook and on GitHub (kitflow-logo) · shipped · Storybook v2
    As a product owner with several storybooks open, I spot the Kitflow one by the K in its browser tab, and the version tag at the end of its top bar now starts with the same mark.
5   See which stories each story builds on, and which build on it (connected-stories) · shipped · Context map
    As a product owner, I open a story and see what it builds on and what was built on top of it, each by name, with the checks or decisions it leans on.
6   See the whole product as one map of stories (map-page) · shipped · Context map
    As a product owner, I open one page and see every story of the product, grouped by epic and in the order they were made, so I know where a new idea lands before I ask for it.
7   Hear what a new story builds on before I approve it (context-scout) · for approval · Context map
    As a product owner asking for a new story, I hear before I approve it which earlier stories it builds on, changes or contradicts, with a quoted line from each as the reason.
8   Keep characters, places and ideas next to the stories that use them (cards-and-ideas) · for approval · Context map
    As a game designer, I keep each character, place, faction and item on a card next to the stories: who they are, what they want, their stats (pointing at the code that holds each number), and how they grow from story to story.
9   Draw a story from the app's full screens, and write only what changed (reusable-screens) · shipped · Real screens, visual stories
    As a product owner, I open any step of a story and see the whole screen a person would see, on the phone and on the desktop, never a loose part of it.
10  Read the rules my comments made, and where each story bent them (style-page) · shipped · Designer and rulebook
    As a product owner, I open the storybook and read the rules my comments made, grouped the way the agents read them, each with my own words and where I said them.
11  Open a story on its screens, with what needs me first and the builder's parts folded (visual-story-page) · shipped · Real screens, visual stories
    As a product owner, I open a story and see its screens at once, in order, on my phone or my desktop, with its true status above them and whatever needs my answer right below.
13  See what each piece of data is for, what drives it and what depends on it (data-model-page) · shipped · Story to product
    As a product owner, I see what the product knows, what drives what, and why each piece of data is there, in plain words and without reading a schema.
14  Find any story by the part of the product it belongs to, or by any word in it (sections-and-search) · shipped · Storybook v2
    As a product owner, I see my stories under the parts of the product I think in, such as Spending or Cards & accounts, with how far each part has come.
15  Ask the UI kit where a part is used and what needs attention, without leaving the story (kit-in-storybook) · shipped · Storybook v2
    As a product owner, I come back to the kit because it answers what I keep asking: where is this part used, what does a change to it touch, and what in the kit needs me.
16  Point Kitflow at your SQL files or Drizzle, and the data model stays true (ready-made-readers) · shipped · Story to product
    As a coding agent, I write one line in the kit's settings that says where the schema is, and the build reads it from then on.
17  Ask what is left, and get it in one answer (agent-commands) · shipped · Story to product
    As a product owner, I ask any agent "what's left?" and hear the same answer the storybook shows, without it reading every file first.
18  Draw screens from the kit's own parts, by name (named-parts) · shipped · Real screens, visual stories
    As a product owner, I see the kit's real parts on every new screen, and before I change a part I know which stories it changes.
19  Draw the kit in the app's own colors, font and corners (shared-look) · shipped · Story to product
    As a product owner, I approve screens in the colors, font and corners the app really has.
20  Press through the app before it is built (clickable-mockups) · for approval · Real screens, visual stories
    As a product owner, I press through a story the way a person would, on my phone or on a desktop, and then through the whole app, before any of it is built.
21  Write each story against the decisions already made (follow-decisions) · in development · Story to product
    As a product owner, I answer a question once and every later story follows my answer, or tells me that it wants to change it.
22  Link each kit part to its code (parts-in-code) · in development · Story to product
    As a coding agent, I know which component draws each part of a story before I write any code, so I reuse it and don't build a second one.

# Links: from → type → to (cites): why
agent-commands → builds on → verified-checks (K2.14)
agent-commands → builds on → sections-and-search
agent-commands → relates to → storybook-shell: its home shows the owner the same list
cards-and-ideas → builds on → connected-stories
cards-and-ideas → builds on → map-page
clickable-mockups → builds on → reusable-screens (D-24)
clickable-mockups → builds on → named-parts (K18.3)
clickable-mockups → builds on → visual-story-page
clickable-mockups → builds on → agent-commands
clickable-mockups → changes → visual-story-page: Play joins the strip of screens
clickable-mockups → changes → storybook-shell: the sidebar gets Try the app
connected-stories → builds on → storybook-shell
context-scout → builds on → connected-stories
data-model-page → builds on → map-page
data-model-page → builds on → connected-stories
data-model-page → builds on → visual-story-page
data-model-page → builds on → verified-checks
follow-decisions → builds on → agent-commands
follow-decisions → builds on → data-model-page
follow-decisions → builds on → connected-stories
follow-decisions → changes → storybook-shell: a decision on the Decisions page names what it is about and who follows it, and Needs you lists stories that follow a replaced one
follow-decisions → relates to → context-scout: the same goal, reached by the writer and reviewer who already run, without another agent
kit-in-storybook → builds on → storybook-shell
kit-in-storybook → builds on → sections-and-search
kitflow-logo → builds on → kitflow-version
kitflow-version → builds on → storybook-shell
map-page → builds on → connected-stories
named-parts → builds on → reusable-screens (D-24, D-25)
named-parts → builds on → kit-in-storybook (K15.7, K15.11)
named-parts → changes → kit-in-storybook: the part panel groups its stories, its count is exact for placed parts, and `ask part` gives a line to paste in place of the markup for a marked part (K15.7, K15.11)
parts-in-code → builds on → kit-in-storybook (K15.11)
parts-in-code → builds on → named-parts (K18.2)
parts-in-code → builds on → agent-commands (D-49)
parts-in-code → changes → kit-in-storybook: the part's panel and `ask part` name the component
parts-in-code → changes → named-parts: `ask part` has one more line (K18.2)
parts-in-code → changes → visual-story-page: one more closed row for builders (K11.5)
ready-made-readers → builds on → data-model-page (K13.8, K13.12)
reusable-screens → builds on → storybook-shell
sections-and-search → builds on → storybook-shell
sections-and-search → builds on → map-page
shared-look → builds on → kit-in-storybook (K15.9, K15.12)
shared-look → changes → kit-in-storybook: the Design kit page gets the Kit and app card, and its attention list and `ask attention` count the values that differ (K15.9, K15.12)
style-page → builds on → storybook-shell
style-page → builds on → verified-checks
verified-checks → builds on → storybook-shell
visual-story-page → builds on → storybook-shell
visual-story-page → builds on → verified-checks
visual-story-page → builds on → reusable-screens
