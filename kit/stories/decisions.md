# Decisions

| ID | Decision | Date | From |
|---|---|---|---|
| D-1 | Decisions are grouped by the story they were made in, not by product area | 2026-12-01 | flow-storybook-shell |
| D-2 | Created dates come from git (the brief's first commit); created: in the brief overrides it | 2026-12-01 | flow-storybook-shell |
| D-3 | Each brief may carry an optional short: name for tight columns; the title is the fallback | 2026-12-01 | flow-storybook-shell |
| D-4 | The folded sidebar is a 56px rail with a status dot per story, not hidden | 2026-12-01 | flow-storybook-shell |
| D-5 | (superseded by D-12) A check goes stale when the files in its story's Code hygiene change, not any file in the PR | 2026-12-01 | flow-verified-checks |
| D-6 | An unproven check counts as not verified everywhere | 2026-12-01 | flow-verified-checks |
| D-7 | (superseded by D-12) The verify reminder is a hook now; CI is a later opt-in | 2026-12-01 | flow-verified-checks |
| D-8 | In a shallow clone only "changed" is shown; "created" comes from the brief's created: field | 2026-12-01 | flow-storybook-shell |
| D-9 | Checks are grouped by story, with "Group by Status" as the alternative | 2026-12-01 | flow-storybook-shell |
| D-10 | "Built, not proven" shows in Needs you as soon as the PR merges, as one rolled-up line | 2026-12-01 | flow-verified-checks |
| D-11 | Proof is a kit setting, proof: off, show or require, show by default; Sunup uses require | 2026-12-01 | flow-verified-checks |
| D-12 | No stale detection and no post-commit hook in this version; replaces D-5 and D-7 | 2026-12-01 | flow-verified-checks |
| D-13 | Existing done rows read as grey unproven, never amber; the owner-facing word is unproven, not claimed | 2026-12-01 | flow-verified-checks |
| D-14 | (superseded by D-44) Under require, the gate fires when all checks are done or the story's PR has merged, not only on shipped | 2026-12-01 | flow-verified-checks |
| D-15 | (superseded by D-42) Evidence must exist: the test file and name, the screenshot file, the commit; otherwise the check is unproven | 2026-12-01 | flow-verified-checks |
| D-16 | A brief with no flow page is a story from the start; it opens to its rendered brief where the flow page will be, and never fails the build | 2026-12-01 | flow-storybook-shell |
| D-17 | (superseded by D-45) In a shallow clone proof doesn't judge by git: the build says so in one line, and under require the gate is off for that build | 2026-12-01 | flow-verified-checks |
| D-18 | (superseded by D-42) --record --sha records proof against a given commit, such as the squash commit on main; it must resolve | 2026-12-01 | flow-verified-checks |
| D-19 | The storybook shows the Kitflow version it was built with as plain text at the end of the top bar, and at the foot of the drawer on a phone; no update check | 2026-12-02 | flow-kitflow-version |
| D-20 | The version comes from the copied storybook.mjs, not the installed plugin, so an old kit/ reads as old | 2026-12-02 | flow-kitflow-version |
| D-21 | The Kitflow mark is the storybook's tab icon and leads the version tag; it is the only Kitflow branding in the chrome, and the title stays the product's | 2026-12-03 | flow-kitflow-logo |
| D-22 | The mark ships inside storybook.mjs as an inline SVG data URL, so a storybook stays one offline file; brand/ holds the source files | 2026-12-03 | flow-kitflow-logo |
| D-23 | (superseded by D-43) A story built across several PRs stays in development until the last part ships; until then the gate holds only checks marked done whose PR evidence, if any, has merged. Shipped holds every check | 2026-12-04 | flow-verified-checks |
| D-24 | An approved story keeps the version of each screen it was approved with; a changed screen is a new version | 2026-12-22 | flow-reusable-screens |
| D-25 | A missing or partial screen fails the build for stories not yet approved; the ones approved before this get one summary line, and their next version must pass | 2026-12-22 | flow-reusable-screens |
| D-26 | When a kit draws both devices, a step that shows only one says why, in the caption | 2026-12-22 | flow-reusable-screens |
| D-27 | The Designer's open questions for the owner show as one line each in Needs you on the home page, and leave once a newer review of that story is recorded | 2026-12-22 | flow-style-page |
| D-28 | A rule's row on the Style page shows its full text, on desktop and phone alike | 2026-12-22 | flow-style-page |
| D-29 | A link to a story that is only for approval, or only a brief, does not warn: planning ahead is the point | 2026-12-22 | flow-connected-stories |
| D-30 | The full-size screens stay on the story page under the strip: one scroll reads the whole story, and the strip is the shortcut | 2026-12-22 | flow-visual-story-page |
| D-31 | The map is one click away in the sidebar, under Home; home stays the storybook's first page | 2026-12-23 | flow-map-page |
| D-32 | A story name too long for its map card's two lines is cut in the middle at word breaks, so its start and end both show; the full name shows on hover and in the panel | 2026-12-24 | flow-map-page |
| D-33 | The agent proposes the sections once, from the stories, and the owner corrects the list; after that a new story picks one of them at its interview | 2026-12-29 | flow-sections-and-search |
| D-34 | A story without a section never fails the build: it shows under "Not yet placed" and the build warns | 2026-12-29 | flow-sections-and-search |
| D-35 | "Being built" on home lists only stories in development; shipped ones stay in their section | 2026-12-29 | flow-sections-and-search |
| D-36 | A part no story uses never fails the build; it is a line under Needs attention, since a new kit has many before its first stories | 2026-12-29 | flow-kit-in-storybook |
| D-37 | A kit page opened by itself shows a link to the storybook and never jumps there; agents and tests open the page alone | 2026-12-29 | flow-kit-in-storybook |
| D-38 | One command for all of Kitflow, `node kit/ask.mjs` and a verb; each module brings its own | 2026-12-29 | flow-data-model-page |
| D-39 | The agent proposes plain names, one-line sentences and areas once, the owner checks them once, and the build lists tables added since with no name | 2026-12-29 | flow-data-model-page |
| D-40 | A planned column that isn't in the code, or came out different, never fails the build; it shows on the column and in the build's list | 2026-12-29 | flow-data-model-page |
| D-41 | Games get only the written example of a save file's reader, since the game bundle is frozen | 2026-12-29 | flow-data-model-page |
| D-42 | A check is proven by a test, a walk or a screenshot that exists and a last run that passed. No commit is recorded; the one in an old record is read and ignored | 2026-12-29 | flow-verified-checks |
| D-43 | The build works out where a story stands after its approval: in development, built (not proven) or shipped. Nobody writes those words | 2026-12-29 | flow-verified-checks |
| D-44 | Under require, a check marked done and not proven fails the build at once, before the merge as well as after; checks still to build never do | 2026-12-29 | flow-verified-checks |
| D-45 | In a clone without its history, proof reads the same, named pull requests are taken as merged, and one warning says so | 2026-12-29 | flow-verified-checks |
| D-46 | The build may run the project's own Drizzle to print the schema. It loads the project's schema files and contacts no database | 2026-12-29 | flow-ready-made-readers |
| D-47 | (superseded by D-49) The answer to the story question is never cut at about 60 lines, the one exception to K13.16, because a cut answer hides checks | 2026-12-29 | flow-agent-commands |
| D-48 | The story question stays only if agents read less with it than with the story's own page and nothing gets worse; else only next stays | 2026-12-29 | flow-agent-commands |
| D-49 | The trial dropped the story question, so code starts from the story's own page, kit/stories/<story>.md | 2026-12-29 | flow-agent-commands |
| D-50 | A part the kit has marked fails the build when a story waiting for approval copies it by hand, unless the step gives a reason | 2026-12-29 | flow-named-parts |
| D-51 | A difference between the kit and the app doesn't stop the build; it stays listed until the owner says which one is right | 2026-12-29 | flow-shared-look |
| D-52 | A decision number that means two things fails the build for a story not yet approved; approved stories get one summary line | 2026-12-29 | flow-follow-decisions |
| D-53 | If the trial shows no clear difference, the number check and the list of who follows a replaced decision stay, and the lookup leaves the instructions | 2026-12-29 | flow-follow-decisions |
| D-54 | A linked component that is gone gives a warning and doesn't stop the build | 2026-12-29 | flow-parts-in-code |
| D-55 | If the trial shows no clear difference, the link, its check and ask part stay, and the list leaves the story's page | 2026-12-29 | flow-parts-in-code |
| D-60 | A pass on a test or a walk comes from running it. Results typed before this version keep counting and read typed | 2026-12-30 | flow-verified-checks |
| D-61 | Every proven check says how it was proven. Stand-ins and pictures are shown and counted, and never stop a build | 2026-12-30 | flow-verified-checks |
| D-62 | A walk presses the story's path in the running app, and what it must see can't already be there just before the last press | 2026-12-30 | flow-verified-checks |
| D-63 | Generated pages stay in Git, marked as generated | 2026-12-30 | flow-verified-checks |
| D-64 | How a project runs its tests comes first: its own kit/project.mjs, then the command in its brief, then the runners Kitflow knows. Kitflow reads the report, not the tool | 2026-12-30 | flow-verified-checks |
| D-56 | Once a story has links, a screen nobody can reach fails the build; stories approved earlier are not affected | 2026-12-29 | flow-clickable-mockups |
| D-58 | A link says only where a control leads, not what it changes | 2026-12-29 | flow-clickable-mockups |
| D-59 | A story's main screen names the one question it answers and is drawn in two arrangements, unless the owner has already chosen one; one is left before approval | 2026-12-30 | flow-clickable-mockups |
| D-65 | A note goes to a command that waits and ends; nothing runs between two notes, so any agent can listen and waiting costs nothing | 2026-12-30 | flow-clickable-mockups |
| D-66 | Notes and answers stay on this machine, outside Git; what a note decided is written in the story | 2026-12-30 | flow-clickable-mockups |
