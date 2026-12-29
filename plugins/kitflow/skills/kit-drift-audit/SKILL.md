---
name: kit-drift-audit
description: Use only when the project has a Kitflow kit (kit/src/kit.html) and existing UI code, and the user, or kit-build for a brief with include.drift_audit true, asks where the code disagrees with the kit (wrong brand color or radius, hard-coded Tailwind colors). It reports and changes no app code, so not for fixing one component. Not for games (project.godot, a three.js game, or engine: in the brief): those use kitflow-game. A website or app that only shows a three.js scene stays here.
---

# Kit drift audit

## Overview

The audit compares the code with the kit and writes a `drift` section into `kit/src/kit.html`. Every row points at a file and line and gives the exact fix. **The user decides which way each disagreement goes**: the kit records the choice, it doesn't make it for them.

## Steps

1. **Scan.** `node kit/ask.mjs look` compares the tokens: each value it says differs is a row, and you look for no others by hand (no `look:` line yet? It names the file to write there; an app whose look isn't in CSS variables is read by hand). Then open every shared component and the 2–3 busiest pages. For each part in the kit, find its counterpart in the code. Link the component you found, and leave a part you aren't sure about unlinked: `data-code` on its figure (kit-build's kit-anatomy.md, Link a part to its component).
2. **Sort each finding into one kind:**
   - **Drift:** the code contradicts its own tokens or anything in the approved `kit.brief.md`, e.g. a blue button when the brand color is green.
   - **Proposal:** the kit picked something the code and the user never settled, e.g. dropping card shadows. A value you proposed in the brief that differs from the code is a proposal too, unless the playback named the difference and the user approved it.
   - **Missing:** the kit has it and the code lacks it, e.g. no loading state or no focus ring.
3. **Ask about the proposals only,** in rounds of up to 3 questions, one proposal per question. For each, offer "Kit (Recommended)" and "Keep the code". Drift follows the user's earlier answers, and missing items are backlog, so neither needs a question. Record each answer as a `D-` row in `kit/stories/decisions.md`, and don't ask again about a proposal that has one. **"Keep the code" changes the kit:** before step 4, link the token to the app (`--r: app(--radius);`) or set the part in `kit/kit.css`, its caption in `kit/src/kit.html`, and the value or rule in `kit/kit.brief.md` and `kit/STYLE.md` where they state it, so later stories are drawn the way the user chose. On a kit that was already handed over, raise its version as **kitflow:kit-build** update mode says.
4. **Write the section** at the end of `kit/src/kit.html`, replacing the one from an earlier audit:
   ```html
   <h2 id="drift">Drift: code vs kit</h2>
   <p class="lede">Compared on <date>: <files>. Fix the high items first.</p>
   <div class="spec">
     <figure class="full">
       <div class="row">
         <!-- drift:start --><span class="btn" style="background:#2563eb;color:#fff">Save</span><!-- drift:end -->
         <svg class="i"><use href="#i-right"/></svg><span class="btn primary">Save</span>
       </div>
       <figcaption><b>Primary is the brand color, never blue.</b> components/Button.tsx:6 uses bg-blue-600.</figcaption>
     </figure>
     <figure class="full"><table class="tbl">
       <tr><th>#</th><th>Kind</th><th>Where</th><th>Today</th><th>Kit</th><th>Fix</th><th>Impact</th></tr>
       …one row per finding, high impact first…
     </table><figcaption>…</figcaption></figure>
   </div>
   ```
   - Add one side-by-side figure for each high-impact drift: today on the left, the kit on the right.
   - A raw color is allowed **only** between `<!-- drift:start -->` and `<!-- drift:end -->`, to show what the code does today.
   - Proposals show the user's answer and its `D-` number in the Kit column.
5. **Build** with `node kit/build.mjs` until it prints `valid`; if it can't, or the same error is still there after three tries, report the error instead of the counts. Return the counts per kind, how many parts are linked to code, and the top three fixes: kit-build puts them in its hand-over. When run on its own (from `/kit`), tell the user directly.

## Quick reference

| Column | Content |
|---|---|
| Where | `path:line`, clickable in the editor |
| Today | the code's classes or values, exactly as written |
| Kit | the rule, in words |
| Fix | the exact replacement (`bg-brand hover:bg-brand-hover`) |
| Impact | High = users notice it (color, alignment, a state that's missing), Medium, Low |

## Common mistakes

- **Deciding proposals silently.** A choice the user never made is a question, not a fix.
- **Calling missing work "drift".** Keep the kinds apart, because they are planned differently.
- **Rewriting the components during the audit.** The audit only reports, and changes no app code; the one thing it adds to the kit's parts is `data-code`. Change code only when the user asks.
