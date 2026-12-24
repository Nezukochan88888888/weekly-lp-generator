#!/usr/bin/env node
/**
 * Read-only Budget of Work (BOW) coverage and review audit.
 *
 * Usage:
 *   node scripts/bow/audit.mjs                    # terminal summary
 *   node scripts/bow/audit.mjs --json             # machine-readable report
 *   node scripts/bow/audit.mjs --markdown         # review ledger
 *   node scripts/bow/audit.mjs --write            # write docs/bow/REVIEW-LEDGER.md
 *   node scripts/bow/audit.mjs --check-urls       # best-effort source URL availability
 *
 * This script never edits curriculum data. Human/curriculum review remains
 * tracked separately as Z-17.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOW_ENTRIES, BOW_SOURCES } from '../../js/bow-data.js';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));

function countBy(list, keyFn) {
  const map = new Map();
  for (const item of list) {
    const key = keyFn(item);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

function sortedRows(map, keyName) {
  return [...map.entries()]
    .map(([key, value]) => ({ [keyName]: key, ...value }))
    .sort((left, right) => String(left[keyName]).localeCompare(String(right[keyName])));
}

/**
 * Builds the deterministic audit object from the bundled BOW data.
 * Passing custom arrays makes unit testing edge cases straightforward.
 */
export function buildBowAudit({ entries = BOW_ENTRIES, sources = BOW_SOURCES } = {}) {
  const sourceIds = new Set();
  const duplicateSourceIds = [];
  for (const source of sources) {
    if (sourceIds.has(source.id)) duplicateSourceIds.push(source.id);
    sourceIds.add(source.id);
  }

  const entryIds = new Set();
  const duplicateEntryIds = [];
  const contentKeys = new Set();
  const duplicateContentKeys = [];
  const unknownSourceRefs = [];
  const entriesBySource = new Map();

  for (const entry of entries) {
    if (entryIds.has(entry.id)) duplicateEntryIds.push(entry.id);
    entryIds.add(entry.id);

    const contentKey = [entry.sourceId, entry.week, entry.code, entry.competency].join('|');
    if (contentKeys.has(contentKey)) duplicateContentKeys.push(entry.id);
    contentKeys.add(contentKey);

    if (!sourceIds.has(entry.sourceId)) unknownSourceRefs.push(entry.id);

    if (!entriesBySource.has(entry.sourceId)) entriesBySource.set(entry.sourceId, []);
    entriesBySource.get(entry.sourceId).push(entry);
  }

  const emptyTargetEntries = entries.filter(
    (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
  );
  const totalTargets = entries.reduce(
    (sum, entry) => sum + (Array.isArray(entry.targets) ? entry.targets.length : 0),
    0
  );

  const sourceSummaries = sources
    .map((source) => {
      const sourceEntries = entriesBySource.get(source.id) || [];
      const empty = sourceEntries.filter(
        (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
      );
      const grades = [...new Set(sourceEntries.map((entry) => String(entry.grade)))].sort();
      const subjects = [...new Set(sourceEntries.map((entry) => String(entry.subject)))].sort();
      return {
        id: source.id,
        title: source.title,
        curriculum: source.curriculum || 'Unspecified',
        retrievedAt: source.retrievedAt,
        url: source.url,
        entries: sourceEntries.length,
        emptyTargetEntries: empty.length,
        emptyTargetIds: empty.map((entry) => entry.id).sort(),
        grades,
        subjects,
      };
    })
    .sort((left, right) => left.id.localeCompare(right.id));

  const curricula = new Set([
    ...sources.map((source) => source.curriculum || 'Unspecified'),
  ]);
  const grades = new Set(entries.map((entry) => String(entry.grade)));
  const subjects = new Set(entries.map((entry) => String(entry.subject)));

  const byCurriculum = [];
  for (const curriculum of [...curricula].sort()) {
    const curriculumSources = sources.filter(
      (source) => (source.curriculum || 'Unspecified') === curriculum
    );
    const curriculumSourceIds = new Set(curriculumSources.map((source) => source.id));
    const curriculumEntries = entries.filter((entry) => curriculumSourceIds.has(entry.sourceId));
    byCurriculum.push({
      curriculum,
      sources: curriculumSources.length,
      entries: curriculumEntries.length,
      emptyTargetEntries: curriculumEntries.filter(
        (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
      ).length,
    });
  }

  const gradeRows = [...grades]
    .sort((left, right) => {
      if (left === 'K') return -1;
      if (right === 'K') return 1;
      return Number(left) - Number(right);
    })
    .map((grade) => {
      const gradeEntries = entries.filter((entry) => String(entry.grade) === grade);
      return {
        grade,
        entries: gradeEntries.length,
        emptyTargetEntries: gradeEntries.filter(
          (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
        ).length,
        sources: new Set(gradeEntries.map((entry) => entry.sourceId)).size,
        subjects: [...new Set(gradeEntries.map((entry) => entry.subject))].sort(),
      };
    });

  const subjectRows = [...subjects].sort().map((subject) => {
    const subjectEntries = entries.filter((entry) => entry.subject === subject);
    return {
      subject,
      entries: subjectEntries.length,
      emptyTargetEntries: subjectEntries.filter(
        (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
      ).length,
      sources: new Set(subjectEntries.map((entry) => entry.sourceId)).size,
      grades: [...new Set(subjectEntries.map((entry) => String(entry.grade)))].sort(),
    };
  });

  const coverageMap = new Map();
  for (const entry of entries) {
    const key = `${entry.grade}|${entry.subject}`;
    if (!coverageMap.has(key)) {
      coverageMap.set(key, {
        grade: String(entry.grade),
        subject: entry.subject,
        entries: 0,
        emptyTargetEntries: 0,
        curriculumSet: new Set(),
        sourceSet: new Set(),
      });
    }
    const row = coverageMap.get(key);
    row.entries += 1;
    if (!Array.isArray(entry.targets) || entry.targets.length === 0) row.emptyTargetEntries += 1;
    row.sourceSet.add(entry.sourceId);
  }
  for (const source of sources) {
    const sourceEntries = entriesBySource.get(source.id) || [];
    for (const entry of sourceEntries) {
      const row = coverageMap.get(`${entry.grade}|${entry.subject}`);
      if (row) row.curriculumSet.add(source.curriculum || 'Unspecified');
    }
  }
  const coverage = [...coverageMap.values()]
    .map((row) => ({
      grade: row.grade,
      subject: row.subject,
      entries: row.entries,
      emptyTargetEntries: row.emptyTargetEntries,
      sources: row.sourceSet.size,
      curricula: [...row.curriculumSet].sort(),
    }))
    .sort(
      (left, right) =>
        String(left.grade === 'K' ? -1 : Number(left.grade)).localeCompare(
          String(right.grade === 'K' ? -1 : Number(right.grade))
        ) || left.subject.localeCompare(right.subject)
    );

  const needsReview = entries
    .filter((entry) => !Array.isArray(entry.targets) || entry.targets.length === 0)
    .map((entry) => ({
      id: entry.id,
      sourceId: entry.sourceId,
      grade: String(entry.grade),
      subject: entry.subject,
      period: entry.period,
      week: entry.week || '',
      code: entry.code || '',
      competency: entry.competency,
    }))
    .sort(
      (left, right) =>
        left.sourceId.localeCompare(right.sourceId) ||
        left.grade.localeCompare(right.grade) ||
        left.subject.localeCompare(right.subject) ||
        left.id.localeCompare(right.id)
    );

  return {
    totals: {
      sources: sources.length,
      entries: entries.length,
      entriesWithTargets: entries.length - emptyTargetEntries.length,
      emptyTargetEntries: emptyTargetEntries.length,
      totalTargets,
      duplicateSourceIds,
      duplicateEntryIds,
      duplicateContentKeys,
      unknownSourceRefs,
    },
    byCurriculum,
    byGrade: gradeRows,
    bySubject: subjectRows,
    coverage,
    sources: sourceSummaries,
    needsReview,
  };
}

/** Deterministic Markdown ledger for human/curriculum review (Z-17). */
export function renderMarkdownLedger(audit) {
  const lines = [
    '# BOW Review Ledger',
    '',
    'Generated by `node scripts/bow/audit.mjs --write` from `js/bow-data.js`.',
    'This ledger is read-only evidence for human/curriculum review (Z-17);',
    'it is not a certification of semantic accuracy.',
    '',
    '## Summary',
    '',
    `- Bundled sources: **${audit.totals.sources}**`,
    `- Bundled entries: **${audit.totals.entries}**`,
    `- Entries with unpacked targets: **${audit.totals.entriesWithTargets}**`,
    `- Entries with empty targets (review priority): **${audit.totals.emptyTargetEntries}**`,
    `- Total unpacked targets: **${audit.totals.totalTargets}**`,
    `- Duplicate source ids: ${audit.totals.duplicateSourceIds.length}`,
    `- Duplicate entry ids: ${audit.totals.duplicateEntryIds.length}`,
    `- Duplicate content keys: ${audit.totals.duplicateContentKeys.length}`,
    `- Unknown source references: ${audit.totals.unknownSourceRefs.length}`,
    '',
    '## Coverage by grade and subject',
    '',
    '| Grade | Subject | Entries | Empty targets | Sources | Curricula |',
    '|---|---|---:|---:|---:|---|',
    ...audit.coverage.map(
      (row) =>
        `| ${row.grade} | ${row.subject} | ${row.entries} | ${row.emptyTargetEntries} | ${row.sources} | ${row.curricula.join(', ')} |`
    ),
    '',
    '## Coverage by curriculum',
    '',
    '| Curriculum | Sources | Entries | Empty targets |',
    '|---|---:|---:|---:|',
    ...audit.byCurriculum.map(
      (row) =>
        `| ${row.curriculum} | ${row.sources} | ${row.entries} | ${row.emptyTargetEntries} |`
    ),
    '',
    '## Source review checklist',
    '',
    'Review each source against the linked official document and tick only after',
    'a qualified reviewer compares entries (code, competency, targets, period/week).',
    '',
    '| Review | Source | Curriculum | Grade/Subject | Entries | Empty targets | Retrieved |',
    '|---|---|---|---|---:|---:|---|',
    ...audit.sources.map((source) => {
      const grades = source.grades.length ? source.grades.join(', ') : '—';
      const subjects = source.subjects.length ? source.subjects.join(', ') : '—';
      return `| [ ] pending | [${source.id}](${source.url}) | ${source.curriculum} | ${grades} / ${subjects} | ${source.entries} | ${source.emptyTargetEntries} | ${source.retrievedAt} |`;
    }),
    '',
    '## Priority review: entries with empty targets',
    '',
    'These entries are bundled without unpacked targets. Verify the competency',
    'text and record whether unpacked targets exist in the official source.',
    '',
    '| Review | Entry | Source | Grade | Subject | Period | Code | Competency |',
    '|---|---|---|---|---|---|---|---|',
    ...audit.needsReview.map(
      (entry) =>
        `| [ ] pending | \`${entry.id}\` | \`${entry.sourceId}\` | ${entry.grade} | ${entry.subject} | ${entry.period} | ${entry.code || '—'} | ${entry.competency.replace(/\|/g, '\\|')} |`
    ),
    '',
  ];
  return lines.join('\n');
}

/**
 * Best-effort availability check for official source URLs. Network results are
 * kept out of the deterministic ledger; they are printed separately.
 */
export async function checkSourceUrls(
  sources = BOW_SOURCES,
  { fetchImpl = fetch, timeoutMs = 15000, concurrency = 4 } = {}
) {
  const results = [];
  let cursor = 0;
  async function worker() {
    while (cursor < sources.length) {
      const source = sources[cursor];
      cursor += 1;
      let status = 0;
      let ok = false;
      let error = '';
      try {
        const response = await fetchImpl(source.url, {
          method: 'HEAD',
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });
        status = response.status;
        ok = response.ok;
        if (status === 405 || status === 403) {
          const fallback = await fetchImpl(source.url, {
            method: 'GET',
            redirect: 'follow',
            headers: { Range: 'bytes=0-1023' },
            signal: AbortSignal.timeout(timeoutMs),
          });
          status = fallback.status;
          ok = fallback.ok || fallback.status === 206;
        }
      } catch (caught) {
        error = caught?.message || String(caught);
      }
      results.push({ id: source.id, url: source.url, status, ok, error });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, sources.length) }, worker));
  return results.sort((left, right) => left.id.localeCompare(right.id));
}

function renderUrlReport(results) {
  const lines = [
    '| Source | Status | Result |',
    '|---|---:|---|',
    ...results.map((row) => {
      const result = row.ok ? 'OK' : row.error ? `ERROR: ${row.error}` : `HTTP ${row.status}`;
      return `| \`${row.id}\` | ${row.status || '—'} | ${result} |`;
    }),
  ];
  return lines.join('\n');
}

function printSummary(audit) {
  const { totals } = audit;
  console.log('BOW coverage audit');
  console.log(
    `Sources: ${totals.sources} | Entries: ${totals.entries} | With targets: ${totals.entriesWithTargets} | Empty targets: ${totals.emptyTargetEntries} | Total targets: ${totals.totalTargets}`
  );
  console.log(`Duplicate source ids: ${totals.duplicateSourceIds.length}`);
  console.log(`Duplicate entry ids: ${totals.duplicateEntryIds.length}`);
  console.log(`Duplicate content keys: ${totals.duplicateContentKeys.length}`);
  console.log(`Unknown source refs: ${totals.unknownSourceRefs.length}`);
  console.log('\nBy curriculum:');
  for (const row of audit.byCurriculum) {
    console.log(
      `  ${row.curriculum}: ${row.sources} sources, ${row.entries} entries, ${row.emptyTargetEntries} empty targets`
    );
  }
  console.log('\nBy grade:');
  for (const row of audit.byGrade) {
    console.log(
      `  ${row.grade}: ${row.entries} entries, ${row.emptyTargetEntries} empty targets, ${row.sources} sources (${row.subjects.join(', ')})`
    );
  }
  console.log('\nBy subject:');
  for (const row of audit.bySubject) {
    console.log(
      `  ${row.subject}: ${row.entries} entries, ${row.emptyTargetEntries} empty targets, ${row.sources} sources`
    );
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const audit = buildBowAudit();
  if (args.has('--json')) {
    console.log(JSON.stringify(audit, null, 2));
    return;
  }
  if (args.has('--markdown') || args.has('--write')) {
    const markdown = renderMarkdownLedger(audit);
    if (args.has('--write')) {
      const outPath = resolve(root, 'docs/bow/REVIEW-LEDGER.md');
      await mkdir(dirname(outPath), { recursive: true });
      await writeFile(outPath, markdown);
      console.log(`Wrote ${outPath}`);
    } else {
      console.log(markdown);
    }
  } else {
    printSummary(audit);
  }
  if (args.has('--check-urls')) {
    console.log('\nSource URL availability (best effort):');
    const results = await checkSourceUrls();
    console.log(renderUrlReport(results));
    const ok = results.filter((row) => row.ok).length;
    console.log(`\n${ok}/${results.length} source URLs responded OK.`);
    process.exitCode = ok === results.length ? 0 : 1;
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  await main();
}
