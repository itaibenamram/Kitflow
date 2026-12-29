# Question bank

Five rounds, in order. At most 3 questions per round. Drop any question the repo or the user already answered. Every question after round 1 has options, with the recommended option first.

## Round 1: Product (open)

Ask in one message:
1. What is it, and who uses it most?
2. What makes it different from the obvious alternative?
3. What are the nouns it is made of? (Examples: invoices, customers, payments. These become `building_blocks`.)

When the repo or its README already describes the product, open with your summary and ask the user to correct it, instead of asking question 1. Propose the nouns too, for the user to correct.

## Round 2: Platform and look

| Question | Options (recommend from evidence) | Brief key |
|---|---|---|
| Where does it run? | SaaS web console · Mobile first · Desktop app · Both web and phone | `platform`, `frames` |
| How should it feel? | Quiet and dense (many rows, small text) · Comfortable (standard sizes) · Roomy and friendly (big targets, big text) | `density` |
| What does the accent color mean? | "The action you take / your selection" · "Something to do now" · "You" | `accent_means` |

How to pick the recommendation:
- `package.json` with next, react or vue and a sidebar layout → SaaS console, comfortable.
- React Native, Flutter or Swift → mobile first, 44px touch targets.
- Electron or Tauri → desktop app, quiet.

Frames follow the platform: console 1280×800 (add 1920×1080 if they mention big monitors), desktop app 1280×800, phone 390×844. State them in this round's opening line for the user to correct; don't ask.

Theme is light, dark or system. Don't ask: use the repo's theme if it has one, else `system`, and state it in the playback.

## Round 3: What the kit covers

Ask it as two rounds: the parts, skeletons and motion, then the tracker and proof. When the question tool takes at most four options, split the parts in two questions.

| Question | Options | Brief key |
|---|---|---|
| Loading skeletons in v1? | Yes, for the slow screens · No | `include.skeletons` |
| Motion in v1? | State changes only (hover, a row updating) · One signature animation · None | `include.motion`: `state` · `brand` · `none` |
| Link stories to issues? | Off: stories stand alone (recommended unless the repo already tracks work in issues) · On, GitHub: every story names its epic and issues, linked · On, GitLab (say the host) | `tracker`: `off` · `{ kind: github, repo: owner/name }` · `{ kind: gitlab, repo: group/project, host: gitlab.example.com }` |
| Hold checks to proof? | Show (recommended): each check shows proven, unproven or failed, and the build prints one line; nothing fails · Require: also fails the build when a story's PR has merged or its checks are all done while any check isn't proven (for teams with agents building) · Off: checks are just a status | `proof`: `show` · `require` · `off` |
| Which kinds of parts? (multi-select) | Tables · Forms · Charts · Sheets, dialogs, menus and toasts · Empty and error states · Right-to-left | `include.tables` · `forms` · `data_viz` · `overlays` · `empty_error` · `rtl` |

Recommend skeletons for data-heavy consoles and not for small local-first apps. Recommend motion = state only.

## Round 4: Existing code (only when `starting_point: existing`)

| Question | Options | Brief key |
|---|---|---|
| Which wins when the code and its tokens disagree? | The tokens (fix the code) · The current UI · Decide per part | House rules |
| Show where the code drifts from the kit? | Yes, add a drift section · No | `include.drift_audit` |

## Round 5: Brand (only what is still unknown)

| Question | Options | Brief key |
|---|---|---|
| Logo? | Use `<found file>` · Propose a simple mark · None yet | `brand.logo` |
| Accent color? | Existing repo: Keep `<found color>` · Propose one. Fresh: 2–3 proposed colors that match the feel · Your own | `brand.accent` |

## Derived without asking

- `stories.check_prefix`: the first letter of the product, in capitals.
- `stories.approver`: "the product owner", unless the user named a role.
- House rules: write 5–8 from the answers. Examples:
  - "One primary button per screen."
  - "Money is right-aligned in tabular numbers."
  - "Every tap target is at least 44px."
  - "Status never relies on color alone."
