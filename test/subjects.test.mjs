import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ecmkStrand,
  ecmkProfile,
  effectiveLanguageFor,
  subjectHint,
} from '../js/subjects.js';

test('EC/MK subject names and combined aliases are recognized', () => {
  assert.equal(ecmkStrand('Effective Communication'), 'english');
  assert.equal(ecmkStrand('Mabisang Komunikasyon'), 'filipino');
  assert.equal(ecmkStrand('Effective Communication and Mabisang Komunikasyon'), 'both');
  assert.equal(ecmkStrand('Mabisang Komunikasyon / Effective Communication'), 'both');
  assert.equal(ecmkStrand('EC/MK'), 'both');
  assert.equal(ecmkStrand('EC and MK'), 'both');
  assert.equal(ecmkStrand('Oral Communication'), null);
  assert.equal(ecmkStrand('Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino'), null);
  assert.equal(ecmkStrand('Filipino'), null);
});

test('each EC/MK strand locks Grade 11 plans to its language', () => {
  const english = ecmkProfile('Effective Communication', '11', 'Filipino');
  assert.equal(english.gradeOk, true);
  assert.equal(english.language, 'English');
  assert.equal(english.lockedLanguage, 'English');
  assert.equal(english.strandName, 'Effective Communication (English strand)');

  const filipino = ecmkProfile('Mabisang Komunikasyon', '11', 'English');
  assert.equal(filipino.gradeOk, true);
  assert.equal(filipino.language, 'Filipino');
  assert.equal(filipino.lockedLanguage, 'Filipino');
  assert.equal(filipino.strandName, 'Mabisang Komunikasyon (Filipino strand)');

  assert.equal(effectiveLanguageFor('Mabisang Komunikasyon', '11', 'English'), 'Filipino');
  assert.equal(effectiveLanguageFor('Effective Communication', '11', 'Filipino'), 'English');
});

test('combined EC/MK subject uses the selected language as the strand', () => {
  const combined = 'Effective Communication and Mabisang Komunikasyon';
  const english = ecmkProfile(combined, '11', 'English');
  assert.equal(english.combined, true);
  assert.equal(english.strand, 'english');
  assert.equal(english.language, 'English');
  assert.equal(english.lockedLanguage, '');

  const filipino = ecmkProfile(combined, '11', 'Filipino');
  assert.equal(filipino.combined, true);
  assert.equal(filipino.strand, 'filipino');
  assert.equal(filipino.language, 'Filipino');
  assert.equal(filipino.lockedLanguage, '');
});

test('EC/MK guidance is Grade 11 only and hints explain the strand rule', () => {
  const grade12 = ecmkProfile('Mabisang Komunikasyon', '12', 'English');
  assert.equal(grade12.gradeOk, false);
  assert.match(subjectHint('Mabisang Komunikasyon', '12', 'English'), /Grade 11 SSHS core subject/);

  assert.match(subjectHint('Effective Communication', '11', 'Filipino'), /English strand/);
  assert.match(subjectHint('Mabisang Komunikasyon', '11', 'English'), /Filipino strand/);
  assert.match(
    subjectHint('Effective Communication and Mabisang Komunikasyon', '11', 'English'),
    /Language chooses the strand/
  );
  assert.equal(subjectHint('Science', '11', 'English'), '');
});
