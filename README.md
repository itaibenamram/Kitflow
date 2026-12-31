<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/lockup-horizontal-dark.svg">
    <img src="brand/lockup-horizontal.svg" alt="Kitflow" width="300">
  </picture>
</h1>

Turn a product into a **UI kit**, then turn the kit into **user stories**. Both are self-contained HTML pages that open offline. Every story also gets a markdown twin you can paste into a ticket.

Works in Cursor, Claude Code and Codex.

## Use it

| Type | What happens |
|---|---|
| `/kit` | No kit yet: a short interview in rounds, with a recommended answer for each question. Then a one-page brief to approve, then the kit. |
| `/kit` (kit exists) | Add parts, or show where the code drifts from the kit |
| `/kit update` | Brings the project to the newest Kitflow, says what reads differently, then offers what the project doesn't use yet, one feature at a time |
| `/story <what the user does>` | A short story brief to approve, then a page of screens drawn only with kit parts, plus `stories/<slug>.md` |
| `/story` + feedback | Version 2: a "what changed" table, and answered questions moved to "decided" |
| `/story` + a new issue on an approved or shipped story | The story is reopened: the old version is kept in `kit/history/` with a row in the brief's History, and the next version goes back for approval |

## Runs automatically

In Claude Code and Cursor, the plugin installs one hook. After every file the agent writes or edits (Claude Code's `PostToolUse` on Write, Edit and MultiEdit; Cursor's `afterFileEdit`), it runs `hooks/rebuild.mjs`:

- **A source file of a Kitflow kit** (`.html`, `.css`, `.svg` or `.md` under the kit's `src/`): it runs that kit's own `build.mjs` with Node, which rewrites the generated files in the kit folder. If the build fails, the agent sees the errors.
- **A CSS file the kit takes its look from** (the `look:` line below, and what that file imports): the same, so the screens follow the app.
- **Any other file:** it does nothing.

The build itself also opens the files your kit's parts name in `data-code` (Parts linked to your code, below), only to see that the name is still there. It copies nothing out of them.

`build.mjs` is a file in your project, so the hook runs code from the repo you have open, as `node kit/build.mjs` would. The build works offline: it reads your files and git history and calls no server.

Codex runs no hook: the plugin turns it off there, and the agent runs the build itself. Nothing else in Kitflow runs unless you ask for a kit, a story or a proof. To stop the hook, disable the plugin.

## What it writes in your project

```
kit/
  kit.brief.md         the approved answers every later step reads
  STYLE.md             the rulebook: numbered rules every story follows, each citing the comment it came from
  kit.css  icons.svg   the kit's look (base + your product's parts)
  build.mjs  validate.mjs  adapters.mjs  storybook.mjs  erd.mjs  screens.mjs  map.mjs  story-page.mjs
  pages.mjs  parts.mjs  search.mjs  model.mjs  model-page.mjs  look.mjs  kit-tokens.mjs  read-sql.mjs  read-drizzle.mjs  work.mjs
  ask.mjs              the same answers from a terminal, for agents: node kit/ask.mjs help (next, find, section, part, attention, screen, look, data, table, fields)
  fonts/               the app's font files, when the kit is linked to its font; a kit with fonts of its own keeps them here too
  src/kit.html         kit source        → kit/kit.html
  src/flow-*.html      story sources     → kit/flow-*.html
  project.mjs          optional, yours: changes a page before Kitflow reads it, adds your own checks, runs your tests your way
  schema.mjs           optional, yours: reads a schema that the schema: line can't
  src/model/<area>.md  optional: plain names for tables, and the tables stories plan
  src/screens/*.vN.html  the app's full screens, which stories start from → kit/screen-*.html
  src/screen-*.html    standalone screens → kit/screen-*.html
  stories/<slug>.brief.md   story brief (in the storybook from the start)
  stories/<slug>.md         markdown twin (generated)
  stories/checks.md         every check: ID | Check | Status | Flow
  stories/decisions.md      D-numbers for answered questions
  stories/epics.md          the storybook's chapters: each epic's number (or a short name), title and what it's for
  stories/sections.md       optional: the parts of your product, in order: | Section | Title | What it's for | Icon |
  history/flow-*.vN.html    past versions, each marked as past, linked from the brief's ## History
  parts.md             the kit's parts in short: rules, markup, classes, for agents (generated)
  map/map.md           every story and every link between them, for agents (generated)
  index.html           storybook: every story, the approval queue, checks and decisions
```

Open `kit/index.html` for the story of the app: one calm shell with one bar and one theme switch. Home opens with four numbers (stories, checks done, open questions, what waits on you), then what needs you and what is being built, then filters (status, epic, preset) and one folding chapter per epic from `stories/epics.md`, with stories that have no epic under "Not yet placed". Each story is one line with its status as a colored strip, its facts, and its created and changed dates from git. A story that is only a brief so far (`stories/<slug>.brief.md`, no screens drawn yet) is there from the start: in its epic's chapter, under what needs you while it waits for approval, marked "brief, no screens yet", and it opens to the brief itself. Once its flow page is drawn, it opens to that. The sidebar folds to a rail with `[`; `/` or ⌘K searches stories, checks, decisions, rules and kit parts from anywhere, and Enter on a check opens its story at the step that cites it. The kit and every story open inside the shell at full height, without their own bar, and follow the storybook's theme; opened alone they keep it. Checks and decisions are grouped by the story they belong to, and a decision marked "superseded by D-n" is struck through. Stories are called by name everywhere, and a link a page writes as "Flow 7" is drawn with that story's name. On a phone the sidebar is a drawer and tables become stacked rows. The top bar ends with the Kitflow mark and the version the storybook was built with ("Kitflow 0.12.0", at the foot of the drawer on a phone), and the mark is the browser tab's icon; the title stays your product's, so a repo that hasn't taken newer assets is easy to spot; it is plain text and never checks for updates. No server needed.

**Sections and search.** Past a dozen stories, group them by the part of the product they belong to: one row each in `stories/sections.md` (`| Section | Title | What it's for | Icon |`), and `section: <id>` in a brief. The sidebar, home and the map then follow your sections, in your order, each with a bar of how far its stories are; "Group by" goes back to epics. Past 30 stories sections start folded, except the open story's and any that waits on you. A story with no section shows under "Not yet placed" with a warning, never an error, and a kit with no `sections.md` groups by epic. Search takes any words in any order, matches the start of a word in a story's name, section, text or steps, and shows the line it found.

**The same answers in a terminal.** `node kit/ask.mjs find <words>` prints what the search box finds, in the same order, and `node kit/ask.mjs section <name>` a section's stories with their status, proof and file. It reads the kit's own files when asked, never your code, and writes nothing. The first line is the answer; long answers stop at about 60 lines (`--all` prints the rest), `--json` is for tools, and a name it doesn't know lists the closest ones and exits 1.

**Decisions hold for later stories.** An answered question is a row in `stories/decisions.md`, with an optional last column, About: tables or plain words (`limits, agents`). A brief cites the numbers it follows under `## Follows`, `- D-12`, and asks before it changes one, `- changes D-9: agents may lower a limit`, with a question under Open that names it; without the question the build stops. The Decisions page then shows what each one is about, what it replaced and which stories follow it, and a story's page lists its earlier decisions in the list's own words. Mark a replaced row `(superseded by D-16)`, and approved stories that still follow the old one show under Needs you until they cite the new one. `node kit/ask.mjs decisions <story, table or words>` lists the decisions that touch it, best match first; it goes by words, so without a name it lists them all. A number that means something else in a story than in the list fails the build while the story isn't approved; approved ones get one summary line. The build compares words and numbers, and whether two decisions disagree is for a reader: the writer and the story reviewer hold each story against the list.

**What is left.** `node kit/ask.mjs next` lists every story with something left, by what has to happen: fix a failed check, prove a done one, build, or wait for the owner. `node kit/ask.mjs next <story>` lists that story's checks left and why each isn't proven. The status and counts are the storybook's own. It needs no issue tracker, no pull requests and no git; where there is git, it knows merges made on GitHub, GitLab, Bitbucket and Azure DevOps.

**Your own pages in the sidebar.** `pages: { Release plan: plan.html, Review: review.html }` in `kit/kit.brief.md` lists pages your project writes into the kit's folder itself. They stand under More pages and open inside the storybook. The build only links to them: it never writes, checks or changes them, and it warns when one isn't there.

**Your own part in the build.** A project that needs something extra writes `kit/project.mjs` and keeps Kitflow's scripts as they are:

```js
// The page Kitflow reads in place of the file, for markup you fill in yourself. Not called for the kit page.
export function page(source, { name, slug, type }) { return source; }
// Your own checks, printed with Kitflow's. They add errors and warnings, and can't take one away.
export function check({ pages, stories, checks, decisions, tables }) { return { errors: [], warnings: [] }; }
// For node kit/verify.mjs: your tests' results (null for one Kitflow runs itself), your app, and a signed-in page.
export async function runTests(tests, { root }) { return tests.map(({ file, name }) => ({ state: "pass", why: "" })); }
export async function startApp({ root }) { return { url: "http://localhost:3000", stop() {} }; }
export async function signIn(page, { app }) { await page.goto(`${app}/login`); }
```

All are optional. The build, the checks, `ask.mjs` and the screenshots all read a page through `page`, and what it returns has to pass every rule. `check` may be async. Its facts are plain: `pages` `{ name, html }`, `stories` `{ slug, title, number, status, version, steps: [{ number, title, checks }] }`, `checks` `{ id, check, status, story }`, `decisions` `{ id, decision, story }`, `tables` `{ name, built, columns }`. An update never touches the file, and a mistake in it stops the build with its name. Something that has to run before or after the build goes in your own command around `node kit/build.mjs`.

**Links to outside.** Pages are self-contained, so a link to another site fails the build. `outside_links: [https://example.com/tool]` in `kit/kit.brief.md` lists the exact addresses a page may link to. Images, styles and scripts from outside always fail.

**The kit answers questions.** Name each part of `kit/src/kit.html` once, `<figure data-part="toast"><h3>Toast</h3>`, and the build works out which steps draw it. The kit page then shows "Used in 14 stories" under each part and starts with what needs attention: parts no story uses, classes stories draw that the kit doesn't explain, parts that look alike, parts with no name. It never fails a build. A part opens beside the page you are reading, so you keep your place, and the kit, map and rules pages have a way back to the story you came from. Agents ask the same with `node kit/ask.mjs part <name>` and `node kit/ask.mjs attention`. A web kit's count goes by the part's class, so it is an estimate, until the part is placed by name; a game kit's is exact.

**Parts linked to your code.** Name the component that draws a part, `<figure data-part="toast" data-code="src/ui/toast.tsx#Toast">`, and the kit page, each story that draws it, its markdown twin and `node kit/ask.mjs part toast` all say so. So the agent that builds the story can reuse your component instead of writing a second one. Every build checks that the file and the name are still there, and warns when they moved. The agent is told to add the links as it builds. A missing one only means that the next agent has to look.

**Screens drawn from the kit's own parts.** Mark a part once on the kit page, `<kit-part name="toast">` around its markup and `<kit-slot name="words">` where words go, and stories place it with `<kit-part use="toast" action="Undo">Link copied</kit-part>`. The build draws the kit's own markup with those words and stops at a part, place or look that doesn't exist, a needed place left empty, and, in a story for approval, a marked part copied by hand with no reason. Change the part and every story for approval takes it; an approved story keeps the part it was approved with (`kit/src/approved-parts.json`, commit it) until its next version. Colors and sizes still change everywhere. The part's panel says which is which before you change it. `node kit/ask.mjs part <name>` prints the line to paste, and `node kit/ask.mjs screen <name>` does the same for an app screen, with every place a step can fill. Nothing has to move at once: a part nobody marked works as before, and `node kit/ask.mjs attention` names the most used ones left. Web kits only; a game's parts are pictures already placed by name.

**The data model, in every story.** Right under a story's screens stands what data drives it: its tables from left to right by what drives what, each new, changed or used as is, in its area's color. Each step lists the fields its screen shows or fills in, numbered as on the screen; the Data switch, or N, takes the marks off. A table opens in a panel over the story and says where it started (the story and the check that asked for it), what drives it, and which tables, stories and screens depend on it, so you know what a change would touch before you ask for it. "Simple" reads in plain words; "Technical" is the columns, types, keys, rules and SQL. **Data model** in the sidebar shows the whole product as at most twelve areas and what feeds what, and lists the tables no story explains. Search finds any table or field by its plain or real name.

**Where the schema is** takes one line in `kit/kit.brief.md`: `schema: { sql: db/migrations }` for SQL files (PostgreSQL, MySQL, SQLite), or `schema: { drizzle: drizzle.config.ts }` for Drizzle, which is asked to print its schema. The build reads it again by itself when those files change, and never connects to a database. Any other storage works with a small script of your own, `kit/schema.mjs` (worked ones in `core/references/schema-reader.md`: a document store with no foreign keys, a game's save file). Tables a story plans are lines in `kit/src/model/<area>.md`; once the code has them, built stands beside planned and the build prints what came out different, without failing. Before any code, the plans alone make the page. An old story gets its picture with no edit when the build finds its tables, and stays as it was when it names none.

Agents ask the same model: `node kit/ask.mjs data <story>` prints a story's tables and columns, `table <name>` everything that depends on a table, and `fields <story> <step>` a step's fields as kit markup already tied to their columns.

**One look for the kit and the app.** `look: src/styles/tokens.css` in `kit/kit.brief.md` names the app's style file, or several in the order the app loads them. The Design kit page then shows each value where the kit and the app differ, side by side. That is never an error: you say which side is right. In `kit.css`, `--r-lg: app(--r-tile);` takes the value from the app, so every screen is drawn with it, in light and dark, with the app's real font when its files are in the project. `node kit/ask.mjs look` prints the lines to paste. When the app's file changes, the next build draws every page again and says what changed; when a link no longer holds, the build stops. No app yet? `node kit/build.mjs --start-look src/look.css` writes the kit's values as the app's first style file. It reads CSS variables, with any framework or none; it can't read Sass, or a theme set in JavaScript.

**STYLE.md, the rulebook.** Kit-build starts `kit/STYLE.md` from the brief's house rules; after that, each UI comment the owner makes that holds beyond one story becomes a numbered rule there (S1, S2, …), grouped as Words, Layout, Look, and Phone and feedback, and ending with its source: *(who, when, where: "their words")*. A choice about one story stays a `D-` decision. Rules are sharpened before new ones are added, an overturned rule moves to `## Retired` with what replaced it, numbers are never reused, and the file stays under 150 lines; the build warns when it doesn't. `style: ../STYLE.md` in the kit brief keeps it somewhere else, relative to the kit folder.

**The Designer.** Kitflow ships a Designer agent (`agents/designer.md`) that keeps the rulebook and holds stories to it, always started fresh so `STYLE.md` is its only memory. In *review mode*, after the story reviewer and before the owner sees a first drawing, it screenshots every frame (`node <plugin>/assets/shots.mjs kit <slug>`, Playwright, into a git-ignored `kit/.shots/`), judges them against `STYLE.md` (whether each screen is real and whole is the story reviewer's job, settled before it starts), fixes looks and words itself, and records the review in the brief's `## Design review` table: version, date, the STYLE.md commit it judged against, a fingerprint of each step and base screen it saw, what it fixed, each `deviation: S<n>, because …`, and the questions only the owner can answer (with the tracker on, also as one PR comment). In *learn mode*, story-revise hands it each UI comment that holds beyond one story, and it turns that comment into a new or sharper rule, committed in that story's pull request. The writing agent reads `STYLE.md` before drawing and lists the rules it leans on in the hand-over. The build warns when a story goes for approval with no design review of its version, or when a step is new, or drawn on a base screen that is new, since the review; `designer: off` in the kit brief turns the Designer off and keeps the rulebook.

**The Style page.** With a `STYLE.md`, the storybook gets a Style entry under Decisions: every rule in its group with its full text and the words it came from (a story the source names is a link), "bent in N stories" on a rule a story's newest design review deviated from, opening to each story, its version and why, and the retired rules folded at the end. Search finds a rule by its number or words. Each story page shows its newest design review as one chip row (fixed, deviations, questions for you, the STYLE.md commit) that opens the three lists, or "review out of date" in grey once the screens changed; the Designer's questions also ride on the story's line under Needs you.

**Cheap to revise.** Most of a story's cost is its rounds of feedback, not its first drawing. Two fresh reviewers look at the first drawing. After that the review's fingerprint tells the build which steps changed, and the writing agent checks those itself (`shots.mjs kit <slug> --changed` takes pictures of only them). Fresh reviewers come back for a step or base screen nobody has reviewed, and once more before the code is written, for the steps that changed. Until the owner first approves a story, feedback edits it in place with a short list of what changed; old versions are kept only once one was approved.

**One pull request per story.** The brief, the drawing, the feedback, the rules it taught and the code share one pull request. The owner approves by saying so and merges once. After the approval nobody writes a status: the build works it out from the checks and the pull requests named in the brief. *In development* while a check is still to build or a pull request is open, *built, not proven* when everything is done and a check has no proof, *shipped* when every check is proven and every pull request has merged. A project without pull requests says `prs: none`.

Two optional brief fields feed it: `short:` (a short name for tight columns) and `created:` (YYYY-MM-DD, when git can't tell, as in a shallow clone). In `checks.md` and `decisions.md`, write a bar inside a cell as `\|`; a row with too many cells is a build warning that names its ID.

Run `node kit/build.mjs` to rebuild and check everything. It fails on outside links, raw colors, captionless parts, stories without checks, and similar mistakes. URLs in prose and code samples are allowed. Standalone mockups with `<meta name="kit:type" content="screen">` appear under **Screens** in the storybook. The build also holds every story to the parts agents tend to skip: a brief that matches its page (version and status), a Code hygiene section on blueprint and delta stories, the tables behind its screens (or a Data model diagram) when the brief says `stores_data: yes`, and where the person starts (`data-from` on step 1). An approved story written before a rule only warns; its next version must pass.

**A story opens on its screens.** Every story page has the same order, whoever wrote it: its name with one line of facts (status, proof, epic, issues, PRs, past versions), the story in a sentence, then a strip with every screen, small and in order. Under it, "For you" holds the approval and the open questions, and isn't there when nothing waits. The full screens follow, with a bar to go from one to another; then what changed, what was decided and what was left out; and a closed row for each part only builders need ("Edge cases, 8 cases"). On a phone the strip swipes and the first screens are still on the first view. The build arranges the page, so stories written before this get it with the next build, with no change to their source. It also writes every status word, the story's from its brief, its checks and its merged pull requests, and each check's from `checks.md`, so a page never says "approved" about something that shipped.

**Quiet in Git.** The first build writes `kit/.gitattributes`: built pages fold away in a pull request's diff and never merge line by line (after a merge, build again and commit), and two stories' new checks and decisions merge by themselves. The file is yours to change.

**Full screens, written once.** A story shows the whole screen in every step that has one, and an agent writes only what changed. The app's screens live in `kit/src/screens/<name>.v<N>.html`, for desktop and phone; a step says `<kit-screen use="room@1">` and fills the places that differ, and markup used twice is a named `<kit-piece>`. The build puts the full pages together, so they stay plain HTML. It fails on a step with no screen, a frame that isn't one of the app's screens, and a class the kit doesn't have, unless the step gives a reason, which the owner reads in the caption. It also stops when a story for approval types again what another step, screen or story already draws, or redraws a list without part of what it showed; the message names the original and the line that places it. An approved story keeps the screen version it was approved with; when a story ships, the agent brings the screens up to date for the next one. The storybook lists every screen with the stories drawn with it. On a phone a story page fits the screen: phone frames shrink to fit, and a desktop frame keeps its layout and pans inside its own box. Stories approved before this are counted in one line until their next version.

**Proof you can believe.** An agent proves a story with one command: `node kit/verify.mjs <story>` runs each check's test the way the project runs its tests and records only what it saw, in the same pull request as the code. A test needs only the check's ID in its title. It answers in one line per check, with what went wrong and the command to run next. For anything a person does on screen, a **walk** in the story's brief presses the real app: `- H11.7: press "Add a note" > type "Note" "Dinner {new}" > press "Save" > reload > see "Dinner {new}"`. It passes only when it ends on words that weren't there before, so a button that does nothing fails. Nobody types a pass for something that can run.

A check is *proven* when its evidence exists and its last run passed; marked done without that it reads grey *unproven*, and a failed one is the only red. A proven check says how when it is less than a real run: on *stand-ins* (part of the app was replaced), by *picture* (somebody looked at a screenshot, which shows looks only), or *typed* (nothing was run, as in every record before 0.45). Each story counts them in one sentence: "4 of 6 proven (1 on stand-ins) · 1 unproven · 1 failed". What Kitflow can't judge is whether a test is a good one, so the story reviewer reads them.

Set `proof:` in `kit/kit.brief.md`: `show` (the default) shows all this and prints one summary line; `require` also fails the build while a check marked done is unproven or any check failed, before the merge as well as after; checks still to build never fail it, and unproven checks only warn in a story that names no pull request yet or merged before you turned it on. A failed check always fails it, and `prs: none` is held like any other story. `off` is the storybook without proof. Rows written by older versions still count, with their commit or without the two columns.

**In any repository.** Vitest, Jest, Playwright, `node:test` and game engines need nothing. For any other language, or a test script of your own, one line in `kit/kit.brief.md` says how: `verify: { test: "pytest {file} -k {name} --junitxml={report}" }`, or `test_py`, `test_go` and so on for one kind of file. Kitflow reads the JUnit report, which nearly every test tool can write, so it knows which test ran. What a line can't say goes in `kit/project.mjs`: `runTests`, `startApp`, `signIn`. `node kit/verify.mjs --setup` prints what it can run here, your own scripts and the line that is missing.

**In CI,** `node kit/verify.mjs --all` runs every proven check again, records nothing, and fails when one no longer passes. Walks need the app: `--app http://localhost:3000`, or `verify: { app: http://localhost:3000, start: npm run dev }` in `kit/kit.brief.md`, and Kitflow starts and stops it.

Merges are read from git, so a CI job that builds the kit must check out with `fetch-depth: 0` (`actions/checkout` fetches only the last commit by default). In a clone without its history the build says so in one line, and takes named pull requests as merged, except the one it is building. `proof: require` holds every story there, also one that merged before it was turned on. A merge git can't recognise (a rebase, or a squash whose title lost its number) leaves the story in development: write `prs: none`.

**Connected stories.** A brief's `depends_on` names the stories it builds on, with any check or decision it leans on in brackets: `depends_on: [flow-household-members (H8.6, D-53)]`. Other links go in a `## Connects to` list in the brief: `- changes flow-x: why`, `- relates flow-x`, or `- conflicts flow-x: why`. Each story's header shows them both ways, every story by name: "Builds on" and "Built on by", "Changes" and "Changed by", "Relates to", and "Conflicts with" in the warning tone. Past five names the rest fold behind "N more" (three on a phone). A conflict is one line under Needs you until a decision is cited on it (`conflicts flow-x (D-12)`). The build checks every link: under `## Connects to` a story, check or decision that doesn't exist, or an unknown type, is an error; in `depends_on` it is a warning, because older briefs name stories never written down. It also writes `kit/map/map.md`, every story in two lines and every link in one, which an agent reads instead of opening every brief. The storybook's **Map**, under Home in the sidebar, shows every story at once: a lane per epic, a card per story in number order with its status and "built on by N"; a name too long for its card is cut in the middle, whole on hover. Pick a story, or find it with `/`, to draw what it builds on and what was built on it; Status and Epic fade the rest without moving a card. On a phone the map is a timeline per epic, and a story opens in place with its links as rows.

**Issues and epics (opt-in).** Set `tracker: { kind: github, repo: owner/name }` in `kit/kit.brief.md` (GitLab: `kind: gitlab` and `host:`) and every story names its epic and the issues it covers, shown as linked chips on the page and in the markdown twin. The build stores numbers only and never calls the tracker, so it still works offline. With the tracker on, the agent reads the issue with your own `gh` or `glab` when it is installed, and the Designer posts its review as one comment on the story's pull request. Leave it `off` (the default) and nothing changes.

## Inside the repo

The repo is one marketplace with two plugins: `plugins/kitflow/` (web) and `plugins/kitflow-game/` (Godot and three.js games); the parts every Kitflow plugin shares live once in `core/` and are copied into each plugin by `node scripts/sync-core.mjs`, because an installed plugin can only read files inside its own folder.

| Part | Role |
|---|---|
| `core/assets/` | `build.mjs`, `validate.mjs`, `storybook.mjs`, `erd.mjs` (data model diagrams), `screens.mjs` (full screens), `map.mjs` (links between stories), `search.mjs` (the search), `model.mjs` and `model-page.mjs` (the data model), `read-sql.mjs` and `read-drizzle.mjs` (the schema), `look.mjs` (the app's look), `kit-tokens.mjs` (stand-ins for values a kit names its own way), `parts.mjs` (where a kit part is used and what needs attention), `work.mjs` (what is left to do), `verify.mjs` (runs a story's proof), `walk.mjs` (presses the real app), `ask.mjs` (answers from a terminal): the build, the rules, the storybook; `kit.base.css` and `icons.base.svg`, the look of every page |
| `core/skills/story-revise` | Feedback edits a story in place until it is approved, then becomes version N+1; changed and decided sections |
| `core/skills/verify` | On request: how to prove a story's checks, the words of a walk, and what the records mean |
| `core/skills/kit-update` | `/kit update`: the plugin, the project's scripts, what the new version finds, then new features one at a time |
| `core/assets/update.mjs` | Runs from the plugin: what an update would change, and doing it. `whats-new.mjs` holds one row per version (what's new, what may need a hand, what to offer), `releases.json` the ids of every released script. **A release that a project would notice adds its row to `whats-new.mjs`** |
| `core/references/` | Tool names per harness, the approval gate every interview ends with, the `STYLE.md` template, and how to write a project's schema reader |
| `core/hooks/rebuild.mjs` | Rebuilds the kit after an edit in `kit/src/` |
| `plugins/kitflow/skills/kit-interview` | Repo scan, rounds of questions, `kit.brief.md`, approval |
| `plugins/kitflow/skills/kit-build` | Copies `assets/`, sets tokens, writes the kit page, builds, review |
| `plugins/kitflow/skills/kit-drift-audit` | Where existing code disagrees with the kit, and what to do about it |
| `plugins/kitflow/skills/story-interview` | Picks ux, blueprint or delta; writes `<slug>.brief.md`; approval |
| `plugins/kitflow/skills/story-build` | Writes the story page, registers checks, builds, review |
| `core/agents/designer.md` | The Designer: reviews drawn stories against `STYLE.md` and turns UI comments into rules |
| `core/assets/shots.mjs` | Screenshots of a story's frames, for the story reviewer and the Designer |
| `plugins/kitflow/agents/` | Fresh-eyes kit and story reviewers |
| `plugins/kitflow/assets/` | The copies of `core/assets/` |
| `plugins/kitflow-game/` | The game plugin: game interview (`assets/scan.mjs` names the engine and reads its project file), mechanic and screen-flow stories, `assets/game.css` (added to the base look) |
| `plugins/kitflow-game/assets/engines/<engine>/` | One engine adapter per game engine (`godot/`, `three/`): `engine.mjs` (the kit's parts, capture, the test runner), `drift.mjs`, `gen.mjs` (writes the kit), `scan.mjs`, `templates/`. The brief's `engine:` picks it; nothing outside `engines/` names an engine |
| `examples/game-inventory/` | A small Godot 4 game (`game/`) and its kit (`kit/`): the reference for every game rule |
| `examples/three-inventory/` | The same game on three.js (`game/`: plain ES modules, UI as HTML over the canvas) and its kit (`kit/`): the same mechanic story, proven by Node tests |
| `examples/relay/` | A complete kit with a ux story and a blueprint story |
| `plugins/*/examples/` | Copies of the examples' sources, so an installed plugin's skills can open them. Edit `examples/`, then run `node scripts/sync-core.mjs` |

A plugin whose kit is not an HTML page puts `kit-render.mjs` next to `kit/build.mjs`; the build then takes `kit.html` from its `renderKit()` instead of `src/kit.html`. The web plugin has none.

## Install

Kitflow is a plugin, and this repo is its marketplace. Install it once instead of copying it into each project: a copy drifts from this repo, and agents working in that project take it for project code.

**What it needs.** Node on the PATH: the build and the hook are Node scripts, with nothing to `npm install`. Git, for dates, history and proof. Playwright is optional for web kits: it takes the screenshots reviewers look at, and without it they read the page's HTML instead. Games need more, listed under "Install for a game" below.

**Claude Code**, from any project:

```
/plugin marketplace add itaibenamram/kitflow
/plugin install kitflow@kitflow
```

**Updating.** Kitflow is in two places: the plugin, and the copy of its scripts in each project's `kit/` folder. `/kit update` does both, in Claude Code, Cursor and Codex: it updates the plugin where it can, copies the scripts, rebuilds, settles what the new version finds, and then offers the features the project doesn't use yet, one at a time. Your brief, stories and `kit.css` stay as they are. The script behind it runs from the plugin: `node <plugin>/assets/update.mjs kit` only says what would change, and `--apply` does it, compares the build before and after (new errors, new warnings, stories whose status changed) and prints how to undo it. It stops when a script was edited in the project, which it knows from a list of every released copy. A project that needs a build of its own around Kitflow keeps Kitflow's scripts, unedited, in a folder below the kit's (`kit/vendor/kitflow/`) and imports them from there; the update then changes only that folder.

The plugin alone: Claude Code doesn't auto-update third-party marketplaces unless you turn it on (`/plugin` → Marketplaces → kitflow). To update by hand, run `claude plugin update kitflow@kitflow`. A new version reaches you only when `version` in `plugins/kitflow/.claude-plugin/plugin.json` changes, so every release bumps it.

**For everyone working in a project.** Commit this to the project's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "kitflow": {
      "source": { "source": "github", "repo": "itaibenamram/kitflow" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": { "kitflow@kitflow": true }
}
```

When someone trusts the folder, Claude Code adds the marketplace. If `/plugin` says Kitflow isn't installed there yet, run `claude plugin install kitflow@kitflow --scope project` once. To pin Kitflow, add `"ref"` (a branch or tag) or `"sha"` (a full commit) to `source`.

**Claude Code on the web.** Cloud sessions don't add marketplaces that a repo declares. Add `itaibenamram/kitflow` once under your account's plugins ([claude.ai/customize/plugins](https://claude.ai/customize/plugins)), and the project's `enabledPlugins` turns it on.

**Cursor:** copy or symlink `plugins/kitflow/` into `~/.cursor/plugins/local/kitflow` and pull to update. On a Cursor Teams plan, an admin can import this repo as a team marketplace.

**Codex:** add `plugins/kitflow/` as a local plugin. Its skills are in `skills/`.

**Moved in 0.13.0.** The web plugin now lives in `plugins/kitflow/`, not at the repo root. If your Cursor link or Codex local plugin points at the repo root, Kitflow stops loading after you pull 0.13.0 or later, with no error. Point it at `plugins/kitflow/` instead (for Cursor: `ln -sfn <repo>/plugins/kitflow ~/.cursor/plugins/local/kitflow`). Claude Code installs from the marketplace are not affected.

**Install for a game.** Kitflow comes as two plugins from the same marketplace. `kitflow` is for web apps: its kit is an HTML page. `kitflow-game` is for Godot and three.js games: its kit lives in the engine (a Godot Theme and kit scene, or for three.js a `theme.css` and a kit page over a three.js canvas, which the storybook shows as PC and phone screenshots), and its stories are mechanics (rules as states and numbers) and screen flows, proven by the engine's tests (headless GDScript, or Node tests for three.js). Both share the same storybook, checks, decisions and proof. A game project installs only the game plugin:

```
/plugin marketplace add itaibenamram/kitflow
/plugin install kitflow-game@kitflow
```

In `.claude/settings.json`, enable `"kitflow-game@kitflow": true` instead of `kitflow@kitflow`. If both are installed, the game skills take over in any folder with `project.godot`, a `package.json` that depends on `three` when the product is a game (a website with a 3D scene stays with `kitflow`), or a brief that says `engine: godot` or `engine: three`. For Cursor and Codex, use `plugins/kitflow-game/` the way the web plugin uses `plugins/kitflow/`.

A game kit needs Godot 4 on the PATH (or `GODOT=<path>`). `node kit/capture.mjs` draws the kit scene with a real renderer to take its screenshots: on a desktop it opens a window for a moment; on a server or in CI it runs under `xvfb-run` (install `xvfb`), because Godot's `--headless` mode draws nothing. Mechanic tests run with `--headless` and need no display.

A three.js kit needs `three` installed in the game (`npm install`) and Playwright where capture runs (`npm install --no-save playwright@1.63.0 && npx playwright install chromium`). `node kit/capture.mjs` serves the game folder, opens the kit page in headless Chromium at the base size with the device scale set to the whole number, and uses the software renderer: no GPU and no display. Mechanic tests are the game's own Node tests (`node --test`, or Vitest when the game uses it).

**Optional companions.** Kitflow works without any of these, and nothing installs them for you:

| Plugin or skill | What it adds |
|---|---|
| `kitflow-game` (this marketplace) | Kits and stories for Godot and three.js games. The web plugin's skills name it only to leave game projects to it |
| `frontend-design:frontend-design` | A design lens the Designer loads when it is installed |
| `audit-suite:make-interfaces-feel-better` | A second lens for the Designer, on polish and small details, also only when installed |

Without the two lenses the Designer judges by `STYLE.md` alone, and `STYLE.md` wins where they disagree.

**Tell the project's agents.** Add one line to the project's `CLAUDE.md` or `AGENTS.md`, so an agent there knows where Kitflow comes from:

```
Kitflow (UI kit and user stories in kit/) is a plugin from github.com/itaibenamram/kitflow. Fix Kitflow bugs there, as issues or PRs, not in this repo.
```

### What stays in the project

Only the kit. `kit/build.mjs`, `validate.mjs`, `storybook.mjs`, `erd.mjs`, `screens.mjs`, `map.mjs`, `story-page.mjs`, `pages.mjs`, `parts.mjs`, `search.mjs`, `model.mjs`, `model-page.mjs`, `look.mjs`, `kit-tokens.mjs`, `read-sql.mjs`, `read-drizzle.mjs`, `work.mjs` and `ask.mjs` are copied in on purpose, so `node kit/build.mjs` runs in CI and for anyone without the plugin. Nobody edits them. `/kit` and `/story` copy them again when the plugin is newer, and the storybook's top bar names the version they came from.

## Develop Kitflow

Fix Kitflow here. Shared code is edited in `core/` only; run `node scripts/sync-core.mjs` to copy it into each plugin and into `kit/`, `examples/relay/` and `examples/game-inventory/kit/` (the tests fail while a copy differs). Release by bumping `version` in all six manifests (`plugins/kitflow/` and `plugins/kitflow-game/`, each with `.claude-plugin/`, `.cursor-plugin/` and `.codex-plugin/`) and `KITFLOW_VERSION` in `core/assets/storybook.mjs`; `tests/plugins.test.mjs` holds them equal.

- **Claude Code:** `claude --plugin-dir ./plugins/kitflow`. Check the manifests with `claude plugin validate .`.
- **Cursor:** symlink `plugins/kitflow/` into `~/.cursor/plugins/local/kitflow`.
- **Codex:** add `plugins/kitflow/` as a local plugin.
- **Tests:** `node --test tests/*.test.mjs`. `tests/web-output.test.mjs` holds the web build's output to a fixture; refresh it with `UPDATE_FIXTURES=1` only for a change meant to alter the output.
- **Tests of the instructions:** `tests/instructions.test.mjs` looks up every file, skill, step and option the skills name, and fails on an install with no version. `tests/interview-answers.test.mjs` builds a new kit from every answer the interviews offer; a new question or option also goes in `tests/interview-answers.mjs`. `tests/nothing-checked.test.mjs` runs each script with a mistyped option and with nothing to check, and each must fail; a new script with a command line is listed there.

CI (`.github/workflows/test.yml`) runs the Node tests with Playwright, and the Godot example for real: Godot 4.8-stable pinned, `--import` with no errors, the headless GDScript tests, `xvfb-run` capture (the committed `kit/shots` must come out byte-identical), and `node kit/build.mjs`; and the three.js example the same way: `npm ci` in its game, Playwright capture (byte-identical shots, Playwright pinned) and the build. Run the same locally with Godot on the PATH: `node --test tests/*.test.mjs` skips the Godot and browser tests when either is missing (three.js capture also needs `npm ci` in `examples/three-inventory/game`). In CI a skipped test fails the run.
