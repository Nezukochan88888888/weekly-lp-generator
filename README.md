# DepEd Lesson Plan Generator

A free, browser-based lesson plan generator for DepEd teachers (Kindergarten to Grade 12).
Bring your own API key (BYOK) - no accounts, no server, no subscription. Choose
Google Gemini (default), OpenRouter, Groq, or xAI Grok; keys and model choices are
kept separately per provider.

Generate **daily or weekly** lesson plans in **ILAW**, **DLL**, **DLP** or **4As** format,
edit them on screen, then export print-ready **Word (.docx)** files (portrait for daily,
landscape for weekly matrices) with DepEd headers and signature blocks.

Each generation can also produce the synchronized classroom kit:
a **PowerPoint deck with speaker notes** and **student worksheets (WS-1…)** with answer keys.

## Features

- Grade levels: Kindergarten, Grades 1-12 (with SHS track/strand field)
- Curriculum-aware prompts: MATATAG Curriculum Guide for K-10, the Strengthened SHS
  Curriculum (DO 017, s. 2026) for Grade 11, and the 2016 K to 12 CG / MELCs for Grade 12.
  Weekly Grade 11 plans for all six SSHS core subjects also get subject rules:
  weekly arc, performance task, rubric, scaffolds and checks per subject
- Optional Three-Term Budget of Work (BOW) entry, unpacked against the
  DO 009, s. 2026 three-term calendar (Term 1-3)
- **Bundled BOW lookup**: official DepEd BOW entries stored in the app, so the
  right competency can be picked offline and fills the BOW field (currently
  Kindergarten and Grades 7-10 in Mathematics, Science, English and Filipino;
  the picker falls back to manual paste for other grade/subject combinations)
- English or Filipino output
- Daily or full-week plans; the template decides what's allowed
- Lesson plan + slide deck + worksheets generated as one synchronized kit
- PowerPoint (.pptx) export with speaker notes; Word export for plan and worksheets
- **Design tab**: theme presets (DepEd Classic, Playful Kinder, Sunrise, Forest, Ink-saver),
  accent color, optional school logo, an optional illustration toggle for the Word plan,
  and three PowerPoint styles: **Illustrated storybook** (richer visual framing and larger art),
  **Full-bleed illustrated** (edge-to-edge art with readable caption bands) or
  **Clean editable** (minimal layout with more writing space)
- **Engaging week-summary slide decks**: a week-at-a-glance opener, day dividers with key-idea
  slides, and a closing recap, using big-idea, vocabulary, comparison, activity and quote
  layouts; subject-matched illustrations, a Fade transition on every slide, and a footer with
  school, subject and slide number
- Word export with paper sizes A4, Letter, Folio/Long, Legal
- Optional formative quiz (5, 10 or 20 items) with answer key
- Automatic Declaration of AI Use
- Blank official form export (no AI needed)
- Demo kit with no API key (`?demo=ilaw-weekly`)
- Multiple AI providers in the same app: **Google Gemini** (default, native API),
  **OpenRouter** (prefers `:free` models automatically), **Groq** (free tier),
  and **xAI Grok** (clearly marked paid). One OpenAI-compatible adapter covers the
  last three, with strict JSON Schema structured output and graceful fallback
  when a model only supports `json_object` or prompt-only JSON.
- Everything is stored in your browser (`localStorage`); each provider's API key
  lives in `sessionStorage` unless you tick "Remember on this device"

## Getting an API key

Pick a provider in the **AI provider & API key** panel, paste its key, and press
**Save & test**. You can leave the model field blank to auto-pick a suitable
model, or type a specific model id.

| Provider | Cost | Where to get a key |
| --- | --- | --- |
| **Google Gemini** (default) | Free tier | [Google AI Studio](https://aistudio.google.com/apikey) with a personal Gmail account (school `@deped.gov.ph` accounts often restrict AI Studio) |
| **OpenRouter** | Free models (`:free` suffix) + paid | [openrouter.ai/keys](https://openrouter.ai/keys) |
| **Groq** | Free tier with rate limits | [console.groq.com/keys](https://console.groq.com/keys) |
| **xAI Grok** | Paid | [console.x.ai](https://console.x.ai/) |

Gemini is the only provider that also offers slide illustrations from your key.
With OpenRouter, Groq, or xAI, slides use the optional free FLUX space (if chosen
in Design) or the built-in illustrations. Each provider keeps its own key and
model in this browser, so switching providers does not overwrite the others.

> Live verification of OpenRouter, Groq, and xAI is pending provider API keys;
> only providers that pass a live reduced-matrix run should be advertised as
> verified. The shared adapter is covered by mocked-fetch unit tests.

## Run locally

```sh
node scripts/serve.mjs
# open http://localhost:4173
```

No npm install is needed. The only runtime dependency (`docx` for Word export) is
vendored in `vendor/`.

## Build the standalone single file

```sh
node build/inline.mjs
# writes dist/deped-lesson-plan.html
```

The standalone file works offline for editing, printing and Word export; only
generation needs internet (for the selected AI provider).

## Tests

```sh
node --test
```

### Live verification per provider

The reduced live matrix runs against whichever provider key is exported:

```sh
GEMINI_API_KEY=... node scripts/verify-live.mjs
OPENROUTER_API_KEY=... node scripts/verify-live.mjs --provider=openrouter
GROQ_API_KEY=... node scripts/verify-live.mjs --provider=groq
XAI_API_KEY=... node scripts/verify-live.mjs --provider=xai
```

Save a PASS/WARN/FAIL record before listing a provider as live-verified.
Gemini-only image smoke cases are skipped on the other providers; the free FLUX
image case remains available.

## Deploy

The repo root is a static site: push to GitHub and enable GitHub Pages, or drag
it into Vercel/Netlify. No build step is required for hosting (the standalone
build is optional).

## Architecture

```
index.html            UI shell
css/styles.css        design system
js/config.js          feature flags + paper sizes (ads/auth/analytics seams)
js/storage.js         storage adapters (localStorage, key store)
js/state.js           app state + persistence
js/templates.js       template definitions + worksheet-code rules (single source of truth)
js/bow-data.js        bundled DepEd Budget of Work entries + sources
js/bow.js             BOW lookup, subject matching, formatting
js/schema.js          template -> Gemini responseSchema (plan and kit)
js/prompt.js          DepEd system prompts (plan phase, kit phase)
js/ai-common.js       shared AIError, loose JSON parsing, retry/cancel/timeout base
js/ai-schema.js       Gemini responseSchema -> strict OpenAI JSON Schema
js/gemini.js          native Gemini REST client (retry, model discovery, images)
js/openai.js          OpenAI-compatible client (OpenRouter, Groq, xAI, ...)
js/ai.js              AI provider factory (BYOK now, powered mode later)
js/ir.js              AI JSON -> LessonPlan IR + kit normalization + WS sync check
js/design.js          theme presets, accent override, slide layout helpers
js/illustrations.js   built-in SVG illustration pack + subject matching
js/editor.js          IR -> editable plan, slides and worksheets
js/export.js          IR -> .docx (plan, worksheets) and .pptx (slides), print
js/pptx-postprocess.js injects the Fade transition into the generated .pptx
js/demo.js            demo kit / fixtures
js/app.js             controller (two-phase generation, tabs, exports)
```

The IR (Intermediate Representation) is the key idea: AI output is normalized into
one canonical object, and the editor and exporters are separate renderers over it.
The kit adds two companion artifacts (slides, worksheets) around the same plan IR;
worksheet codes are rule-based (Tue=WS-1 … Fri=WS-4) and post-validated, because the
JSON schema cannot enforce cross-field consistency by itself.
Later phases (accounts, research analytics, ads, donations, server-proxied "powered
mode") plug in through `js/config.js` flags and adapters without changing the core.

## Budget of Work (BOW) data

`js/bow-data.js` bundles official DepEd Budget of Work entries as plain data, and
`js/bow.js` looks them up. Nothing is fetched at runtime: the browser, the
standalone build, and the tests read the same local entries.

- Each entry has `grade`, `subject`, `period` (for example `Quarter 3` or `Term 1`),
  optional `week` and `code`, the `competency`, its unpacked `targets`, and a
  `sourceId`.
- Each source in `BOW_SOURCES` keeps the official DepEd URL, format, and retrieval
  date, so a teacher can verify an entry.
- The BOW picker in the form filters by grade and subject, then fills the BOW field
  from the selected entry. If no entry is bundled for that combination, the manual
  paste field still works.
- Current coverage (sources retrieved 2026-12-22): Kindergarten plus Grades 7–10
  in Mathematics, Science, English and Filipino, spanning Quarters 1–4. Also
  Grade 11 core subjects under the Strengthened SHS curriculum (sources retrieved
  2026-12-28): Effective Communication, General Mathematics, General Science, Life
  and Career Skills, Mabisang Komunikasyon, and Pag-aaral ng Kasaysayan at Lipunang
  Pilipino, spanning Terms 1–3.
  `BOW_SOURCES` lists every official PDF with its URL and retrieval date.
- Coverage is incremental. To add a document: extract the table from the official
  PDF/Excel (`node scripts/bow/extract-pdf-text.mjs <file.pdf>` is a first pass),
  review it by hand, add one source plus its entries, and run `node --test` (the
  data-integrity test rejects duplicate ids and unknown sources).

## Privacy

- Your API key is only sent to the AI provider you selected (Gemini, OpenRouter,
  Groq, or xAI), as a request header (never in the URL). Each provider's key is
  stored separately in this browser.
- When you generate, the lesson details you entered - including school metadata,
  BOW text and the generated prompts - are sent to that selected provider's API.
- The optional free illustration provider sends slide prompts to a public,
  shared Hugging Face Space. Keep the built-in art or Gemini image option if
  that is not acceptable.
- Drafts, settings and saved school details stay in your browser storage.
- Never enter learner names or personal data.

`tools and examples/` contains reference DepEd materials used to shape the templates.
