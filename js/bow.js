/**
 * Bundled Budget of Work (BOW) lookup.
 *
 * The data lives in bow-data.js so the browser, the standalone build and the
 * tests all read the same entries. Nothing here talks to the network: once a
 * document is bundled, the app can unpack it offline.
 */
import { BOW_SOURCES, BOW_ENTRIES } from './bow-data.js';

const ECMK_COMBINED_ALIASES = [
  'effective communication and mabisang komunikasyon',
  'effective communication mabisang komunikasyon',
  'ec mk',
  'ec and mk',
];

const SUBJECT_ALIASES = {
  science: ['science'],
  mathematics: ['mathematics', 'math'],
  english: ['english'],
  filipino: ['filipino'],
  'araling panlipunan': ['araling panlipunan', 'ap', 'social studies'],
  mapeh: ['mapeh', 'music', 'arts', 'pe', 'health'],
  gmrc: ['gmrc', 'good manners and right conduct', 'values education'],
  makabansa: ['makabansa'],
  'mother tongue': ['mother tongue', 'mtb-mle'],
  'reading and literacy': ['reading and literacy', 'reading'],
  epp: ['epp', 'tle', 'epp tle', 'technology and livelihood education'],
  'general mathematics': ['general mathematics', 'general math', 'gen math', 'math'],
  'general science': ['general science', 'gen sci', 'science'],
  'life and career skills': ['life and career skills', 'lcs'],
  'mabisang komunikasyon': ['mabisang komunikasyon', 'komunikasyon', ...ECMK_COMBINED_ALIASES],
  'effective communication': ['effective communication', 'communication', ...ECMK_COMBINED_ALIASES],
  'pag aaral ng kasaysayan at lipunang pilipino': [
    'pag aaral ng kasaysayan at lipunang pilipino',
    'kasaysayan at lipunang pilipino',
  ],
};

export function normalizeSubject(subject) {
  return String(subject || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function subjectMatches(entrySubject, subject) {
  const left = normalizeSubject(entrySubject);
  const right = normalizeSubject(subject);
  if (!left || !right) return false;
  if (left === right) return true;
  if (left === 'mabisang komunikasyon' || left === 'effective communication') {
    const combined =
      (right.includes('effective communication') && right.includes('mabisang komunikasyon')) ||
      /\bec (?:and )?mk\b/.test(right);
    if (combined) return true;
  }
  const aliases = SUBJECT_ALIASES[left] || [left];
  return aliases.includes(right);
}

export function bowSource(sourceId) {
  return BOW_SOURCES.find((source) => source.id === sourceId) || null;
}

/** Curriculum the entry's source document follows (MATATAG, MELCs, K-12, SSHS or Unspecified). */
export function bowEntryCurriculum(entry) {
  const source = entry ? bowSource(entry.sourceId) : null;
  return (source && source.curriculum) || 'Unspecified';
}

/** Curricula with entries for this grade/subject, for the picker filter. */
export function bowCurriculaFor({ grade, subject }) {
  const curricula = new Set();
  for (const entry of BOW_ENTRIES) {
    if (String(entry.grade) !== String(grade)) continue;
    if (!subjectMatches(entry.subject, subject)) continue;
    curricula.add(bowEntryCurriculum(entry));
  }
  return Array.from(curricula).sort();
}

/** Periods (e.g. "Quarter 3", "Term 1") that have entries for this grade/subject. */
export function bowPeriodsFor({ grade, subject }) {
  const periods = new Set();
  for (const entry of BOW_ENTRIES) {
    if (String(entry.grade) !== String(grade)) continue;
    if (!subjectMatches(entry.subject, subject)) continue;
    if (entry.period) periods.add(entry.period);
  }
  return Array.from(periods).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** All bundled entries for a grade/subject, optionally narrowed to one period or curriculum. */
export function bowEntriesFor({ grade, subject, period = '', curriculum = '' }) {
  return BOW_ENTRIES.filter((entry) => {
    if (String(entry.grade) !== String(grade)) return false;
    if (!subjectMatches(entry.subject, subject)) return false;
    if (period && entry.period !== period) return false;
    if (curriculum && bowEntryCurriculum(entry) !== curriculum) return false;
    return true;
  });
}

/** Coverage snapshot for the current grade/subject (used in picker notes). */
export function bowCoverageFor({ grade, subject }) {
  const entries = bowEntriesFor({ grade, subject });
  const sources = new Set(entries.map((entry) => entry.sourceId));
  const curricula = [...new Set(entries.map((entry) => bowEntryCurriculum(entry)))].sort();
  const emptyTargetEntries = entries.filter(
    (entry) => !Array.isArray(entry.targets) || entry.targets.length === 0
  ).length;
  return {
    entries: entries.length,
    sources: sources.size,
    curricula,
    emptyTargetEntries,
  };
}

/** Human-readable coverage/source note when no entry is picked. */
export function bowCoverageNote({ grade, subject } = {}) {
  if (!String(subject || '').trim()) {
    return 'Choose a subject to see bundled Budget of Work entries. Bundled entries are a drafting reference only - verify them against the official DepEd source.';
  }
  const coverage = bowCoverageFor({ grade, subject });
  if (!coverage.entries) {
    return 'No bundled BOW for this grade and subject yet - manually paste the BOW row below and verify it against the official source.';
  }
  const curricula =
    coverage.curricula.length > 1
      ? `Curricula bundled: ${coverage.curricula.join(', ')} - check which one your school uses.`
      : `Curriculum: ${coverage.curricula[0]}.`;
  const gaps = coverage.emptyTargetEntries
    ? ` ${coverage.emptyTargetEntries} entr${coverage.emptyTargetEntries === 1 ? 'y has' : 'ies have'} no unpacked targets.`
    : '';
  return `${coverage.entries} bundled BOW entr${coverage.entries === 1 ? 'y' : 'ies'} from ${coverage.sources} source${coverage.sources === 1 ? '' : 's'} for this grade and subject. ${curricula}${gaps} Drafting reference only - verify against the official DepEd source before use.`;
}

/** Human-readable source and target note for the picked BOW entry. */
export function bowEntryNote(entry) {
  if (!entry) return '';
  const source = bowSource(entry.sourceId);
  const curriculum = source?.curriculum || bowEntryCurriculum(entry);
  const targets =
    Array.isArray(entry.targets) && entry.targets.length
      ? `${entry.targets.length} unpacked target${entry.targets.length === 1 ? '' : 's'} bundled.`
      : 'No unpacked targets are bundled for this entry.';
  const origin = source
    ? `Bundled from ${source.publisher}: ${source.title} (${curriculum}, retrieved ${source.retrievedAt}).`
    : 'Bundled BOW entry.';
  return `${origin} ${targets} Drafting reference only - verify the code, competency, and targets against the official DepEd source.`;
}

export function bowEntryById(id) {
  return BOW_ENTRIES.find((entry) => entry.id === id) || null;
}

/** Short label for a picker option. */
export function bowEntryLabel(entry) {
  if (!entry) return '';
  const head = [entry.period, entry.week ? `Week ${entry.week}` : '', entry.code]
    .filter(Boolean)
    .join(' · ');
  const text = entry.competency.length > 90 ? `${entry.competency.slice(0, 90)}…` : entry.competency;
  return head ? `${head} · ${text}` : text;
}

/** The text pasted into the BOW field when a teacher picks an entry. */
export function formatBowEntry(entry) {
  if (!entry) return '';
  const source = bowSource(entry.sourceId);
  const head = [entry.period, entry.week ? `Week ${entry.week}` : '', entry.code]
    .filter(Boolean)
    .join(' · ');
  const lines = [];
  if (head) lines.push(head);
  lines.push(entry.competency);
  if (entry.targets && entry.targets.length) {
    lines.push('Unpacked learning targets:');
    for (const target of entry.targets) lines.push(`- ${target}`);
  }
  if (source) lines.push(`Source: DepEd BOW – ${source.title}`);
  return lines.join('\n');
}

/** Case-insensitive text match across everything the picker shows for an entry. */
export function bowEntryMatches(entry, query) {
  const q = String(query || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!q) return true;
  const haystack = [
    entry.competency,
    entry.code,
    entry.subject,
    entry.period,
    entry.week ? `week ${entry.week}` : '',
    ...(entry.targets || []),
  ]
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return q.split(' ').every((word) => haystack.includes(word));
}

/** Number of bundled entries, for the UI note and the coverage report. */
export function bowEntryCount() {
  return BOW_ENTRIES.length;
}
