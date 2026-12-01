# Decisions

| ID | Decision | Date | From |
|---|---|---|---|
| D-1 | Decisions are grouped by the story they were made in, not by product area | 2026-12-01 | flow-storybook-shell |
| D-2 | Created dates come from git (the brief's first commit); created: in the brief overrides it | 2026-12-01 | flow-storybook-shell |
| D-3 | Each brief may carry an optional short: name for tight columns; the title is the fallback | 2026-12-01 | flow-storybook-shell |
| D-4 | The folded sidebar is a 56px rail with a status dot per story, not hidden | 2026-12-01 | flow-storybook-shell |
| D-5 | A check goes stale when the files in its story's Code hygiene change, not any file in the PR | 2026-12-01 | flow-verified-checks |
| D-6 | A claimed check counts as not verified everywhere | 2026-12-01 | flow-verified-checks |
| D-7 | The verify reminder is a hook now; CI is a later opt-in | 2026-12-01 | flow-verified-checks |
| D-8 | In a shallow clone only "changed" is shown; "created" comes from the brief's created: field | 2026-12-01 | flow-storybook-shell |
| D-9 | Checks are grouped by story, with "Group by Status" as the alternative | 2026-12-01 | flow-storybook-shell |
| D-10 | "Built, not verified" shows in Needs you as soon as the PR merges, with no grace period | 2026-12-01 | flow-verified-checks |
