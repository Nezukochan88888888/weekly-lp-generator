/**
 * Subject-specific profiles for specialized DepEd learning areas.
 *
 * Grade 11 Strengthened SHS core subject "Effective Communication and
 * Mabisang Komunikasyon" is one core subject with two 80-hour language
 * strands (DO 017, s. 2026):
 *   - Effective Communication = English strand
 *   - Mabisang Komunikasyon = Filipino strand
 *
 * A plan targets one strand at a time. When the teacher types one strand
 * name, the plan language is locked to that strand. When the teacher types
 * the combined subject, the selected Language chooses the strand.
 */

function normalizeSubjectName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Returns 'english', 'filipino', 'both', or null for the EC/MK subject family. */
export function ecmkStrand(subject) {
  const name = normalizeSubjectName(subject);
  if (!name) return null;
  const hasEnglish = /\beffective communication\b/.test(name);
  const hasFilipino = /\bmabisang komunikasyon\b/.test(name);
  const shorthand = /\bec (?:and )?mk\b/.test(name);
  if ((hasEnglish && hasFilipino) || shorthand) return 'both';
  if (hasEnglish) return 'english';
  if (hasFilipino) return 'filipino';
  return null;
}

function normalizeLanguage(language) {
  return /^fil/i.test(String(language || '')) ? 'Filipino' : 'English';
}

/**
 * Resolves the Grade 11 EC/MK profile. Returns null for all other subjects.
 * `gradeOk` is false outside Grade 11 so callers can warn without applying
 * SSHS rules to another grade level.
 */
export function ecmkProfile(subject, gradeLevel, language = 'English') {
  const familyStrand = ecmkStrand(subject);
  if (!familyStrand) return null;
  const selectedLanguage = normalizeLanguage(language);
  const gradeOk = String(gradeLevel) === '11';
  const strand =
    familyStrand === 'both'
      ? selectedLanguage === 'Filipino'
        ? 'filipino'
        : 'english'
      : familyStrand;
  const resolvedLanguage = strand === 'filipino' ? 'Filipino' : 'English';
  const english = strand === 'english';
  return {
    id: 'ecmk',
    gradeOk,
    combined: familyStrand === 'both',
    subjectStrand: familyStrand,
    strand,
    language: gradeOk ? resolvedLanguage : selectedLanguage,
    lockedLanguage: gradeOk && familyStrand !== 'both' ? resolvedLanguage : '',
    strandName: english
      ? 'Effective Communication (English strand)'
      : 'Mabisang Komunikasyon (Filipino strand)',
    otherStrandName: english
      ? 'Mabisang Komunikasyon (Filipino strand)'
      : 'Effective Communication (English strand)',
  };
}

/** Output language to force for a subject, or the selected language. */
export function effectiveLanguageFor(subject, gradeLevel, language = 'English') {
  const profile = ecmkProfile(subject, gradeLevel, language);
  if (profile?.gradeOk) return profile.language;
  return normalizeLanguage(language);
}

/** Short UI hint for the subject field. Empty string for ordinary subjects. */
export function subjectHint(subject, gradeLevel, language = 'English') {
  const profile = ecmkProfile(subject, gradeLevel, language);
  if (!profile) return '';
  if (!profile.gradeOk) {
    return 'Effective Communication / Mabisang Komunikasyon is a Grade 11 SSHS core subject (DO 017, s. 2026). Set the grade level to 11 for the SSHS curriculum.';
  }
  if (profile.combined) {
    return 'Grade 11 SSHS core subject: Effective Communication and Mabisang Komunikasyon. Language chooses the strand for this plan — English = Effective Communication, Filipino = Mabisang Komunikasyon.';
  }
  const subjectName = profile.language === 'Filipino' ? 'Mabisang Komunikasyon' : 'Effective Communication';
  const strand = profile.language === 'Filipino' ? 'Filipino' : 'English';
  return `Grade 11 SSHS: ${subjectName} is the ${strand} strand (80 hours). Language is locked to ${strand}; to plan the other strand, choose the other subject.`;
}
