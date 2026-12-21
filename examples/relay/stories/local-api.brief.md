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

| v | date | STYLE | fixed | deviations | for owner |
|---|---|---|---|---|---|
| 1 | 2026-12-21 | fbdb371 | none | none | none |
