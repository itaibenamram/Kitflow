---
flow: local-api
title: Read room status from scripts with a personal API key
number: 6
preset: blueprint
roles: [developer, workspace owner]
modules: [key decisions, architecture, data and contract, independent review, edge cases, file layout and gates]
sources: [store/ code, ui/settings/]
stores_data: yes
epic: 5
issues: [21, 22]
status: for approval
version: 1
---

## Story

As a developer, I make a personal key in Settings and use it from my own scripts to read what my rooms are doing and what they cost, without opening Relay. The key only reads, it expires, and I see it once. The workspace owner can turn the whole API off in one switch.

## Screens

1. Your keys list (L6.1)
2. Make a key, 30 days by default (L6.2)
3. See it once (L6.3)
4. The owner's revoke and switch (L6.5, L6.6)

## Left out of v1

Writing through the API; keys limited to some rooms.

## Open

- Should a key be limited to some rooms?

## Design review

| v | date | STYLE | screens | fixed | deviations | for owner |
|---|---|---|---|---|---|---|
| 1 | 2026-12-22 | fbdb371 | 562a4e48 | S5 step 4: row Revoke was a red word button, now an icon button named in its tooltip · S5 step 4: the sheet's Revoke key was a red fourth kind of button, now its one primary · step 3: the list behind the sheet now holds the new key, 2 of 5 · step 2: the expiry control fits its options, and "Read only in v1" now reads "This key can only read: rooms, work items and spend." · steps 1–3: row actions line up at the right edge · step 4: You and Sam capitalised | none | The page says developers rotate and revoke their own keys (L6.1–L6.4), but no step shows it and there is no L6.4. Add a step, or drop it from v1? |
