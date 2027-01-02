import test from 'node:test';
import assert from 'node:assert/strict';
import { applySlidePatches } from '../js/notebook-ops.js';

test('applySlidePatches bulk replaces the deck', () => {
  const { slides, issues } = applySlidePatches(
    [{ title: 'Old', type: 'content', layout: 'bullets', day: 'Monday', bullets: [] }],
    [{ op: 'bulk', slides: [{ title: 'New', type: 'content', layout: 'bullets', day: 'Monday', bullets: ['a'] }] }],
    { dayLabels: ['Monday'], worksheetCodes: ['WS-1'] }
  );
  assert.equal(slides.length, 1);
  assert.equal(slides[0].title, 'New');
  assert.ok(issues.length <= 1);
});

test('applySlidePatches add inserts at index', () => {
  const base = [{ title: 'One', type: 'content', layout: 'bullets', day: 'Monday', bullets: [] }];
  const { slides } = applySlidePatches(
    base,
    [{ op: 'add', index: 1, slide: { title: 'Two', type: 'divider', layout: 'auto', day: 'Tuesday' } }],
    { dayLabels: ['Monday', 'Tuesday'], worksheetCodes: ['WS-1', 'WS-2'] }
  );
  assert.equal(slides.length, 2);
  assert.equal(slides[1].title, 'Two');
});