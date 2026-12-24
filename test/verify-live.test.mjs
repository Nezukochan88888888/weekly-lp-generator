import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, dayLabelsFor } from '../js/templates.js';
import { CASES } from '../scripts/verify-live.mjs';

test('live matrix covers every template and allowed schedule', () => {
  for (const template of Object.values(TEMPLATES)) {
    for (const schedule of template.schedules) {
      const matched = CASES.some(
        (testCase) => testCase.template === template.id && testCase.schedule === schedule
      );
      assert.ok(matched, `missing live case for ${template.id}/${schedule}`);
    }
  }
});

test('live matrix covers languages, grades, quizzes and kit combinations', () => {
  const languages = new Set(CASES.map((testCase) => testCase.language));
  assert.ok(languages.has('English'));
  assert.ok(languages.has('Filipino'));

  const grades = CASES.map((testCase) => String(testCase.grade));
  assert.ok(grades.includes('K'), 'Kindergarten case missing');
  assert.ok(
    grades.some((grade) => grade !== 'K' && Number(grade) >= 11),
    'SHS case missing'
  );

  const quizzes = new Set(CASES.map((testCase) => testCase.quiz || 0));
  for (const count of [0, 5, 10, 20]) assert.ok(quizzes.has(count), `quiz ${count} missing`);

  const hasBoth = CASES.some((testCase) => testCase.slides && testCase.worksheets);
  const hasSlidesOnly = CASES.some((testCase) => testCase.slides && !testCase.worksheets);
  const hasWorksheetsOnly = CASES.some((testCase) => testCase.worksheets && !testCase.slides);
  const hasPlanOnly = CASES.some((testCase) => !testCase.slides && !testCase.worksheets);
  assert.ok(hasBoth, 'both companion outputs case missing');
  assert.ok(hasSlidesOnly, 'slides-only case missing');
  assert.ok(hasWorksheetsOnly, 'worksheets-only case missing');
  assert.ok(hasPlanOnly, 'plan-only case missing');
});

test('live matrix cases are complete and image smoke modes are represented', () => {
  const ids = new Set();
  for (const testCase of CASES) {
    assert.ok(testCase.id && !ids.has(testCase.id), `duplicate/missing case id ${testCase.id}`);
    ids.add(testCase.id);
    assert.ok(testCase.topic, `${testCase.id} has no topic`);
    assert.ok(testCase.competency, `${testCase.id} has no competency`);
    assert.ok(testCase.subject, `${testCase.id} has no subject`);
    assert.ok(['English', 'Filipino'].includes(testCase.language), `${testCase.id} bad language`);
    assert.ok(dayLabelsFor(testCase.schedule).length >= 1);
    if (testCase.images) {
      assert.ok(testCase.slides, `${testCase.id} image smoke needs slides`);
      assert.ok(['gemini', 'free', 'auto'].includes(testCase.images));
    }
  }
  const imageModes = new Set(CASES.map((testCase) => testCase.images).filter(Boolean));
  assert.ok(imageModes.has('gemini'), 'Gemini image smoke missing');
  assert.ok(imageModes.has('free'), 'FLUX image smoke missing');
});
