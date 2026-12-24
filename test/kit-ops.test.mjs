import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canMoveSlide,
  defaultSlideDay,
  moveSlideWithinDay,
  nextWorksheetCode,
  setSlideDay,
  slideDayJumpTargets,
  slideDayLabel,
  slideDaySections,
} from '../js/kit-ops.js';

test('nextWorksheetCode picks the lowest unused WS-n', () => {
  assert.equal(nextWorksheetCode([]), 'WS-1');
  assert.equal(nextWorksheetCode([{ code: 'WS-1' }, { code: 'WS-2' }]), 'WS-3');
  assert.equal(nextWorksheetCode([{ code: 'WS-1' }, { code: 'WS-3' }]), 'WS-2');
  // Deleting WS-2 from a WS-1..4 deck should free WS-2, not duplicate WS-4.
  assert.equal(nextWorksheetCode([{ code: 'WS-1' }, { code: 'WS-3' }, { code: 'WS-4' }]), 'WS-2');
  // Trimming and case-insensitive duplicate checks.
  assert.equal(nextWorksheetCode([{ code: ' ws-1 ' }, { code: 'WS-2' }]), 'WS-3');
  assert.equal(nextWorksheetCode([{ code: '' }, { code: 'WS-1' }]), 'WS-2');
});

test('defaultSlideDay appends after the last slide day, then first plan day, then Monday', () => {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  assert.equal(defaultSlideDay([], days), 'Monday');
  assert.equal(defaultSlideDay([], []), 'Monday');
  assert.equal(defaultSlideDay([{ day: 'Monday' }, { day: 'Friday' }], days), 'Friday');
  assert.equal(defaultSlideDay([{ day: 'Tuesday' }, { day: '  ' }], days), 'Tuesday');
  assert.equal(defaultSlideDay([{ day: '' }], ['Day 1']), 'Day 1');
});

test('slideDaySections gives contiguous runs unique ids', () => {
  const slides = [
    { day: 'Monday', title: 'M1' },
    { day: 'Monday', title: 'M2' },
    { day: 'Tuesday', title: 'T1' },
    { day: 'Monday', title: 'M3' },
  ];
  const sections = slideDaySections(slides);
  assert.equal(sections.length, 3);
  assert.deepEqual(sections.map((s) => s.id), ['slide-day-0', 'slide-day-1', 'slide-day-2']);
  assert.deepEqual(sections.map((s) => s.indices), [[0, 1], [2], [3]]);
  assert.equal(slideDayLabel({ day: '  ' }), 'Unassigned');
});

test('slideDayJumpTargets lists each unique day once and points at its first section', () => {
  const slides = [
    { day: 'Monday' },
    { day: 'Tuesday' },
    { day: 'Monday' },
  ];
  assert.deepEqual(slideDayJumpTargets(slides), [
    { day: 'Monday', targetId: 'slide-day-0' },
    { day: 'Tuesday', targetId: 'slide-day-1' },
  ]);
});

test('reordering is limited to the same day section', () => {
  const slides = [{ day: 'Monday', n: 1 }, { day: 'Monday', n: 2 }, { day: 'Tuesday', n: 3 }];
  assert.equal(canMoveSlide(slides, 0, -1), false);
  assert.equal(canMoveSlide(slides, 0, 1), true);
  assert.equal(canMoveSlide(slides, 1, 1), false);
  assert.equal(canMoveSlide(slides, 2, -1), false);
  assert.equal(canMoveSlide(slides, 1, 5), false);
  assert.equal(moveSlideWithinDay(slides, 1, 1), false);
  assert.deepEqual(slides.map((s) => s.n), [1, 2, 3]);
  assert.equal(moveSlideWithinDay(slides, 0, 1), true);
  assert.deepEqual(slides.map((s) => s.n), [2, 1, 3]);
});

test('setSlideDay moves a slide to the end of the target day run', () => {
  const slides = [
    { day: 'Monday', n: 1 },
    { day: 'Monday', n: 2 },
    { day: 'Tuesday', n: 3 },
    { day: 'Tuesday', n: 4 },
    { day: 'Friday', n: 5 },
  ];
  const moved = setSlideDay(slides, 2, 'Monday');
  assert.equal(moved, 2);
  assert.deepEqual(slides.map((s) => `${s.day}:${s.n}`), [
    'Monday:1',
    'Monday:2',
    'Monday:3',
    'Tuesday:4',
    'Friday:5',
  ]);
  // Monday and Tuesday are contiguous; Friday slack is pulled to the end.
  const movedToNewDay = setSlideDay(slides, 0, 'Wednesday');
  assert.equal(movedToNewDay, slides.length - 1);
  assert.equal(slides[movedToNewDay].day, 'Wednesday');
  // Selecting the same day is a no-op.
  const before = slides.map((s) => s.n);
  const same = setSlideDay(slides, 0, ' Monday ');
  assert.equal(same, 0);
  assert.equal(slides[0].day, 'Monday');
  assert.deepEqual(slides.map((s) => s.n), before);
});
