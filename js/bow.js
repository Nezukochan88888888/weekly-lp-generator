/**
 * Bundled Budget of Work (BOW) lookup.
 *
 * The data lives in bow-data.js so the browser, the standalone build and the
 * tests all read the same entries. Nothing here talks to the network: once a
 * document is bundled, the app can unpack it offline.
 */
import { BOW_SOURCES, BOW_ENTRIES } from './bow-data.js';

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
  const aliases = SUBJECT_ALIASES[left] || [left];
  return aliases.includes(right);
}

export function bowSource(sourceId) {
  return BOW_SOURCES.find((source) => source.id === sourceId) || null;
}

/** Curriculum the entry's source document follows (MATATAG, MELCs, K-12 or Unspecified). */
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
