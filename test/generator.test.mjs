import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS } from '../js/demo.js';
import { getTemplate, dayLabelsFor, worksheetCodesFor } from '../js/templates.js';
import { normalizeAI, normalizeKit, validateIR, worksheetSyncIssues } from '../js/ir.js';

const codes = (issues) => issues.map((issue) => issue.code);

function demoKit(key) {
  const demo = DEMOS[key];
  const template = getTemplate(demo.template);
  const dayLabels = dayLabelsFor(demo.schedule);
  const plan = normalizeAI(demo.ai, demo.meta, template, dayLabels);
  const kit = normalizeKit(demo.kit, plan);
  return { plan, kit, dayLabels };
}

test('every bundled demo passes semantic validation', () => {
  for (const key of Object.keys(DEMOS)) {
    const { plan, kit, dayLabels } = demoKit(key);
    const planIssues = validateIR(plan, null, { dayLabels });
    assert.deepEqual(planIssues, [], `${key} plan: ${JSON.stringify(planIssues)}`);
    // Only enforce worksheet completeness when the demo actually ships worksheets.
    const worksheetCodes = kit.worksheets.length ? worksheetCodesFor(dayLabels.length) : [];
    const kitIssues = validateIR(plan, kit, { dayLabels, worksheetCodes });
    assert.deepEqual(kitIssues, [], `${key} kit: ${JSON.stringify(kitIssues)}`);
    assert.deepEqual(worksheetSyncIssues(plan, kit.worksheets), [], key);
  }
});

test('validateIR flags a quiz answer that is not among its choices', () => {
  const { plan, dayLabels } = demoKit('ilaw-weekly');
  const broken = structuredClone(plan);
  broken.quiz.items[0].answer = 'None of the above';
  assert.ok(codes(validateIR(broken, null, { dayLabels })).includes('quiz-answer'));
});

test('validateIR flags worksheet answer-key mismatches and unknown slide codes', () => {
  const { plan, kit, dayLabels } = demoKit('ilaw-weekly');
  const worksheetCodes = worksheetCodesFor(dayLabels.length);
  const broken = structuredClone(kit);
  broken.worksheets[0].answerKey.pop();
  broken.slides[0].worksheetCode = 'WS-99';
  const found = codes(validateIR(plan, broken, { dayLabels, worksheetCodes }));
  assert.ok(found.includes('worksheet-answers'));
  assert.ok(found.includes('slide-worksheet-code'));
});

test('validateIR flags a worksheet missing from the schedule', () => {
  const { plan, kit, dayLabels } = demoKit('ilaw-weekly');
  const worksheetCodes = worksheetCodesFor(dayLabels.length);
  const broken = structuredClone(kit);
  broken.worksheets = broken.worksheets.filter((sheet) => sheet.code !== worksheetCodes[0]);
  const found = codes(validateIR(plan, broken, { dayLabels, worksheetCodes }));
  assert.ok(found.includes('worksheet-missing'));
});
