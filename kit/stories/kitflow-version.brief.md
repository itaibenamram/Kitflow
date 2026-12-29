---
flow: kitflow-version
title: See which Kitflow version a storybook was built with
short: Kitflow version
number: 3
preset: delta
roles: [product owner]
sources:
  - Itai (2026-12-02): "show the current Kitflow version the storybook and the flows are using. Similar to what Superpowers plugin does, where it shows on the top right in the header which version you're running"
  - assets/storybook.mjs top bar and drawer foot (Kitflow 0.9.0)
depends_on: [flow-storybook-shell]
stores_data: no
epic: 9
section: shell
issues: [20]
status: shipped
prs: [21]
version: 1
---

## Story

As a product owner with Kitflow in several repos, I open a storybook and see at the end of its top bar which Kitflow it was built with, "Kitflow 0.10.0", so I can tell at a glance that a repo is running an old version. It only tells me; it never checks for updates or asks me to do anything.

## Screens

Starts from: Finder › kit/index.html (opened offline)

1. **Top bar, desktop.** After the theme switch, the last thing in the bar is "Kitflow 0.10.0" in faint mono, on every view (home, kit, a story, checks, decisions). It is the version of the `storybook.mjs` that built the page, so it is also the version the project's flows were built with. (K3.1, K3.2)
2. **Phone.** The bar keeps its room for the title; the version sits at the foot of the drawer, under the status legend. (K3.2)
3. **A story in the shell.** The story's name, status, width toggle and pager join the bar; the version still ends it. A kit/ built before 0.10.0 has no tag, which also says it is behind. (K3.2)

## Code hygiene

- Changed: `assets/storybook.mjs` (`KITFLOW_VERSION`, the tag at the end of `.sb-top` and in `.sb-side-foot` on a phone, `.sb-kitflow` style), the four plugin manifests (0.10.0), `tests/storybook.test.mjs` (K3.1: the tag matches every manifest, so a release can't bump one and forget the other), `tests/smoke.test.mjs` (K3.2), `README.md`.
- One source of truth per release: `KITFLOW_VERSION` in `assets/storybook.mjs` travels with the copied assets, so a project's `kit/` shows the Kitflow it was really built with, not the one installed today.
- Migration: none. Projects pick it up when kit-build copies the new `assets/*.mjs` into `kit/`.

## Left out

- Checking for a newer Kitflow, comparing with the latest release, or any notice to update.
- A link from the tag. It is plain text.
- The version on story pages opened on their own, and in the markdown twins.

## Decided
- D-19 The storybook shows the Kitflow version it was built with as plain text at the end of the top bar, and at the foot of the drawer on a phone; no update check.
- D-20 The version comes from the copied `storybook.mjs`, not the installed plugin, so an old kit/ reads as old.

## Open
- Built straight from Itai's request of 2026-12-02 (issue #20); review it in the PR.
