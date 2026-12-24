import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKitPrompt, buildPrompt, curriculumSource, gradeBand } from '../js/prompt.js';
import { getTemplate, dayLabelsFor } from '../js/templates.js';

const meta = {
  template: 'ilaw',
  templateName: 'ILAW',
  schedule: 'weekly',
  gradeLevel: '4',
  gradeLabel: 'Grade 4',
  subject: 'Araling Panlipunan',
  language: 'English',
  quarter: '1',
  week: 'Week 3',
  subtopics: 'Mon: location\nTue: neighbors',
  competency: 'AP4AAB-Ic-2',
  context: '45 learners, no projector',
  region: 'Region VII',
  school: 'Mabolo ES',
};

test('prompt includes all day labels and the teacher inputs', () => {
  const template = getTemplate('ilaw');
  const { system, prompt } = buildPrompt({ meta, template, dayLabels: dayLabelsFor('weekly') });
  assert.match(system, /MATATAG/);
  assert.match(prompt, /Monday, Tuesday, Wednesday, Thursday, Friday/);
  assert.match(prompt, /AP4AAB-Ic-2/);
  assert.match(prompt, /45 learners/);
  assert.match(prompt, /Mon: location/);
  for (const section of template.sections) {
    assert.ok(prompt.includes(section.label), `missing section ${section.id}`);
  }
});

test('filipino output switches the language rule', () => {
  const template = getTemplate('4as');
  const { system } = buildPrompt({
    meta: { ...meta, schedule: 'daily', language: 'Filipino' },
    template,
    dayLabels: dayLabelsFor('daily'),
  });
  assert.match(system, /Filipino/);
});

test('grade bands cover Kinder to SHS', () => {
  assert.equal(gradeBand('K'), 'K');
  assert.equal(gradeBand('1'), '1-3');
  assert.equal(gradeBand('6'), '4-6');
  assert.equal(gradeBand('10'), '7-10');
  assert.equal(gradeBand('12'), '11-12');
});

test('each grade level cites its own curriculum guide', () => {
  assert.match(curriculumSource('K'), /MATATAG Kindergarten/);
  assert.match(curriculumSource('7'), /MATATAG Curriculum Guide for Grade 7/);
  assert.match(curriculumSource('11'), /Strengthened/);
  assert.match(curriculumSource('12'), /MELCs/);

  const template = getTemplate('ilaw');
  const base = { ...meta, schedule: 'daily' };
  const g11 = buildPrompt({
    meta: { ...base, gradeLevel: '11', gradeLabel: 'Grade 11' },
    template,
    dayLabels: dayLabelsFor('daily'),
  }).system;
  const g12 = buildPrompt({
    meta: { ...base, gradeLevel: '12', gradeLabel: 'Grade 12' },
    template,
    dayLabels: dayLabelsFor('daily'),
  }).system;
  assert.match(g11, /Grade 11 \(DM 012, s\. 2026\)/);
  assert.match(g12, /2016 K to 12 Curriculum Guide and the Most Essential/);
  assert.doesNotMatch(g12, /The learners are in senior high school \(SSHS\)/);
});

test('a Three-Term BOW entry is passed to the model', () => {
  const template = getTemplate('dlp');
  const bow = 'Term 2 · Week 4 · AP7KSA-IIb-1.1: Nasusuri ang mga sinaunang kabihasnan';
  const { prompt } = buildPrompt({
    meta: { ...meta, bow },
    template,
    dayLabels: dayLabelsFor('daily'),
  });
  assert.match(prompt, /Three-Term Budget of Work \(BOW\) entry/);
  assert.ok(prompt.includes(bow));
});

test('kit prompt asks for an engaging week-summary deck with layouts', () => {
  const plan = {
    meta: { ...meta, templateName: 'ILAW' },
    days: dayLabelsFor('weekly'),
    sections: [],
  };
  const { system, prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /SUMMARY of the whole week/);
  assert.match(system, /big-idea/);
  assert.match(system, /vocabulary/);
  assert.match(system, /recap/);
  assert.match(prompt, /layout/);
  assert.match(prompt, /image/);
});

test('kit prompt stays grounded in the plan and its lesson details', () => {
  const plan = {
    meta: { ...meta, bow: 'Term 1 \u00B7 Week 3 \u00B7 AP4AAB-Ic-2' },
    days: dayLabelsFor('weekly'),
    sections: [],
  };
  const { system, prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /fully based on the lesson plan/);
  assert.match(system, /Do not invent new content/);
  assert.match(system, /same language as the lesson plan/);
  assert.match(system, /Engagement for intermediate grades/);
  assert.match(prompt, /Academic period \(term\/quarter\): 1/);
  assert.match(prompt, /Week: Week 3/);
  assert.match(prompt, /Three-Term Budget of Work \(BOW\) entry: Term 1/);
  assert.match(prompt, /Teacher-provided subtopics/);
  assert.match(prompt, /Classroom context/);
  assert.match(prompt, /Mabolo ES/);
});

test('younger learners get a picture-led engagement guide', () => {
  const plan = {
    meta: { ...meta, gradeLevel: 'K', gradeLabel: 'Kindergarten', language: 'Filipino' },
    days: ['Day 1'],
    sections: [],
  };
  const { system } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /Engagement for Kindergarten/);
  assert.match(system, /always set image/);
  assert.match(system, /Filipino/);
});

test('kit digest includes quiz questions but never the answers', () => {
  const plan = {
    meta: { ...meta, templateName: 'ILAW' },
    days: dayLabelsFor('weekly'),
    sections: [],
    quiz: {
      enabled: true,
      items: [
        {
          question: 'Ano ang relatibong lokasyon?',
          choices: ['A', 'B'],
          answer: 'A',
          explanation: 'secret explanation',
        },
      ],
    },
  };
  const { prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(prompt, /Ano ang relatibong lokasyon\?/);
  assert.doesNotMatch(prompt, /secret explanation/);
  assert.match(prompt, /weekly-check worksheet must mirror/);
});

test('quiz instruction only appears when enabled', () => {
  const template = getTemplate('dlp');
  const withQuiz = buildPrompt({ meta, template, dayLabels: dayLabelsFor('daily'), quiz: true }).prompt;
  const withoutQuiz = buildPrompt({ meta, template, dayLabels: dayLabelsFor('daily'), quiz: false }).prompt;
  assert.match(withQuiz, /exactly 5 multiple-choice/);
  assert.doesNotMatch(withoutQuiz, /multiple-choice/);
});

test('quiz instruction follows the requested item count', () => {
  const template = getTemplate('dlp');
  const twenty = buildPrompt({
    meta,
    template,
    dayLabels: dayLabelsFor('daily'),
    quiz: true,
    quizLength: 20,
  }).prompt;
  assert.match(twenty, /exactly 20 multiple-choice/);
  // Unsupported values fall back to the default.
  const odd = buildPrompt({
    meta,
    template,
    dayLabels: dayLabelsFor('daily'),
    quiz: true,
    quizLength: 7,
  }).prompt;
  assert.match(odd, /exactly 5 multiple-choice/);
});

test('lesson prompt describes only the requested companion materials and worksheet codes', () => {
  const template = getTemplate('4as');
  const daily = dayLabelsFor('daily');
  const slidesOnly = buildPrompt({
    meta: { ...meta, schedule: 'daily' },
    template,
    dayLabels: daily,
    slides: true,
    worksheets: false,
  });
  const slidesText = `${slidesOnly.system}\n${slidesOnly.prompt}`;
  assert.match(slidesText, /slide deck/);
  assert.doesNotMatch(slidesText, /worksheet|WS-\d/i);

  const sheetsOnly = buildPrompt({
    meta: { ...meta, schedule: 'daily' },
    template,
    dayLabels: daily,
    slides: false,
    worksheets: true,
  });
  const sheetsText = `${sheetsOnly.system}\n${sheetsOnly.prompt}`;
  assert.match(sheetsText, /worksheets/);
  assert.match(sheetsText, /WS-1/);
  assert.doesNotMatch(sheetsText, /slide deck/i);

  const weeklySheets = buildPrompt({
    meta,
    template: getTemplate('ilaw'),
    dayLabels: dayLabelsFor('weekly'),
    slides: false,
    worksheets: true,
  });
  assert.match(weeklySheets.system, /WS-1/);
  assert.match(weeklySheets.system, /WS-4/);
});

test('kit prompt describes only the requested companion materials', () => {
  const plan = {
    meta: { ...meta, schedule: 'daily' },
    days: dayLabelsFor('daily'),
    sections: [],
  };

  const slidesOnly = buildKitPrompt({ plan, slides: true, worksheets: false });
  assert.match(slidesOnly.prompt, /- slides:/);
  assert.doesNotMatch(slidesOnly.prompt, /WORKSHEET CODES|- worksheets:/);
  assert.doesNotMatch(slidesOnly.prompt, /Synchronization check/);
  assert.doesNotMatch(slidesOnly.system, /On activity slides|- Worksheets:|whole week/);

  const sheetsOnly = buildKitPrompt({ plan, slides: false, worksheets: true });
  assert.match(sheetsOnly.prompt, /WORKSHEET CODES/);
  assert.match(sheetsOnly.prompt, /- worksheets:/);
  assert.doesNotMatch(sheetsOnly.prompt, /- slides:|Deck self-check/);
  assert.doesNotMatch(sheetsOnly.system, /Deck arc|speaker notes|Engagement for/);
});
