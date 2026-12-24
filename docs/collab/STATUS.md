# Status

_Last updated: Phase 2 release-zeroing setup on `main` (OpenCode starting Z-11/Z-12/Z-13 logic/Z-15; Antigravity to take Z-13 UI/Z-14)_

## Baseline

- Phase 1 (Z-01–Z-10) complete and merged. `main` at `e6a4307` (clean,
  matches `origin/main`).
- Tests at Phase 1 close: 90/90 passing; standalone build succeeds;
  `scripts/qa/responsive-a11y.mjs` passes at 1440/900/390 plus print,
  reduced-motion and a11y checks.

## Phase 2 workstreams

- **OpenCode (`fix/release-verify`):** Z-11 live Gemini CLI matrix,
  Z-12 BOW audit tooling/ledger, Z-13 BOW logic/copy helpers, Z-15 hygiene.
- **Antigravity (`ui/release-clarity`):** Z-13 BOW/AI review markup and CSS,
  Z-14 deployment/standalone smoke QA script.
- **Merged gate:** Z-16 integration verification after both branches land.
- **Blocked on humans:** Z-17 curriculum signoff and production hosting
  decision.

## Prerequisites / working assumptions

- `GEMINI_API_KEY` is available in the OpenCode shell for live verification
  (never logged).
- Generated PPTX under `tools and examples/output/` is treated as disposable
  and will be untracked/ignored; reference materials stay tracked.
- No public hosting URL was supplied; Z-14 verifies local site + standalone
  build and accepts `QA_BASE_URL` for a later hosted smoke.
- BOW data split (Finding 8) is evaluated under Z-15 only if content parity is
  provable; otherwise documented as deferred.

## Blockers

- Z-17 only: human curriculum review and hosting approval.
