/**
 * Gemini prompts.
 *
 * Phase 1 (buildPrompt): the lesson plan itself, in the selected template.
 * Phase 2 (buildKitPrompt): the companion slides + worksheets, generated from
 * the finished plan so worksheet codes (WS-1...) stay synchronized.
 */

import { worksheetCodesFor, worksheetDayHint } from './templates.js';
import { normalizeQuizLength } from './config.js';

const DEPED_CONTEXT = `You are an expert Department of Education (DepEd) Philippines Master Teacher and Curriculum Specialist aligned with SY 2026-2027 issuances:
- DepEd Order No. 016, s. 2026 (Guidelines on Lesson Planning and Learning Design using the ILAW Framework: Intentions, Learning Experience, Assessment, Ways Forward, including the mandatory Declaration of AI Use).
- MATATAG Curriculum Guide for Kindergarten to Grade 10 (DepEd Order No. 010, s. 2024).
- Strengthened Senior High School (SSHS) Curriculum Guide for Grade 11 (DepEd Memorandum No. 012, s. 2026).
- 2016 K to 12 Curriculum Guide and the Most Essential Learning Competencies (MELCs) for Grade 12.
- DepEd Order No. 009, s. 2026 (Implementing Guidelines on the Three-Term School Calendar for SY 2026-2027: Term 1, Term 2, Term 3) and the Three-Term Budget of Work (BOW) that schedules competencies by term and week.
- DepEd Order No. 015, s. 2026 (Classroom Assessment Guidelines using ESRU formative checks: Elicit, Recognize, Use).`;

export function gradeBand(gradeLevel) {
  const g = String(gradeLevel);
  if (g === 'K') return 'K';
  const n = Number(g);
  if (n <= 3) return '1-3';
  if (n <= 6) return '4-6';
  if (n <= 10) return '7-10';
  return '11-12';
}

/**
 * The curriculum guide a grade level is actually assessed against:
 * MATATAG for K-10, the Strengthened SHS CG for Grade 11, and the
 * 2016 K to 12 CG / MELCs for Grade 12.
 */
export function curriculumSource(gradeLevel) {
  const g = String(gradeLevel);
  if (g === 'K') {
    return 'Curriculum source: the MATATAG Kindergarten Curriculum Guide (DO 010, s. 2024). Use its developmental domains and blocks of time.';
  }
  const n = Number(g);
  if (n >= 1 && n <= 10) {
    return `Curriculum source: the MATATAG Curriculum Guide for Grade ${n} (DO 010, s. 2024). Keep its content standard, performance standard and competency codes.`;
  }
  if (n === 11) {
    return 'Curriculum source: the Strengthened Senior High School (SSHS) Curriculum Guide for Grade 11 (DM 012, s. 2026). Use its Grade 11 competencies and track/strand standards.';
  }
  if (n === 12) {
    return 'Curriculum source: the 2016 K to 12 Curriculum Guide and the Most Essential Learning Competencies (MELCs) for Grade 12. Use the MELC code exactly as given.';
  }
  return '';
}

const LEVEL_GUIDES = {
  K:
    'The learners are Kindergarten children (around 5 years old). Use play-based, short (10-20 minute) segments, songs, rhymes, stories, manipulatives, routines and lots of modeling. Objectives should target developmental domains (language and literacy, numeracy, physical/motor, socio-emotional, aesthetic). Keep sentences short and child-friendly. Follow the kindergarten blocks of time.',
  '1-3':
    'The learners are in primary grades. Move from concrete to pictorial to abstract, model every task, keep guided practice short, and use praise and routines. Support early literacy and numeracy where relevant.',
  '4-6':
    'The learners are in intermediate grades. They can begin abstract thinking, work in pairs or groups, and read short texts. Use reading comprehension strategies, local examples, and clear formative checks.',
  '7-10':
    "The learners are in junior high school (MATATAG). Use inquiry, group work, subject-specific skills, and multi-step tasks. Check understanding frequently and connect to learners' everyday lives.",
  '11-12':
    'The learners are in senior high school. Use track/strand-relevant contexts, higher-order thinking, performance tasks, and real-world application that prepares them for work, college, or entrepreneurship.',
};

const LANGUAGE_RULES = {
  English:
    'Write all learner-facing content in English. Keep Filipino terms only when they are proper names or have no English equivalent.',
  Filipino:
    'Isulat ang lahat ng nilalamang pang-mag-aaral sa Filipino. Panatilihin sa orihinal ang mga terminong teknikal na walang angkop na salin, at lagyan ng maikling paliwanag kung kailangan.',
};

/**
 * How much text a slide can carry before learners disengage. Young learners
 * need the illustration to carry the slide; older ones can read a dense one.
 */
const ENGAGEMENT_GUIDES = {
  K:
    'Engagement for Kindergarten: every slide must be picture-led (always set image) with at most 2 very short bullets (max 6 words each) and a short, friendly title. Put all teaching language in the speaker notes.',
  '1-3':
    'Engagement for primary grades: set image on every slide, keep at most 3 short bullets (max 8 words each), and give each slide one idea only.',
  '4-6':
    'Engagement for intermediate grades: illustrate most slides, keep 3-4 bullets, and use vocabulary/comparison layouts when the content fits.',
  '7-10':
    'Engagement for junior high school: 4-5 bullets are fine, but keep the deck visual with illustrations on dividers, activities and key ideas.',
  '11-12':
    'Engagement for senior high school: concise text-first slides are fine, with illustrations on dividers, activities and any slide that has an image-worthy idea.',
};

function promptLine(label, value) {
  const v = value == null ? '' : String(value).trim();
  return v ? `${label}: ${v}` : '';
}

function truncatePromptText(text, max) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max)}\u2026` : value;
}

function scheduleRules(dayLabels, withWorksheets) {
  if (dayLabels.length === 1) {
    return `- Single session: one coherent lesson with a clear beginning, middle and end.${withWorksheets ? ' Worksheets use code WS-1.' : ''}`;
  }
  const ws = (code) => (withWorksheets ? ` (citing Worksheet ${code})` : '');
  return [
    '- Weekly mode: unpack the single learning competency across Monday to Friday with progressive scaffolding.',
    `- Monday: activate prior knowledge, unpack the learning intentions, and introduce the core concepts.`,
    `- Tuesday: guided practice and skill building${ws('WS-1')}.`,
    `- Wednesday: collaborative deepening and peer activity${ws('WS-2')}.`,
    `- Thursday: independent real-world application / performance task${ws('WS-3')}.`,
    `- Friday: weekly formative assessment/quiz${ws('WS-4')}, remediation, and Ways Forward reflection.`,
  ].join('\n');
}

const PEDAGOGY_RULES = `PEDAGOGY RULES
- Be concrete and specific: real activities, real questions, real materials. Never copy the template hints or write generic filler such as "discuss the lesson".
- Fit the teacher's classroom context (class size, available materials, power/internet constraints). Prefer low-cost, locally available materials.
- Objectives must be observable and measurable and must align with the given competency.
- For assessment sections use ESRU formative checks: Elicit (ask a question), Recognize (interpret the response), Use (adjust instruction or give feedback).
- Assessments must match the objectives and include expected answers.
- Never include learners' real names or personal data.
- When a Three-Term Budget of Work (BOW) entry is given, teach exactly the competency it schedules for that term and week: do not jump ahead or fall behind the BOW.
- Do not invent DepEd memo numbers, page numbers, competency codes, or references you are not given: use a competency code only when the teacher or the BOW entry provides it, otherwise write the competency in words without a code.`;

export function buildPrompt({
  meta,
  template,
  dayLabels,
  quiz = true,
  quizLength = 5,
  slides = false,
  worksheets = false,
}) {
  const weekly = dayLabels.length > 1;
  const band = gradeBand(meta.gradeLevel);
  const levelGuide = LEVEL_GUIDES[band];
  const languageRule = LANGUAGE_RULES[meta.language] || LANGUAGE_RULES.English;

  const system = [
    DEPED_CONTEXT,
    '',
    'YOUR TASK',
    'Given a learning competency, write a complete DepEd lesson plan in the selected template, ready for a Filipino classroom.',
    curriculumSource(meta.gradeLevel),
    levelGuide,
    languageRule,
    PEDAGOGY_RULES,
    scheduleRules(dayLabels, worksheets),
    'The Declaration of AI Use you write must comply with DO No. 016, s. 2026.',
  ].join('\n');

  const lines = [
    'LESSON DETAILS',
    promptLine('Template', `${template.fullName}`),
    promptLine('Schedule', weekly ? 'Weekly (5-day matrix)' : 'Single day'),
    promptLine('Day labels in order', dayLabels.join(', ')),
    promptLine('Grade level', meta.gradeLabel),
    promptLine('Subject/Learning Area', meta.subject),
    promptLine('Language', meta.language),
    promptLine('Academic period (term/quarter)', meta.quarter),
    promptLine('Week', meta.week),
    promptLine('School year', meta.schoolYear),
    promptLine('Topic/Title', meta.topic),
  ];
  if (weekly && meta.subtopics) {
    lines.push(promptLine('Teacher-provided subtopics (follow these exactly)', meta.subtopics));
  }
  if (meta.competency) {
    lines.push(promptLine('Learning competency (MATATAG / SSHS / MELC, keep the code)', meta.competency));
  }
  if (meta.bow) {
    lines.push(
      promptLine(
        'Three-Term Budget of Work (BOW) entry (follow its term, week, and competency codes exactly; if term/week above are blank, take them from the BOW; if the BOW conflicts with the competency field, follow the BOW)',
        meta.bow
      )
    );
  }
  if (meta.context) lines.push(promptLine('Classroom context & localization notes', meta.context));

  const school = [
    promptLine('Region', meta.region),
    promptLine('Division', meta.division),
    promptLine('School', meta.school),
    promptLine('Teacher', meta.teacher),
    promptLine('Grade and section', meta.section),
  ].filter(Boolean);
  if (school.length) lines.push('', 'SCHOOL', ...school);
  if (meta.trackStrand) lines.push(promptLine('Track/Strand', meta.trackStrand));

  lines.push(
    '',
    'TEMPLATE GUIDANCE',
    template.guide,
    '',
    'FIELD INSTRUCTIONS',
    'Each field is marked [per day] or [shared]. For [per day], return exactly one entry per day label, in order. For [shared], return exactly one entry.',
    ''
  );

  for (const section of template.sections) {
    lines.push(`- ${section.label} [${section.perDay ? 'per day' : 'shared'}]: ${section.hint}`);
  }

  lines.push(
    `- Declaration of AI Use [shared]: a short honest paragraph stating that AI assisted in drafting and organizing the plan and that the teacher reviewed, modified, and validated all content, complying with DO 016, s. 2026. Write it in ${meta.language}.`
  );

  if (quiz) {
    const quizItems = normalizeQuizLength(quizLength);
    lines.push(
      `- Quiz: exactly ${quizItems} multiple-choice questions with 4 choices each, the correct answer, and a one-sentence explanation. Spread the items across the week's/session's objectives.`
    );
  }

  if (slides || worksheets) {
    const materials = [slides && 'slide deck', worksheets && 'worksheets'].filter(Boolean).join(' and ');
    const worksheetRule = worksheets
      ? ' Cite worksheet codes where the schedule above requires them.'
      : '';
    lines.push(
      '',
      `Companion materials (${materials}) will be generated in a later step from this plan, so label your activities clearly (for example "Activity 1: Fraction Sort").${worksheetRule}`
    );
  }

  lines.push(
    '',
    "Anchor everything in the teacher's topic, competency, and context. If a competency code is given, keep it. If subtopics are given, follow them exactly."
  );

  return { system, prompt: lines.join('\n') };
}

function planDigest(plan) {
  const meta = plan.meta || {};
  const lines = [
    'LESSON PLAN (already written - the slides and worksheets must be fully based on it)',
    promptLine('Template', meta.templateName),
    promptLine('Grade level', meta.gradeLabel),
    promptLine('Subject', meta.subject),
    promptLine('Language', meta.language),
    promptLine('Track/Strand', meta.trackStrand),
    promptLine('Academic period (term/quarter)', meta.quarter),
    promptLine('Week', meta.week),
    promptLine('Topic', meta.topic),
    promptLine('Competency', meta.competency),
    promptLine('Three-Term Budget of Work (BOW) entry', meta.bow),
    promptLine('Teacher-provided subtopics (follow exactly)', meta.subtopics),
    promptLine('Classroom context & localization notes', meta.context),
    promptLine('School', [meta.school, meta.teacher].filter(Boolean).join(' \u00B7 ')),
    promptLine('Days', (plan.days || []).join(', ')),
    '',
  ];
  for (const section of plan.sections || []) {
    lines.push(`## ${section.label}`);
    section.values.forEach((value, index) => {
      const day = section.perDay ? plan.days[index] : 'Shared';
      const text = Array.isArray(value)
        ? value.map((item) => `- ${item}`).join('\n')
        : String(value || '');
      if (text.trim()) lines.push(`[${day}] ${truncatePromptText(text, 2500)}`);
    });
  }
  // Quiz questions help align the recap and the quiz worksheet. Choices,
  // answers and explanations stay out so learner-facing slides cannot leak them.
  const quizItems = Array.isArray(plan.quiz?.items) ? plan.quiz.items : [];
  if (plan.quiz?.enabled && quizItems.length) {
    lines.push('', '## Quiz (questions only - never print the answers on a slide)');
    quizItems.forEach((item, index) => lines.push(`${index + 1}. ${item.question}`));
  }
  return truncatePromptText(lines.join('\n'), 48000);
}

export function buildKitPrompt({ plan, slides = true, worksheets = true }) {
  const meta = plan.meta || {};
  const dayLabels = plan.days || ['Day 1'];
  const codes = worksheetCodesFor(dayLabels.length);
  const languageRule = LANGUAGE_RULES[meta.language] || LANGUAGE_RULES.English;
  const scope = dayLabels.length > 1 ? 'week' : 'lesson';
  const materials = [
    slides && 'a 16:9 presentation deck',
    worksheets && 'photocopy-ready student worksheets',
  ]
    .filter(Boolean)
    .join(' and ');

  const rules = [
    "- Everything must be fully based on the lesson plan above (which is based on the teacher's lesson details and references): every fact, name, date, number, competency code, local reference and example must come from it. Do not invent new content - only shorten and reorganize it for learners.",
  ];
  if (slides) {
    rules.push(
      '- Write learner-facing slide text in the same language as the lesson plan.',
      `- Slides are a SUMMARY of the whole ${scope} for learners, not a copy of the plan: one idea per slide, and a learner who watches the deck should remember the ${scope}.`,
      `- Deck arc is mandatory: an opening ${scope}-at-a-glance slide (essential question + big idea), then for each day a day-divider slide plus 1-2 key-idea slides, ${worksheets ? 'then an activity slide for every worksheet code, ' : ''}a "What we learned" recap slide, and a closing slide (reflection question or quiz teaser).`,
      '- Titles are short and punchy (max 8 words). Bullets are max 5, each max 12 words, student-readable. Prefer questions, examples and local context over long definitions copied from the plan.',
      `- Pick the layout that fits: big-idea (one memorable statement), vocabulary (term: definition pairs), comparison (exactly two "Label: detail" bullets), recap (closing summary),${worksheets ? ' activity (a worksheet is shown),' : ''} quote (a line worth pausing on), otherwise bullets-image or bullets.`,
      '- Set image to one built-in illustration id that depicts what the slide is actually about (its topic, day or activity), or an empty string. Never use random decorative art.'
    );
    if (worksheets) {
      rules.push(
        '- On activity slides, display the exact worksheet directions/items the students will see, and set worksheetCode.'
      );
    } else {
      rules.push('- No worksheets are generated, so leave every slide worksheetCode empty and do not cite worksheet codes.');
    }
    rules.push(
      '- Every slide must have speaker notes: the full teacher script, guide questions and answer keys. Never put the script on the slide itself.'
    );
  }
  if (worksheets) {
    rules.push(
      `- Worksheets: photocopy-ready, matching the exact activities cited in the plan${slides ? ' and shown on the slides' : ''}. Clear student directions, numbered items, and a separate complete answer key.`
    );
  }
  rules.push("- Do not include learners' real names or personal data.", '- Do not invent DepEd memo numbers or references.');

  const system = [
    DEPED_CONTEXT,
    '',
    'YOUR TASK',
    `You are generating companion classroom materials for a finished DepEd lesson plan: ${materials}. Everything must stay synchronized with the plan.`,
    LEVEL_GUIDES[gradeBand(meta.gradeLevel)],
    ...(slides ? [ENGAGEMENT_GUIDES[gradeBand(meta.gradeLevel)]] : []),
    languageRule,
    'RULES',
    ...rules,
  ].join('\n');

  const lines = [planDigest(plan), '', 'DAY LABELS IN ORDER', dayLabels.join(', ')];

  if (worksheets) {
    lines.push('', 'WORKSHEET CODES');
    for (const code of codes) lines.push(`- ${code}: ${worksheetDayHint(dayLabels, code)}`);
  }

  lines.push('', 'REQUIRED OUTPUT');
  if (slides) {
    lines.push(
      '- slides: each slide has day, type (divider/content), layout, title, up to 5 short bullets, speaker notes, worksheetCode (empty string when none) and image (illustration id or empty string).'
    );
  }
  if (worksheets) {
    lines.push(
      `- worksheets: exactly ${codes.length} sheet(s) with codes ${codes.join(', ')}. Each has a title, directions, numbered items, and an answer key with one entry per item.`
    );
    const quizCount = (plan?.quiz?.items || []).length;
    if (quizCount) {
      lines.push(
        `- The plan's formative quiz has ${quizCount} item(s): the weekly-check worksheet must mirror all of them, with a matching answer key.`
      );
    }
  }
  if (worksheets) {
    lines.push(
      '',
      slides
        ? 'Synchronization check before you answer: every WS code cited in the plan must appear in the worksheets, and every activity slide showing a worksheet must reference the same code.'
        : 'Synchronization check before you answer: every WS code cited in the plan must appear in the worksheets.'
    );
  }
  if (slides) {
    lines.push(
      `Deck self-check before you answer: every slide must earn its place in the ${scope} summary; if a slide only repeats a plan sentence, replace it with a question, an example, or one big idea.`
    );
  }

  return { system, prompt: lines.join('\n') };
}
