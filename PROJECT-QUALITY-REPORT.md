# Project Quality Assessment Report

**Project:** DepEd Lesson Plan Generator  
**Assessment date:** 2026-12-23  
**Scope:** Repository structure, functionality, tests, builds, browser behavior, exports, privacy statements, and bundled Budget of Work (BOW) data

## Executive Summary

The project is a credible and generally well-engineered static application. It has a clear modular architecture, a reusable lesson-plan intermediate representation, working Word and PowerPoint exporters, offline bundled BOW lookup, cancellation and retry handling for Gemini requests, and a substantial automated test suite.

The project is **not yet fully production-ready**. Its main concerns are:

1. The footer still inaccurately says school details never leave the browser, despite generation sending them to Gemini.
2. BOW semantic accuracy has not been independently checked against all source documents; 178 of 510 entries have no unpacked targets, which is an enrichment gap but not necessarily a data defect.
3. Blank forms do not rebuild when the user changes Template or Schedule after creating the form.
4. Live Gemini generation was not verified with a real API key and current model access.
5. Official-source data should receive a final teacher or curriculum specialist review.

The assessment should not be interpreted as evidence that the application or the bundled curriculum data is formally DepEd-certified.

### Precision note

The following statements in this report describe what was directly observed or measured. They should not be read as a full formal audit:

- Passing tests verify structure and behavior covered by the test cases; they do not verify every line of curriculum content.
- The browser check used the available demo and export workflows, not a live Gemini API key.
- Only a small availability sample of official BOW URLs was fetched; source availability was not verified for all 49 sources.
- The BOW data has not been fully compared against all source documents. Previously noted extraction examples were rechecked and are not present in the current data.

## Validation Performed

The following checks were completed:

- Ran the complete Node test suite.
- Built the standalone HTML distribution.
- Queried an existing local server on port 4173.
- Loaded the demo in a browser.
- Tested plan, worksheet, and slide exports.
- Tested the standalone HTML build.
- Checked template and schedule behavior.
- Inspected the BOW data structure and source references.
- Reviewed prompts and network provider integrations.
- Limitedly checked two official source URLs for availability.
- Did not compare every BOW entry against its PDF text.

### Automated Tests

The full suite passes:

- **79 tests passed**
- **0 tests failed**

The suite covers BOW structural integrity and lookup behavior, demo semantic validation, cross-artifact validation, design normalization, Word exports, Gemini request behavior, image fallback behavior, prompts, schemas, normalization, and PowerPoint post-processing.

### Build

The standalone build succeeds:

- `npm run build`
- Produces `dist/deped-lesson-plan.html`

The standalone file contains the application code and vendored export libraries and loads without an inline-build error.

### Browser Behavior

The demo kit was loaded successfully:

- One plan table rendered.
- Ten slide cards were available.
- Four worksheet cards were available.
- Word lesson-plan export downloaded successfully.
- PowerPoint slide export downloaded successfully.
- Worksheet Word export downloaded successfully.
- The standalone HTML build rendered and exported the plan successfully.

## Strengths

### 1. Clear Modular Architecture

The repository separates concerns effectively:

- `js/templates.js` defines lesson-plan templates.
- `js/schema.js` builds Gemini structured-response schemas.
- `js/prompt.js` constructs curriculum and pedagogy prompts.
- `js/gemini.js` handles Gemini networking, retries, and errors.
- `js/ir.js` normalizes AI output into the canonical plan representation.
- `js/editor.js` renders editable controls.
- `js/export.js` creates Word and PowerPoint files.
- `js/bow-data.js` and `js/bow.js` provide bundled BOW lookup.
- `js/design.js` and `js/illustrations.js` provide visual customization.
- `js/app.js` coordinates application state and workflows.
- `js/storage.js` and `js/state.js` isolate browser persistence.

This separation makes the application easier to maintain and test.

### 2. Well-Designed Export Pipeline

The system has separate renderers rather than embedding export logic inside the form or AI response code.

Word exports:

- Create real `.docx` ZIP packages.
- Support weekly landscape and daily portrait layouts.
- Support worksheets and answer keys.
- Support several paper sizes.
- Include signatures and AI-use declarations.

PowerPoint exports:

- Create `.pptx` packages.
- Include editable slide content.
- Include speaker notes.
- Apply deck layouts and transitions.
- Include fallback built-in illustrations.

### 3. BOW Feature Is Architecturally Strong

The BOW feature is:

- Offline after bundling.
- Searchable by grade and subject.
- Filterable by period and curriculum.
- Source-linked to official DepEd documents.
- Automatically validated for structural integrity.

At assessment time, the bundled dataset contains:

- 49 source documents.
- 510 entries.
- Kindergarten and Grades 7-10.
- Mathematics, Science, English, Filipino, and Kindergarten coverage.
- Quarters 1-4 and all three terms for Kindergarten.
- 178 entries have an empty `targets` array. The data model allows empty target arrays, so this is not by itself evidence that those entries are incorrect.

### 4. Gemini Resilience

The Gemini client includes:

- API-key headers instead of URL query parameters.
- Model discovery.
- Retryable quota and server-error handling.
- Clear invalid-key and blocked-request messages.
- Request cancellation.
- Request timeout handling.
- Detection of truncated responses.
- A second attempt for malformed JSON.

### 5. Progressive Fallback Behavior

The app is designed to preserve partial functionality:

- A plan remains available if slide or worksheet generation fails.
- A slide kit retains built-in illustrations if AI illustration generation fails.
- The standalone build works for editing and exporting without a server.
- Blank forms and demos do not require an API key.

## Findings

## Finding 1: One Privacy Statement Is Inaccurate

**Severity:** Medium  
**Status:** Confirmed

The README now explains that lesson details, school metadata, BOW text, and prompts are sent to Gemini during generation. The API-key panel and design controls also disclose external AI providers. However, the page footer still states that school details never leave the browser, which contradicts the actual request flow.

Evidence:

- `js/prompt.js` includes region, division, school, teacher, section, and related details in the text sent to Gemini.
- `js/gemini.js` sends the Gemini request to Google's API.
- `js/imagegen.js` can send slide prompts to the configured public Hugging Face FLUX Space.
- `index.html`'s API-key panel says the key is sent only to Google, which is accurate for the key itself; its footer's broader claim about school details is not accurate.

The key is kept in browser storage and sent in a request header to Google, not in the URL. Lesson metadata is separately sent in generation requests. The default image-source setting is automatic, which can fall back to the public FLUX service; the design control labels this behavior.

### Recommended Fix

Change the footer to say that school details are stored locally but are sent to Gemini when the teacher generates content. Keep the existing warning not to enter learner personal data. Consider making the public FLUX fallback opt-in, since the current `auto` mode may send slide prompts to that provider.

## Finding 2: BOW Semantic Accuracy Is Not Fully Verified

**Severity:** Medium  
**Status:** Validation gap; no full source comparison performed

The BOW tests check record structure, source references, duplicate keys, lookup, and formatting. They do not compare every competency and target against the original source PDF. As a result, this assessment cannot certify semantic accuracy across all 510 records.

Measured facts:

- The current data has 49 source records and 510 entries.
- 178 entries have an empty `targets` array. The schema and structural test permit this; it indicates less unpacked-target detail in those records, not automatically incorrect data.
- Earlier examples involving a page marker, a cross-term heading, standalone `"Kindergarten"` targets, and a split transportation phrase were rechecked. The first three were not found in the current data; the transportation target is currently one complete string.

This is a limit of the review, not a confirmed extraction defect. Full review requires comparing records with their referenced documents.

### Recommended Fix

For higher confidence in the curriculum data:

1. Sample entries from every source and compare them with the source document.
2. Prioritize entries with empty target arrays if the product intends every BOW option to include unpacked targets.
3. Keep source review human-approved and distinguish verified records from records not yet checked.

Do not treat empty `targets` as a test failure unless the product requirement is changed to make targets mandatory.

## Finding 3: Blank Form Does Not Rebuild When Settings Change

**Severity:** Low to Medium  
**Status:** Confirmed in browser testing

`makeBlankForm()` builds a blank lesson plan from the selected template and schedule.

Changing the Template or Schedule afterward only changes form state and availability of schedule options. It does not rebuild the currently displayed blank plan.

Evidence:

- Selecting DLL after opening an ILAW blank form left the ILAW table in place.
- Selecting a daily schedule for a template that supports it did not necessarily replace the existing plan with a single-day structure.

### Recommended Fix

Before creating a blank form, or immediately after Template/Schedule changes, rebuild the displayed plan while preserving user-entered blank-form values where possible.

At minimum:

1. Detect when `state.ir.meta.template` or `state.ir.days` no longer match the form controls.
2. Rebuild `blankIR()`.
3. Warn before replacing an edited blank form.
4. Add a browser or unit test covering template and schedule transitions.

## Finding 4: Live Gemini Integration Has Not Been End-to-End Verified

**Severity:** Medium  
**Status:** Not verified

The suite verifies:

- Model discovery behavior.
- Request headers.
- Structured JSON requests.
- Retries.
- Timeouts.
- Cancellation.
- Malformed JSON handling.
- Truncation detection.

It does not prove that the current live Gemini API accepts the generated schemas for every template or that every available model supports all requested image and text features.

### Recommended Fix

Run a small manually controlled live-generation matrix using a valid test key:

- ILAW: daily and weekly.
- DLL: weekly.
- DLP: daily.
- 4As: daily.
- English and Filipino.
- Kindergarten and SHS.
- Quiz enabled and disabled.
- Slides-only.
- Worksheets-only.
- Both companion outputs.
- Gemini and free FLUX illustration modes.

Add non-secret diagnostic logs that identify request type and model, but never log API keys or personal school information.

## Finding 5: AI Curriculum Statements Require Oversight

**Severity:** Medium  
**Status:** Architectural concern

Prompts reference several DepEd issuances and current curriculum classifications. The app asks teachers to review and validate output, but it does not independently verify curriculum codes, learning competencies, or official document alignment.

The data source also mixes MATATAG, MELCs, and older K-12 curricula in the same lookup. The curriculum field helps distinguish documents, but users must still verify the source against their school and implementation calendar.

### Recommended Fix

Add visible warnings to the BOW and generation interface:

- The generated plan is a drafting aid.
- The teacher must verify curriculum codes and standards.
- The selected BOW source should be reviewed before publication.
- Older MELCs or mixed curriculum entries should not be used silently for MATATAG implementation.

## Finding 6: Coverage Is Not Complete

**Severity:** Medium  
**Status:** Confirmed

The README accurately describes bundled coverage as:

- Kindergarten.
- Grades 7-10.
- Mathematics, Science, English, and Filipino.

Grades 1-6, Grade 11-12, and many other subjects rely on manual BOW paste or user-supplied competency text. This is a limitation rather than a defect if it is clearly disclosed.

### Recommended Fix

Add coverage counts and examples to the BOW picker. The interface should clearly show whether an entry is bundled or manually pasted.

## Finding 7: One Nested Output Location May Not Be Ignored

**Severity:** Low  
**Status:** Partially confirmed

The current `.gitignore` already excludes:

- `_pptx_ref/` and `_pptx_ref.zip`.
- Root-level `.docx` and `.pptx` files.
- `dist/`.

An output PowerPoint under `tools and examples/output/` is nested and is not covered by the root-only `/*.pptx` ignore pattern. The working tree includes the broader `tools and examples/` directory, which may contain intentional reference files as well as generated output.

### Recommended Fix

If that nested output is disposable, add a targeted ignore rule for the output directory or move generated files to a dedicated ignored location. Do not ignore the full `tools and examples/` directory if its reference materials are intended to be kept.

## Finding 8: Large Monolithic BOW Data File

**Severity:** Low  
**Status:** Architectural trade-off

`js/bow-data.js` is 8,075 lines and combines sources and entries.

Advantages:

- Simple browser bundling.
- No runtime database or network dependency.
- Standalone build support.

Disadvantages:

- Large source file.
- Data review is difficult.
- Merging additions can create large diffs.
- Manual errors are easy to miss.

### Recommended Fix

Keep the current public API, but consider moving the dataset to generated JSON or subject/grade modules. A build-time or script-time generator could combine reviewed source modules and run the integrity suite automatically.

## Risk Assessment

| Area | Assessment |
|---|---|
| Static app architecture | Strong |
| Word export | Strong |
| PowerPoint export | Strong |
| Gemini error handling | Strong |
| Automated testing | Strong |
| Standalone build | Strong |
| BOW structural integrity | Strong |
| BOW semantic accuracy | Needs review |
| Privacy disclosure | Needs correction |
| Live API verification | Needed |
| Blank-form behavior | Needs correction |
| Repository hygiene | Needs cleanup |

## Priority Recommendations

### High Priority

1. Manually sample BOW records against their sources, prioritizing entries without unpacked targets.
2. Correct the footer's blanket privacy claim and decide whether the public FLUX fallback should be opt-in.
3. Run live Gemini generation across each template and schedule.
4. Preserve the existing clear notices about external AI providers.

### Medium Priority

5. Rebuild blank forms when Template or Schedule changes.
6. Add stronger BOW semantic validation tests.
7. Add visible AI and curriculum-review warnings.
8. Clarify the interface for bundled versus manually supplied BOW entries.

### Low Priority

9. Add a targeted ignore rule for generated files in `tools and examples/output/`, if that output is disposable.
10. Split or generate the BOW data from more maintainable source modules.
11. Add browser automation coverage for restore, backup, editing, and template changes.

## Final Verdict

The project is **well-structured and technically credible** for a static BYOK application. The architecture is maintainable, exports are implemented with real document libraries, partial failures are handled, and a strong automated suite protects core functionality.

It should be considered a **beta or teacher-facing pilot**, not a formally validated curriculum-production system. Before wider deployment, the repository should:

- Correct privacy disclosures.
- Review and clean BOW content.
- Rebuild blank forms on settings changes.
- Verify live Gemini behavior.
- Maintain clear disclaimers that AI-generated lesson plans require teacher and curriculum validation.
