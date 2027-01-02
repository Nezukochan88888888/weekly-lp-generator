import test from 'node:test';
import assert from 'node:assert/strict';
import { BOW_ENTRIES, BOW_SOURCES } from '../js/bow-data.js';
import {
  buildBowAudit,
  checkSourceUrls,
  renderMarkdownLedger,
} from '../scripts/bow/audit.mjs';

test('BOW audit totals match the bundled data', () => {
  const audit = buildBowAudit();
  assert.equal(audit.totals.sources, BOW_SOURCES.length);
  assert.equal(audit.totals.entries, BOW_ENTRIES.length);
  assert.equal(audit.totals.sources, 55);
  assert.equal(audit.totals.entries, 746);
  const empty = BOW_ENTRIES.filter(
    (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
  ).length;
  assert.equal(audit.totals.emptyTargetEntries, empty);
  assert.equal(audit.totals.emptyTargetEntries, 414);
  assert.equal(audit.totals.entriesWithTargets + audit.totals.emptyTargetEntries, 746);
  assert.deepEqual(audit.totals.duplicateSourceIds, []);
  assert.deepEqual(audit.totals.duplicateEntryIds, []);
  assert.deepEqual(audit.totals.duplicateContentKeys, []);
  assert.deepEqual(audit.totals.unknownSourceRefs, []);
});

test('BOW audit groups sources, curricula, grades and subjects consistently', () => {
  const audit = buildBowAudit();
  assert.equal(audit.sources.length, BOW_SOURCES.length);
  assert.equal(
    audit.sources.reduce((sum, source) => sum + source.entries, 0),
    BOW_ENTRIES.length
  );
  assert.equal(
    audit.sources.reduce((sum, source) => sum + source.emptyTargetEntries, 0),
    audit.totals.emptyTargetEntries
  );
  assert.equal(
    audit.byCurriculum.reduce((sum, row) => sum + row.entries, 0),
    BOW_ENTRIES.length
  );
  assert.equal(
    audit.byGrade.reduce((sum, row) => sum + row.entries, 0),
    BOW_ENTRIES.length
  );
  assert.equal(
    audit.bySubject.reduce((sum, row) => sum + row.entries, 0),
    BOW_ENTRIES.length
  );
  assert.deepEqual(
    [...new Set(audit.coverage.map((row) => row.subject))].sort(),
    [
      'Effective Communication',
      'English',
      'Filipino',
      'General Mathematics',
      'General Science',
      'Kindergarten',
      'Life and Career Skills',
      'Mabisang Komunikasyon',
      'Mathematics',
      'Pag-aaral ng Kasaysayan at Lipunang Pilipino',
      'Science',
    ]
  );
  assert.ok(audit.coverage.every((row) => row.entries > 0));
  assert.equal(audit.needsReview.length, audit.totals.emptyTargetEntries);
  assert.ok(audit.needsReview.every((entry) => entry.id && entry.sourceId && entry.competency));
});

test('BOW audit flags integrity problems in custom data', () => {
  const sources = [
    { id: 's1', title: 'One', curriculum: 'MATATAG', url: 'https://example.test/1', retrievedAt: '2026-01-01' },
    { id: 's1', title: 'Duplicate', curriculum: 'MELCs', url: 'https://example.test/2', retrievedAt: '2026-01-01' },
  ];
  const entries = [
    { id: 'e1', sourceId: 's1', grade: '7', subject: 'Science', period: 'Quarter 1', week: '1', code: 'S7', competency: 'Alpha', targets: ['a'] },
    { id: 'e1', sourceId: 's1', grade: '7', subject: 'Science', period: 'Quarter 1', week: '1', code: 'S7', competency: 'Alpha', targets: [] },
    { id: 'e2', sourceId: 'missing', grade: '8', subject: 'Math', period: 'Quarter 1', week: '', code: '', competency: 'Beta', targets: [] },
  ];
  const audit = buildBowAudit({ entries, sources });
  assert.deepEqual(audit.totals.duplicateSourceIds, ['s1']);
  assert.deepEqual(audit.totals.duplicateEntryIds, ['e1']);
  assert.deepEqual(audit.totals.duplicateContentKeys, ['e1']);
  assert.deepEqual(audit.totals.unknownSourceRefs, ['e2']);
  assert.equal(audit.totals.emptyTargetEntries, 2);
  assert.equal(audit.needsReview.length, 2);
});

test('BOW review ledger includes every source and empty-target entry', () => {
  const audit = buildBowAudit();
  const markdown = renderMarkdownLedger(audit);
  assert.match(markdown, /# BOW Review Ledger/);
  assert.match(markdown, /Bundled sources: \*\*55\*\*/);
  assert.match(markdown, /Entries with empty targets \(review priority\): \*\*414\*\*/);
  for (const source of BOW_SOURCES) {
    assert.ok(markdown.includes(`[${source.id}](${source.url})`), `ledger missing ${source.id}`);
  }
  for (const entry of audit.needsReview) {
    assert.ok(markdown.includes(`\`${entry.id}\``), `ledger missing needs-review entry ${entry.id}`);
  }
  assert.equal(renderMarkdownLedger(buildBowAudit()), markdown, 'ledger is deterministic');
});

test('source URL availability check is best-effort and sorted', async () => {
  const sources = [
    { id: 'b', url: 'https://example.test/b' },
    { id: 'a', url: 'https://example.test/a' },
  ];
  const results = await checkSourceUrls(sources, {
    concurrency: 2,
    fetchImpl: async (url) => {
      if (url.endsWith('/a')) return { ok: true, status: 200 };
      return { ok: false, status: 403 };
    },
  });
  assert.deepEqual(
    results.map((row) => [row.id, row.ok, row.status]),
    [
      ['a', true, 200],
      ['b', false, 403],
    ]
  );
});
