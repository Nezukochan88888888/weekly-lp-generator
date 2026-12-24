# Status

_Last updated: OpenCode Phase 2 code landed on `fix/release-verify`; live matrix blocked by invalid env key; awaiting Antigravity UI/deploy QA_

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
    and best-effort FLUX smoke) with matrix coverage tests; 100/100 tests pass.
    The env `GEMINI_API_KEY` is rejected as invalid before any case runs; needs
    a valid key to complete live evidence.
- **Antigravity (`ui/release-clarity`, pending):**
  - Z-13 UI: add `#bow-review-note` and `#ai-review-note` markup/CSS per
    `CONTRACT.md`; run browser QA at 1440/900/390.
  - Z-14: add `scripts/qa/deploy-smoke.mjs` verifying local site + standalone
    build and optional `QA_BASE_URL`/arg target; run it.
  - Z-11 browser: update/run `scripts/qa/live-generation.mjs` once a valid
    Gemini key is available.
- **Merged gate:** Z-16 after both branches land.
- **Blocked on humans:** Z-17 curriculum signoff + production hosting decision.

## Open needs

- Valid `GEMINI_API_KEY` for Z-11 (current env key rejected as invalid).
- Optional hosted URL for Z-14; local + standalone smoke can run without it.

## Blockers

- Z-11 live evidence (valid API key); Z-17 human review/hosting decision.
