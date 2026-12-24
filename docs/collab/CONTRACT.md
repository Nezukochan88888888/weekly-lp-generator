# Collaboration Contract — UI/UX Zeroing

## Branches and ownership

| Agent | Worktree / branch | Owns |
|---|---|---|
| Antigravity | `ui/polish` | `index.html`, `css/styles.css`, `scripts/qa/*` |
| OpenCode | `fix/logic-tests` | `js/app.js`, `js/editor.js`, `js/ir.js`, `js/kit-ops.js`, `test/*.test.mjs` |
| Both | `docs/collab/*` | Update only your own entries; no drive-by rewrites |

- `main` is the shared integration baseline (committed before parallel work).
- One writer per file at a time. Cross-boundary needs go through `HANDOFF.md`.
- Never rewrite or reset another agent's work. Commit before handoff.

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
