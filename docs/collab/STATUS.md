# Status

_Last updated: Antigravity Phase 2 UI/release QA landed on `ui/release-clarity` (`1fb762f`); live Gemini evidence still blocked on a valid key_

## Baseline

- Phase 1 (Z-01–Z-10) complete and merged. `main` at `e6a4307`, plus Phase 2
  docs setup at `02e817c`.
- Tests at Phase 1 close: 90/90 passing; standalone build succeeds.

## Phase 2 progress

- **OpenCode (`fix/release-verify`):**
  - Z-12 done: `scripts/bow/audit.mjs` + `docs/bow/REVIEW-LEDGER.md` +
    `test/bow-audit.test.mjs`; 49 sources / 510 entries / 178 empty targets /
    1517 targets / 0 duplicates; all 49 source URLs HTTP 200.
  - Z-13 logic done: `bowCoverageFor` / `bowCoverageNote` / `bowEntryNote` in
    `js/bow.js`, wired in `js/app.js`; tests cover coverage, curriculum mix,
    empty-target caveat, and verification warning.
  - Z-15 done: generated `tools and examples/output/` ignored and sample deck
    untracked. BOW monolith split deferred (low-priority/content-risk).
  - Z-11 blocked: expanded `scripts/verify-live.mjs` (7 cases incl. Kinder,
    SHS, English/Filipino, quiz 0/5/10/20, all kit combos, Gemini image smoke
    and best-effort FLUX smoke) but the env `GEMINI_API_KEY` is rejected as
    invalid before any case runs. Needs a valid key to complete live evidence.
- **Antigravity (`ui/release-clarity`):**
  - Z-13 UI done: `#bow-review-note` inside `#bow-picker` and persistent
    `#ai-review-note` before `.form-actions` in `index.html`; `.review-note`
    warning styling + print hiding in `css/styles.css`;
    `scripts/qa/responsive-a11y.mjs` validates both notes at 1440/900/390
    (visible/readable, fit parent) and print hiding.
  - Z-14 done: `scripts/qa/deploy-smoke.mjs` builds the standalone, serves
    the local site on an ephemeral port, and verifies local + standalone
    (`file://`) assets, demo kit, sections/counts, real plan/slides/worksheets
    downloads, print media, no overflow, and zero console errors/failed
    requests. Optional `QA_BASE_URL`/arg hosted mode verified against a local
    HTTP server; real hosted URL not supplied yet.
  - Z-11 browser script updated: `scripts/qa/live-generation.mjs` checks key
    save/test, generation completion, plan rows/tab counts, and conditional
    plan/slides/worksheets downloads with structured results and no key
    logging. `node --check` PASS; live run still blocked on a valid key.
  - Verification on `ui/release-clarity` (`1fb762f`): `node --test` 97/97;
    `node build/inline.mjs` wrote `dist/deped-lesson-plan.html` (2870.4 KB);
    `node scripts/qa/responsive-a11y.mjs` all PASS; `node
    scripts/qa/deploy-smoke.mjs` all PASS; `git diff --check` clean.
- **Merged gate:** Z-16 after both branches land.
- **Blocked on humans:** Z-17 curriculum signoff + production hosting decision.

## Open needs

- Valid `GEMINI_API_KEY` for Z-11 (current env key rejected as invalid), to
  run both the CLI matrix and the updated browser live flow.
- Optional real hosted URL for Z-14; local + standalone and local-hosted mode
  smoke already pass, and a developer can run
  `QA_BASE_URL=https://... node scripts/qa/deploy-smoke.mjs` once deployed.

## Blockers

- Z-11 live evidence (valid API key); Z-17 human review/hosting decision.
