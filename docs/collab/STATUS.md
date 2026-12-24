# Status

_Last updated: Phase 2 branches merged into `main` at `883b536`, then live QA and follow-up prompt scoping committed. A user-supplied Gemini key was accepted and live CLI/browser QA ran: 1/7 default-model case passed before free-tier quota exhaustion, the full matrix was exercised on `gemini-3.1-flash-lite` (5 PASS, 2 WARN), and the browser live flow passed. The slides-only `WS-1` warning was traced to prompts describing worksheets/codes even when worksheets were not requested and fixed with tests; remaining gaps are external Gemini image/default-model quota, the optional hosted URL for Z-14, and Z-17 human/hosting approval._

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
  - Z-11 blocked on external Gemini quotas (key now accepted, not invalid):
    expanded `scripts/verify-live.mjs` (7 cases incl. Kinder, SHS,
    English/Filipino, quiz 0/5/10/20, all kit combos, Gemini image smoke and
    best-effort FLUX smoke) guarded by `test/verify-live.test.mjs`.
    - Default auto-discovered model `gemini-3.8-flash`: `dlp-daily-filipino`
      PASS (plan 207s, 5 quiz items); other cases hit transient 503/timeout
      and then Google free-tier quota exhaustion (`generate_content_free_tier_requests`,
      limit 20 requests/day, reset ~4.5h). Retry later or use a paid key for
      the full default-model run.
    - Explicit `GEMINI_MODEL=gemini-3.1-flash-lite`: 5 PASS (`ilaw-weekly-full`,
      `dll-weekly-plan`, `dlp-daily-filipino`, `ilaw-daily-ws20`, and
      `4as-daily-shs11-flux-image` plan/kit with `--no-images`) and 2 WARN:
      `4as-daily-slides10` emitted a `WS-1` citation though worksheets were
      not requested (model quality artifact, schema/quiz 10 verified), and
      `ilaw-daily-kinder-gemini-image` got HTTP 429 because every Gemini image
      model has free-tier limit 0 for this key. The FLUX Space call did not
      return within ~5 minutes; rerun with `--no-images` passed plan/kit.
    - Browser live flow (`scripts/qa/live-generation.mjs`, extended with
      optional `QA_MODEL` and weekly-only day-header assertion): PASS
      (`ok: true`, `issues: []`) against local server with
      `QA_MODEL=gemini-3.1-flash-lite`: key test connected (75 models),
      generation 53s, 8 plan rows, 5 slide cards and matching tab count, 1
      worksheet card and matching count, real downloads plan `.docx` 12129 B /
      slides `.pptx` 136688 B / worksheets `.docx` 10215 B, review note
      visible. Browser recorded 4 HTTP 429 console/network errors from
      `gemini-3-pro-image` (free-tier limit 0); UI fell back to built-in
      illustrations.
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
  - Verification on `ui/release-clarity` (`1fb762f`): 97/97 tests;
    `node build/inline.mjs`, responsive QA, deploy smoke, and `git diff --check`
    all pass.
- **Merged gate (Z-16):** done on `main` at `883b536`. `node --test` passes
  100/100; `node build/inline.mjs`, `node scripts/qa/responsive-a11y.mjs`,
  `node scripts/qa/deploy-smoke.mjs`, and `node scripts/bow/audit.mjs
  --check-urls` pass. All 49 BOW URLs returned HTTP 200; local and standalone
  deployment smoke report zero console errors and failed requests. Copilot
  recorded its integration gate in `main`; OpenCode's final branch includes
  the same merged tree plus live QA updates.
- **Prompt scoping follow-up (OpenCode):** fixed `buildPrompt`/`buildKitPrompt`
  so slides-only runs never mention worksheets or `WS-*` codes, and
  worksheets-only runs never mention slides/decks; daily schedule rules now
  only specify `WS-1` when worksheets are requested. Added prompt tests
  (`test/prompt.test.mjs`); `node --test` passes 102/102,
  `node build/inline.mjs` writes 2871.7 KB, responsive/a11y QA and deploy
  smoke pass local + standalone, and `node scripts/bow/audit.mjs --check-urls`
  reports 49/49 HTTP 200.
- **Multi-provider support (OpenCode):** one OpenAI-compatible adapter
  (`js/openai.js`) plus strict-schema translator (`js/ai-schema.js`) and shared
  client base (`js/ai-common.js`); presets for Gemini (default), OpenRouter
  (free-model preference), Groq (free tier), and xAI Grok (marked paid);
  per-provider key + model storage with migration of the legacy key/model to
  Gemini; provider picker and dynamic labels/links in the API panel; provider
  parameter in `scripts/verify-live.mjs`. `node --test` passes 120/120;
  `node build/inline.mjs`, responsive/a11y QA, and deploy smoke (local +
  standalone) pass; a headless-browser provider UI check with a mocked fetch
  passed (provider switching, per-provider keys/models, reload persistence,
  clear-key isolation, zero console errors).
  - Live verification pending: OpenRouter, Groq, and xAI live reduced-matrix
    runs require user-supplied API keys (`OPENROUTER_API_KEY`, `GROQ_API_KEY`,
    `XAI_API_KEY`) and confirmation of browser CORS behavior for each provider.
    Do not list them as live-verified until those runs pass.
- **Blocked on humans:** Z-17 curriculum signoff + production hosting decision.

## Open needs

- Live reduced-matrix verification for OpenRouter (`OPENROUTER_API_KEY`), Groq
  (`GROQ_API_KEY`), and xAI (`XAI_API_KEY`) via
  `node scripts/verify-live.mjs --provider=<id>`, plus browser CORS check per
  provider.
- For Z-11: wait for the free-tier daily reset (or use a paid key) to rerun
  the full default-model `gemini-3.8-flash` matrix and a Gemini image smoke
  (all image models currently report limit 0 on free tier). FLUX free Space
  needs to be responsive for the optional image smoke.
- Optional real hosted URL for Z-14; local + standalone and local-hosted mode
  smoke already pass, and a developer can run
  `QA_BASE_URL=https://... node scripts/qa/deploy-smoke.mjs` once deployed.
- Human curriculum approval and production hosting decision for Z-17. The
  expected GitHub Pages URL and Pages API returned 404; the URL supplied so
  far is the Git clone endpoint, not a hosted app.

## Blockers

- Z-11 live-image/default-model quota coverage; Z-17 human review/hosting
  decision.
