// What each Kitflow version brought to a project that already has a kit, for update.mjs. One row per version a
// project would notice; the test holds the newest minor version to a row.
//   say     one line for the owner, in plain words
//   care    what may need a hand after the update, shown only when `when(kit)` holds
//   offer   something the project has to switch on. `missing(kit)`: it could be on here and isn't. `how`: for the agent
// `kit` is what update.mjs reads: { brief, game, stories (how many), page (src/kit.html), has(file in the kit folder) }
const strict = (kit) => String(kit.brief.proof) === "require";
const web = (kit) => !kit.game;

export const NEWS = [
  { version: "0.22.0", say: "A Designer agent looks at each drawn story and keeps your comments as numbered rules.",
    offer: { name: "Rulebook", why: "your comments on screens become rules that every new story follows", missing: (kit) => !kit.style && String(kit.brief.designer) !== "off", how: "kit-build, Start the rulebook" } },
  { version: "0.24.0", say: "Stories are drawn on the app's full screens, written once.",
    offer: { name: "Full screens", why: "a new story starts from the app's real screens and writes only what changes", missing: (kit) => web(kit) && !kit.has("src/screens"), how: "kit-build step 4: draw one base screen for each main screen of the app" } },
  { version: "0.26.0", say: "Stories name what they build on, and each shows its links both ways." },
  { version: "0.28.0", say: "A story page opens on its screens, with what waits for you right below. The build writes every status." },
  { version: "0.30.0", say: "The storybook has a Style page with your rules and where stories bent them." },
  { version: "0.31.0", say: "The storybook has a Map of every story and what it builds on." },
  { version: "0.32.0", say: "Search reads whole stories, and the kit opens inside the storybook.",
    offer: { name: "Sections", why: "stories are grouped by the parts of your product, with how far each part is", missing: (kit) => kit.stories >= 12 && !kit.has("stories/sections.md"), how: "write kit/stories/sections.md (| Section | Title | What it's for | Icon |) and a section: line in each brief; the owner approves the names" } },
  { version: "0.32.0",
    offer: { name: "Named kit parts", why: "the kit page says which stories use each part, and which parts nobody uses", missing: (kit) => web(kit) && kit.page !== "" && !/\bdata-part=/.test(kit.page), how: "kit-anatomy.md, Name each part" } },
  { version: "0.33.0", say: "Each story can show the data behind its screens, and the storybook the whole data model.",
    offer: { name: "Data model", why: "each story shows the tables behind it, read from your schema", missing: (kit) => !kit.brief.schema && !kit.has("schema.mjs") && !kit.has("src/model"), how: "only when the project stores data: references/schema-reader.md. The pages then load kit/data-model.js, so whatever publishes the storybook must copy that file too" } },
  { version: "0.34.0", say: "A check is proven by its test or screenshot alone, and a story's status is worked out from its checks and pull requests.",
    care: { when: strict, text: "proof: require now also stops on a check marked done but not proven before its pull request merges. Prove it (verify) or set it back to not started; never record a pass just to get the build through." } },
  { version: "0.36.0", say: "node kit/ask.mjs next lists what is left to build, prove or decide." },
  { version: "0.36.2",
    care: { when: strict, text: "In a clone without git history, proof: require fails on any check that isn't proven. The CI job that builds the kit needs the full history (fetch-depth: 0)." } },
  { version: "0.37.0", say: "Stories place kit parts by name, so a changed part changes in every story that still waits for approval.",
    offer: { name: "Kit parts placed by name", why: "stories draw the kit's own buttons, rows and toasts, never a copy", missing: (kit) => web(kit) && /\bdata-part=/.test(kit.page) && !/<kit-part\b/.test(kit.page), how: "kit-anatomy.md, Mark a part: start with the parts node kit/ask.mjs attention names" } },
  { version: "0.37.1", say: "A check that a story lost no longer reads as complete.",
    care: { when: () => true, text: "A check that no page shows is now reported, and stops the build under proof: require. If a later story replaced it, move its row from stories/checks.md to a \"## Replaced\" part of its brief, with the story that replaced it. A pass that names only a plain file no longer counts: it needs a test or a screenshot." } },
  { version: "0.38.0", say: "The kit can take its colors, font and corners from the app's own style file.",
    offer: { name: "One look with the app", why: "the kit follows the app's style file, and the kit page shows where the two differ", missing: (kit) => web(kit) && !kit.brief.look, how: "only when the app sets its look in CSS variables: kit-build step 2, An app that has a look already. A linked font is copied to kit/fonts/, so whatever publishes the storybook must copy that folder too" } },
  { version: "0.39.0", say: "Kitflow's own blocks are readable on any kit, and the storybook's sidebar can be resized." },
  { version: "0.40.0", say: "Story pages always have space at their sides, and no sideways scrollbar." },
  { version: "0.40.0", say: "/kit update brings a project to the newest Kitflow and offers what it doesn't use yet." },
  { version: "0.41.0", say: "The data model shows the rules a table keeps in the database (uniqueness among some rows, row-level security, triggers, revoked rights, keys of several columns), and a story can plan them." },
  { version: "0.42.0", say: "Each new story is written against the decisions already made: it lists the ones it follows, asks before it changes one, and Needs you names the stories that still follow a replaced one.",
    care: { when: () => true, text: "A story that isn't approved yet stops the build when it uses a decision's number for something else, or cites a number that isn't in stories/decisions.md. Give a new decision its own number and row, or write only the number." } },
  { version: "0.43.0", say: "A kit part can name the component that draws it in your app. The build says when that component is gone.",
    offer: { name: "Parts linked to the code", why: "a story names the components it can reuse, so an agent doesn't write a second one", missing: (kit) => web(kit) && /\bdata-part=/.test(kit.page) && !/\bdata-code=/.test(kit.page), how: "only when the project has UI code: kit-anatomy.md, Link a part to its component. Start with the parts node kit/ask.mjs attention says reach the most stories; the rest are linked as stories use them" } },
  { version: "0.43.1", say: "A table that no story brings can be planned with its reason (Planned: in src/model), and a project's own pages can stand in the storybook's sidebar (pages: in kit.brief.md)." },
  { version: "0.43.2", say: "The decision check also asks about a number another story gave out when the words only look alike, and offers each new decision a free number of its own." },
  { version: "0.44.0", say: "A project can add its own part to the build (kit/project.mjs): change a page before Kitflow reads it, and add its own checks. outside_links: in kit.brief.md lists the outside addresses pages may link to." },
  { version: "0.44.0", say: "A story with fewer than 3 or more than 9 steps gets a warning, and no longer stops the build." },
  { version: "0.44.0", say: "Looking at an update tries it on a copy first, and names the errors it would bring." },
  { version: "0.44.1", say: "Two new decisions that only read alike are offered two numbers, and the build asks whether they are one. An update that stops the build still shows what the decision check finds." },
  { version: "0.45.0", say: "Proof comes from running it: node kit/verify.mjs <story> runs a story's tests the way the project runs them, in any language, and presses its walks in the real app, and a pass can't be typed for something that can run. Each proven check says when it rests on stand-ins, a picture or a typed result.",
    care: { when: () => true, text: "Checks proven before this read \"typed\", because nothing says they ran. node kit/verify.mjs --all shows which still pass and records nothing; node kit/verify.mjs <story> records them. An empty or broken picture no longer proves a check." },
    offer: { name: "Walks", why: "an agent presses a story's path in your real app, so a button that does nothing is caught", missing: (kit) => web(kit) && !kit.brief.verify, how: "node kit/verify.mjs --setup says what this project needs, for its app and its tests; add that line to kit.brief.md, then one line per check under ## Walks as each story's code is built (the verify skill). In CI: node kit/verify.mjs --all" } },
  { version: "0.45.0", say: "The build stops when a story types again what another step, screen or story already draws, or draws a list again without part of what it showed, and says what to place instead. Approved stories stay as they are.",
    care: { when: web, text: "A story that waits for approval may now get errors for markup typed again. Each names the original and the line that places it; the drawing doesn't change." } },
  { version: "0.45.0", say: "Built pages fold away in a pull request, and two stories' checks and decisions merge by themselves (kit/.gitattributes)." },
  { version: "0.45.0", say: "Play: a story walks through its drawn screens by itself, lighting up each control before it presses it and saying why. The main screen names the one question it answers and comes in two arrangements; you keep one, or point at what feels wrong, and send it. Your agent waits for the note (node kit/talk.mjs <story>), changes the story and answers right there in Play.",
    care: { when: (kit) => web(kit), text: "A story that isn't approved yet needs its path the next time it is drawn: which control leads to which screen (data-go), and the main screen's question (data-answers). Approved stories stay as they are, and play in page order." } },
];
