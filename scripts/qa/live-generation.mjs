/**
 * Live generation QA against the real Gemini API, driven through the app UI.
 * Requires GEMINI_API_KEY in the environment.
 *
 *   $env:GEMINI_API_KEY='...'
 *   node <skill-dir>/browser.mjs http://localhost:4173 --script ./scripts/qa/live-generation.mjs
 *
 * Optional: set QA_EXPORT_DIR to also save the downloaded plan/slides/worksheets
 * artifacts, or QA_MODEL to drive the flow with a specific verified working
 * model when the auto-discovered default is temporarily rate-limited.
 * The API key is never returned or logged.
 */
import fs from 'node:fs';

export default async function run(page) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, issues: ['GEMINI_API_KEY is not set'], apiStatus: null, generation: null, exports: {} };
  const qaModel = String(process.env.QA_MODEL || '').trim();

  const scrub = (text) => String(text ?? '').split(key).join('***');
  const issues = [];
  const result = {
    ok: false,
    issues,
    case: '4as-daily-g8-science-full-kit',
    modelOverride: qaModel || null,
    apiStatus: null,
    generation: null,
    exports: { plan: null, slides: null, worksheets: null },
  };
  const fail = (message) => {
    issues.push(scrub(message));
  };

  const clickAndDownload = async (selector, timeout = 120000) => {
    const downloadPromise = page.waitForEvent('download', { timeout }).catch(() => null);
    await page.evaluate((sel) => document.querySelector(sel).click(), selector);
    const download = await downloadPromise;
    if (!download) return { ok: false, error: 'No download event fired' };
    let failure = null;
    try {
      failure = await download.failure();
    } catch (error) {
      failure = scrub(error?.message || String(error));
    }
    const filename = scrub(download.suggestedFilename());
    let bytes = null;
    let savedTo = null;
    try {
      const downloadPath = await download.path();
      if (downloadPath && fs.existsSync(downloadPath)) {
        bytes = fs.statSync(downloadPath).size;
        if (process.env.QA_EXPORT_DIR) {
          fs.mkdirSync(process.env.QA_EXPORT_DIR, { recursive: true });
          savedTo = `${process.env.QA_EXPORT_DIR}/${filename}`;
          fs.copyFileSync(downloadPath, savedTo);
        }
      }
    } catch {
      /* optional size/save check only */
    }
    const ok = !failure && Boolean(filename) && (bytes == null || bytes > 1000);
    return { ok, filename, bytes, failure: failure ? scrub(failure) : null, ...(savedTo ? { savedTo } : {}) };
  };

  const waitForTab = async (tab, labelPattern) => {
    await page.evaluate((name) => document.querySelector(`.tab[data-tab="${name}"]`).click(), tab);
    await page.waitForFunction(
      ({ name, pattern }) => {
        const panel = document.getElementById(`panel-${name}`);
        const button = document.getElementById('btn-export');
        return (
          panel &&
          !panel.hidden &&
          document.querySelector(`.tab[data-tab="${name}"]`).classList.contains('is-active') &&
          button &&
          !button.disabled &&
          new RegExp(pattern, 'i').test(button.textContent || '')
        );
      },
      { name: tab, pattern: labelPattern },
      { timeout: 15000 }
    );
    return page.evaluate(() => {
      const button = document.getElementById('btn-export');
      return { label: button.textContent.trim(), disabled: button.disabled };
    });
  };

  // Optional model override for a verified working model during quota limits.
  // Use a bubbling input event so the form controller persists the choice even
  // while the API setup block is collapsed.
  if (qaModel) {
    await page.evaluate((model) => {
      const input = document.querySelector('input[name="model"]');
      input.value = model;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, qaModel);
  }

  // 1. Save + test the key (real listModels call).
  await page.evaluate(() => {
    document.getElementById('api-block').open = true;
  });
  await page.fill('#api-key', key);
  await page.evaluate(() => document.getElementById('btn-save-key').click());
  await page.waitForFunction(
    () => ['ok', 'error'].includes(document.getElementById('api-status').dataset.state),
    null,
    { timeout: 120000 }
  );
  result.apiStatus = await page.evaluate(() => ({
    state: document.getElementById('api-status').dataset.state,
    message: document.getElementById('api-message').textContent,
  }));
  result.apiStatus.message = scrub(result.apiStatus.message);
  if (result.apiStatus.state !== 'ok') {
    fail(`Key save/test failed: ${result.apiStatus.message}`);
    return result;
  }

  // 2. Smallest full-kit case: 4As, single day, no quiz, slides + worksheets.
  await page.selectOption('select[name="template"]', '4as');
  await page.selectOption('select[name="gradeLevel"]', '8');
  await page.fill('input[name="subject"]', 'Science');
  await page.fill('input[name="topic"]', 'Parts of the Digestive System');
  await page.fill('textarea[name="competency"]', 'S8LT-IVa-13');
  await page.fill('textarea[name="context"]', '48 learners, no lab equipment');
  await page.uncheck('input[name="quiz"]');
  await page.check('input[name="slides"]');
  await page.check('input[name="worksheets"]');

  // 3. Generate and wait for both phases.
  await page.evaluate(() => document.getElementById('btn-generate').click());
  await page.waitForFunction(() => !document.getElementById('progress').hidden, null, { timeout: 30000 });
  const startedAt = Date.now();
  await page.waitForFunction(() => document.getElementById('progress').hidden, null, {
    timeout: 900000,
  });
  const generationSeconds = Math.round((Date.now() - startedAt) / 1000);

  const generation = await page.evaluate(() => ({
    schedule: document.querySelector('select[name="schedule"]')?.value || '',
    planRows: document.querySelectorAll('.plan-table tbody tr').length,
    dayHeads: document.querySelectorAll('.plan-table thead th.day-head').length,
    tabCounts: {
      slides: document.getElementById('slides-count').textContent.trim(),
      worksheets: document.getElementById('worksheets-count').textContent.trim(),
    },
    slideCards: document.querySelectorAll('#slides-editor .slide-card').length,
    worksheetCards: document.querySelectorAll('#worksheets-editor .worksheet-card').length,
    toast: document.getElementById('toast').textContent,
    toastHidden: document.getElementById('toast').hidden,
    model: document.querySelector('input[name="model"]').value,
    apiMessage: document.getElementById('api-message').textContent,
    reviewNoteVisible: Boolean(document.getElementById('ai-review-note')),
  }));
  generation.toast = scrub(generation.toast);
  generation.apiMessage = scrub(generation.apiMessage);
  result.generation = { seconds: generationSeconds, ...generation };

  if (generation.planRows <= 0) fail('Generation produced no lesson plan rows');
  if (generation.schedule === 'weekly' && generation.dayHeads <= 0) {
    fail('Weekly generation produced no day headers');
  }
  if (generation.slideCards <= 0 || Number(generation.tabCounts.slides) !== generation.slideCards) {
    fail(`Slides tab count/cards mismatch: ${JSON.stringify({ cards: generation.slideCards, count: generation.tabCounts.slides })}`);
  }
  if (generation.worksheetCards <= 0 || Number(generation.tabCounts.worksheets) !== generation.worksheetCards) {
    fail(
      `Worksheets tab count/cards mismatch: ${JSON.stringify({
        cards: generation.worksheetCards,
        count: generation.tabCounts.worksheets,
      })}`
    );
  }
  if (!generation.reviewNoteVisible) fail('AI review note missing');

  // 4. Export plan, slides, and worksheets (if the generated kit has them).
  if (generation.planRows > 0) {
    await waitForTab('plan', 'Export Plan');
    result.exports.plan = await clickAndDownload('#btn-export', 120000);
    if (!result.exports.plan.ok) fail(`Plan export failed: ${JSON.stringify(result.exports.plan)}`);
  }
  if (generation.slideCards > 0) {
    await waitForTab('slides', 'Export Slides');
    result.exports.slides = await clickAndDownload('#btn-export', 180000);
    if (!result.exports.slides.ok) fail(`Slides export failed: ${JSON.stringify(result.exports.slides)}`);
  }
  if (generation.worksheetCards > 0) {
    await waitForTab('worksheets', 'Export Worksheets');
    result.exports.worksheets = await clickAndDownload('#btn-export', 120000);
    if (!result.exports.worksheets.ok) {
      fail(`Worksheets export failed: ${JSON.stringify(result.exports.worksheets)}`);
    }
  }
  if (result.exports.plan && result.exports.plan.filename && !/\.docx$/i.test(result.exports.plan.filename)) {
    fail(`Unexpected plan export filename: ${result.exports.plan.filename}`);
  }
  if (result.exports.slides && result.exports.slides.filename && !/\.pptx$/i.test(result.exports.slides.filename)) {
    fail(`Unexpected slides export filename: ${result.exports.slides.filename}`);
  }
  if (
    result.exports.worksheets &&
    result.exports.worksheets.filename &&
    !/\.docx$/i.test(result.exports.worksheets.filename)
  ) {
    fail(`Unexpected worksheets export filename: ${result.exports.worksheets.filename}`);
  }

  // Return to the plan tab for a stable ending state.
  await page.evaluate(() => document.querySelector('.tab[data-tab="plan"]').click()).catch(() => {});

  result.ok = issues.length === 0;
  return result;
}
