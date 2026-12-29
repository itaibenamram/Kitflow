---
name: kit-update
description: Use when the user types /kit update, asks to update Kitflow in a project or what is new in it, or when a project's kit is on an older Kitflow than the installed plugin (update.mjs says so, or KITFLOW_VERSION in kit/storybook.mjs is behind). Not for changing the kit's parts or look; that is kit-build. Both Kitflow plugins have this skill: for a kit whose kit.brief.md has engine: (a game) use the kitflow-game one, for any other the kitflow one.
---

# Kit update

## Overview

Kitflow is in two places: the plugin, and a copy of its scripts in the project's `kit/` folder, so the kit builds without the plugin. Updating the plugin doesn't touch the copy. This skill updates both, settles what the new version finds, and offers what the project doesn't use yet. The brief, the stories and the kit's look are the project's: an update never rewrites them without the user.

## Steps

1. **The plugin.** Bring it to the newest version, the way your tool does it (`../../references/`, the row "Update the plugin"). The skills you have loaded stay the old ones until a new session, so go on from the new version's folder: run its `assets/update.mjs`, and read its `skills/kit-update/SKILL.md` again if the version changed. Can't update it here? Say why in one line and go on with the version you have.
2. **Look:** `node <plugin root>/assets/update.mjs kit` (or the kit's own folder). It leaves the project as it is: it tries the update on a temporary copy, and says which errors and warnings would be new. It also says what is new, what may need a hand and what the project doesn't use yet: keep that for steps 5 and 6. "Up to date": say so, go to step 6 if it lists something to offer, else stop. It names scripts edited in the project: show the user what was changed there and ask before you overwrite it. When they are the project's own build around Kitflow, never replace them: that turns on every rule they left out. Offer to move Kitflow's scripts, unedited, to a folder of their own (`kit/vendor/kitflow/`) that the project's scripts import; an update then changes only that folder. When all they add is markup or checks, offer `kit/project.mjs` in their place (`page` and `check`, in the header of `assets/adapters.mjs`): then the project needs no build of its own, and Kitflow's rules hold again, so say how many errors the look found.
3. **Apply:** `node <plugin root>/assets/update.mjs kit --apply`. It copies the scripts, rebuilds, and prints what reads differently: new errors and warnings, stories whose status changed, other files that list the kit's scripts, and how to undo it.
4. **Settle it.** Commit the update on its own, before anything from step 6. Never edit a copied script: a bug in one is the plugin's.
   - **Errors the update brought:** fix the kit's files so they say what is true. Never record a pass, mark a check done, or loosen `proof:` to get the build through. What changes something the user approved (a check that goes, a status, a name) is theirs to decide: collect these and ask once. The same error still there after three tries: stop, keep the files, and tell the user the error, what it needs, and the undo line.
   - **Files that list the kit's scripts:** add the new ones.
   - Build again until it prints `valid`. If something publishes the storybook, run that too, and open one page.
5. **Tell the user**, in this order: the version it went from and to, and whether the build is valid; what they will see differently, stories whose status changed by name; what waits for their answer; what's new, in at most five plain lines. Leave out file names and the scripts' own words.
6. **Offer the new features, one at a time.** Start with the one this project gains most from. Ask one question: what it does for them, what it needs from them, and "Add it", "Not now" or "Stop here" (how to ask: `../../references/`). Skip one that can't apply, such as a data model for a project that stores nothing. After a yes, set it up the way the line's `[…]` says, build until `valid`, commit it on its own, show the result, then offer the next. After "Stop here", say that `/kit update` lists the rest again any time. The user asked only for the update, or nobody is there to answer: name the features in one line and stop.

## Common mistakes

- **Copying the scripts by hand.** It misses new ones, and loses an edit nobody noticed.
- **Turning on features with the update.** Then nobody can tell what broke the build. The update first, then one feature at a time.
- **Calling the update done with errors.** An error the old version didn't have is part of the update.
