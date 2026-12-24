# Collaboration Contract — UI/UX Zeroing

## Branches and ownership

### Phase 2 — release zeroing (active)

| Agent | Worktree / branch | Owns |
|---|---|---|
| Antigravity | `ui/release-clarity` | `index.html`, `css/styles.css`, `scripts/qa/*` |
| OpenCode | `fix/release-verify` | `js/app.js`, `js/bow.js`, `js/editor.js`, `js/ir.js`, `js/kit-ops.js`, `scripts/verify-live.mjs`, `scripts/bow/*`, `test/*.test.mjs`, `.gitignore`, `docs/bow/*`, release notes in `README.md` |
| Both | `docs/collab/*` | Update only your own entries; no drive-by rewrites |

### Phase 1 — UI/UX zeroing (complete, merged)

| Agent | Worktree / branch | Owned |
|---|---|---|
| Antigravity | `ui/polish` | `index.html`, `css/styles.css`, `scripts/qa/*` |
| OpenCode | `fix/logic-tests` | `js/app.js`, `js/editor.js`, `js/ir.js`, `js/kit-ops.js`, `test/*.test.mjs` |

- `main` is the shared integration baseline (committed before parallel work).
- One writer per file at a time. Cross-boundary needs go through `HANDOFF.md`.
- Never rewrite or reset another agent's work. Commit before handoff.
- Phase 2 starts from `main` at or after `e6a4307` plus the Phase 2 docs setup commit.

## Phase 2 DOM hooks and copy

- `#bow-review-note` inside `#bow-picker`: static warning that bundled BOW
  entries are a drafting reference only and must be verified against the
  official DepEd source and current school curriculum.
- `#ai-review-note` near the Generate action/form: persistent reminder that
  generated plans are drafting aids requiring teacher verification of
  competency codes, curriculum alignment, and answer keys.
- Existing `#bow-summary-count` and `#bow-source-note` remain the dynamic
  coverage/source lines populated by `js/app.js`. Do not remove or rename them.
- `scripts/qa/deploy-smoke.mjs` supports `QA_BASE_URL` (optional) or a first
  argument URL; with no URL it verifies the local served site and the built
  `dist/deped-lesson-plan.html` standalone file.

## Preserved selectors (must keep working)

`#btn-demo`, `#btn-generate`, `#btn-blank`, `#btn-export`, `#btn-print`,
`#btn-save-json`, `#btn-new`, `#file-restore`, `#paper-indicator`,
`.tab[data-tab="*"]`, `#slides-count`, `#worksheets-count`, `#panel-*`,
`#slides-editor .slide-card`, `#worksheets-editor .worksheet-card`,
`select[name="gradeLevel"]`, `#bow-picker`, `#bow-summary-count`,
`#api-summary-note`.

## New DOM hooks

- `.kit-add-btn` on the `+ Add slide` and `+ Add worksheet` buttons so the
  controller can disable them during generation.
- Slide day headings: `.kit-day-heading` with unique id `slide-day-<groupIndex>`
  (`groupIndex` is the 0-based contiguous day-section index, not a slug of the
  day label) and `data-day="<label>"`.
- Jump chips: `.kit-jump-link` with `data-day-target="<slide-day-...>"`.
- Slide cards remain `<details class="kit-card slide-card">` with
  `.slide-card-summary` and `.slide-card-body`.
- Worksheet toolbar: `.kit-toolbar`, `.kit-jump-group`, `.kit-sync-note`.

## Data invariants

1. **Worksheet codes.** New worksheet code is the lowest unused `WS-n`
   (`n >= 1`, checked case-insensitively against trimmed existing codes).
2. **Slide insert day.** A new slide is appended at the end and gets the last
   slide's day; if the deck is empty, the first plan day; fallback `Monday`.
3. **Contiguous day sections.** Visible day sections are contiguous runs of
   equal `slide.day` in array order. Changing a slide's Day moves it to the end
   of the target day's run. Reordering ↑/↓ is allowed only within the same day
   (buttons disabled at day boundaries), so sections never interleave.
4. **Unique day IDs.** Each contiguous day section gets a unique
   `slide-day-<groupIndex>` id; jump chips are rendered once per unique day and
   target the first section for that day.
5. **Busy lock.** While `state.busy`, both `.kit-add-btn` controls are disabled
   and their handlers are guarded.
6. **Worksheet shape.** A new worksheet has
   `{ code, title, directions, items: [], answerKey: [] }`; empty items must not
   crash editing, saving, or Word export.

## Baseline scope notes

The committed baseline already includes these deliberate additions beyond the
original UI/UX plan (from `PROJECT-QUALITY-REPORT.md`): corrected privacy copy,
`imageSource` default changed to `gemini`, blank-form rebuild on template/
schedule change, and the curriculum-review note on generated plans. Treat them
as accepted unless the product owner says otherwise.

## Untouched

AI prompts (`js/prompt.js`), response schemas (`js/schema.js`), BOW data
(`js/bow-data.js`), and Word/PowerPoint export formats stay unchanged unless an
issue explicitly requires it.
