import test from 'node:test';
import assert from 'node:assert/strict';
import { BOW_ENTRIES, BOW_SOURCES } from '../js/bow-data.js';
import {
  bowCoverageFor,
  bowCoverageNote,
  bowCurriculaFor,
  bowEntriesFor,
  bowEntryById,
  bowEntryCurriculum,
  bowEntryLabel,
  bowEntryMatches,
  bowEntryNote,
  bowPeriodsFor,
  bowSource,
  formatBowEntry,
  normalizeSubject,
  subjectMatches,
} from '../js/bow.js';

test('bundled BOW data is well formed', () => {
  const ids = new Set();
  const sourceIds = new Set(BOW_SOURCES.map((source) => source.id));
  const referencedSources = new Set();
  const keys = new Set();
  for (const entry of BOW_ENTRIES) {
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `bad BOW entry id ${entry.id}`);
    assert.ok(!ids.has(entry.id), `duplicate BOW entry id ${entry.id}`);
    ids.add(entry.id);
    assert.match(String(entry.grade), /^(?:K|\d{1,2})$/, `${entry.id} has an invalid grade`);
    assert.ok(entry.subject, `${entry.id} has no subject`);
    assert.match(entry.period, /^(?:Quarter|Term) \d$/, `${entry.id} has an invalid period`);
    assert.match(String(entry.week), /^(?:\d{1,2}(?:-\d{1,2})?)?$/, `${entry.id} has an invalid week`);
    assert.equal(typeof entry.code, 'string', `${entry.id} has a non-string code`);
    assert.ok(entry.competency && entry.competency.trim().length >= 5, `${entry.id} has no competency`);
    assert.ok(Array.isArray(entry.targets), `${entry.id} targets is not an array`);
    assert.ok(!/\[page \d+\]/i.test(entry.competency), `${entry.id} has a page marker`);
    for (const target of entry.targets) {
      assert.equal(typeof target, 'string', `${entry.id} has a non-string target`);
      assert.ok(target.trim(), `${entry.id} has an empty target`);
      assert.ok(!/\[page \d+\]/i.test(target), `${entry.id} has a page marker in a target`);
      assert.ok(!/^(Kindergarten|Grade \d+)$/i.test(target.trim()), `${entry.id} has a bare grade label as a target`);
      assert.ok(
        !/^Learning Competencies Across Terms/i.test(target),
        `${entry.id} has a summary heading as a target`
      );
    }
    assert.ok(sourceIds.has(entry.sourceId), `${entry.id} references an unknown source`);
    referencedSources.add(entry.sourceId);
    const key = [entry.sourceId, entry.week, entry.code, entry.competency].join('|');
    assert.ok(!keys.has(key), `duplicate BOW content ${entry.id}`);
    keys.add(key);
  }
  for (const sourceId of sourceIds) {
    assert.ok(referencedSources.has(sourceId), `BOW source ${sourceId} has no entries`);
  }
  const seenSourceIds = new Set();
  for (const source of BOW_SOURCES) {
    assert.ok(!seenSourceIds.has(source.id), `duplicate BOW source id ${source.id}`);
    seenSourceIds.add(source.id);
    assert.ok(source.title, `${source.id} has no title`);
    assert.equal(source.publisher, 'Department of Education');
    assert.equal(source.format, 'PDF');
    assert.match(source.url, /^https:\/\/www\.deped\.gov\.ph\//);
    assert.match(source.retrievedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(
      ['MATATAG', 'MELCs', 'K-12', 'SSHS', 'Unspecified'].includes(source.curriculum),
      `${source.id} has an invalid curriculum`
    );
  }
});

test('entries can be filtered by curriculum', () => {
  const curricula = bowCurriculaFor({ grade: '10', subject: 'Science' });
  assert.ok(curricula.includes('MATATAG'));
  assert.ok(curricula.includes('MELCs'));
  const matatag = bowEntriesFor({ grade: '10', subject: 'Science', curriculum: 'MATATAG' });
  assert.ok(matatag.length > 0);
  assert.ok(matatag.every((entry) => bowEntryCurriculum(entry) === 'MATATAG'));
  assert.equal(bowEntryCurriculum(null), 'Unspecified');
  assert.equal(bowEntryCurriculum(bowEntryById('sci10-q1-plate-detection')), 'MATATAG');
});

test('entries are filtered by grade, subject and period', () => {
  const science10 = bowEntriesFor({ grade: '10', subject: 'Science' });
  assert.ok(science10.length > 0);
  const periods = bowPeriodsFor({ grade: '10', subject: 'Science' });
  assert.deepEqual([...periods].sort(), periods, 'periods are sorted');
  assert.ok(periods.includes('Quarter 1'));
  assert.ok(periods.includes('Quarter 3'));
  for (const period of periods) {
    const filtered = bowEntriesFor({ grade: '10', subject: 'Science', period });
    assert.ok(filtered.length > 0);
    assert.ok(filtered.every((entry) => entry.period === period));
  }
  assert.ok(periods.length > 1);
  assert.ok(
    bowEntriesFor({ grade: '10', subject: 'Science', period: 'Quarter 3' }).length <
      science10.length
  );
  assert.equal(bowEntriesFor({ grade: '10', subject: 'Science', period: 'Term 1' }).length, 0);
  assert.equal(bowEntriesFor({ grade: '12', subject: 'Science' }).length, 0);
});

test('subject matching ignores case and accepts aliases', () => {
  assert.equal(normalizeSubject('  Araling Panlipunan! '), 'araling panlipunan');
  assert.ok(subjectMatches('Science', 'science'));
  assert.ok(subjectMatches('Mathematics', 'Math'));
  assert.ok(subjectMatches('Araling Panlipunan', 'AP'));
  assert.ok(!subjectMatches('Science', 'English'));
  assert.ok(!subjectMatches('Science', ''));
});

test('Grade 11 SSHS core subjects are found by name and alias', () => {
  const cases = [
    ['Effective Communication', 44],
    ['Mabisang Komunikasyon', 44],
    ['General Mathematics', 71],
    ['General Science', 45],
    ['Life and Career Skills', 13],
    ['Pag-aaral ng Kasaysayan at Lipunang Pilipino', 19],
    ['Gen Math', 71],
    ['Math', 71],
    ['Science', 45],
    ['LCS', 13],
    ['Komunikasyon', 44],
    ['Kasaysayan at Lipunang Pilipino', 19],
  ];
  for (const [subject, count] of cases) {
    const entries = bowEntriesFor({ grade: '11', subject });
    assert.equal(entries.length, count, `${subject} entry count`);
    assert.deepEqual(bowPeriodsFor({ grade: '11', subject }), ['Term 1', 'Term 2', 'Term 3']);
    assert.deepEqual(bowCurriculaFor({ grade: '11', subject }), ['SSHS']);
    assert.ok(entries.every((entry) => entry.targets.length === 0));
  }
});

test('combined Effective Communication and Mabisang Komunikasyon finds both BOW strands', () => {
  for (const subject of [
    'Effective Communication and Mabisang Komunikasyon',
    'Mabisang Komunikasyon / Effective Communication',
    'EC/MK',
    'EC and MK',
  ]) {
    const entries = bowEntriesFor({ grade: '11', subject });
    assert.equal(entries.length, 88, `${subject} combined entry count`);
    assert.deepEqual(
      [...new Set(entries.map((entry) => entry.subject))].sort(),
      ['Effective Communication', 'Mabisang Komunikasyon']
    );
    assert.deepEqual(bowPeriodsFor({ grade: '11', subject }), ['Term 1', 'Term 2', 'Term 3']);
  }
});

test('BOW entry search matches competency, code, week and targets', () => {
  const permutation = bowEntryById('math10-q3-week1-permutations');
  assert.ok(bowEntryMatches(permutation, ''));
  assert.ok(bowEntryMatches(permutation, 'permutation'));
  assert.ok(bowEntryMatches(permutation, 'WEEK 1'));
  assert.ok(bowEntryMatches(bowEntryById('eng7-q2-week1'), 'en7lit'));
  assert.ok(bowEntryMatches(bowEntryById('sci10-q3-protein-synthesis'), 'transcription'));
  assert.ok(!bowEntryMatches(permutation, 'photosynthesis'));
});

test('coverage reports bundled counts, curricula and empty-target gaps', () => {
  const science10 = bowCoverageFor({ grade: '10', subject: 'Science' });
  assert.ok(science10.entries > 0);
  assert.ok(science10.sources > 0);
  assert.ok(science10.curricula.includes('MATATAG'));
  assert.ok(science10.curricula.includes('MELCs'));
  assert.ok(science10.emptyTargetEntries <= science10.entries);

  const filipino7 = bowCoverageFor({ grade: '7', subject: 'Filipino' });
  assert.ok(filipino7.entries > 0);
  assert.ok(filipino7.curricula.length > 0);

  const missing = bowCoverageFor({ grade: '12', subject: 'Science' });
  assert.deepEqual(missing, {
    entries: 0,
    sources: 0,
    curricula: [],
    emptyTargetEntries: 0,
  });
});

test('BOW coverage and source notes disclose gaps and require verification', () => {
  const noSubject = bowCoverageNote({ grade: '7', subject: '' });
  assert.match(noSubject, /Choose a subject/);
  assert.match(noSubject, /drafting reference only/i);

  const missing = bowCoverageNote({ grade: '12', subject: 'Science' });
  assert.match(missing, /No bundled BOW/);
  assert.match(missing, /verify it against the official source/i);

  const math10 = bowCoverageNote({ grade: '10', subject: 'Mathematics' });
  assert.match(math10, /bundled BOW entries/);
  assert.match(math10, /Curricula bundled: MATATAG, MELCs/);
  assert.match(math10, /no unpacked targets/);
  assert.match(math10, /Drafting reference only/);

  const withTargets = bowEntryNote(bowEntryById('sci10-q3-protein-synthesis'));
  assert.match(withTargets, /Bundled from Department of Education/);
  assert.match(withTargets, /MELCs/);
  assert.match(withTargets, /unpacked targets? bundled/);
  assert.match(withTargets, /Drafting reference only/);

  const noTargetsEntry = bowEntryById('math10-q3-week1-permutations');
  if (noTargetsEntry.targets.length === 0) {
    assert.match(bowEntryNote(noTargetsEntry), /No unpacked targets are bundled/);
  }
  assert.equal(bowEntryNote(null), '');
});

test('formatted BOW entry carries the competency, targets and source', () => {
  const entry = bowEntryById('sci10-q3-protein-synthesis');
  const text = formatBowEntry(entry);
  assert.match(text, /Quarter 3/);
  assert.match(text, /Explain how protein is made using information from DNA/);
  assert.match(text, /Unpacked learning targets:/);
  assert.match(text, /transcription/);
  assert.match(text, /Source: DepEd BOW/);
  assert.ok(bowEntryLabel(entry).includes('Quarter 3'));
  assert.equal(formatBowEntry(null), '');
});
