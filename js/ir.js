/**
 * LessonPlan IR: one canonical object that both the on-screen editor and the
 * Word exporter render. The AI adapter produces IR; renderers only read it.
 */

import { normalizeQuizLength } from './config.js';

export const DEFAULT_DECLARATION =
  'This lesson plan was developed with the assistance of Artificial Intelligence (AI) tools to support the organization of ideas, content creation, and instructional planning. All materials were carefully reviewed, modified, and validated by the teacher to ensure accuracy, appropriateness, and alignment with the learning competencies and the needs of the learners.';

export function signatureBlock(meta) {
  return {
    preparedBy: { name: meta.teacher || '', position: meta.teacherPosition || 'Teacher' },
    checkedBy: { name: meta.checkedBy || '', position: meta.checkedByPosition || 'Master Teacher I' },
    notedBy: { name: meta.notedBy || '', position: meta.notedByPosition || 'School Principal' },
  };
}

function toText(value) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join('\n');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function toList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map((v) => toText(v).trim()).filter(Boolean);
  return String(value)
    .split(/\n+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);
}

export function blankIR(meta, template, dayLabels) {
  return {
    version: 1,
    meta,
    days: dayLabels.slice(),
    sections: template.sections.map((section) => ({
      id: section.id,
      label: section.label,
      kind: section.kind,
      perDay: section.perDay,
      values: Array.from({ length: section.perDay ? dayLabels.length : 1 }, () =>
        section.kind === 'list' ? [] : ''
      ),
    })),
    quiz: { enabled: false, items: [] },
    declaration: '',
    signatures: signatureBlock(meta),
  };
}

export function normalizeAI(ai, meta, template, dayLabels) {
  const source = ai && typeof ai === 'object' ? ai : {};
  const sections = template.sections.map((section) => {
    const expected = section.perDay ? dayLabels.length : 1;
    let raw = source[section.id];
    if (!Array.isArray(raw)) raw = raw == null ? [] : [raw];
    const values = [];
    for (let i = 0; i < expected; i += 1) {
      const value = raw[i] ?? '';
      values.push(section.kind === 'list' ? toList(value) : toText(value).trim());
    }
    return { id: section.id, label: section.label, kind: section.kind, perDay: section.perDay, values };
  });

  const quizItems = (Array.isArray(source.quiz) ? source.quiz : [])
    .map((item) => ({
      question: toText(item?.question).trim(),
      choices: toList(item?.choices),
      answer: toText(item?.answer).trim(),
      explanation: toText(item?.explanation).trim(),
    }))
    .filter((item) => item.question && item.choices.length > 0);

  return {
    version: 1,
    meta,
    days: dayLabels.slice(),
    sections,
    quiz: { enabled: quizItems.length > 0, items: quizItems },
    declaration: toText(source.declaration).trim() || DEFAULT_DECLARATION,
    signatures: signatureBlock(meta),
  };
}

export function hasContent(ir) {
  if (!ir || !Array.isArray(ir.sections)) return false;
  return ir.sections.some((section) =>
    section.values.some((value) => (Array.isArray(value) ? value.length > 0 : String(value).trim().length > 0))
  );
}

/** Layouts a slide can request; 'auto' lets the design decide. */
export const SLIDE_LAYOUTS = [
  'auto',
  'bullets',
  'bullets-image',
  'activity',
  'quote',
  'big-idea',
  'vocabulary',
  'comparison',
  'recap',
];

/** Normalizes the slides + worksheets payload into the kit shape. */
export function normalizeKit(extras, plan) {
  const source = extras && typeof extras === 'object' ? extras : {};
  const dayLabels = plan?.days || ['Day 1'];

  const slides = (Array.isArray(source.slides) ? source.slides : [])
    .map((slide) => ({
      day: dayLabels.includes(slide?.day) ? slide.day : dayLabels[0],
      type: slide?.type === 'divider' ? 'divider' : 'content',
      title: toText(slide?.title).trim(),
      bullets: toList(slide?.bullets),
      notes: toText(slide?.notes).trim(),
      worksheetCode: toText(slide?.worksheetCode).trim(),
      // Optional design fields: an illustration id (or data URI) and a layout.
      image: toText(slide?.image).trim(),
      layout: SLIDE_LAYOUTS.includes(slide?.layout) ? slide.layout : 'auto',
    }))
    .filter((slide) => slide.title);

  const worksheets = (Array.isArray(source.worksheets) ? source.worksheets : [])
    .map((sheet) => ({
      code: toText(sheet?.code).trim(),
      title: toText(sheet?.title).trim(),
      directions: toText(sheet?.directions).trim(),
      items: toList(sheet?.items),
      answerKey: toList(sheet?.answerKey),
    }))
    .filter((sheet) => sheet.code && sheet.items.length);

  return { slides, worksheets };
}

/**
 * WS codes cited in the plan but missing from the worksheets (should be empty).
 * This is the sync check the JSON schema itself cannot enforce.
 */
export function worksheetSyncIssues(plan, worksheets) {
  if (!plan) return [];
  const text = JSON.stringify(plan.sections || []);
  const referenced = new Set(text.match(/WS-\d+/g) || []);
  const provided = new Set((worksheets || []).map((sheet) => sheet.code));
  return [...referenced].filter((code) => !provided.has(code));
}

export function irToPlain(ir) {
  return JSON.parse(JSON.stringify(ir));
}

/**
 * Semantic checks the JSON schema cannot enforce: quiz answers that are not
 * among their choices, worksheet keys that don't match their items, slides
 * citing unknown worksheet codes, empty per-day plan slots. Returns
 * [{ code, message }]; an empty array means the output is coherent.
 */
export function validateIR(plan, kit = null, { dayLabels = [], worksheetCodes = [], quizLength = 0 } = {}) {
  const issues = [];
  const push = (code, message) => issues.push({ code, message });

  if (quizLength) {
    const expected = normalizeQuizLength(quizLength);
    const actual = (plan?.quiz?.items || []).length;
    if (actual !== expected) {
      push('quiz-count', `The quiz has ${actual} item(s) but ${expected} were requested.`);
    }
  }

  for (const [index, item] of (plan?.quiz?.items || []).entries()) {
    const choices = (item.choices || []).map((choice) => String(choice).trim().toLowerCase());
    const answer = String(item.answer || '').trim().toLowerCase();
    if (choices.length && answer && !choices.includes(answer)) {
      push('quiz-answer', `Quiz item ${index + 1}: the answer "${item.answer}" is not one of its choices.`);
    }
    if (!String(item.explanation || '').trim()) {
      push('quiz-explanation', `Quiz item ${index + 1}: missing explanation.`);
    }
  }

  const days = dayLabels.length ? dayLabels : plan?.days || [];
  for (const section of plan?.sections || []) {
    if (!section.perDay) continue;
    section.values.forEach((value, index) => {
      const empty = Array.isArray(value) ? value.length === 0 : !String(value).trim();
      if (empty) push('plan-empty', `${section.label} is empty for ${days[index] || `day ${index + 1}`}.`);
    });
  }

  if (kit) {
    const slides = kit.slides || [];
    const worksheets = kit.worksheets || [];
    const expected = new Set(worksheetCodes);

    for (const sheet of worksheets) {
      const code = String(sheet.code || '').trim();
      if (expected.size && !expected.has(code)) {
        push('worksheet-code', `Worksheet ${code} is not expected for this schedule.`);
      }
      const items = (sheet.items || []).length;
      const answers = (sheet.answerKey || []).length;
      if (items !== answers) {
        push('worksheet-answers', `Worksheet ${code}: ${items} items but ${answers} answers.`);
      }
    }
    if (expected.size) {
      const provided = new Set(worksheets.map((sheet) => String(sheet.code || '').trim()));
      for (const code of expected) {
        if (!provided.has(code)) push('worksheet-missing', `Worksheet ${code} is required for this schedule but missing.`);
      }
    }
    for (const slide of slides) {
      const code = String(slide.worksheetCode || '').trim();
      if (code && expected.size && !expected.has(code)) {
        push('slide-worksheet-code', `Slide "${slide.title}" cites unknown worksheet ${code}.`);
      }
      if ((slide.bullets || []).length > 5) {
        push('slide-bullets', `Slide "${slide.title}" has more than 5 bullets.`);
      }
    }
  }

  return issues;
}
