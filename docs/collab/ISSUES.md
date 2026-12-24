# Zeroing Issues

Status: `open` | `in-progress` | `done` | `blocked`
Evidence: test name(s), command output, or browser note.

| ID | Issue | Owner | Acceptance | Status | Evidence |
|---|---|---|---|---|---|
| Z-01 | `+ Add worksheet` can produce duplicate `WS-n` after delete/rename | OpenCode | Lowest unused `WS-n`; unit tests cover gaps, deletion, case-insensitive duplicates; controller uses it | done | `nextWorksheetCode` in `js/kit-ops.js`; `test/kit-ops.test.mjs`; browser: delete WS-2 then add → WS-2, unique, sync note clears |
| Z-02 | `+ Add slide` always defaulted to Monday at end of weekly deck | OpenCode | New slide uses last slide's day, else first plan day, else Monday; unit tested | done | `defaultSlideDay`; `test/kit-ops.test.mjs`; browser: new slide appended under Friday, opened |
| Z-03 | Duplicate `slide-day-*` IDs when day sections repeat; jump chips ambiguous | OpenCode | Unique `slide-day-<groupIndex>` ids; chips once per unique day; unit tested helper + browser check | done | `slideDaySections` / `slideDayJumpTargets`; `test/kit-ops.test.mjs`; browser: 5 unique ids, chips valid |
| Z-04 | Reorder/Day-change can interleave day groups | OpenCode | Reorder restricted within day; changing Day moves slide to target day's group end; unit tested | done | `canMoveSlide` / `moveSlideWithinDay` / `setSlideDay`; `test/kit-ops.test.mjs`; browser: boundary buttons disabled, Tuesday→Friday stays unique/contiguous |
| Z-05 | Add buttons clickable during generation | OpenCode | `.kit-add-btn` disabled in `setBusy`; handlers guard `state.busy`; unit test helper/guard if practical | done | `.kit-add-btn` class in `js/editor.js`; `syncKitAddButtons` called in `renderKitEditors` and `setBusy`; guards return early when `state.busy` |
| Z-06 | New worksheet empty items must still edit/save/export safely | OpenCode | Export/editor handles empty worksheet; test coverage | done | `test/export.test.mjs` empty-worksheet docx test; editor shape unchanged |
| Z-07 | Mobile/tablet Generate placement leaves result below fold | Antigravity | Decide sticky/footer behavior at <=1100px; result reachable without hunting; CSS/HTML only | open | |
| Z-08 | Responsive, print, focus/a11y browser verification | Antigravity | Evidence at 1440/900/390 widths + print preview; reduced-motion smooth scroll, focus-visible, summary/action click behavior sound | open | OpenCode reduced-motion jump scroll done; remaining is Antigravity CSS/browser pass |
| Z-09 | Verification gate | OpenCode | `node --test` all pass, `node build/inline.mjs` succeeds, QA script selectors intact | done | 90/90 tests; build writes `dist/deped-lesson-plan.html`; browser script: 0 console errors, 0 failed requests; selectors intact |
| Z-10 | Documentation sync | Both | Update `STATUS.md` / `HANDOFF.md`; Antigravity syncs its walkthrough after Z-07/Z-08 | in-progress | OpenCode entries updated; Antigravity pending |
