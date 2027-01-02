/**
 * Notebook sources: chunks the LessonPlan IR into retrievable segments
 * with stable IDs for grounded chat and citations.
 */

export const SOURCE_KINDS = {
  META: 'meta',
  SECTION: 'section',
  QUIZ: 'quiz',
  BOW: 'bow',
  SLIDES: 'slides',
  WORKSHEETS: 'worksheets',
};

/**
 * Convert IR to searchable source chunks with citations.
 * Each chunk has: id, kind, title, text, citation (for inline refs)
 */
export function indexLessonPlan(ir, slides = [], worksheets = []) {
  if (!ir) return [];

  const chunks = [];
  const meta = ir.meta || {};

  // Meta chunk
  chunks.push({
    id: 'meta',
    kind: SOURCE_KINDS.META,
    title: 'Lesson Overview',
    citation: '[Lesson Overview]',
    text: formatMetaText(meta),
    meta,
  });

  // BOW chunk
  if (meta.bow && String(meta.bow).trim()) {
    chunks.push({
      id: 'bow',
      kind: SOURCE_KINDS.BOW,
      title: 'Budget of Work Entry',
      citation: '[BOW]',
      text: String(meta.bow).trim(),
      meta: { bow: meta.bow },
    });
  }

  // Competency chunk
  if (meta.competency && String(meta.competency).trim()) {
    chunks.push({
      id: 'competency',
      kind: SOURCE_KINDS.SECTION,
      title: 'Learning Competency',
      citation: '[Competency]',
      text: String(meta.competency).trim(),
      meta: { competency: meta.competency },
    });
  }

  // Section chunks (per-day or shared)
  const dayLabels = ir.days || ['Day 1'];
  for (const section of ir.sections || []) {
    if (section.perDay) {
      section.values.forEach((value, dayIndex) => {
        const day = dayLabels[dayIndex] || `Day ${dayIndex + 1}`;
        const text = formatSectionValue(value, section.kind);
        if (text.trim()) {
          chunks.push({
            id: `section:${section.id}:${dayIndex}`,
            kind: SOURCE_KINDS.SECTION,
            title: `${section.label} — ${day}`,
            citation: `[${section.label} · ${day}]`,
            text,
            meta: { sectionId: section.id, label: section.label, day, dayIndex },
          });
        }
      });
    } else {
      const text = formatSectionValue(section.values[0], section.kind);
      if (text.trim()) {
        chunks.push({
          id: `section:${section.id}:shared`,
          kind: SOURCE_KINDS.SECTION,
          title: section.label,
          citation: `[${section.label}]`,
          text,
          meta: { sectionId: section.id, label: section.label, shared: true },
        });
      }
    }
  }

  // Quiz chunk
  if (ir.quiz?.enabled && ir.quiz.items?.length) {
    const quizText = ir.quiz.items
      .map((q, i) => `${i + 1}. ${q.question}\n   Choices: ${q.choices.join(' | ')}\n   Answer: ${q.answer}\n   Explanation: ${q.explanation}`)
      .join('\n\n');
    chunks.push({
      id: 'quiz',
      kind: SOURCE_KINDS.QUIZ,
      title: `Formative Quiz (${ir.quiz.items.length} items)`,
      citation: '[Quiz]',
      text: quizText,
      meta: { items: ir.quiz.items },
    });
  }

  // Slides chunks
  if (slides?.length) {
    slides.forEach((slide, idx) => {
      const text = formatSlideText(slide);
      if (text.trim()) {
        chunks.push({
          id: `slide:${idx}`,
          kind: SOURCE_KINDS.SLIDES,
          title: `Slide ${idx + 1}: ${slide.title}`,
          citation: `[Slide ${idx + 1}]`,
          text,
          meta: { slideIndex: idx, slide },
        });
      }
    });
  }

  // Worksheets chunks
  if (worksheets?.length) {
    worksheets.forEach((ws, idx) => {
      const text = formatWorksheetText(ws);
      if (text.trim()) {
        chunks.push({
          id: `worksheet:${idx}`,
          kind: SOURCE_KINDS.WORKSHEETS,
          title: `Worksheet ${ws.code}: ${ws.title}`,
          citation: `[${ws.code}]`,
          text,
          meta: { worksheetIndex: idx, worksheet: ws },
        });
      }
    });
  }

  return chunks;
}

function formatMetaText(meta) {
  const lines = [];
  if (meta.templateName) lines.push(`Template: ${meta.templateName}`);
  if (meta.gradeLabel) lines.push(`Grade: ${meta.gradeLabel}`);
  if (meta.subject) lines.push(`Subject: ${meta.subject}`);
  if (meta.language) lines.push(`Language: ${meta.language}`);
  if (meta.quarter) lines.push(`Term/Quarter: ${meta.quarter}`);
  if (meta.week) lines.push(`Week: ${meta.week}`);
  if (meta.topic) lines.push(`Topic: ${meta.topic}`);
  if (meta.school) lines.push(`School: ${meta.school}`);
  if (meta.teacher) lines.push(`Teacher: ${meta.teacher}`);
  return lines.join('\n');
}

function formatSectionValue(value, kind) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(v => `- ${v}`).join('\n');
  return String(value);
}

function formatSlideText(slide) {
  const parts = [];
  if (slide.title) parts.push(`Title: ${slide.title}`);
  if (slide.day) parts.push(`Day: ${slide.day}`);
  if (slide.type) parts.push(`Type: ${slide.type}`);
  if (slide.layout) parts.push(`Layout: ${slide.layout}`);
  if (slide.bullets?.length) parts.push(`Bullets:\n${slide.bullets.map(b => `- ${b}`).join('\n')}`);
  if (slide.notes) parts.push(`Speaker Notes:\n${slide.notes}`);
  if (slide.worksheetCode) parts.push(`Worksheet: ${slide.worksheetCode}`);
  return parts.join('\n\n');
}

function formatWorksheetText(ws) {
  const parts = [];
  if (ws.code) parts.push(`Code: ${ws.code}`);
  if (ws.title) parts.push(`Title: ${ws.title}`);
  if (ws.directions) parts.push(`Directions: ${ws.directions}`);
  if (ws.items?.length) parts.push(`Items:\n${ws.items.map((item, i) => `${i + 1}. ${item}`).join('\n')}`);
  if (ws.answerKey?.length) parts.push(`Answer Key:\n${ws.answerKey.map((a, i) => `${i + 1}. ${a}`).join('\n')}`);
  return parts.join('\n\n');
}

/**
 * Search chunks by query (simple text match, case-insensitive).
 * Returns top matches with snippet.
 */
export function searchSources(chunks, query, maxResults = 8) {
  if (!query?.trim()) return chunks.slice(0, maxResults);
  const terms = query.toLowerCase().split(/\s+/).filter(t => t.length > 1);
  const scored = chunks.map(chunk => {
    const text = (chunk.text || '').toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (text.includes(term)) score += 1;
      if (chunk.title?.toLowerCase().includes(term)) score += 2;
    }
    return score > 0 ? { chunk, score } : null;
  }).filter(Boolean);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxResults).map(s => ({
    ...s.chunk,
    snippet: extractSnippet(s.chunk.text, terms),
  }));
}

function extractSnippet(text, terms, radius = 80) {
  if (!text) return '';
  const lower = text.toLowerCase();
  let bestPos = -1;
  for (const term of terms) {
    const pos = lower.indexOf(term);
    if (pos >= 0) { bestPos = pos; break; }
  }
  if (bestPos < 0) return text.slice(0, 160) + (text.length > 160 ? '…' : '');
  const start = Math.max(0, bestPos - radius);
  const end = Math.min(text.length, bestPos + radius + terms[0].length);
  let snippet = text.slice(start, end);
  if (start > 0) snippet = '…' + snippet;
  if (end < text.length) snippet = snippet + '…';
  return snippet;
}

/**
 * Get chunks by kind for UI grouping.
 */
export function groupByKind(chunks) {
  const groups = {};
  for (const chunk of chunks) {
    (groups[chunk.kind] = groups[chunk.kind] || []).push(chunk);
  }
  return groups;
}