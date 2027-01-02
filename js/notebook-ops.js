/**
 * Notebook slide operations: apply patches to state.slides with validation.
 */

import { validateIR, SLIDE_LAYOUTS, normalizeKit } from './ir.js';
import { worksheetCodesFor } from './templates.js';

export function applySlidePatches(slides, patches, { dayLabels, worksheetCodes } = {}) {
  if (!Array.isArray(patches) || !patches.length) return { slides, issues: [] };

  let current = [...slides];
  const issues = [];

  for (const patch of patches) {
    try {
      current = applySinglePatch(current, patch, { dayLabels, worksheetCodes });
    } catch (e) {
      issues.push({ code: 'patch-error', message: `Patch failed: ${e.message}`, patch });
    }
  }

  // Validate result
  const validationIssues = validateSlides(current, { dayLabels, worksheetCodes });
  issues.push(...validationIssues);

  return { slides: current, issues };
}

function applySinglePatch(slides, patch, { dayLabels, worksheetCodes }) {
  const op = patch.op;
  const validDays = new Set(dayLabels || []);
  const validCodes = new Set(worksheetCodes || []);
  const validLayouts = new Set(SLIDE_LAYOUTS);

  switch (op) {
    case 'bulk': {
      const newSlides = (patch.slides || []).map(normalizeSlide);
      return newSlides;
    }

    case 'add': {
      const index = clamp(patch.index, 0, slides.length);
      const slide = normalizeSlide(patch.slide, { validDays, validCodes, validLayouts });
      return [...slides.slice(0, index), slide, ...slides.slice(index)];
    }

    case 'update': {
      const index = patch.index;
      if (index < 0 || index >= slides.length) throw new Error(`Invalid index: ${index}`);
      const updated = { ...slides[index], ...normalizeSlide(patch.slide, { validDays, validCodes, validLayouts, partial: true }) };
      return [...slides.slice(0, index), updated, ...slides.slice(index + 1)];
    }

    case 'remove': {
      const index = patch.index;
      if (index < 0 || index >= slides.length) throw new Error(`Invalid index: ${index}`);
      return slides.filter((_, i) => i !== index);
    }

    case 'reorder': {
      const from = patch.from;
      const to = clamp(patch.to, 0, slides.length - 1);
      if (from < 0 || from >= slides.length) throw new Error(`Invalid from: ${from}`);
      const item = slides[from];
      const rest = slides.filter((_, i) => i !== from);
      return [...rest.slice(0, to), item, ...rest.slice(to)];
    }

    default:
      throw new Error(`Unknown op: ${op}`);
  }
}

function normalizeSlide(slide, { validDays, validCodes, validLayouts, partial = false } = {}) {
  const s = slide || {};
  const out = {};

  if (s.title != null) out.title = String(s.title).trim().slice(0, 80);
  if (!partial && !out.title) out.title = 'Untitled slide';

  if (s.day != null) {
    const day = String(s.day).trim();
    out.day = validDays?.has(day) ? day : (validDays?.size ? [...validDays][0] : 'Day 1');
  } else if (!partial) {
    out.day = validDays?.size ? [...validDays][0] : 'Day 1';
  }

  if (s.type != null) {
    out.type = s.type === 'divider' ? 'divider' : 'content';
  } else if (!partial) {
    out.type = 'content';
  }

  if (s.layout != null) {
    out.layout = validLayouts?.has(s.layout) ? s.layout : 'auto';
  } else if (!partial) {
    out.layout = 'auto';
  }

  if (s.bullets != null) {
    out.bullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 5).map(b => String(b).trim().slice(0, 120)) : [];
  } else if (!partial) {
    out.bullets = [];
  }

  if (s.notes != null) out.notes = String(s.notes).trim();
  else if (!partial) out.notes = '';

  if (s.worksheetCode != null) {
    const code = String(s.worksheetCode).trim().toUpperCase();
    out.worksheetCode = validCodes?.has(code) ? code : '';
  } else if (!partial) {
    out.worksheetCode = '';
  }

  if (s.image != null) out.image = String(s.image).trim();
  else if (!partial) out.image = '';

  if (s.imagePrompt != null) out.imagePrompt = String(s.imagePrompt).trim();

  return out;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function validateSlides(slides, { dayLabels, worksheetCodes }) {
  const issues = [];
  const validDays = new Set(dayLabels || []);
  const validCodes = new Set(worksheetCodes || []);

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    if (!s.title?.trim()) issues.push({ code: 'empty-title', message: `Slide ${i + 1}: empty title` });
    if (s.bullets?.length > 5) issues.push({ code: 'too-many-bullets', message: `Slide ${i + 1}: ${s.bullets.length} bullets (max 5)` });
    if (s.worksheetCode && validCodes.size && !validCodes.has(s.worksheetCode)) {
      issues.push({ code: 'invalid-ws-code', message: `Slide ${i + 1}: unknown worksheet code "${s.worksheetCode}"` });
    }
    if (s.day && validDays.size && !validDays.has(s.day)) {
      issues.push({ code: 'invalid-day', message: `Slide ${i + 1}: unknown day "${s.day}"` });
    }
  }
  return issues;
}

/**
 * Build a complete deck from the lesson plan (used for initial generation).
 * Returns slides array following the deck arc.
 */
export function buildDefaultDeck(plan, { dayLabels, worksheetCodes, design } = {}) {
  if (!plan) return [];
  const slides = [];
  const meta = plan.meta || {};
  const isWeekly = (dayLabels?.length || 1) > 1;

  // 1. Week-at-a-glance opener
  slides.push({
    day: dayLabels[0],
    type: 'divider',
    layout: 'big-idea',
    title: meta.topic || 'Lesson Overview',
    bullets: [
      `Grade ${meta.gradeLabel} · ${meta.subject}`,
      meta.quarter ? `${meta.quarter} · ${meta.week}` : '',
      'Essential question + big idea',
    ].filter(Boolean),
    notes: `Welcome learners. This week we explore ${meta.topic}. The big idea: [derive from competency]. Essential question: [frame from objectives].`,
    worksheetCode: '',
    image: '',
    layout: 'big-idea',
  });

  if (isWeekly) {
    // Per-day arc
    dayLabels.forEach((day, dayIndex) => {
      const wsCode = worksheetCodes[dayIndex] || '';
      const sectionData = getDaySections(plan, dayIndex);

      // Day divider
      slides.push({
        day,
        type: 'divider',
        layout: 'auto',
        title: `${day}: ${sectionData.keyIdea || 'Key Learning'}`,
        bullets: [],
        notes: `Day ${dayIndex + 1} divider. Introduce today's focus: ${sectionData.keyIdea || 'key learning'}. Connect to yesterday's learning.`,
        worksheetCode: '',
        image: '',
      });

      // Key idea slide (vocabulary or comparison or big-idea)
      const layout = pickLayoutForContent(sectionData);
      slides.push({
        day,
        type: 'content',
        layout,
        title: sectionData.keyIdea || 'Key Concept',
        bullets: sectionData.bullets.slice(0, 5),
        notes: `Key idea slide for ${day}. ${sectionData.notes || 'Explain the concept with examples. Ask guide questions.'}`,
        worksheetCode: '',
        image: '',
      });

      // Activity slide for worksheet
      if (wsCode) {
        const ws = findWorksheetPlan(plan, wsCode);
        slides.push({
          day,
          type: 'content',
          layout: 'activity',
          title: `Activity: ${ws?.title || wsCode}`,
          bullets: ws?.items?.slice(0, 5) || [`Complete ${wsCode}`],
          notes: `Activity slide for ${wsCode}. Directions: ${ws?.directions || 'Follow the worksheet instructions.'} Guide learners through each item. Answer key in speaker notes.`,
          worksheetCode: wsCode,
          image: '',
        });
      }
    });

    // Recap slide
    slides.push({
      day: dayLabels[dayLabels.length - 1],
      type: 'content',
      layout: 'recap',
      title: 'What We Learned This Week',
      bullets: extractRecapBullets(plan).slice(0, 6),
      notes: 'Recap slide. Review each numbered point. Ask learners to explain in their own words. Connect to next week.',
      worksheetCode: '',
      image: '',
    });

    // Closing slide
    slides.push({
      day: dayLabels[dayLabels.length - 1],
      type: 'content',
      layout: 'quote',
      title: 'Reflection',
      bullets: ['How will you use this in real life?', 'What question do you still have?'],
      notes: 'Closing reflection. Give think time. Collect exit tickets. Preview next week.',
      worksheetCode: '',
      image: '',
    });
  } else {
    // Single day: simpler arc
    slides.push({
      day: dayLabels[0],
      type: 'divider',
      layout: 'big-idea',
      title: meta.topic || 'Lesson',
      bullets: [`${meta.gradeLabel} · ${meta.subject}`],
      notes: 'Single lesson opener. State objectives. Hook learners.',
      worksheetCode: '',
      image: '',
    });

    const wsCode = worksheetCodes[0] || '';
    const sectionData = getDaySections(plan, 0);
    slides.push({
      day: dayLabels[0],
      type: 'content',
      layout: pickLayoutForContent(sectionData),
      title: sectionData.keyIdea || 'Key Concept',
      bullets: sectionData.bullets.slice(0, 5),
      notes: sectionData.notes || 'Explain with examples. Check understanding.',
      worksheetCode: '',
      image: '',
    });

    if (wsCode) {
      const ws = findWorksheetPlan(plan, wsCode);
      slides.push({
        day: dayLabels[0],
        type: 'content',
        layout: 'activity',
        title: `Activity: ${ws?.title || wsCode}`,
        bullets: ws?.items?.slice(0, 5) || [`Complete ${wsCode}`],
        notes: `Activity for ${wsCode}. ${ws?.directions || ''}`,
        worksheetCode: wsCode,
        image: '',
      });
    }

    slides.push({
      day: dayLabels[0],
      type: 'content',
      layout: 'recap',
      title: 'What We Learned',
      bullets: extractRecapBullets(plan).slice(0, 4),
      notes: 'Quick recap. Exit ticket.',
      worksheetCode: '',
      image: '',
    });
  }

  return slides.map(normalizeSlide);
}

function getDaySections(plan, dayIndex) {
  const bullets = [];
  let keyIdea = '';
  let notes = '';

  for (const section of plan.sections || []) {
    const value = section.perDay ? section.values[dayIndex] : section.values[0];
    if (!value) continue;
    const text = Array.isArray(value) ? value.join(' ') : String(value);
    if (section.id === 'objectives' || section.id === 'learningIntentions') {
      keyIdea = text.slice(0, 60);
      bullets.push(...(Array.isArray(value) ? value.slice(0, 3) : [text.slice(0, 80)]));
    } else if (section.id === 'activities' || section.id === 'learningExperiences') {
      bullets.push(...(Array.isArray(value) ? value.slice(0, 3) : [text.slice(0, 80)]));
      notes = text.slice(0, 200);
    } else if (section.id === 'assessment') {
      notes += ' Assessment: ' + text.slice(0, 150);
    }
  }
  return { keyIdea, bullets: bullets.slice(0, 5), notes };
}

function pickLayoutForContent({ bullets }) {
  // Heuristic: if bullets look like term: def → vocabulary
  const hasTerms = bullets.some(b => /^[^:]{1,30}[:–—-]/.test(b));
  if (hasTerms) return 'vocabulary';
  // If two contrasting items → comparison
  if (bullets.length === 2 && bullets.some(b => /vs|versus|compared to|compared with/i.test(b))) return 'comparison';
  // If one strong statement → big-idea
  if (bullets.length === 1 && bullets[0].length > 40) return 'big-idea';
  return 'bullets-image';
}

function findWorksheetPlan(plan, wsCode) {
  // Try to find worksheet details from plan sections
  for (const section of plan.sections || []) {
    for (const value of section.values) {
      const text = Array.isArray(value) ? value.join('\n') : String(value);
      if (text.includes(wsCode)) {
        // Extract nearby context as worksheet plan
        return { title: section.label, items: Array.isArray(value) ? value : [text], directions: 'See worksheet' };
      }
    }
  }
  return null;
}

function extractRecapBullets(plan) {
  const bullets = [];
  for (const section of plan.sections || []) {
    if (['objectives', 'learningIntentions', 'keyConcepts', 'summary'].includes(section.id)) {
      for (const value of section.values) {
        const text = Array.isArray(value) ? value.join(' ') : String(value);
        const summary = text.slice(0, 100);
        if (summary) bullets.push(summary);
      }
    }
  }
  return bullets.length ? bullets : ['Review the week\'s key concepts', 'Practice the skills learned', 'Prepare for next week'];
}

/**
 * Sync slides with worksheets (ensure worksheetCode references are valid).
 */
export function syncSlidesWithWorksheets(slides, worksheets) {
  const wsCodes = new Set(worksheets.map(w => w.code).filter(Boolean));
  return slides.map(s => ({
    ...s,
    worksheetCode: s.worksheetCode && wsCodes.has(s.worksheetCode) ? s.worksheetCode : '',
  }));
}