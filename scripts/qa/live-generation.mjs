/**
 * Live generation QA against the real Gemini API, driven through the app UI.
 * Requires GEMINI_API_KEY in the environment.
 *
 *   $env:GEMINI_API_KEY='...'
 *   node <skill-dir>/browser.mjs http://localhost:4173 --script ./scripts/qa/live-generation.mjs
 */
export default async function run(page) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: 'GEMINI_API_KEY is not set' };

  const result = {};
  const status = () => document.getElementById('api-status').dataset.state;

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
  if (result.apiStatus.state !== 'ok') return result;

  // 2. Smallest full-kit case: 4As, single day, no quiz, slides + worksheets.
  await page.selectOption('select[name="template"]', '4as');
  await page.selectOption('select[name="gradeLevel"]', '8');
  await page.fill('input[name="subject"]', 'Science');
  await page.fill('input[name="topic"]', 'Parts of the Digestive System');
  await page.fill('textarea[name="competency"]', 'S8LT-IVa-13');
  await page.fill('textarea[name="context"]', '48 learners, no lab equipment');
  await page.uncheck('input[name="quiz"]');

  // 3. Generate and wait for both phases.
  await page.evaluate(() => document.getElementById('btn-generate').click());
  await page.waitForFunction(() => !document.getElementById('progress').hidden, null, {
    timeout: 30000,
  });
  const startedAt = Date.now();
  await page.waitForFunction(() => document.getElementById('progress').hidden, null, {
    timeout: 900000,
  });
  result.generationSeconds = Math.round((Date.now() - startedAt) / 1000);

  result.planRows = await page.evaluate(
    () => document.querySelectorAll('.plan-table tbody tr').length
  );
  result.tabCounts = await page.evaluate(() => ({
    slides: document.getElementById('slides-count').textContent,
    worksheets: document.getElementById('worksheets-count').textContent,
  }));
  result.toast = await page.evaluate(() => document.getElementById('toast').textContent);
  result.model = await page.evaluate(() => document.getElementById('api-message').textContent);
  return result;
}
