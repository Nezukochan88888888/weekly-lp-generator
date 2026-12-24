# Status

_Last updated: Phase 2 merged into `main`; Z-16 gate passes; Z-11 and Z-17 remain blocked_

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
    and best-effort FLUX smoke) with matrix coverage tests; 100/100 tests
    pass. The env `GEMINI_API_KEY` is rejected as invalid before any case
    runs; a valid key is needed to complete live evidence.
- **Antigravity (`ui/release-clarity`):**
  - Z-13 UI done: `#bow-review-note` inside `#bow-picker` and persistent
    `#ai-review-note` before `.form-actions` in `index.html`; `.review-note`
    warning styling + print hiding in `css/styles.css`. Responsive QA validates
    both notes at 1440/900/390 (visible/readable, fit parent) and print hiding.
  - Z-14 done: `scripts/qa/deploy-smoke.mjs` builds the standalone, serves the
    local site on an ephemeral port, and verifies local + standalone assets,
    demo kit, sections/counts, real plan/slides/worksheets downloads, print,
    no overflow, and zero console errors/failed requests. Optional
    `QA_BASE_URL`/arg mode passed against a local HTTP server; public hosted
    URL not supplied.
  - Z-11 browser script updated: `scripts/qa/live-generation.mjs` checks key
    save/test, generation completion, plan rows/tab counts, and conditional
    plan/slides/worksheets downloads without logging the key. Syntax check
    passes; live run still blocked on a valid key.
  - Verification on `ui/release-clarity` (`1fb762f`): 97/97 tests;
    `node build/inline.mjs`, responsive QA, deploy smoke, and `git diff --check`
    all pass.
- **Merged gate (Z-16):** complete on `main` at `883b536`. `node --test`
  passes 100/100; `node build/inline.mjs`, `node scripts/qa/responsive-a11y.mjs`,
  `node scripts/qa/deploy-smoke.mjs`, and `node scripts/bow/audit.mjs
  --check-urls` pass. All 49 BOW URLs returned HTTP 200; local and standalone
  deployment smoke report zero console errors and failed requests. Live
  Gemini generation remains unverified because the available key was rejected
  (Z-11); the full test/build/browser gate does not override that blocker.
- **Blocked on humans:** Z-17 curriculum signoff + production hosting decision.

## Open needs

- A working `GEMINI_API_KEY` for Z-11; all 7 live CLI cases rejected the
  configured key as invalid before model resolution or generation, and a
  subsequent single-case retry failed the same way.
- Optional real hosted URL for Z-14; local + standalone and local-hosted mode
  smoke already pass, and a developer can run
  `QA_BASE_URL=https://... node scripts/qa/deploy-smoke.mjs` once deployed.
- Human curriculum approval and production hosting decision for Z-17. The
  expected GitHub Pages URL and Pages API returned 404; an alternate host has
  not been identified. The URL supplied so far is the Git clone endpoint,
  not a hosted app.

## Blockers

- Z-11 live evidence (valid API key); Z-17 human review/hosting decision.
