/**
 * Browser QA flow, run with the browser-automation skill:
 *   node <skill-dir>/browser.mjs http://localhost:4173 --script ./scripts/qa/app-flow.mjs --screenshot qa.png
 *
 * Note: the runner's page.evaluate world is isolated from the app's script
 * world, so this asserts through the shared DOM and real download events.
 */

async function clickAndDownload(page, selector, timeout = 30000, savePath = null) {
  const downloadPromise = page.waitForEvent('download', { timeout }).catch(() => null);
  await page.evaluate((sel) => document.querySelector(sel).click(), selector);
  const download = await downloadPromise;
  if (download && savePath) await download.saveAs(savePath);
  return download ? download.suggestedFilename() : null;
}

export default async function run(page) {
  const result = {};

  // Load the demo kit.
  await page.evaluate(() => document.getElementById('btn-demo').click());
  await page.waitForSelector('.plan-doc .plan-table');

  result.demoSections = await page.evaluate(
    () => document.querySelectorAll('.plan-table tbody tr').length
  );
  result.demoDayColumns = await page.evaluate(
    () => document.querySelectorAll('.plan-table thead th.day-head').length
  );
  result.tabCounts = await page.evaluate(() => ({
    slides: document.getElementById('slides-count').textContent,
    worksheets: document.getElementById('worksheets-count').textContent,
  }));
  result.draftSaved = await page.evaluate(() => Boolean(localStorage.getItem('lpttx.draft')));

  // Lesson plan -> Word
  result.planDownload = await clickAndDownload(page, '#btn-export');

  // Slides tab -> PowerPoint
  await page.evaluate(() => document.querySelector('.tab[data-tab="slides"]').click());
  result.slidesPanelVisible = await page.evaluate(
    () => !document.getElementById('panel-slides').hidden
  );
  result.slideCards = await page.evaluate(
    () => document.querySelectorAll('#slides-editor .slide-card').length
  );
  result.slidesExportLabel = await page.evaluate(() => document.getElementById('btn-export').textContent.trim());
  result.slidesDownload = await clickAndDownload(
    page,
    '#btn-export',
    45000,
    process.env.QA_PPTX_PATH || null
  );
  result.slidesToast = await page.evaluate(() => document.getElementById('toast').textContent);

  // Worksheets tab -> Word
  await page.evaluate(() => document.querySelector('.tab[data-tab="worksheets"]').click());
  result.worksheetCards = await page.evaluate(
    () => document.querySelectorAll('#worksheets-editor .worksheet-card').length
  );
  result.worksheetsDownload = await clickAndDownload(page, '#btn-export');

  // Blank form + SHS field.
  await page.evaluate(() => document.getElementById('btn-blank').click());
  await page.waitForTimeout(300);
  result.blankFormRendered = await page.evaluate(
    () => Boolean(document.querySelector('.plan-doc .plan-table'))
  );
  await page.selectOption('select[name="gradeLevel"]', '11');
  result.trackFieldVisibleForGrade11 = await page.evaluate(
    () => !document.getElementById('track-field').hidden
  );

  // Leave the demo on screen for the screenshot.
  await page.evaluate(() => document.getElementById('btn-demo').click());
  await page.waitForSelector('.plan-doc .plan-table');

  return result;
}
