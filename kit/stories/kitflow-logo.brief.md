---
flow: kitflow-logo
title: Recognise Kitflow by its logo in the storybook and on GitHub
short: Kitflow logo
number: 4
preset: delta
roles: [product owner]
sources:
  - Itai (2026-12-03): "I'm putting the brand output. It's the logo for Kitflow, which I wanted to use inside Storybook ... If I see it in the browser and on our readme in GitHub. So it gets a bit of a brand"
  - brand-output.zip (icon, lockups, palette), now in brand/
  - assets/storybook.mjs top bar, drawer foot and head (Kitflow 0.10.1)
depends_on: [flow-kitflow-version]
stores_data: no
epic: 9
section: shell
issues: [25]
status: in development
prs: [27]
version: 1
---

## Story

As a product owner with several storybooks open, I spot the Kitflow one by the K in its browser tab, and the version tag at the end of its top bar now starts with the same mark. On GitHub the README opens with the Kitflow logo. The storybook is still titled with my product's name and drawn in its kit.

## Screens

Starts from: Finder › kit/index.html (opened offline)

1. **Browser tab and top bar, desktop.** The tab shows the Kitflow mark next to "Sunup · storybook". At the end of the top bar a 14px mark sits before "Kitflow 0.11.0". (K4.1, K4.2)
2. **Phone.** The mark leads the version at the foot of the drawer. (K4.2)
3. **README on GitHub.** The README opens with the Kitflow lockup, the light or dark one to match GitHub's theme. (K4.3)

## Code hygiene

- Added: `brand/` (the brand output: icons, lockups, PNG sizes, palette.md), the one home of Kitflow's logo files.
- Changed: `assets/storybook.mjs` (`KITFLOW_MARK`, a trimmed `brand/icon-minimal.svg` inlined as a data URL; `kitflowTag()` draws the tag once for the bar and the drawer; `<link rel="icon">`), the four plugin manifests (0.11.0), `tests/storybook.test.mjs` (K4.1, K4.3), `tests/smoke.test.mjs` (K4.2), `README.md`.
- The mark is inlined, never linked, so the storybook still opens offline from one file and the outside-link check stays strict.
- Migration: none. Projects pick it up when kit-build copies the new `assets/*.mjs` into `kit/`.

## Left out

- A logo for the product the storybook belongs to. Its title and accent stay its own.
- The mark on story pages and briefs opened on their own, and in the markdown twins.
- Rewriting kit.css colors to the brand palette.

## Decided
- D-21 The Kitflow mark is the storybook's tab icon and leads the version tag; it is the only Kitflow branding in the chrome, and the title stays the product's.
- D-22 The mark ships inside storybook.mjs as an inline SVG data URL, so a storybook stays one offline file; brand/ holds the source files.

## Open
- Built straight from Itai's request of 2026-12-03 (issue #25); review it in the PR.
