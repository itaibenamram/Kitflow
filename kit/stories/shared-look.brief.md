---
flow: shared-look
title: Draw the kit in the app's own colors, font and corners
short: Shared look
number: 19
preset: blueprint
roles: [product owner, coding agent]
sources:
  - Itai (2026-12-29), the approved plan for the next version, part 6, "One look for the kit and the app", https://claude.ai/artifact/Wck3FUEvR9Btd4hkia6t9c
  - Itai (2026-12-28), "don't plan it only for Sunup - this is a tool used to develop any web system/game"
  - Sunup's kit and app, compared value by value, and the style files of Next.js, Vite, Bootstrap, Pico, daisyUI, Mantine, Radix and Angular Material, read with a rough reader (2026-12-29)
depends_on: [flow-kit-in-storybook (K15.9, K15.12)]
stores_data: no
epic: 62
section: style
issues: [79]
status: approved
prs: [80]
version: 1
screens_after: { storybook: same }
---

## Story

As a product owner, I approve screens in the colors, font and corners the app really has. Where the kit and the app differ I see both, and I say which one is right. As a coding agent, I link the kit to the app's style file once, and from then on there is one copy to change.

## Screens

Starts from: Storybook › Design kit › Foundations

1. **See where the kit and the app differ.** Every kit types its own copy of the app's colors, fonts, sizes and corners, and nobody notices when one side changes. Now one line in the kit's settings names the app's style file. The Design kit page then says at the top how many values differ, and shows both sides next to each other. Neither side is marked wrong. You say which one is right, and the build keeps passing until you do. (K19.1)
2. **Ask what can be shared.** The agent asks one question and gets the lines to paste. The same value can have another name in the app, and the same name can mean another thing. So a value under another name is only suggested, and nothing is linked until the agent writes the line. (K19.2)
3. **Draw every screen in the app's own look.** You said the app is right about the font and the amounts, and the kit is right about the corners. The agent changes the corners in the app's own style file, then links all three. From then on the kit holds no copy of these values. Every page is drawn with the app's values, in light and in dark. When the font's files are in the project, the pages use the app's real font too. (K19.3, K19.4, K19.5)
4. **The app changes, and the kit follows.** Someone changes the main color in the app. The next build draws every story with it and says what moved. Nobody edits the kit. Approved stories take the new color too, as they already do when the kit's own colors change. (K19.6)
5. **A link breaks, and the build stops.** The kit never falls back to an old value without saying so. The build stops when the style file moved, when the app has no such name, and when a value is only known while the app runs. Next.js does that with its fonts, so there the agent writes the font's name in the kit. (K19.7)
6. **No app yet: the kit starts it.** In a new project the kit comes first. When the agent writes the app's first code, one command writes the kit's values into the app's first style file and links the kit to it. The pages look exactly the same. From then on the app owns its look. (K19.8)
7. **Update an older kit, and nothing changes.** A kit that doesn't name a style file builds the same pages as before. When the project has one file with the app's look in CSS variables, the build proposes the line to write. You can turn that note off. (K19.9)

## Modules

- **One line, then one link per value.** `look: src/styles/tokens.css` in `kit.brief.md` names the file. In `kit.css`, `--r-lg: app(--r-tile);` says that the kit's large corner is the app's tile corner. The build puts the app's value in its place. A value without `app()` stays the kit's own.
- **Why not match by name.** In Sunup's app `--r-lg` is 10px, and in its kit 20px. That looks like a difference, but the app calls the same 20px corner `--r-tile`. Matching names would have made the kit wrong. Apps built on other kits use other names altogether, such as `--primary`.
- **Several files.** A list works too: `look: [node_modules/bootstrap/dist/css/bootstrap.css, src/app.css]`. Later files win, as in the app.
- **Light and dark.** The build works out each linked value twice, once with the app's light values and once with its dark ones. Where the two differ it writes `light-dark()`, which is how the kit already switches. That way older shadcn/ui projects work too, where a color is three bare numbers and the kit says `hsl(app(--primary))`. An app with one theme gives a kit with one theme, and the build says so.
- **Sizes.** A size in `rem` is worked out with the app's own root size. When a linked value also changes with the width of the screen, the kit takes the one with no width, and `ask look` says so.
- **What changed.** The build compares with the values in the last built kit page. With no earlier page it prints nothing.
- **Not read:** Sass, a Tailwind config in JavaScript, and a theme set in JavaScript or by a component, as in MUI, Mantine and Radix Themes. The build can't see that such a theme replaces a value in the CSS, so the instructions say to link only what the app's own CSS sets.

## What we measured

- A rough reader of about 50 lines read the variables, in light and dark, from Sunup, a new Vite app, Bootstrap, Pico and daisyUI. In a new Next.js app it got the colors, but not the two fonts, which are set while the app runs. Angular Material's file has one theme only. From Mantine it got the defaults, and from Radix Themes the color scales, but not what an app chooses on top of them.
- In Sunup, 44 of the 50 names shared by the kit and the app have the same value. The plan counted six differences. Three of them are corners the app has under another name, so three real ones are left: the main font, the card corners and the size of large amounts.
- So this is a small gain for Sunup today. It is worth more to a project whose app is still changing.
- The instructions were tried on two models, Sonnet and Haiku, on an app that calls its values by other names (`--primary`, `--card`) and gets its font while it runs. Both linked the same 14 values by meaning, wrote the font's name in the kit and left the app alone. In a project with no code, both started the app's style file from the kit with the one command.

## Code hygiene

- `core/assets/look.mjs` (NEW) reads the app's style file, puts its values into the kit's, compares the two, and answers the question look
- `core/assets/build.mjs` (changed) draws every page with the linked values, copies the fonts, prints what changed, and has --start-look
- `core/assets/validate.mjs` (changed) checks the look: line and every app() in kit.css
- `core/assets/ask.mjs` (changed) sends look there
- `core/assets/parts.mjs` (changed) draws the Kit and app card on the Design kit page, and counts the values that differ in the attention list
- `scripts/sync-core.mjs` (changed) copies look.mjs into each kit
- `core/hooks/rebuild.mjs` (changed) after an edit to a CSS file, finds the project's kit and builds again when look: names that file
- `kit-interview, kit-build, kit-anatomy.md, kit-drift-audit, story-build` (changed) name the style file and link the values. Copying values from the tokens file goes, and so does looking for them by hand in the audit. The rule against web fonts now says the build adds them
- `README.md` (changed) the look: line, and that a kit with its own font files keeps them in kit/fonts/
- `examples/relay` (changed) gets a small style file of its own, and its kit is linked to it
- `tests/look.test.mjs` (NEW) one test per check, with a small style file for each way of switching themes
- `tests/relay.mjs` (NEW) copies the Relay example as a kit with no app beside it, for the older tests
- `tests/smoke.test.mjs` (changed) the card on desktop and phone, with nothing overlapping at 390px
- Migration: none. A kit without `look:` builds the same HTML as today.

## Connects to

- changes flow-kit-in-storybook: the Design kit page gets the Kit and app card, and its attention list and `ask attention` count the values that differ (K15.9, K15.12)

## Left out

- Sharing the styles of whole parts, such as buttons and cards. That ties the kit to one framework.
- Looks that aren't set in CSS, listed under How it works.
- Games. Their brief already writes the game's theme.
- Changing Sunup. Its kit is linked in the one update at the end.

## Assumed

- Approved stories take the app's new colors, sizes and font, as they do today when the kit changes. Their parts and words stay as approved.
- The fonts add their files to the project: four files, 270 KB in Sunup. A single page sent on its own, without the kit's folder, shows the next font in the list.
- Before this ships, the new instructions are tried on two models, on a project whose app uses other names than the kit.

## Decided

- D-51 A difference between the kit and the app doesn't stop the build. It stays listed on the Design kit page, and in what agents ask about, until the owner says which one is right.

## Open

- Approved.

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-29 | 3bc5ea2 | 36e27213 371f:b00a c32b:b5f5 1d05:cd43 655d:ec1e d0d4:e3dd 711d:2710 8497:b21a storybook@6=6aa1 | Step 1: the corner samples were so small that 12px looked like a pill, now they are larger, in the kit part too. Step 1: the card now says plainly "Tell your agent which side is right." Step 3: the check mark lines up with its text. Steps 1 and 3: the example of a value only the kit uses is now the height of the phone frame, and two captions are plainer. Steps 2, 6 and 7: the terminal text fits a phone without breaking a font name or a comment, and the style file is indented | none | none |
